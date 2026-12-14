<?php

namespace App\Services;

use App\Exceptions\ApiException;
use App\Jobs\OrderHandleJob;
use App\Jobs\SendEmailJob;
use App\Models\Order;
use App\Models\Plan;
use App\Models\TrafficResetLog;
use App\Models\User;
use App\Services\Plugin\HookManager;
use App\Utils\Helper;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Carbon\Carbon;
use App\Services\PlanService;

class OrderService
{
    const STR_TO_TIME = [
        Plan::PERIOD_MONTHLY => 1,
        Plan::PERIOD_QUARTERLY => 3,
        Plan::PERIOD_HALF_YEARLY => 6,
        Plan::PERIOD_YEARLY => 12,
        Plan::PERIOD_TWO_YEARLY => 24,
        Plan::PERIOD_THREE_YEARLY => 36
    ];
    public $order;
    public $user;

    public function __construct(Order $order)
    {
        $this->order = $order;
    }

    private function lockCurrentOrder(): ?Order
    {
        return Order::whereKey($this->order->id)
            ->lockForUpdate()
            ->first();
    }

    private function lockCurrentOrderWhenStatus(int $status): ?Order
    {
        return Order::whereKey($this->order->id)
            ->where('status', $status)
            ->lockForUpdate()
            ->first();
    }

    /**
     * Create an order from a request.
     *
     * @param User $user
     * @param Plan $plan
     * @param string $period
     * @param string|null $couponCode
     * @return Order
     * @throws ApiException
     */
    public static function createFromRequest(
        User $user,
        Plan $plan,
        string $period,
        ?string $couponCode = null,
    ): Order {
        $userService = app(UserService::class);
        $planService = new PlanService($plan);

        $planService->validatePurchase($user, $period);
        HookManager::call('order.create.before', [$user, $plan, $period, $couponCode]);

        return DB::transaction(function () use ($user, $plan, $period, $couponCode, $userService) {
            $user = User::lockForUpdate()->find($user->id);
            if (!$user) {
                throw new ApiException(__('The user does not exist'));
            }

            if ($userService->isNotCompleteOrderByUserId($user->id)) {
                throw new ApiException(__('You have an unpaid or pending order, please try again later or cancel it'));
            }

            $newPeriod = PlanService::getPeriodKey($period);

            // 锁住用户后再核一次体验套餐资格，防并发下单绕过
            if ($newPeriod !== Plan::PERIOD_RESET_TRAFFIC) {
                PlanService::assertTrialPurchasable($user, (int) $plan->id);
            }

            $order = new Order([
                'user_id' => $user->id,
                'plan_id' => $plan->id,
                'period' => $newPeriod,
                'trade_no' => Helper::generateOrderNo(),
                'total_amount' => (int) (optional($plan->prices)[$newPeriod] * 100),
            ]);

            $orderService = new self($order);

            if ($couponCode) {
                $orderService->applyCoupon($couponCode, $user);
            }

            $orderService->setVipDiscount($user);
            $orderService->setOrderType($user);

            if ($user->balance && $order->total_amount > 0) {
                $orderService->handleUserBalance($user, $userService);
            }

            $orderService->setInvite(user: $user);

            if (!$order->save()) {
                throw new ApiException(__('Failed to create order'));
            }

            HookManager::call('order.create.after', $order);
            // 兼容旧钩子
            HookManager::call('order.after_create', $order);

            return $order;
        });
    }

    /**
     * 下单前试算：按与 createFromRequest 相同的顺序（优惠券 → 用户折扣 → 订单类型/旧套餐折抵 → 余额）
     * 算出各项金额，不建订单、不扣券次数、不动余额、不绑邀请关系。
     * 不允许的购买（降级、关闭换套餐、售罄等）照常抛 ApiException，前台据此提前提示。
     *
     * @return array{type:int,original_amount:int,coupon_amount:int,vip_amount:int,surplus_amount:int,balance_amount:int,payable_amount:int}
     * @throws ApiException
     */
    public static function preview(User $user, Plan $plan, string $period, ?string $couponCode = null): array
    {
        (new PlanService($plan))->validatePurchase($user, $period);

        $newPeriod = PlanService::getPeriodKey($period);
        $original = (int) (optional($plan->prices)[$newPeriod] * 100);
        $order = new Order([
            'user_id' => $user->id,
            'plan_id' => $plan->id,
            'period' => $newPeriod,
            'total_amount' => $original,
        ]);
        $orderService = new self($order);

        $couponAmount = 0;
        if ($couponCode) {
            $couponService = new CouponService($couponCode);
            $couponService->setPlanId($plan->id);
            $couponService->setUserId($user->id);
            $couponService->setPeriod($newPeriod);
            $couponService->check();
            $couponService->applyDiscount($order);
            $couponAmount = (int) $order->discount_amount;
        }

        $orderService->setVipDiscount($user);
        $vipAmount = (int) $order->discount_amount - $couponAmount;
        $orderService->setOrderType($user);

        $total = (int) $order->total_amount;
        $balance = ($user->balance && $total > 0) ? (int) min((int) $user->balance, $total) : 0;

        return [
            'type' => (int) $order->type,
            'original_amount' => $original,
            'coupon_amount' => $couponAmount,
            'vip_amount' => max(0, $vipAmount),
            'surplus_amount' => (int) $order->surplus_amount,
            'balance_amount' => $balance,
            'payable_amount' => $total - $balance,
        ];
    }

    public function open(): void
    {
        $openedOrder = DB::transaction(function () {
            $order = $this->lockCurrentOrderWhenStatus(Order::STATUS_PROCESSING);
            if (!$order) {
                return null;
            }

            $plan = Plan::find($order->plan_id);
            if (!$plan) {
                throw new \RuntimeException('订阅不存在');
            }

            HookManager::call('order.open.before', $order);

            $this->user = User::lockForUpdate()->find($order->user_id);

            if ($order->surplus_credit) {
                $this->user->balance += $order->surplus_credit;
            }

            if ($order->surplus_order_ids) {
                Order::whereIn('id', $order->surplus_order_ids)
                    ->update(['status' => Order::STATUS_DISCOUNTED]);
            }

            match ((string) $order->period) {
                Plan::PERIOD_ONETIME => $this->buyByOneTime($plan),
                Plan::PERIOD_RESET_TRAFFIC => app(TrafficResetService::class)->performReset($this->user, TrafficResetLog::SOURCE_ORDER),
                default => $this->buyByPeriod($order, $plan),
            };

            $this->setSpeedLimit($plan->speed_limit);
            $this->setDeviceLimit($plan->device_limit);

            if (!$this->user->save()) {
                throw new \RuntimeException('用户信息保存失败');
            }

            $order->status = Order::STATUS_COMPLETED;
            if (!$order->save()) {
                throw new \RuntimeException('订单信息保存失败');
            }

            return $order;
        });

        if (!$openedOrder) {
            return;
        }

        $order = $openedOrder;
        $this->order = $order;

        $eventId = match ((int) $order->type) {
            Order::TYPE_NEW_PURCHASE => admin_setting('new_order_event_id', 0),
            Order::TYPE_RENEWAL => admin_setting('renew_order_event_id', 0),
            Order::TYPE_UPGRADE => admin_setting('change_order_event_id', 0),
            default => 0,
        };

        if ($eventId) {
            $this->openEvent($eventId);
        }

        HookManager::call('order.open.after', $order);

        $this->sendFirstOrderWelcomeEmail($order);
        $this->grantInviteReward($order);
        LotteryService::grantForOrder($order);
    }

    /**
     * 邀请奖励：被邀请人首单完成时给邀请人发重置卡/加油包。
     * fail-safe：发放失败只记日志，绝不抛异常、绝不阻断订单完成。
     */
    private function grantInviteReward(Order $order): void
    {
        try {
            app(InviteRewardService::class)->grantForOrder($order);
        } catch (\Throwable $e) {
            Log::error('邀请奖励发放失败', [
                'order_id' => $order->id,
                'user_id' => $order->user_id,
                'error' => $e->getMessage(),
            ]);
        }
    }

    /**
     * 首次订阅成功欢迎邮件：用户第一个已完成订单开通后，发送一次，
     * 附完整使用教程与各平台客户端下载地址。
     */
    private function sendFirstOrderWelcomeEmail(Order $order): void
    {
        try {
            $user = User::find($order->user_id);
            if (!$user || !$user->email) {
                return;
            }
            $completedCount = Order::where('user_id', $order->user_id)
                ->where('status', Order::STATUS_COMPLETED)
                ->count();
            if ($completedCount !== 1) {
                return;
            }
            $plan = Plan::find($order->plan_id);
            $transfer = $plan && $plan->transfer_enable ? ($plan->transfer_enable . 'G') : '';
            SendEmailJob::dispatch([
                'email' => $user->email,
                'subject' => admin_setting('app_name', 'XBoard') . ' - 订阅成功，欢迎使用',
                'template_name' => 'welcomeFirstOrder',
                'template_value' => [
                    'name' => admin_setting('app_name', 'XBoard'),
                    'url' => admin_setting('app_url'),
                    'plan_name' => $plan ? $plan->name : '',
                    'transfer' => $transfer,
                ],
            ]);
        } catch (\Exception $e) {
            Log::error($e);
        }
    }


    public function setOrderType(User $user)
    {
        $order = $this->order;
        if ($order->period === Plan::PERIOD_RESET_TRAFFIC) {
            $order->type = Order::TYPE_RESET_TRAFFIC;
        } else if ($user->plan_id !== NULL && $order->plan_id !== $user->plan_id && ($user->expired_at > time() || $user->expired_at === NULL)) {
            if (!(int) admin_setting('plan_change_enable', 1))
                throw new ApiException('目前不允许更改订阅，请联系客服或提交工单操作');
            // 同类套餐只许升级不许降级（月付→月付、流量包→流量包），
            // 按流量大小判；跨类（月付↔流量包）允许换。
            // 否则剩余价值折抵后会出现 0 元支付并退余额（100G 换 50G 实测）。
            $currentPlan = Plan::find($user->plan_id);
            $newPlan = Plan::find($order->plan_id);
            $currentIsOneTime = $user->expired_at === NULL;
            $newIsOneTime = PlanService::getPeriodKey((string) $order->period) === Plan::PERIOD_ONETIME;
            if ($currentPlan && $newPlan && $currentIsOneTime === $newIsOneTime
                && (int) $newPlan->transfer_enable < (int) $currentPlan->transfer_enable)
                throw new ApiException('当前订阅未到期，不支持降级更换套餐，请到期后再购买或联系客服');
            $order->type = Order::TYPE_UPGRADE;
            if ((int) admin_setting('surplus_enable', 1))
                $this->getSurplusValue($user, $order);
            // 折抵封顶为新套餐价的 50%：永不出现 0 元/负数支付，也不退余额。
            $order->surplus_amount = (int) min((int) $order->surplus_amount, intdiv((int) $order->total_amount, 2));
            $order->surplus_credit = 0;
            $order->total_amount = (int) ($order->total_amount - $order->surplus_amount);
        } else if (($user->expired_at === null || $user->expired_at > time()) && $order->plan_id == $user->plan_id) { // 用户订阅未过期或按流量订阅 且购买订阅与当前订阅相同 === 续费
            $order->type = Order::TYPE_RENEWAL;
        } else { // 新购
            $order->type = Order::TYPE_NEW_PURCHASE;
        }
    }

    public function setVipDiscount(User $user)
    {
        $order = $this->order;
        if ($user->discount) {
            $order->discount_amount = $order->discount_amount + ($order->total_amount * ($user->discount / 100));
        }
        $order->total_amount = $order->total_amount - $order->discount_amount;
    }

    public function setInvite(User $user): void
    {
        $order = $this->order;
        if ($user->invite_user_id && ($order->total_amount <= 0))
            return;
        $order->invite_user_id = $user->invite_user_id;
        $inviter = User::find($user->invite_user_id);
        if (!$inviter)
            return;
        $commissionType = (int) $inviter->commission_type;
        if ($commissionType === User::COMMISSION_TYPE_SYSTEM) {
            $commissionType = (bool) admin_setting('commission_first_time_enable', true) ? User::COMMISSION_TYPE_ONETIME : User::COMMISSION_TYPE_PERIOD;
        }
        $isCommission = false;
        switch ($commissionType) {
            case User::COMMISSION_TYPE_PERIOD:
                $isCommission = true;
                break;
            case User::COMMISSION_TYPE_ONETIME:
                $isCommission = !$this->haveValidOrder($user);
                break;
        }

        if (!$isCommission)
            return;
        if ($inviter->commission_rate) {
            $order->commission_balance = $order->total_amount * ($inviter->commission_rate / 100);
        } else {
            $order->commission_balance = $order->total_amount * (admin_setting('invite_commission', 10) / 100);
        }
    }

    private function haveValidOrder(User $user): Order|null
    {
        return Order::where('user_id', $user->id)
            ->whereNotIn('status', [Order::STATUS_PENDING, Order::STATUS_CANCELLED])
            ->first();
    }

    private function getSurplusValue(User $user, Order $order)
    {
        if ($user->expired_at === NULL) {
            $lastOneTimeOrder = Order::where('user_id', $user->id)
                ->where('period', Plan::PERIOD_ONETIME)
                ->where('status', Order::STATUS_COMPLETED)
                ->orderBy('id', 'DESC')
                ->first();
            if (!$lastOneTimeOrder)
                return;
            $nowUserTraffic = Helper::transferToGB($user->transfer_enable);
            if (!$nowUserTraffic)
                return;
            $paidTotalAmount = ($lastOneTimeOrder->total_amount + $lastOneTimeOrder->balance_amount);
            if (!$paidTotalAmount)
                return;
            $trafficUnitPrice = $paidTotalAmount / $nowUserTraffic;
            $notUsedTraffic = $nowUserTraffic - Helper::transferToGB($user->u + $user->d);
            $result = $trafficUnitPrice * $notUsedTraffic;
            $order->surplus_amount = (int) ($result > 0 ? $result : 0);
            $order->surplus_order_ids = Order::where('user_id', $user->id)
                ->where('period', '!=', Plan::PERIOD_RESET_TRAFFIC)
                ->where('status', Order::STATUS_COMPLETED)
                ->pluck('id')
                ->all();
        } else {
            $orders = Order::query()
                ->where('user_id', $user->id)
                ->whereNotIn('period', [Plan::PERIOD_RESET_TRAFFIC, Plan::PERIOD_ONETIME])
                ->where('status', Order::STATUS_COMPLETED)
                ->get();

            if ($orders->isEmpty()) {
                $order->surplus_amount = 0;
                $order->surplus_order_ids = [];
                return;
            }

            $orderAmountSum = $orders->sum(fn($item) => $item->total_amount + $item->balance_amount + $item->surplus_amount - $item->surplus_credit);
            $orderMonthSum = $orders->sum(fn($item) => self::STR_TO_TIME[PlanService::getPeriodKey($item->period)] ?? 0);
            $firstOrderAt = $orders->min('created_at');
            $expiredAt = Carbon::createFromTimestamp($firstOrderAt)->addMonths($orderMonthSum);

            $now = now();
            $totalSeconds = $expiredAt->timestamp - $firstOrderAt;
            $remainSeconds = max(0, $expiredAt->timestamp - $now->timestamp);
            $cycleRatio = $totalSeconds > 0 ? $remainSeconds / $totalSeconds : 0;

            $plan = Plan::find($user->plan_id);
            $totalTraffic = $plan?->transfer_enable * $orderMonthSum;
            $usedTraffic = Helper::transferToGB($user->u + $user->d);
            $remainTraffic = max(0, $totalTraffic - $usedTraffic);
            $trafficRatio = $totalTraffic > 0 ? $remainTraffic / $totalTraffic : 0;

            $ratio = $cycleRatio;
            if (admin_setting('change_order_event_id', 0) == 1) {
                $ratio = min($cycleRatio, $trafficRatio);
            }


            $order->surplus_amount = (int) max(0, $orderAmountSum * $ratio);
            $order->surplus_order_ids = $orders->pluck('id')->all();
        }
    }

    /**
     * 网关回调的实付金额（分）是否足额。
     * 只要求不低于订单原价（不含手续费）：网关有的只收原价、自己另加手续费，
     * 有的收含手续费的总价；用户中途换支付方式后手续费也会变，
     * 所以不要求精确相等，只拦截少付。
     * 容忍 10 分以内的少付：易彩等网关有随机立减（实测少 1~5 分且无开关可关），
     * 手续费改商户承担后实付会低于原价几分钱，不容忍会付了钱不开通。
     */
    public static function isExpectedPaidAmount(Order $order, int $paidAmount): bool
    {
        return $paidAmount >= (int) $order->total_amount - 10;
    }

    public function paid(string $callbackNo)
    {
        try {
            [$order, $shouldDispatch] = DB::transaction(function () use ($callbackNo) {
                $order = $this->lockCurrentOrder();
                if (!$order) {
                    throw new \RuntimeException('Order not found.');
                }
                if ((int) $order->status !== Order::STATUS_PENDING) {
                    return [$order, false];
                }

                $order->status = Order::STATUS_PROCESSING;
                $order->paid_at = time();
                $order->callback_no = $callbackNo;
                if (!$order->save()) {
                    throw new \RuntimeException('Failed to save order status.');
                }

                return [$order, true];
            });

            $this->order = $order;

            if ($shouldDispatch) {
                OrderHandleJob::dispatchSync($order->trade_no);
            }
        } catch (\Exception $e) {
            Log::error($e);
            return false;
        }
        return true;
    }

    public function cancel(): bool
    {
        try {
            $cancelledOrder = DB::transaction(function () {
                $order = $this->lockCurrentOrderWhenStatus(Order::STATUS_PENDING);
                if (!$order) {
                    return null;
                }

                HookManager::call('order.cancel.before', $order);

                $order->status = Order::STATUS_CANCELLED;
                if (!$order->save()) {
                    throw new \RuntimeException('Failed to save order status.');
                }
                if ($order->balance_amount) {
                    $userService = new UserService();
                    if (!$userService->addBalance($order->user_id, $order->balance_amount)) {
                        throw new \RuntimeException('Failed to add balance.');
                    }
                }

                return $order;
            });

            if (!$cancelledOrder) {
                return false;
            }

            $this->order = $cancelledOrder;
            HookManager::call('order.cancel.after', $cancelledOrder);
            return true;
        } catch (\Exception $e) {
            Log::error($e);
            return false;
        }
    }

    private function setSpeedLimit($speedLimit)
    {
        $this->user->speed_limit = $speedLimit;
    }

    private function setDeviceLimit($deviceLimit)
    {
        $this->user->device_limit = $deviceLimit;
    }

    private function buyByPeriod(Order $order, Plan $plan)
    {
        // change plan process
        if ((int) $order->type === Order::TYPE_UPGRADE) {
            $this->user->expired_at = time();
        }
        $this->user->transfer_enable = $plan->transfer_enable * 1073741824;
        // 从一次性转换到循环或者新购的时候，重置流量
        if ($this->user->expired_at === NULL || $order->type === Order::TYPE_NEW_PURCHASE)
            app(TrafficResetService::class)->performReset($this->user, TrafficResetLog::SOURCE_ORDER);
        $this->user->plan_id = $plan->id;
        $this->user->group_id = $plan->group_id;
        $this->user->expired_at = $this->getTime($order->period, $this->user->expired_at);
    }

    private function buyByOneTime(Plan $plan)
    {
        app(TrafficResetService::class)->performReset($this->user, TrafficResetLog::SOURCE_ORDER);
        $this->user->transfer_enable = $plan->transfer_enable * 1073741824;
        $this->user->plan_id = $plan->id;
        $this->user->group_id = $plan->group_id;
        $this->user->expired_at = NULL;
    }

    /**
     * 计算套餐到期时间
     * @param string $periodKey
     * @param int $timestamp
     * @return int
     * @throws ApiException
     */
    private function getTime(string $periodKey, ?int $timestamp = null): int
    {
        $timestamp = $timestamp < time() ? time() : $timestamp;
        $periodKey = PlanService::getPeriodKey($periodKey);

        if (isset(self::STR_TO_TIME[$periodKey])) {
            $months = self::STR_TO_TIME[$periodKey];
            return Carbon::createFromTimestamp($timestamp)->addMonths($months)->timestamp;
        }

        throw new ApiException('无效的套餐周期');
    }

    private function openEvent($eventId)
    {
        switch ((int) $eventId) {
            case 0:
                break;
            case 1:
                app(TrafficResetService::class)->performReset($this->user, TrafficResetLog::SOURCE_ORDER);
                break;
        }
    }

    protected function applyCoupon(string $couponCode, ?User $user = null): void
    {
        $couponService = new CouponService($couponCode);
        if (!$couponService->use($this->order)) {
            throw new ApiException(__('Coupon failed'));
        }
        $this->order->coupon_id = $couponService->getId();

        // 用户自生成的邀请优惠码：新用户首单使用时绑定邀请关系，
        // 码主随后按正常邀请规则拿佣金与邀请奖励。
        // 老用户（已有正式套餐完成订单）或已有邀请人的，只打折、不绑关系，防抢人刷佣金。
        // 体验包订单不算老用户：先试用、再用朋友的码升级正式套餐，正是最该绑的场景。
        // 防自邀请刷佣金：码主自己买过正式套餐才绑关系，没买过的小号生成的码只打折、不给佣金。
        $ownerId = $couponService->getCoupon()->user_id ?? null;
        if ($user && $ownerId && (int) $ownerId !== (int) $user->id && empty($user->invite_user_id)) {
            $hasCompletedOrder = Order::where('user_id', $user->id)
                ->whereIn('status', [Order::STATUS_COMPLETED, Order::STATUS_DISCOUNTED])
                ->where('plan_id', '!=', InviteRewardService::trialPlanId())
                ->exists();
            $ownerHasPaid = Order::where('user_id', $ownerId)
                ->whereIn('status', [Order::STATUS_COMPLETED, Order::STATUS_DISCOUNTED])
                ->where('plan_id', '!=', InviteRewardService::trialPlanId())
                ->exists();
            if (!$hasCompletedOrder && $ownerHasPaid) {
                $user->invite_user_id = (int) $ownerId;
                $user->save();
            }
        }
    }

    /**
     * Summary of handleUserBalance
     * @param User $user
     * @param UserService $userService
     * @return void
     */
    protected function handleUserBalance(User $user, UserService $userService): void
    {
        $remainingBalance = $user->balance - $this->order->total_amount;

        if ($remainingBalance >= 0) {
            if (!$userService->addBalance($this->order->user_id, -$this->order->total_amount)) {
                throw new ApiException(__('Insufficient balance'));
            }
            $this->order->balance_amount = $this->order->total_amount;
            $this->order->total_amount = 0;
        } else {
            if (!$userService->addBalance($this->order->user_id, -$user->balance)) {
                throw new ApiException(__('Insufficient balance'));
            }
            $this->order->balance_amount = $user->balance;
            $this->order->total_amount = $this->order->total_amount - $user->balance;
        }
    }
}
