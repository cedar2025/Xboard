<?php

namespace App\Services;

use App\Models\Activity;
use App\Models\Order;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;

/**
 * 站方活动：按人群和时间筛出用户能看到的活动，统计关联优惠码带来的订单。
 */
class ActivityService
{
    /** 已结束的活动在活动中心里保留多久 */
    public const ENDED_KEEP_DAYS = 30;

    /** 计入「参与人数 / 用券订单」的订单状态（与优惠券效果一致） */
    public const EFFECT_STATUSES = [Order::STATUS_PROCESSING, Order::STATUS_COMPLETED, Order::STATUS_DISCOUNTED];

    public static function visibleTo(Activity $activity, User $user, int $now): bool
    {
        $hasPlan = !empty($user->plan_id);
        $active = $hasPlan && (empty($user->expired_at) || $user->expired_at > $now);
        $ok = match ($activity->audience) {
            'active' => $active,
            'expired' => $hasPlan && !$active,
            'none' => !$hasPlan,
            default => true,
        };
        if (!$ok) {
            return false;
        }
        $planIds = array_map('intval', (array) ($activity->plan_ids ?? []));
        return !$planIds || in_array((int) $user->plan_id, $planIds, true);
    }

    /**
     * 用户端活动列表：进行中 + 即将开始 + 近 30 天结束的，按状态、排序、开始时间排。
     *
     * @return array<int, array<string, mixed>>
     */
    public function forUser(User $user): array
    {
        $now = time();
        $list = Activity::with('coupon')
            ->where('show', true)
            ->where(fn ($q) => $q->whereNull('end_at')->orWhere('end_at', '>', $now - self::ENDED_KEEP_DAYS * 86400))
            ->orderBy('sort')
            ->orderByDesc('start_at')
            ->get()
            ->filter(fn (Activity $a) => self::visibleTo($a, $user, $now));

        $joined = $this->joinedCounts($list);
        $rank = ['ongoing' => 0, 'upcoming' => 1, 'ended' => 2];
        return $list->map(fn (Activity $a) => $this->present($a, $now, $joined[$a->id] ?? null))
            ->sortBy(fn ($a) => $rank[$a['status']])
            ->values()
            ->all();
    }

    /** @return array<string, mixed> */
    public function present(Activity $a, int $now, ?int $joined = null): array
    {
        $status = $a->statusAt($now);
        // 优惠码：券停用 / 已删除时不再展示；未开始的活动先不露码
        $coupon = $a->coupon;
        $code = ($coupon && $status !== 'upcoming') ? $coupon->code : null;
        return [
            'id' => $a->id,
            'title' => $a->title,
            'subtitle' => $a->subtitle,
            'type' => $a->type,
            'badge_value' => $a->badge_value,
            'badge_unit' => $a->badge_unit,
            'color' => $a->color,
            'img_url' => $a->img_url,
            'content' => $a->content,
            'start_at' => $a->start_at,
            'end_at' => $a->end_at,
            'status' => $status,
            'home' => $a->home,
            'popup' => $a->popup && $status === 'ongoing',
            'action_type' => $status === 'ongoing' ? $a->action_type : 'none',
            'action_text' => $a->action_text,
            'action_value' => $a->action_value,
            'action_period' => $a->action_period,
            'coupon_code' => $code,
            'joined' => $joined,
            'updated_at' => $a->getRawOriginal('updated_at'),
        ];
    }

    /**
     * 关联了优惠码的活动：活动期间用这张券付款的人数（缓存 5 分钟）
     *
     * @param Collection<int, Activity> $list
     * @return array<int, int>
     */
    public function joinedCounts(Collection $list): array
    {
        $out = [];
        foreach ($list as $a) {
            if (!$a->coupon_id) {
                continue;
            }
            $out[$a->id] = (int) Cache::remember("activity_joined:{$a->id}:{$a->coupon_id}", 300, fn () => $this->effectQuery($a)->distinct()->count('user_id'));
        }
        return $out;
    }

    /**
     * 后台统计：活动期间用关联优惠码付款的订单数、人数、实收（分）
     *
     * @return array{orders:int, users:int, paid:int}
     */
    public function couponEffect(Activity $a): array
    {
        if (!$a->coupon_id) {
            return ['orders' => 0, 'users' => 0, 'paid' => 0];
        }
        $row = $this->effectQuery($a)
            ->selectRaw('COUNT(*) as orders, COUNT(DISTINCT user_id) as users, COALESCE(SUM(total_amount), 0) as paid')
            ->toBase()
            ->first();
        return ['orders' => (int) ($row->orders ?? 0), 'users' => (int) ($row->users ?? 0), 'paid' => (int) ($row->paid ?? 0)];
    }

    /** @return \Illuminate\Database\Eloquent\Builder<Order> */
    private function effectQuery(Activity $a)
    {
        $q = Order::query()
            ->where('coupon_id', $a->coupon_id)
            ->whereIn('status', self::EFFECT_STATUSES)
            ->where('created_at', '>=', $a->start_at);
        if ($a->end_at) {
            $q->where('created_at', '<', $a->end_at);
        }
        return $q;
    }

    /**
     * 浏览 / 点击计数：同一用户同一活动每天只算一次，避免刷新页面刷数
     */
    public function track(Activity $a, int $userId, string $event): void
    {
        $key = "activity_track:{$event}:{$a->id}:{$userId}:" . date('Ymd');
        if (!Cache::add($key, 1, 86400)) {
            return;
        }
        Activity::where('id', $a->id)->increment($event === 'click' ? 'clicks' : 'views');
    }
}
