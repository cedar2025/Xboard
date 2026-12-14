<?php

namespace App\Services;

use App\Models\Order;
use App\Models\Plan;
use App\Models\User;
use App\Exceptions\ApiException;
use Illuminate\Database\Eloquent\Collection;

class PlanService
{
    public Plan $plan;

    public function __construct(Plan $plan)
    {
        $this->plan = $plan;
    }

    /**
     * 获取所有可销售的订阅计划列表
     * 条件：show 和 sell 为 true，且容量充足
     *
     * @return Collection
     */
    public function getAvailablePlans(?User $user = null): Collection
    {
        $hideTrial = $user !== null && self::trialBlockReason($user, self::trialPlanId()) !== null;

        return Plan::where('show', true)
            ->where('sell', true)
            ->orderBy('sort')
            ->get()
            ->filter(function ($plan) use ($hideTrial) {
                if ($hideTrial && self::isTrialPlan((int) $plan->id)) {
                    return false;
                }
                return $this->hasCapacity($plan);
            });
    }

    /** 体验套餐（一元体验包）的套餐 ID，即后台「邀请奖励管理」里设置的 trial_plan_id，0 表示没有 */
    public static function trialPlanId(): int
    {
        return InviteRewardService::trialPlanId();
    }

    public static function isTrialPlan(int $planId): bool
    {
        $trialId = self::trialPlanId();
        return $trialId > 0 && $planId === $trialId;
    }

    /**
     * 体验套餐购买资格：只有从没买过任何套餐的新用户能买，且每人只能买一次。
     *
     * 「买过」按最稳妥的口径算：
     * - 有任意一笔开通中/已完成/已折抵的订单（不论哪个套餐、是否 0 元、是否后台指派）都算；
     *   待支付的订单本来就会挡住再下单，已取消的不算。
     * - 当前账号上挂着套餐（礼品卡兑换、后台直接改用户套餐得到的）也算老用户；
     *   唯一例外是注册即送的试用套餐（try_out_plan_id），那不是购买。
     *
     * @return string|null 不能买时返回给用户看的原因；能买或不是体验套餐时返回 null
     */
    public static function trialBlockReason(User $user, int $planId): ?string
    {
        if (!self::isTrialPlan($planId)) {
            return null;
        }

        if ($user->id) {
            $paidPlanIds = Order::where('user_id', $user->id)
                ->whereIn('status', [Order::STATUS_PROCESSING, Order::STATUS_COMPLETED, Order::STATUS_DISCOUNTED])
                ->pluck('plan_id')
                ->map(fn ($id) => (int) $id);
            if ($paidPlanIds->contains($planId)) {
                return __('The trial plan can only be purchased once per account. Please choose another plan');
            }
            if ($paidPlanIds->isNotEmpty()) {
                return __('The trial plan is only for new users who have never purchased a plan. Please choose another plan');
            }
        }

        if ($user->plan_id) {
            $tryOutPlanId = (int) admin_setting('try_out_plan_id', 0);
            if ($tryOutPlanId <= 0 || (int) $user->plan_id !== $tryOutPlanId) {
                return __('The trial plan is only for new users who have never purchased a plan. Please choose another plan');
            }
        }

        return null;
    }

    /**
     * @throws ApiException 不满足体验套餐购买资格时
     */
    public static function assertTrialPurchasable(User $user, int $planId): void
    {
        $reason = self::trialBlockReason($user, $planId);
        if ($reason !== null) {
            throw new ApiException($reason);
        }
    }

    /**
     * 获取指定订阅计划的可用状态
     * 条件：renew 和 sell 为 true
     *
     * @param int $planId
     * @return Plan|null
     */
    public function getAvailablePlan(int $planId): ?Plan
    {
        return Plan::where('id', $planId)
            ->where('sell', true)
            ->where('renew', true)
            ->first();
    }

    /**
     * 检查指定计划是否可用于指定用户
     * 
     * @param Plan $plan
     * @param User $user
     * @return bool
     */
    public function isPlanAvailableForUser(Plan $plan, User $user): bool
    {
        if (self::trialBlockReason($user, (int) $plan->id) !== null) {
            return false;
        }

        // 如果是续费
        if ($user->plan_id === $plan->id) {
            return $plan->renew;
        }

        // 如果是新购
        return $plan->show && $plan->sell && $this->hasCapacity($plan);
    }

    public function validatePurchase(User $user, string $period): void
    {
        if (!$this->plan) {
            throw new ApiException(__('Subscription plan does not exist'));
        }

        // 转换周期格式为新版格式
        $periodKey = self::getPeriodKey($period);
        $price = $this->plan->prices[$periodKey] ?? null;

        if ($price === null) {
            throw new ApiException(__('This payment period cannot be purchased, please choose another period'));
        }

        if ($periodKey === Plan::PERIOD_RESET_TRAFFIC) {
            $this->validateResetTrafficPurchase($user);
            return;
        }

        self::assertTrialPurchasable($user, (int) $this->plan->id);

        if ($user->plan_id !== $this->plan->id && !$this->hasCapacity($this->plan)) {
            throw new ApiException(__('Current product is sold out'));
        }

        $this->validatePlanAvailability($user);
    }

    /**
     * 智能转换周期格式为新版格式
     * 如果是新版格式直接返回，如果是旧版格式则转换为新版格式
     *
     * @param string $period
     * @return string
     */
    public static function getPeriodKey(string $period): string
    {
        // 如果是新版格式直接返回
        if (in_array($period, self::getNewPeriods())) {
            return $period;
        }

        // 如果是旧版格式则转换为新版格式
        return Plan::LEGACY_PERIOD_MAPPING[$period] ?? $period;
    }
    /**
     * 只能转换周期格式为旧版本
     */
    public static function convertToLegacyPeriod(string $period): string
    {
        $flippedMapping = array_flip(Plan::LEGACY_PERIOD_MAPPING);
        return $flippedMapping[$period] ?? $period;
    }

    /**
     * 获取所有支持的新版周期格式
     *
     * @return array
     */
    public static function getNewPeriods(): array
    {
        return array_values(Plan::LEGACY_PERIOD_MAPPING);
    }

    /**
     * 获取旧版周期格式
     *
     * @param string $period
     * @return string
     */
    public static function getLegacyPeriod(string $period): string
    {
        $flipped = array_flip(Plan::LEGACY_PERIOD_MAPPING);
        return $flipped[$period] ?? $period;
    }

    protected function validateResetTrafficPurchase(User $user): void
    {
        if (!app(UserService::class)->isAvailable($user) || $this->plan->id !== $user->plan_id) {
            throw new ApiException(__('Subscription has expired or no active subscription, unable to purchase Data Reset Package'));
        }
    }

    protected function validatePlanAvailability(User $user): void
    {
        if ((!$this->plan->show && !$this->plan->renew) || (!$this->plan->show && $user->plan_id !== $this->plan->id)) {
            throw new ApiException(__('This subscription has been sold out, please choose another subscription'));
        }

        if (!$this->plan->renew && $user->plan_id == $this->plan->id) {
            throw new ApiException(__('This subscription cannot be renewed, please change to another subscription'));
        }

        if (!$this->plan->show && $this->plan->renew && !app(UserService::class)->isAvailable($user)) {
            throw new ApiException(__('This subscription has expired, please change to another subscription'));
        }
    }

    public function hasCapacity(Plan $plan): bool
    {
        if ($plan->capacity_limit === null) {
            return true;
        }

        $activeUserCount = User::where('plan_id', $plan->id)
            ->where(function ($query) {
                $query->where('expired_at', '>=', time())
                    ->orWhereNull('expired_at');
            })
            ->count();

        return ($plan->capacity_limit - $activeUserCount) > 0;
    }

    public function getAvailablePeriods(Plan $plan): array
    {
        return array_filter(
            $plan->getActivePeriods(),
            fn($period) => isset($plan->prices[$period]) && $plan->prices[$period] > 0
        );
    }

    public function canResetTraffic(Plan $plan): bool
    {
        return $plan->reset_traffic_method !== Plan::RESET_TRAFFIC_NEVER
            && $plan->getResetTrafficPrice() > 0;
    }
}
