<?php

namespace App\Http\Controllers\V2\Admin;

use App\Http\Controllers\Controller;
use App\Models\CheckinLog;
use App\Services\CheckinService;
use Illuminate\Http\Request;

/**
 * 每日签到：规则设置、签到记录和统计。
 */
class CheckinController extends Controller
{
    public function __construct(private CheckinService $service)
    {
    }

    public function config()
    {
        return $this->success(CheckinService::settings());
    }

    public function saveConfig(Request $request)
    {
        $data = $request->validate([
            'enable' => 'required|boolean',
            'rewards' => 'required|array|min:1|max:' . CheckinService::MAX_TIERS,
            'rewards.*' => 'required|integer|min:0|max:102400',
            'plan_ids' => 'present|array',
            'plan_ids.*' => 'integer|min:1',
        ], [
            'rewards.min' => '至少设置 1 档奖励',
            'rewards.max' => '最多 ' . CheckinService::MAX_TIERS . ' 档奖励',
            'rewards.*.max' => '单档奖励不能超过 100 GB',
        ]);
        $planIds = array_values(array_unique(array_map('intval', $data['plan_ids'])));
        sort($planIds);
        admin_setting([
            CheckinService::SETTING_ENABLE => $data['enable'] ? 1 : 0,
            CheckinService::SETTING_REWARDS => implode(',', array_map('intval', $data['rewards'])),
            CheckinService::SETTING_PLAN_IDS => $planIds ? implode(',', $planIds) : '0',
        ]);
        return $this->success(CheckinService::settings());
    }

    public function logs(Request $request)
    {
        $data = $request->validate([
            'page' => 'nullable|integer|min:1',
            'page_size' => 'nullable|integer|min:10|max:100',
            'keyword' => 'nullable|string|max:128',
            'date' => 'nullable|date_format:Y-m-d',
        ]);
        $query = CheckinLog::with('user:id,email')->orderByDesc('id');
        if (!empty($data['date'])) {
            $query->where('date', $data['date']);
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
            'data' => $rows->map(fn (CheckinLog $l) => [
                'id' => $l->id,
                'user_id' => $l->user_id,
                'email' => $l->user?->email,
                'date' => $l->date,
                'streak' => $l->streak,
                'reward_bytes' => $l->reward_bytes,
                'granted_bytes' => $l->granted_bytes,
                'created_at' => (int) $l->getRawOriginal('created_at'),
            ]),
            'total' => $total,
        ]);
    }

    public function stats()
    {
        return $this->success($this->service->stats());
    }
}
