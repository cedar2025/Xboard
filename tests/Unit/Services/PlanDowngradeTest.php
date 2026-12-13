<?php

namespace Tests\Unit\Services;

use App\Exceptions\ApiException;
use App\Models\Order;
use App\Models\Plan;
use App\Models\User;
use App\Services\OrderService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * 换套餐只许升级不许降级：降级时剩余价值折抵会出现 0 元支付并退余额。
 */
class PlanDowngradeTest extends TestCase
{
    use RefreshDatabase;

    public function test_downgrade_is_rejected(): void
    {
        $big = $this->makePlan(100);
        $small = $this->makePlan(50);
        $user = $this->makeUser($big);
        $order = $this->makeOrder($user, $small);

        $this->expectException(ApiException::class);
        (new OrderService($order))->setOrderType($user);
    }

    public function test_upgrade_is_allowed(): void
    {
        $small = $this->makePlan(50);
        $big = $this->makePlan(100);
        $user = $this->makeUser($small);
        $order = $this->makeOrder($user, $big);

        (new OrderService($order))->setOrderType($user);
        $this->assertSame(Order::TYPE_UPGRADE, $order->type);
    }

    public function test_cross_category_change_is_allowed_and_never_zero(): void
    {
        // 流量包 130G（无到期日）换月付 50G：跨类允许，金额不能为 0
        $traffic = $this->makePlan(130);
        $monthly = $this->makePlan(50);
        $user = $this->makeUser($traffic);
        $user->expired_at = null;
        $user->save();
        $order = $this->makeOrder($user, $monthly);

        (new OrderService($order))->setOrderType($user);
        $this->assertSame(Order::TYPE_UPGRADE, $order->type);
        $this->assertGreaterThan(0, $order->total_amount);
    }

    private function makePlan(int $transferGb): Plan
    {
        return Plan::create([
            'group_id' => null,
            'transfer_enable' => $transferGb,
            'name' => "Plan {$transferGb}G",
            'speed_limit' => null,
            'show' => 1,
            'sort' => 0,
            'renew' => 1,
            'prices' => [Plan::PERIOD_MONTHLY => 11],
            'reset_traffic_method' => Plan::RESET_TRAFFIC_MONTHLY,
            'capacity_limit' => null,
            'sell' => 1,
            'device_limit' => null,
            'created_at' => time(),
            'updated_at' => time(),
        ]);
    }

    private function makeUser(Plan $plan): User
    {
        return User::create([
            'email' => 'downgrade-test-' . $plan->id . '@example.com',
            'password' => 'password',
            'uuid' => '00000000-0000-0000-0000-0000000000' . str_pad((string) $plan->id, 2, '0', STR_PAD_LEFT),
            'token' => str_pad((string) $plan->id, 32, '0'),
            'balance' => 0,
            'commission_balance' => 0,
            'transfer_enable' => 0,
            'u' => 0,
            'd' => 0,
            'banned' => 0,
            'is_admin' => 0,
            'is_staff' => 0,
            'plan_id' => $plan->id,
            'expired_at' => time() + 86400 * 20,
            'remind_expire' => 1,
            'remind_traffic' => 1,
            'created_at' => time(),
            'updated_at' => time(),
        ]);
    }

    private function makeOrder(User $user, Plan $plan): Order
    {
        return Order::create([
            'user_id' => $user->id,
            'plan_id' => $plan->id,
            'type' => Order::TYPE_NEW_PURCHASE,
            'period' => Plan::PERIOD_MONTHLY,
            'trade_no' => '20261213000000' . $plan->id,
            'total_amount' => 1888,
            'status' => Order::STATUS_PENDING,
            'created_at' => time(),
            'updated_at' => time(),
        ]);
    }
}
