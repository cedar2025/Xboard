<?php

namespace App\Services;

use App\Exceptions\ApiException;
use App\Models\Coupon;
use App\Models\Order;
use App\Models\Plan;
use App\Models\User;
use Illuminate\Support\Facades\DB;

class CouponService
{
    public $coupon;
    public $planId;
    public $userId;
    public $period;

    public function __construct($code)
    {
        $this->coupon = Coupon::where('code', $code)
            ->lockForUpdate()
            ->first();
    }

    public function use(Order $order): bool
    {
        $this->setPlanId($order->plan_id);
        $this->setUserId($order->user_id);
        $this->setPeriod($order->period);
        $this->check();
        $this->applyDiscount($order);
        if ($this->coupon->limit_use !== NULL) {
            if ($this->coupon->limit_use <= 0)
                return false;
            $this->coupon->limit_use = $this->coupon->limit_use - 1;
            if (!$this->coupon->save()) {
                return false;
            }
        }
        return true;
    }

    /**
     * 只按券面计算并写入订单的 discount_amount，不扣减券的可用次数。
     * 下单（use）和下单前试算（OrderService::preview）共用。
     */
    public function applyDiscount(Order $order): void
    {
        switch ($this->coupon->type) {
            case 1:
                $order->discount_amount = $this->coupon->value;
                break;
            case 2:
                $order->discount_amount = $order->total_amount * ($this->coupon->value / 100);
                break;
        }
        if ($order->discount_amount > $order->total_amount) {
            $order->discount_amount = $order->total_amount;
        }
    }

    public function getId()
    {
        return $this->coupon->id;
    }

    public function getCoupon()
    {
        return $this->coupon;
    }

    public function setPlanId($planId)
    {
        $this->planId = $planId;
    }

    public function setUserId($userId)
    {
        $this->userId = $userId;
    }

    public function setPeriod($period)
    {
        if ($period) {
            $this->period = PlanService::getPeriodKey($period);
        }
    }

    public function checkLimitUseWithUser(): bool
    {
        $usedCount = Order::where('coupon_id', $this->coupon->id)
            ->where('user_id', $this->userId)
            ->whereNotIn('status', [0, 2])
            ->count();
        if ($usedCount >= $this->coupon->limit_use_with_user)
            return false;
        return true;
    }

    public function check()
    {
        if (!$this->coupon || !$this->coupon->show) {
            throw new ApiException(__('Invalid coupon'));
        }
        // 用户自生成的邀请优惠码不能自己用
        if (!empty($this->coupon->user_id) && $this->userId && (int) $this->coupon->user_id === (int) $this->userId) {
            throw new ApiException('不能使用自己生成的优惠码');
        }
        if ($this->coupon->limit_use <= 0 && $this->coupon->limit_use !== NULL) {
            throw new ApiException(__('This coupon is no longer available'));
        }
        if (time() < $this->coupon->started_at) {
            throw new ApiException(__('This coupon has not yet started'));
        }
        if (time() > $this->coupon->ended_at) {
            throw new ApiException(__('This coupon has expired'));
        }
        if ($this->coupon->limit_plan_ids && $this->planId) {
            if (!in_array($this->planId, $this->coupon->limit_plan_ids)) {
                throw new ApiException(__('The coupon code cannot be used for this subscription'));
            }
        }
        if ($this->coupon->limit_period && $this->period) {
            if (!in_array($this->period, $this->coupon->limit_period)) {
                throw new ApiException(__('The coupon code cannot be used for this period'));
            }
        }
        if ($this->coupon->limit_use_with_user !== NULL && $this->userId) {
            if (!$this->checkLimitUseWithUser()) {
                throw new ApiException(__('The coupon can only be used :limit_use_with_user per person', [
                    'limit_use_with_user' => $this->coupon->limit_use_with_user
                ]));
            }
        }
    }

    /**
     * 券本身可用、只是不适用于当前套餐/周期时，列出它能用的「在售套餐 + 周期」组合，
     * 供前台提示用户换过去。券本身就不可用（不存在、过期、用完、超出每人次数）时返回 null。
     *
     * @return array<int, array{plan_id:int, plan_name:string, period:string, price:int, payable:int}>|null
     */
    public function usableAlternatives(int $limit = 6): ?array
    {
        if (!$this->coupon) {
            return null;
        }
        $probe = clone $this;
        $probe->planId = null;
        $probe->period = null;
        try {
            $probe->check();
        } catch (ApiException) {
            return null;
        }

        $limitPlanIds = $this->coupon->limit_plan_ids
            ? array_map('intval', (array) $this->coupon->limit_plan_ids)
            : null;
        $limitPeriods = $this->coupon->limit_period ?: null;

        $items = [];
        $trialUser = $this->userId ? User::find($this->userId) : null;
        $plans = Plan::where('show', true)->where('sell', true)->orderBy('sort')->get();
        foreach ($plans as $plan) {
            if (!(new PlanService($plan))->hasCapacity($plan)) {
                continue;
            }
            if ($trialUser !== null && PlanService::trialBlockReason($trialUser, (int) $plan->id) !== null) {
                continue;
            }
            if ($limitPlanIds !== null && !in_array((int) $plan->id, $limitPlanIds, true)) {
                continue;
            }
            foreach (array_keys(Plan::getAvailablePeriods()) as $period) {
                if ($period === Plan::PERIOD_RESET_TRAFFIC) {
                    continue;
                }
                $price = $plan->getPriceByPeriod($period);
                if ($price === null || $price <= 0) {
                    continue;
                }
                if ($limitPeriods !== null && !in_array($period, $limitPeriods, true)) {
                    continue;
                }
                if ((int) $plan->id === (int) $this->planId && $period === $this->period) {
                    continue;
                }
                $cents = (int) round($price * 100);
                $items[] = [
                    'plan_id' => (int) $plan->id,
                    'plan_name' => (string) $plan->name,
                    'period' => PlanService::convertToLegacyPeriod($period),
                    'price' => $cents,
                    'payable' => $cents - $this->discountFor($cents),
                ];
                if (count($items) >= $limit) {
                    return $items;
                }
            }
        }
        return $items;
    }

    private function discountFor(int $amount): int
    {
        $discount = match ((int) $this->coupon->type) {
            1 => (int) $this->coupon->value,
            2 => (int) round($amount * ($this->coupon->value / 100)),
            default => 0,
        };
        return min($discount, $amount);
    }
}
