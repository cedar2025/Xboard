<?php

namespace App\Http\Controllers\V2\Admin;

use App\Http\Controllers\Controller;
use App\Models\LotteryPrize;
use App\Models\LotteryRecord;
use App\Services\LotteryService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * 幸运抽奖：活动设置、奖品（整组保存）、中奖记录和统计。
 */
class LotteryController extends Controller
{
    public function __construct(private LotteryService $service)
    {
    }

    public function config()
    {
        return $this->success([
            'settings' => LotteryService::settings(),
            'prizes' => LotteryService::prizes(),
        ]);
    }

    public function save(Request $request)
    {
        $data = $request->validate([
            'settings.enable' => 'required|boolean',
            'settings.title' => 'required|string|max:32',
            'settings.start_at' => 'nullable|integer|min:0',
            'settings.end_at' => 'nullable|integer|min:0',
            'settings.free_per_day' => 'required|integer|min:0|max:100',
            'settings.daily_max' => 'required|integer|min:1|max:1000',
            'settings.chance_checkin' => 'required|integer|min:0|max:100',
            'settings.chance_order' => 'required|integer|min:0|max:100',
            'settings.chance_invite' => 'required|integer|min:0|max:100',
            'settings.chance_register' => 'sometimes|integer|min:0|max:100',
            'settings.rate_newbie' => 'sometimes|numeric|min:0|max:10',
            'settings.rate_trial_coupon' => 'sometimes|numeric|min:0|max:10',
            'settings.rate_trial_balance' => 'sometimes|numeric|min:0|max:10',
            'settings.test_user_ids' => ['sometimes', 'nullable', 'string', 'max:500', 'regex:/^[\d\s,，]*$/u'],
            'prizes' => 'present|array|max:' . LotteryService::MAX_PRIZES,
            'prizes.*.id' => 'nullable|integer',
            'prizes.*.name' => 'required|string|max:32',
            'prizes.*.type' => ['required', Rule::in(LotteryPrize::TYPES)],
            'prizes.*.value' => 'required|integer|min:1|max:100000000',
            'prizes.*.rate' => 'required|integer|min:0|max:' . LotteryService::RATE_BASE,
            'prizes.*.stock' => 'nullable|integer|min:0|max:100000000',
            'prizes.*.coupon_type' => 'nullable|in:1,2',
            'prizes.*.coupon_days' => 'nullable|integer|min:1|max:3650',
            'prizes.*.coupon_plan_ids' => 'nullable|array',
            'prizes.*.coupon_plan_ids.*' => 'integer|min:1',
            'prizes.*.coupon_period' => 'nullable|array',
            'prizes.*.coupon_period.*' => 'string|max:32',
        ], [
            'settings.test_user_ids.regex' => '测试账号只能填用户 ID，用逗号隔开',
            'prizes.max' => '九宫格最多 ' . LotteryService::MAX_PRIZES . ' 个奖品',
        ]);
        $s = $data['settings'];
        // validate() 按规则顺序重建数组，键的顺序可能被打乱，按下标排回提交时的顺序
        $prizes = $data['prizes'];
        ksort($prizes);
        $prizes = array_values($prizes);
        $sum = array_sum(array_column($prizes, 'rate'));
        if ($sum > LotteryService::RATE_BASE) {
            throw ValidationException::withMessages(['prizes' => '奖品概率加起来不能超过 100%']);
        }
        if (count($prizes) === LotteryService::MAX_PRIZES && $sum < LotteryService::RATE_BASE) {
            throw ValidationException::withMessages(['prizes' => '8 格都放了奖品时概率要加满 100%，或者少放一个奖品留给「谢谢参与」']);
        }
        if (!empty($s['start_at']) && !empty($s['end_at']) && $s['end_at'] <= $s['start_at']) {
            throw ValidationException::withMessages(['settings.end_at' => '结束时间要晚于开始时间']);
        }
        foreach ($prizes as $i => $p) {
            if ($p['type'] === 'coupon' && (int) ($p['coupon_type'] ?? 2) === 2 && $p['value'] > 100) {
                throw ValidationException::withMessages(["prizes.{$i}.value" => '打折券减的百分比不能超过 100']);
            }
        }

        DB::transaction(function () use ($s, $prizes) {
            admin_setting([
                'lottery_enable' => $s['enable'] ? 1 : 0,
                'lottery_title' => $s['title'],
                'lottery_start_at' => (int) ($s['start_at'] ?? 0),
                'lottery_end_at' => (int) ($s['end_at'] ?? 0),
                'lottery_free_per_day' => (int) $s['free_per_day'],
                'lottery_daily_max' => (int) $s['daily_max'],
                'lottery_chance_checkin' => (int) $s['chance_checkin'],
                'lottery_chance_order' => (int) $s['chance_order'],
                'lottery_chance_invite' => (int) $s['chance_invite'],
                'lottery_chance_register' => (int) ($s['chance_register'] ?? 0),
            ]);
            // 倍率和测试账号是后加的，旧版后台不提交这几个字段时保持原值
            $extra = [];
            foreach (['rate_newbie', 'rate_trial_coupon', 'rate_trial_balance'] as $k) {
                if (array_key_exists($k, $s)) {
                    $extra["lottery_{$k}"] = round((float) $s[$k], 2);
                }
            }
            if (array_key_exists('test_user_ids', $s)) {
                $ids = array_unique(array_filter(array_map('intval', preg_split('/[\s,，]+/u', (string) $s['test_user_ids']) ?: [])));
                $extra['lottery_test_user_ids'] = implode(',', $ids);
            }
            if ($extra) {
                admin_setting($extra);
            }
            $keep = [];
            foreach ($prizes as $i => $p) {
                $isCoupon = $p['type'] === 'coupon';
                $attrs = [
                    'name' => $p['name'],
                    'type' => $p['type'],
                    'value' => (int) $p['value'],
                    'rate' => (int) $p['rate'],
                    'stock' => isset($p['stock']) ? (int) $p['stock'] : null,
                    'coupon_type' => $isCoupon ? (int) ($p['coupon_type'] ?? 2) : null,
                    'coupon_days' => $isCoupon ? (int) ($p['coupon_days'] ?? 30) : null,
                    'coupon_plan_ids' => $isCoupon && !empty($p['coupon_plan_ids']) ? array_values(array_unique(array_map('intval', $p['coupon_plan_ids']))) : null,
                    'coupon_period' => $isCoupon && !empty($p['coupon_period']) ? array_values(array_unique($p['coupon_period'])) : null,
                    'sort' => $i,
                ];
                $prize = !empty($p['id']) ? LotteryPrize::find($p['id']) : null;
                if ($prize) {
                    $prize->update($attrs);
                } else {
                    $prize = LotteryPrize::create($attrs);
                }
                $keep[] = $prize->id;
            }
            LotteryPrize::whereNotIn('id', $keep ?: [0])->delete();
        });

        return $this->config();
    }

    public function records(Request $request)
    {
        $data = $request->validate([
            'page' => 'nullable|integer|min:1',
            'page_size' => 'nullable|integer|min:10|max:100',
            'keyword' => 'nullable|string|max:128',
            'only_win' => 'nullable|boolean',
        ]);
        $query = LotteryRecord::with('user:id,email')->orderByDesc('id');
        if (!empty($data['only_win'])) {
            $query->whereNotNull('prize_id');
        }
        if (!empty($data['keyword'])) {
            $kw = $data['keyword'];
            $query->whereHas('user', fn ($q) => ctype_digit($kw)
                ? $q->where('id', (int) $kw)->orWhere('email', 'like', "%{$kw}%")
                : $q->where('email', 'like', "%{$kw}%"));
        }
        $total = (clone $query)->count();
        $rows = $query->forPage((int) ($data['page'] ?? 1), (int) ($data['page_size'] ?? 20))->get();
        return response()->json([
            'data' => $rows->map(fn (LotteryRecord $r) => LotteryService::recordPublic($r) + [
                'user_id' => $r->user_id,
                'email' => $r->user?->email,
                'free' => $r->free,
                'rate_group' => $r->rate_group,
                'is_test' => $r->is_test,
            ]),
            'total' => $total,
        ]);
    }

    public function stats()
    {
        return $this->success($this->service->stats());
    }
}
