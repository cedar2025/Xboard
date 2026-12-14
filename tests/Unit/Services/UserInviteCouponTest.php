<?php

namespace Tests\Unit\Services;

use App\Exceptions\ApiException;
use App\Models\Coupon;
use App\Models\Order;
use App\Models\Plan;
use App\Models\User;
use App\Services\CouponService;
use App\Services\OrderService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * 用户自生成 9 折邀请优惠码：朋友首单绑邀请关系，老用户只打折，自己不能用。
 */
class UserInviteCouponTest extends TestCase
{
    use RefreshDatabase;

    public function test_new_user_first_order_binds_inviter(): void
    {
        $owner = $this->makeUser('owner@example.com', 1);
        $friend = $this->makeUser('friend@example.com', 2);
        $plan = $this->makePlan();
        $this->makePaidOrder($owner, $plan, 'owner-paid-1');
        $coupon = $this->makeCoupon($owner);

        $order = OrderService::createFromRequest($friend, $plan, Plan::PERIOD_MONTHLY, $coupon->code);

        $this->assertSame($owner->id, (int) User::find($friend->id)->invite_user_id);
        $this->assertSame($owner->id, (int) $order->invite_user_id);
        $this->assertSame(188, (int) $order->discount_amount);
    }

    public function test_existing_user_gets_discount_without_binding(): void
    {
        $owner = $this->makeUser('owner2@example.com', 3);
        $old = $this->makeUser('old@example.com', 4);
        $plan = $this->makePlan();
        Order::create([
            'user_id' => $old->id, 'plan_id' => $plan->id, 'type' => Order::TYPE_NEW_PURCHASE,
            'period' => Plan::PERIOD_MONTHLY, 'trade_no' => 'old-order-1',
            'total_amount' => 1888, 'status' => Order::STATUS_COMPLETED,
            'created_at' => time(), 'updated_at' => time(),
        ]);
        $coupon = $this->makeCoupon($owner);

        $order = OrderService::createFromRequest($old, $plan, Plan::PERIOD_MONTHLY, $coupon->code);

        $this->assertEmpty(User::find($old->id)->invite_user_id);
        $this->assertSame(188, (int) $order->discount_amount);
    }

    public function test_trial_only_user_still_binds_inviter(): void
    {
        $owner = $this->makeUser('owner4@example.com', 6);
        $friend = $this->makeUser('trial@example.com', 7);
        $plan = $this->makePlan();
        // 先买过体验包（plan_id=1）不算老用户，用朋友的码升级仍应绑定
        Order::create([
            'user_id' => $friend->id, 'plan_id' => 1, 'type' => Order::TYPE_NEW_PURCHASE,
            'period' => Plan::PERIOD_MONTHLY, 'trade_no' => 'trial-order-1',
            'total_amount' => 100, 'status' => Order::STATUS_COMPLETED,
            'created_at' => time(), 'updated_at' => time(),
        ]);
        $this->makePaidOrder($owner, $plan, 'owner-paid-4');
        $coupon = $this->makeCoupon($owner);

        $order = OrderService::createFromRequest($friend, $plan, Plan::PERIOD_MONTHLY, $coupon->code);

        $this->assertSame($owner->id, (int) User::find($friend->id)->invite_user_id);
        $this->assertSame($owner->id, (int) $order->invite_user_id);
    }

    public function test_unpaid_owner_coupon_discounts_without_binding(): void
    {
        // 码主没买过正式套餐（自邀请小号）：只打折、不绑关系、不给佣金
        $owner = $this->makeUser('owner5@example.com', 8);
        $friend = $this->makeUser('friend5@example.com', 9);
        $plan = $this->makePlan();
        $coupon = $this->makeCoupon($owner);

        $order = OrderService::createFromRequest($friend, $plan, Plan::PERIOD_MONTHLY, $coupon->code);

        $this->assertEmpty(User::find($friend->id)->invite_user_id);
        $this->assertSame(188, (int) $order->discount_amount);
    }

    public function test_owner_cannot_use_own_coupon(): void
    {
        $owner = $this->makeUser('owner3@example.com', 5);
        $plan = $this->makePlan();
        $coupon = $this->makeCoupon($owner);

        $service = new CouponService($coupon->code);
        $service->setPlanId($plan->id);
        $service->setUserId($owner->id);
        $this->expectException(ApiException::class);
        $service->check();
    }

    private function makePaidOrder(User $user, Plan $plan, string $tradeNo): void
    {
        Order::create([
            'user_id' => $user->id, 'plan_id' => $plan->id, 'type' => Order::TYPE_NEW_PURCHASE,
            'period' => Plan::PERIOD_MONTHLY, 'trade_no' => $tradeNo,
            'total_amount' => 1888, 'status' => Order::STATUS_COMPLETED,
            'created_at' => time(), 'updated_at' => time(),
        ]);
    }

    private function makeCoupon(User $owner): Coupon
    {
        return Coupon::create([
            'user_id' => $owner->id,
            'code' => 'TEST' . $owner->id . 'CODE',
            'name' => '好友9折邀请码',
            'type' => 2,
            'value' => 10,
            'show' => 1,
            'limit_use' => null,
            'limit_use_with_user' => 1,
            'limit_plan_ids' => null,
            'limit_period' => [],
            'started_at' => time() - 60,
            'ended_at' => time() + 86400,
            'created_at' => time(),
            'updated_at' => time(),
        ]);
    }

    private function makePlan(): Plan
    {
        // 先占掉体验包 plan_id=1，否则正式套餐 id=1 会被误判为体验包
        Plan::create([
            'group_id' => null, 'transfer_enable' => 1, 'name' => '体验包',
            'show' => 1, 'sort' => 0, 'renew' => 1,
            'prices' => [Plan::PERIOD_MONTHLY => 1],
            'reset_traffic_method' => Plan::RESET_TRAFFIC_MONTHLY,
            'sell' => 1, 'created_at' => time(), 'updated_at' => time(),
        ]);
        return Plan::create([
            'group_id' => null,
            'transfer_enable' => 50,
            'name' => '月付50G',
            'speed_limit' => null,
            'show' => 1,
            'sort' => 0,
            'renew' => 1,
            'prices' => [Plan::PERIOD_MONTHLY => 18.88],
            'reset_traffic_method' => Plan::RESET_TRAFFIC_MONTHLY,
            'capacity_limit' => null,
            'sell' => 1,
            'device_limit' => null,
            'created_at' => time(),
            'updated_at' => time(),
        ]);
    }

    private function makeUser(string $email, int $n): User
    {
        return User::create([
            'email' => $email,
            'password' => 'password',
            'uuid' => '00000000-0000-0000-0000-0000000000' . str_pad((string) $n, 2, '0', STR_PAD_LEFT),
            'token' => str_pad((string) $n, 32, '0'),
            'balance' => 0,
            'commission_balance' => 0,
            'transfer_enable' => 0,
            'u' => 0,
            'd' => 0,
            'banned' => 0,
            'is_admin' => 0,
            'is_staff' => 0,
            'expired_at' => 0,
            'remind_expire' => 1,
            'remind_traffic' => 1,
            'created_at' => time(),
            'updated_at' => time(),
        ]);
    }
}
