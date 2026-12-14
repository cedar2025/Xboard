<?php

namespace Tests\Feature\Admin;

use App\Http\Middleware\RequestLog;
use App\Models\AdminAuditLog;
use App\Models\ServerMachine;
use App\Models\User;
use App\Models\VpsAsset;
use App\Services\AlertService;
use App\Services\VpsAssetService;
use App\Support\AuditLogRedactor;
use App\Utils\CacheKey;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Validation\ValidationException;
use Tests\TestCase;

/**
 * VPS 资产：导入幂等、敏感信息拦截、汇总、告警中心接入、操作日志 IP 打码。
 */
class VpsAssetTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Cache::flush();
        Cache::put(CacheKey::get('SCHEDULE_LAST_CHECK_AT', null), time());
    }

    private function service(): VpsAssetService
    {
        return app(VpsAssetService::class);
    }

    private function rows(): array
    {
        return [
            [
                'name' => '香港入口机', 'provider' => 'RakSmart', 'product' => 'TY 2C2G 国际BGP', 'region' => '香港',
                'ip' => '203.0.113.10', 'ssh_port' => 22, 'cpu' => '2核', 'ram' => '2GB', 'disk' => '50GB HDD', 'bandwidth' => '1Gbps',
                'traffic_quota_gb' => 1000, 'traffic_reset_day' => 1, 'traffic_used_gb' => 120.5,
                'price_amount' => 12.99, 'price_currency' => 'usd', 'billing_cycle' => 'monthly',
                'expires_at' => date('Y-m-d', time() + 40 * 86400), 'auto_renew' => true, 'purpose' => '节点入口', 'status' => 'active',
                'panel_url' => 'https://billing.raksmart.com/',
            ],
            [
                'name' => '日本住宅出口', 'provider' => 'vps.cat', 'region' => '东京',
                'price_amount' => 300, 'price_currency' => 'CNY', 'billing_cycle' => 'quarterly',
                'expires_at' => time() + 20 * 86400, 'purpose' => '住宅出口',
            ],
        ];
    }

    public function test_import_is_idempotent_and_updates_only_given_fields(): void
    {
        $first = $this->service()->import($this->rows());
        $this->assertSame(['created', 'created'], array_column($first, 'result'));
        $this->assertSame(2, VpsAsset::count());

        $again = $this->service()->import($this->rows());
        $this->assertSame(['unchanged', 'unchanged'], array_column($again, 'result'));
        $this->assertSame(2, VpsAsset::count());

        $hk = VpsAsset::where('name', '香港入口机')->first();
        $this->assertSame('USD', $hk->price_currency);
        $this->assertSame(strtotime(date('Y-m-d', time() + 40 * 86400)), $hk->expires_at);
        $this->assertTrue($hk->auto_renew);

        // 只给出要改的字段：其余保持不变
        $partial = $this->service()->import([['name' => '香港入口机', 'provider' => 'RakSmart', 'traffic_used_gb' => 900]]);
        $this->assertSame('updated', $partial[0]['result']);
        $hk->refresh();
        $this->assertSame(900.0, $hk->traffic_used_gb);
        $this->assertSame('203.0.113.10', $hk->ip);
        $this->assertSame(2, VpsAsset::count());
    }

    public function test_import_reports_failures_without_stopping_and_drops_secret_fields(): void
    {
        $results = $this->service()->import([
            ['name' => '缺地区', 'provider' => 'RackNerd'],
            'not-an-object',
            ['name' => '洛杉矶中转', 'provider' => 'RackNerd', 'region' => '洛杉矶', 'root_password' => 'hunter2', 'api_key' => 'abc', 'foo' => 1],
            ['name' => '灾备', 'provider' => 'Kamatera', 'region' => '法兰克福', 'notes' => 'root 密码: hunter2'],
            ['name' => '坏链接', 'provider' => 'Kamatera', 'region' => '伦敦', 'panel_url' => 'https://x.example/login?token=abc'],
            ['name' => '坏日期', 'provider' => 'Kamatera', 'region' => '伦敦', 'expires_at' => '下个月'],
        ]);

        $this->assertSame(['failed', 'failed', 'created', 'failed', 'failed', 'failed'], array_column($results, 'result'));
        $this->assertStringContainsString('地区不能为空', $results[0]['message']);
        $this->assertStringContainsString('root_password', implode(' ', $results[2]['warnings']));
        $this->assertStringContainsString('api_key', implode(' ', $results[2]['warnings']));
        $this->assertStringContainsString('foo', implode(' ', $results[2]['warnings']));
        $this->assertStringContainsString('密码或密钥', $results[3]['message']);
        $this->assertStringContainsString('登录凭证', $results[4]['message']);
        $this->assertStringContainsString('到期时间无法识别', $results[5]['message']);

        $this->assertSame(1, VpsAsset::count());
        $stored = json_encode(VpsAsset::first()->getAttributes());
        $this->assertStringNotContainsString('hunter2', $stored);
        $this->assertStringNotContainsString('abc', $stored);
    }

    public function test_import_command_outputs_each_row_and_dry_run_writes_nothing(): void
    {
        $file = tempnam(sys_get_temp_dir(), 'vps') . '.json';
        file_put_contents($file, json_encode(['items' => $this->rows()], JSON_UNESCAPED_UNICODE));

        $this->artisan('vps:import', ['file' => $file, '--dry-run' => true])
            ->expectsOutputToContain('[试运行，未写入] 共 2 条：新增 2')
            ->assertExitCode(0);
        $this->assertSame(0, VpsAsset::count());

        $this->artisan('vps:import', ['file' => $file])->expectsOutputToContain('新增 2，更新 0')->assertExitCode(0);
        $this->artisan('vps:import', ['file' => $file])->expectsOutputToContain('新增 0，更新 0，无变化 2')->assertExitCode(0);
        $this->assertSame(2, VpsAsset::count());

        file_put_contents($file, '{oops');
        $this->artisan('vps:import', ['file' => $file])->assertExitCode(1);
        @unlink($file);
    }

    public function test_save_validates_uniqueness_machine_and_secrets(): void
    {
        $machine = ServerMachine::create(['name' => 'HK-01', 'token' => 't', 'is_active' => true]);
        $asset = $this->service()->save(['name' => 'A', 'provider' => 'P', 'region' => '香港', 'machine_id' => $machine->id, 'price_amount' => '']);
        $this->assertSame($machine->id, $asset->machine_id);
        $this->assertNull($asset->price_amount);
        $this->assertSame('active', $asset->status);

        try {
            $this->service()->save(['name' => 'A', 'provider' => 'P', 'region' => '东京']);
            $this->fail('重名应当报错');
        } catch (ValidationException $e) {
            $this->assertArrayHasKey('name', $e->errors());
        }
        try {
            $this->service()->save(['name' => 'B', 'provider' => 'P', 'region' => '东京', 'notes' => "-----BEGIN OPENSSH PRIVATE KEY-----\nxxx"]);
            $this->fail('私钥应当被拒绝');
        } catch (ValidationException $e) {
            $this->assertArrayHasKey('notes', $e->errors());
        }
        try {
            $this->service()->save(['name' => 'C', 'provider' => 'P', 'region' => '东京', 'machine_id' => 999]);
            $this->fail('不存在的服务器应当报错');
        } catch (ValidationException $e) {
            $this->assertArrayHasKey('machine_id', $e->errors());
        }

        // 编辑：清空的可空字段会被清掉，同名检查排除自己
        $asset = $this->service()->save(['name' => 'A', 'provider' => 'P', 'region' => '香港', 'notes' => '续费价 $9.99，优惠码 SAVE10'], $asset);
        $this->assertNull($asset->machine_id);
        $this->assertSame('续费价 $9.99，优惠码 SAVE10', $asset->notes);
        $this->assertSame(1, VpsAsset::count());
    }

    public function test_summary_converts_monthly_cost_and_counts_expiring(): void
    {
        $now = time();
        $this->service()->import([
            ['name' => 'a', 'provider' => 'p', 'region' => 'r', 'price_amount' => 10, 'price_currency' => 'USD', 'billing_cycle' => 'monthly', 'expires_at' => $now + 5 * 86400],
            ['name' => 'b', 'provider' => 'p', 'region' => 'r', 'price_amount' => 120, 'price_currency' => 'USD', 'billing_cycle' => 'yearly', 'expires_at' => $now + 60 * 86400],
            ['name' => 'c', 'provider' => 'p', 'region' => 'r', 'price_amount' => 300, 'price_currency' => 'CNY', 'billing_cycle' => 'quarterly', 'expires_at' => $now + 29 * 86400],
            ['name' => 'd', 'provider' => 'p', 'region' => 'r', 'price_amount' => 999, 'price_currency' => 'USD', 'status' => 'terminated', 'expires_at' => $now + 3 * 86400],
        ]);
        $s = $this->service()->summary(VpsAsset::all(), $now);
        $this->assertSame(3, $s['total']);
        $this->assertSame(1, $s['terminated']);
        $this->assertSame(['USD' => 20.0, 'CNY' => 100.0], $s['monthly_cost']);
        $this->assertSame(243.0, $s['monthly_cost_cny']); // 20 × 7.15 + 100
        $this->assertSame(2, $s['expiring_30d']);
        $this->assertSame('a', $s['next_expiry']['name']);

        $this->service()->saveRates(7.0, 0.05);
        $this->assertSame(240.0, $this->service()->summary(VpsAsset::all(), $now)['monthly_cost_cny']);
    }

    public function test_alerts_for_expiry_and_traffic(): void
    {
        $now = time();
        $this->service()->import([
            ['name' => '五天后', 'provider' => 'p', 'region' => 'r', 'expires_at' => $now + 5 * 86400 - 60],
            ['name' => '五天后自动续费', 'provider' => 'p', 'region' => 'r', 'expires_at' => $now + 5 * 86400, 'auto_renew' => true],
            ['name' => '两天后', 'provider' => 'p', 'region' => 'r', 'expires_at' => $now + 2 * 86400 - 60],
            ['name' => '已过期', 'provider' => 'p', 'region' => 'r', 'expires_at' => $now - 2 * 86400, 'status' => 'active', 'auto_renew' => true],
            ['name' => '已过期已退订', 'provider' => 'p', 'region' => 'r', 'expires_at' => $now - 2 * 86400, 'status' => 'terminated'],
            ['name' => '已过期备用', 'provider' => 'p', 'region' => 'r', 'expires_at' => $now - 2 * 86400, 'status' => 'standby'],
            ['name' => '三十天后', 'provider' => 'p', 'region' => 'r', 'expires_at' => $now + 30 * 86400],
            ['name' => '流量快满', 'provider' => 'p', 'region' => 'r', 'traffic_quota_gb' => 1000, 'traffic_used_gb' => 905.5],
            ['name' => '流量还多', 'provider' => 'p', 'region' => 'r', 'traffic_quota_gb' => 1000, 'traffic_used_gb' => 100],
        ]);

        $alerts = collect((new AlertService())->all())->keyBy('key');
        $this->assertSame('warning', $alerts['vps_expiry']['level']);
        $this->assertCount(1, $alerts['vps_expiry']['items']);
        $this->assertStringStartsWith('五天后（p）', $alerts['vps_expiry']['items'][0]);
        $this->assertStringEndsWith('还剩 5 天', $alerts['vps_expiry']['items'][0]);

        $this->assertSame('danger', $alerts['vps_expiry_danger']['level']);
        $this->assertSame(2, $alerts['vps_expiry_danger']['count']);
        $this->assertStringStartsWith('已过期（p） 已过期 2 天', $alerts['vps_expiry_danger']['items'][0]);
        $this->assertStringStartsWith('两天后（p）', $alerts['vps_expiry_danger']['items'][1]);
        $this->assertSame('/vps', $alerts['vps_expiry_danger']['link']);

        $this->assertSame(['流量快满 已用 905.5 / 1000 GB（91%）'], $alerts['vps_traffic']['items']);
    }

    public function test_audit_log_masks_vps_ip(): void
    {
        $admin = User::create([
            'email' => 'vps-admin@example.com', 'password' => password_hash('x', PASSWORD_DEFAULT),
            'uuid' => 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee', 'token' => 'tok' . bin2hex(random_bytes(8)), 'is_admin' => 1,
        ]);
        $request = Request::create('/api/v2/admin/vps/save', 'POST', ['name' => 'A', 'ip' => '203.0.113.10', 'region' => '香港']);
        $request->setUserResolver(fn () => $admin);
        (new RequestLog())->handle($request, fn () => response('ok'));

        $log = AdminAuditLog::latest('id')->first();
        $this->assertSame('vps.save', $log->action);
        $this->assertStringNotContainsString('203.0.113.10', $log->request_data);
        $this->assertSame(AuditLogRedactor::MASK, json_decode($log->request_data, true)['ip']);
    }
}
