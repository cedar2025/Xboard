<?php

namespace App\Services;

use App\Models\VpsAsset;
use App\Support\AuditLogRedactor;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * VPS 资产台账：后台增删改、Muse 用的批量导入（vps:import）、汇总和汇率。
 *
 * 安全红线：只存资产信息，不存任何密码、私钥、API 密钥或 token。
 * - 导入数据里名字像密钥的字段（password、root_password、api_key、token…）直接丢弃，并在结果里提示；
 * - 备注、面板链接里出现「密码: xxx」「token=xxx」「-----BEGIN … PRIVATE KEY-----」这类内容时拒绝保存。
 */
class VpsAssetService
{
    /** 可写字段（与 v2_vps_asset 列一致，id/时间戳除外） */
    public const FIELDS = [
        'name', 'provider', 'product', 'region', 'ip', 'ssh_port', 'cpu', 'ram', 'disk', 'bandwidth',
        'traffic_quota_gb', 'traffic_reset_day', 'traffic_used_gb', 'price_amount', 'price_currency', 'billing_cycle',
        'purchased_at', 'expires_at', 'auto_renew', 'purpose', 'status', 'panel_url', 'machine_id', 'notes',
    ];

    public const DEFAULT_RATES = ['USD' => 7.15, 'JPY' => 0.048, 'CNY' => 1.0];

    private const SECRET_FIELD_PATTERN = '/pass|secret|token|private|credential|cookie|session|otp|2fa|totp|(^|_)key$|^key$|apikey/i';
    private const SECRET_TEXT_PATTERNS = [
        '/-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/',
        '/(password|passwd|passwort|pwd|密码|口令|私钥|private[ _-]?key|api[ _-]?key|secret|token)\s*[:：=]\s*\S+/iu',
    ];
    private const SECRET_URL_PARAM = '/[?&#](token|access_token|api_key|apikey|key|password|pass|pwd|secret|auth|session|sid)=/i';

    /** 单条校验规则。$partial=true 时只校验传了的字段（导入时更新已有记录） */
    public function rules(bool $partial = false, ?int $ignoreId = null): array
    {
        $req = $partial ? 'sometimes' : 'required';
        return [
            'name' => [$req, 'string', 'max:100'],
            'provider' => [$req, 'string', 'max:100'],
            'region' => [$req, 'string', 'max:100'],
            'product' => ['nullable', 'string', 'max:191'],
            'ip' => ['nullable', 'ip'],
            'ssh_port' => ['nullable', 'integer', 'between:1,65535'],
            'cpu' => ['nullable', 'string', 'max:50'],
            'ram' => ['nullable', 'string', 'max:50'],
            'disk' => ['nullable', 'string', 'max:100'],
            'bandwidth' => ['nullable', 'string', 'max:50'],
            'traffic_quota_gb' => ['nullable', 'integer', 'min:0', 'max:100000000'],
            'traffic_reset_day' => ['nullable', 'integer', 'between:1,31'],
            'traffic_used_gb' => ['nullable', 'numeric', 'min:0', 'max:9999999999'],
            'price_amount' => ['nullable', 'numeric', 'min:0', 'max:9999999999'],
            'price_currency' => ['sometimes', Rule::in(VpsAsset::CURRENCIES)],
            'billing_cycle' => ['sometimes', Rule::in(array_keys(VpsAsset::CYCLE_MONTHS))],
            'purchased_at' => ['nullable', 'integer'],
            'expires_at' => ['nullable', 'integer'],
            'auto_renew' => ['sometimes', 'boolean'],
            'purpose' => ['nullable', 'string', 'max:50'],
            'status' => ['sometimes', Rule::in(VpsAsset::STATUSES)],
            'panel_url' => ['nullable', 'url:http,https', 'max:500'],
            'machine_id' => ['nullable', 'integer', 'exists:v2_server_machine,id'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ];
    }

    public static function validationMessages(): array
    {
        return [
            'name.required' => '机器名不能为空',
            'provider.required' => '商家不能为空',
            'region.required' => '地区不能为空',
            'ip.ip' => 'IP 格式不正确',
            'ssh_port.between' => 'SSH 端口应在 1–65535 之间',
            'traffic_reset_day.between' => '流量重置日应在 1–31 之间',
            'price_currency.in' => '币种只支持 USD / CNY / JPY',
            'billing_cycle.in' => '计费周期只支持 monthly / quarterly / semiannually / yearly',
            'status.in' => '状态只支持 active / expiring / standby / terminated',
            'panel_url.url' => '面板链接要以 http:// 或 https:// 开头',
            'machine_id.exists' => '关联的服务器不存在',
            'purchased_at.integer' => '购买时间无法识别，请用时间戳或 2026-12-31 这样的日期',
            'expires_at.integer' => '到期时间无法识别，请用时间戳或 2026-12-31 这样的日期',
        ];
    }

    /**
     * 清洗一条原始输入：只留已知字段，去掉敏感字段，空串转 null，日期转时间戳。
     *
     * @return array{data: array<string, mixed>, dropped_secrets: list<string>, ignored: list<string>}
     */
    public function normalize(array $input): array
    {
        $data = [];
        $dropped = [];
        $ignored = [];
        foreach ($input as $key => $value) {
            $key = (string) $key;
            if (in_array($key, ['id', 'created_at', 'updated_at'], true)) {
                continue;
            }
            if (!in_array($key, self::FIELDS, true)) {
                if (self::isSecretField($key)) {
                    $dropped[] = $key;
                } else {
                    $ignored[] = $key;
                }
                continue;
            }
            if (is_string($value)) {
                $value = trim($value);
                if ($value === '') {
                    $value = null;
                }
            }
            $data[$key] = $value;
        }

        foreach (['purchased_at', 'expires_at'] as $k) {
            if (array_key_exists($k, $data) && $data[$k] !== null) {
                $data[$k] = self::toTimestamp($data[$k]);
            }
        }
        if (isset($data['price_currency']) && is_string($data['price_currency'])) {
            $data['price_currency'] = strtoupper($data['price_currency']);
        }
        if (isset($data['billing_cycle']) && is_string($data['billing_cycle'])) {
            $data['billing_cycle'] = strtolower($data['billing_cycle']);
        }
        if (isset($data['status']) && is_string($data['status'])) {
            $data['status'] = strtolower($data['status']);
        }
        // 下面这几个列不能为 null：没填就用默认值（新建）或不改（更新）
        foreach (['price_currency', 'billing_cycle', 'status', 'auto_renew'] as $k) {
            if (array_key_exists($k, $data) && $data[$k] === null) {
                unset($data[$k]);
            }
        }

        return ['data' => $data, 'dropped_secrets' => $dropped, 'ignored' => $ignored];
    }

    /** 字段名像密码/密钥/token */
    public static function isSecretField(string $key): bool
    {
        return AuditLogRedactor::isSensitiveKey($key) || (bool) preg_match(self::SECRET_FIELD_PATTERN, $key);
    }

    /** 备注、面板链接里疑似写了密码或密钥时返回原因 */
    public static function secretProblem(array $data): ?string
    {
        $notes = (string) ($data['notes'] ?? '');
        foreach (self::SECRET_TEXT_PATTERNS as $p) {
            if ($notes !== '' && preg_match($p, $notes)) {
                return '备注里疑似写了密码或密钥。为安全起见，VPS 资产不保存任何密码、私钥、API 密钥或 token，请删掉后再保存';
            }
        }
        $url = (string) ($data['panel_url'] ?? '');
        if ($url !== '' && (preg_match(self::SECRET_URL_PARAM, $url) || preg_match('#^[a-z]+://[^/@\s]+:[^/@\s]+@#i', $url))) {
            return '面板链接里带了 token、密码等登录凭证，请只填面板地址';
        }
        return null;
    }

    /** 时间戳、数字字符串或日期字符串（2026-12-31 / 2026-12-31 10:00 / ISO 8601）转 Unix 秒；无法识别时原样返回，交给校验报错 */
    public static function toTimestamp(mixed $value): mixed
    {
        if (is_int($value)) {
            return $value > 1e11 ? intdiv($value, 1000) : $value;
        }
        if (is_float($value)) {
            return (int) $value;
        }
        if (is_string($value)) {
            if (ctype_digit($value)) {
                $n = (int) $value;
                return $n > 1e11 ? intdiv($n, 1000) : $n;
            }
            $ts = strtotime($value);
            return $ts === false ? $value : $ts;
        }
        return $value;
    }

    /**
     * 后台保存一条（新增或编辑）。
     *
     * @throws ValidationException
     */
    public function save(array $input, ?VpsAsset $asset = null): VpsAsset
    {
        $data = $this->normalize($input)['data'];
        $validated = $this->validate($data, false);
        $this->assertUnique($validated['name'], $validated['provider'], $asset?->id);
        $asset ??= new VpsAsset();
        // 编辑表单提交的是整张表单：没出现的可空字段视为清空
        foreach (self::FIELDS as $f) {
            if (!array_key_exists($f, $validated) && !in_array($f, ['price_currency', 'billing_cycle', 'status', 'auto_renew'], true)) {
                $validated[$f] = null;
            }
        }
        $asset->fill($validated + $this->defaults($asset));
        $asset->save();
        self::forgetAlertCache();
        return $asset;
    }

    /**
     * 批量导入：按 name + provider 匹配，已存在则只更新传了的字段，否则新增。失败不中断其余。
     *
     * @param array<int|string, mixed> $rows
     * @return list<array{index:int,name:string|null,provider:string|null,result:string,id:int|null,message:string,warnings:list<string>}>
     */
    public function import(array $rows, bool $dryRun = false): array
    {
        $results = [];
        foreach (array_values($rows) as $i => $row) {
            $index = $i + 1;
            if (!is_array($row)) {
                $results[] = $this->result($index, null, null, 'failed', null, '不是一个对象');
                continue;
            }
            $norm = $this->normalize($row);
            $data = $norm['data'];
            $warnings = [];
            if ($norm['dropped_secrets']) {
                $warnings[] = '已丢弃敏感字段（不会保存）：' . implode(', ', $norm['dropped_secrets']);
            }
            if ($norm['ignored']) {
                $warnings[] = '已忽略未知字段：' . implode(', ', $norm['ignored']);
            }
            $name = isset($data['name']) && is_scalar($data['name']) ? (string) $data['name'] : null;
            $provider = isset($data['provider']) && is_scalar($data['provider']) ? (string) $data['provider'] : null;
            if ($name === null || $provider === null) {
                $results[] = $this->result($index, $name, $provider, 'failed', null, '缺少 name 或 provider，无法匹配', $warnings);
                continue;
            }
            $existing = VpsAsset::where('name', $name)->where('provider', $provider)->first();
            try {
                $validated = $this->validate($data, $existing !== null);
            } catch (ValidationException $e) {
                $results[] = $this->result($index, $name, $provider, 'failed', $existing?->id, collect($e->errors())->flatten()->implode('；'), $warnings);
                continue;
            }
            if ($existing) {
                $existing->fill($validated);
                $changed = $existing->isDirty();
                if (!$dryRun && $changed) {
                    $existing->save();
                }
                $results[] = $this->result($index, $name, $provider, $changed ? 'updated' : 'unchanged', $existing->id, '', $warnings);
                continue;
            }
            $asset = new VpsAsset();
            $asset->fill($validated + $this->defaults($asset));
            if (!$dryRun) {
                $asset->save();
            }
            $results[] = $this->result($index, $name, $provider, 'created', $dryRun ? null : $asset->id, '', $warnings);
        }
        if (!$dryRun) {
            self::forgetAlertCache();
        }
        return $results;
    }

    /** @throws ValidationException */
    private function validate(array $data, bool $partial): array
    {
        $validator = Validator::make($data, $this->rules($partial), self::validationMessages());
        $validator->after(function ($v) use ($data) {
            if ($problem = self::secretProblem($data)) {
                $v->errors()->add(isset($data['notes']) && self::secretProblem(['notes' => $data['notes']]) ? 'notes' : 'panel_url', $problem);
            }
        });
        $validated = $validator->validate();
        if (array_key_exists('auto_renew', $validated)) {
            $validated['auto_renew'] = (bool) $validated['auto_renew'];
        }
        return $validated;
    }

    /** @throws ValidationException */
    private function assertUnique(string $name, string $provider, ?int $ignoreId): void
    {
        $exists = VpsAsset::where('name', $name)->where('provider', $provider)
            ->when($ignoreId, fn ($q) => $q->where('id', '!=', $ignoreId))
            ->exists();
        if ($exists) {
            throw ValidationException::withMessages(['name' => "「{$provider}」下已经有一台叫「{$name}」的机器"]);
        }
    }

    private function defaults(VpsAsset $asset): array
    {
        if ($asset->exists) {
            return [];
        }
        return ['price_currency' => 'USD', 'billing_cycle' => 'monthly', 'status' => VpsAsset::STATUS_ACTIVE, 'auto_renew' => false];
    }

    private function result(int $index, ?string $name, ?string $provider, string $result, ?int $id, string $message, array $warnings = []): array
    {
        return compact('index', 'name', 'provider', 'result', 'id', 'message', 'warnings');
    }

    /** 汇率：1 单位外币 = 多少 CNY */
    public function rates(): array
    {
        return [
            'USD' => (float) (admin_setting('vps_rate_usd') ?: self::DEFAULT_RATES['USD']),
            'JPY' => (float) (admin_setting('vps_rate_jpy') ?: self::DEFAULT_RATES['JPY']),
            'CNY' => 1.0,
        ];
    }

    public function saveRates(float $usd, float $jpy): void
    {
        admin_setting(['vps_rate_usd' => $usd, 'vps_rate_jpy' => $jpy]);
    }

    /**
     * 顶部汇总：机器数、本月成本（按币种，以及折合 CNY）、30 天内到期台数。已退订（terminated）不计入。
     *
     * @param Collection<int, VpsAsset> $assets
     */
    public function summary(Collection $assets, ?int $now = null): array
    {
        $now ??= time();
        $rates = $this->rates();
        $live = $assets->filter(fn (VpsAsset $a) => $a->status !== VpsAsset::STATUS_TERMINATED);
        $byCurrency = [];
        foreach ($live as $a) {
            $m = $a->monthlyCost();
            if ($m === null) {
                continue;
            }
            $byCurrency[$a->price_currency] = ($byCurrency[$a->price_currency] ?? 0) + $m;
        }
        $totalCny = 0.0;
        foreach ($byCurrency as $cur => $amount) {
            $totalCny += $amount * ($rates[$cur] ?? 1);
            $byCurrency[$cur] = round($amount, 2);
        }
        $expiring = $live->filter(fn (VpsAsset $a) => $a->expires_at && $a->expires_at > $now && $a->expires_at <= $now + 30 * 86400);
        $next = $expiring->sortBy('expires_at')->first();
        return [
            'total' => $live->count(),
            'terminated' => $assets->count() - $live->count(),
            'by_status' => $assets->countBy('status')->all(),
            'monthly_cost' => $byCurrency,
            'monthly_cost_cny' => round($totalCny, 2),
            'expiring_30d' => $expiring->count(),
            'expired' => $live->filter(fn (VpsAsset $a) => $a->expires_at && $a->expires_at <= $now)->count(),
            'next_expiry' => $next ? ['id' => $next->id, 'name' => $next->name, 'expires_at' => $next->expires_at] : null,
            'rates' => $rates,
        ];
    }

    /** 剩余天数：向上取整，与前端一致；已过期为 0 或负数 */
    public static function daysLeft(int $expiresAt, int $now): int
    {
        return (int) ceil(($expiresAt - $now) / 86400);
    }

    public static function forgetAlertCache(): void
    {
        Cache::forget('ADMIN_ALERTS:' . intdiv(time(), 60));
    }
}
