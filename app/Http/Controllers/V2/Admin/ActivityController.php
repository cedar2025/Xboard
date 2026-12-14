<?php

namespace App\Http\Controllers\V2\Admin;

use App\Http\Controllers\Controller;
use App\Models\Activity;
use App\Models\Coupon;
use App\Services\ActivityService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/**
 * 活动管理：增删改查、显示开关、排序。活动只负责展示和引导，优惠由关联的优惠券等生效。
 */
class ActivityController extends Controller
{
    public function __construct(private ActivityService $service)
    {
    }

    public function fetch()
    {
        $now = time();
        $rows = Activity::with('coupon:id,name,code,started_at,ended_at,show')
            ->orderBy('sort')
            ->orderByDesc('start_at')
            ->get()
            ->map(function (Activity $a) use ($now) {
                $row = $a->toArray();
                $row['status'] = $a->statusAt($now);
                $row['created_at'] = (int) $a->getRawOriginal('created_at');
                $row['updated_at'] = (int) $a->getRawOriginal('updated_at');
                $row['effect'] = $this->service->couponEffect($a);
                return $row;
            });
        return $this->success($rows);
    }

    /** 关联优惠码下拉：只列管理员建的券（不含用户的专属邀请码） */
    public function coupons()
    {
        $rows = Coupon::whereNull('user_id')
            ->orderByDesc('id')
            ->limit(300)
            ->get(['id', 'name', 'code', 'type', 'value', 'show', 'started_at', 'ended_at', 'limit_plan_ids', 'limit_period']);
        return $this->success($rows);
    }

    public function save(Request $request)
    {
        $data = $request->validate([
            'id' => 'nullable|integer',
            'title' => 'required|string|max:64',
            'subtitle' => 'nullable|string|max:128',
            'type' => ['required', Rule::in(Activity::TYPES)],
            'badge_value' => 'nullable|string|max:8',
            'badge_unit' => 'nullable|string|max:8',
            'color' => ['required', Rule::in(Activity::COLORS)],
            'img_url' => 'nullable|url|max:255',
            'content' => 'nullable|string|max:20000',
            'start_at' => 'required|integer|min:0',
            'end_at' => 'nullable|integer|gt:start_at',
            'show' => 'boolean',
            'home' => 'boolean',
            'popup' => 'boolean',
            'audience' => ['required', Rule::in(Activity::AUDIENCES)],
            'plan_ids' => 'nullable|array',
            'plan_ids.*' => 'integer',
            'action_type' => ['required', Rule::in(Activity::ACTIONS)],
            'action_text' => 'nullable|string|max:16',
            'action_value' => 'nullable|string|max:255',
            'action_period' => ['nullable', Rule::in(Activity::PERIODS)],
            'coupon_id' => 'nullable|integer|exists:v2_coupon,id',
        ], [
            'title.required' => '请填写活动标题',
            'end_at.gt' => '结束时间要晚于开始时间',
            'img_url.url' => '配图地址格式不正确',
            'coupon_id.exists' => '关联的优惠券不存在',
        ]);
        if ($data['action_type'] === 'url' && !filter_var($data['action_value'] ?? '', FILTER_VALIDATE_URL)) {
            return $this->fail([422, '按钮选「打开链接」时要填写正确的链接地址']);
        }
        if ($data['action_type'] === 'plan' && !empty($data['action_value']) && !ctype_digit((string) $data['action_value'])) {
            return $this->fail([422, '指定套餐格式不正确']);
        }
        if (!in_array($data['action_type'], ['plan', 'url'], true)) {
            $data['action_value'] = null;
        }
        if ($data['action_type'] !== 'plan') {
            $data['action_period'] = null;
        }
        $data['plan_ids'] = !empty($data['plan_ids']) ? array_values(array_unique(array_map('intval', $data['plan_ids']))) : null;
        $id = $data['id'] ?? null;
        unset($data['id']);

        if ($id) {
            $activity = Activity::find($id);
            if (!$activity) {
                return $this->fail([404, '活动不存在']);
            }
            $activity->update($data);
        } else {
            // 新活动排在最前
            $data['sort'] = (int) Activity::min('sort') - 1;
            $activity = Activity::create($data);
        }
        return $this->success(['id' => $activity->id]);
    }

    public function show(Request $request)
    {
        $data = $request->validate(['id' => 'required|integer', 'show' => 'required|boolean']);
        $updated = Activity::where('id', $data['id'])->update(['show' => $data['show'], 'updated_at' => time()]);
        if (!$updated) {
            return $this->fail([404, '活动不存在']);
        }
        return $this->success(true);
    }

    public function drop(Request $request)
    {
        $data = $request->validate(['id' => 'required|integer']);
        if (!Activity::where('id', $data['id'])->delete()) {
            return $this->fail([404, '活动不存在']);
        }
        return $this->success(true);
    }

    public function sort(Request $request)
    {
        $data = $request->validate(['ids' => 'required|array', 'ids.*' => 'integer']);
        DB::transaction(function () use ($data) {
            foreach (array_values($data['ids']) as $i => $id) {
                Activity::where('id', $id)->update(['sort' => $i]);
            }
        });
        return $this->success(true);
    }
}
