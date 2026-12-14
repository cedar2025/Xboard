<?php

namespace Tests\Unit\Services;

use App\Exceptions\ApiException;
use App\Models\Coupon;
use App\Models\Order;
use App\Models\Plan;
use App\Models\User;
use App\Services\OrderService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * 下单前试算：金额与真实下单一致，且不建订单、不扣券次数、不动余额。
 */
class OrderPreviewTest extends TestCase
{
    use RefreshDatabase;

    public function test_new_purchase_with_coupon_and_balance(): void
    {
        $plan = $this->makePlan(100, 30);
        $user = $this->makeUser(null, 500);
        $coupon = Coupon::create([
            'code' => 'PREVIEW10',
            'name' => '九折',
            'type' => 2,
            'value' => 10,
            'show' => 1,
            'limit_use' => 5,
            'started_at' => time() - 60,
            'ended_at' => time() + 86400,
            'created_at' => time(),
            'updated_at' => time(),
        ]);

        $r = OrderService::preview($user, $plan, Plan::PERIOD_MONTHLY, 'PREVIEW10');

        $this->assertSame(Order::TYPE_NEW_PURCHASE, $r['type']);
        $this->assertSame(3000, $r['original_amount']);
        $this->assertSame(300, $r['coupon_amount']);
        $this->assertSame(0, $r['surplus_amount']);
        $this->assertSame(500, $r['balance_amount']);
        $this->assertSame(2200, $r['payable_amount']);

        // 试算没有副作用
        $this->assertSame(5, (int) $coupon->fresh()->limit_use);
        $this->assertSame(500, (int) $user->fresh()->balance);
        $this->assertSame(0, Order::count());
    }

    public function test_upgrade_shows_surplus_capped_at_half(): void
    {
        $small = $this->makePlan(50, 20);
        $big = $this->makePlan(100, 30);
        $user = $this->makeUser($small, 0);
        // 刚买的 20 元月付，剩余价值接近 20 元，封顶为新套餐价 30 元的一半
        Order::create([
            'user_id' => $user->id,
            'plan_id' => $small->id,
            'type' => Order::TYPE_NEW_PURCHASE,
            'period' => Plan::PERIOD_MONTHLY,
            'trade_no' => '202612140000001',
            'total_amount' => 2000,
            'status' => Order::STATUS_COMPLETED,
            'created_at' => time() - 3600,
            'updated_at' => time() - 3600,
        ]);

        $r = OrderService::preview($user, $big, Plan::PERIOD_MONTHLY);

        $this->assertSame(Order::TYPE_UPGRADE, $r['type']);
        $this->assertSame(1500, $r['surplus_amount']);
        $this->assertSame(1500, $r['payable_amount']);
        $this->assertSame(1, Order::count());
    }

    public function test_downgrade_is_rejected_in_preview(): void
    {
        $big = $this->makePlan(100, 30);
        $small = $this->makePlan(50, 20);
        $user = $this->makeUser($big, 0);

        $this->expectException(ApiException::class);
        OrderService::preview($user, $small, Plan::PERIOD_MONTHLY);
    }

    public function test_preview_endpoint_requires_login(): void
    {
        $plan = $this->makePlan(100, 30);
        $this->postJson('/api/v1/user/order/preview', ['plan_id' => $plan->id, 'period' => 'month_price'])
            ->assertStatus(403);
    }

    private function makePlan(int $transferGb, int $price): Plan
    {
        return Plan::create([
            'group_id' => null,
            'transfer_enable' => $transferGb,
            'name' => "Plan {$transferGb}G",
            'speed_limit' => null,
            'show' => 1,
            'sort' => 0,
            'renew' => 1,
            'prices' => [Plan::PERIOD_MONTHLY => $price],
            'reset_traffic_method' => Plan::RESET_TRAFFIC_MONTHLY,
            'capacity_limit' => null,
            'sell' => 1,
            'device_limit' => null,
            'created_at' => time(),
            'updated_at' => time(),
        ]);
    }

    private function makeUser(?Plan $plan, int $balance): User
    {
        return User::create([
            'email' => 'preview-test@example.com',
            'password' => 'password',
            'uuid' => '00000000-0000-0000-0000-000000000099',
            'token' => str_repeat('9', 32),
            'balance' => $balance,
            'commission_balance' => 0,
            'transfer_enable' => 0,
            'u' => 0,
            'd' => 0,
            'banned' => 0,
            'is_admin' => 0,
            'is_staff' => 0,
            'plan_id' => $plan?->id,
            'expired_at' => $plan ? time() + 86400 * 29 : null,
            'remind_expire' => 1,
            'remind_traffic' => 1,
            'created_at' => time(),
            'updated_at' => time(),
        ]);
    }
}
