<?php

namespace Tests\Unit\Services;

use App\Models\Coupon;
use App\Models\Plan;
use App\Models\User;
use App\Services\CouponService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * 优惠码不适用当前套餐/周期时，告诉用户它能用在哪些在售套餐上。
 */
class CouponAlternativesTest extends TestCase
{
    use RefreshDatabase;

    public function test_lists_usable_plans_and_periods_with_discounted_price(): void
    {
        $current = $this->makePlan('当前', [Plan::PERIOD_MONTHLY => 30]);
        $target = $this->makePlan('目标', [Plan::PERIOD_MONTHLY => 50, Plan::PERIOD_QUARTERLY => 120]);
        $hidden = $this->makePlan('下架', [Plan::PERIOD_MONTHLY => 10], sell: false);
        $coupon = $this->makeCoupon([
            'type' => 2,
            'value' => 20,
            'limit_plan_ids' => [(string) $target->id, (string) $hidden->id],
            'limit_period' => [Plan::PERIOD_QUARTERLY],
        ]);

        $svc = new CouponService($coupon->code);
        $svc->setPlanId($current->id);
        $svc->setPeriod('month_price');

        $this->assertSame([[
            'plan_id' => $target->id,
            'plan_name' => '目标',
            'period' => 'quarter_price',
            'price' => 12000,
            'payable' => 9600,
        ]], $svc->usableAlternatives());
    }

    public function test_period_mismatch_suggests_other_period_of_same_plan(): void
    {
        $plan = $this->makePlan('A', [Plan::PERIOD_MONTHLY => 30, Plan::PERIOD_YEARLY => 300]);
        $coupon = $this->makeCoupon(['type' => 1, 'value' => 500, 'limit_period' => [Plan::PERIOD_YEARLY]]);

        $svc = new CouponService($coupon->code);
        $svc->setPlanId($plan->id);
        $svc->setPeriod('month_price');

        $alts = $svc->usableAlternatives();
        $this->assertCount(1, $alts);
        $this->assertSame('year_price', $alts[0]['period']);
        $this->assertSame(29500, $alts[0]['payable']);
    }

    public function test_no_alternatives_when_coupon_itself_is_unusable(): void
    {
        $plan = $this->makePlan('A', [Plan::PERIOD_MONTHLY => 30]);
        $coupon = $this->makeCoupon(['ended_at' => time() - 10, 'limit_plan_ids' => ['999']]);

        $svc = new CouponService($coupon->code);
        $svc->setPlanId($plan->id);
        $this->assertNull($svc->usableAlternatives());
        $this->assertNull((new CouponService('NOPE'))->usableAlternatives());
    }

    public function test_check_endpoint_returns_alternatives_in_fail_payload(): void
    {
        $current = $this->makePlan('当前', [Plan::PERIOD_MONTHLY => 30]);
        $target = $this->makePlan('目标', [Plan::PERIOD_MONTHLY => 50]);
        $coupon = $this->makeCoupon(['name' => '夏日 7 折', 'type' => 2, 'value' => 30, 'limit_plan_ids' => [(string) $target->id]]);
        Sanctum::actingAs($this->makeUser());

        $this->postJson('/api/v1/user/coupon/check', ['code' => $coupon->code, 'plan_id' => $current->id, 'period' => 'month_price'])
            ->assertStatus(400)
            ->assertJsonPath('data.reason', 'not_applicable')
            ->assertJsonPath('data.coupon.name', '夏日 7 折')
            ->assertJsonPath('data.alternatives.0.plan_id', $target->id)
            ->assertJsonPath('data.alternatives.0.payable', 3500);

        // 过期等券本身的问题照旧只返回错误信息
        $coupon->update(['ended_at' => time() - 10]);
        $this->postJson('/api/v1/user/coupon/check', ['code' => $coupon->code, 'plan_id' => $current->id, 'period' => 'month_price'])
            ->assertStatus(400)
            ->assertJsonPath('data', null);

        // 适用时照旧成功
        $coupon->update(['ended_at' => time() + 3600]);
        $this->postJson('/api/v1/user/coupon/check', ['code' => $coupon->code, 'plan_id' => $target->id, 'period' => 'month_price'])
            ->assertOk()
            ->assertJsonPath('data.code', $coupon->code);
    }

    private function makePlan(string $name, array $prices, bool $sell = true): Plan
    {
        return Plan::create([
            'group_id' => null,
            'transfer_enable' => 100,
            'name' => $name,
            'speed_limit' => null,
            'show' => 1,
            'sort' => 0,
            'renew' => 1,
            'prices' => $prices,
            'reset_traffic_method' => Plan::RESET_TRAFFIC_MONTHLY,
            'capacity_limit' => null,
            'sell' => $sell ? 1 : 0,
            'device_limit' => null,
            'created_at' => time(),
            'updated_at' => time(),
        ]);
    }

    private function makeCoupon(array $attrs): Coupon
    {
        return Coupon::create(array_merge([
            'code' => 'ALT' . random_int(1000, 9999),
            'name' => '测试券',
            'type' => 2,
            'value' => 10,
            'show' => 1,
            'limit_use' => null,
            'limit_use_with_user' => null,
            'started_at' => time() - 60,
            'ended_at' => time() + 86400,
            'created_at' => time(),
            'updated_at' => time(),
        ], $attrs));
    }

    private function makeUser(): User
    {
        return User::create([
            'email' => 'coupon-alt@example.com',
            'password' => 'password',
            'uuid' => '00000000-0000-0000-0000-000000000077',
            'token' => str_repeat('7', 32),
            'balance' => 0,
            'commission_balance' => 0,
            'transfer_enable' => 0,
            'u' => 0,
            'd' => 0,
            'banned' => 0,
            'is_admin' => 0,
            'is_staff' => 0,
            'remind_expire' => 1,
            'remind_traffic' => 1,
            'created_at' => time(),
            'updated_at' => time(),
        ]);
    }
}
