<?php

namespace Tests\Feature\Payment;

use App\Http\Controllers\V1\Guest\PaymentController;
use App\Models\Order;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * 支付回调：同一笔网关流水号（callback_no）不能开通第二张订单；
 * 回调带了实付金额时不能少于订单原价。
 */
class PaymentCallbackReplayTest extends TestCase
{
    use RefreshDatabase;

    public function test_rejects_callback_no_already_used_by_another_order(): void
    {
        $this->makeOrder('2026120400000001', Order::STATUS_COMPLETED, 'INV-001');
        $target = $this->makeOrder('2026120499999999', Order::STATUS_PENDING);

        $this->assertFalse($this->handle('2026120499999999', 'INV-001'));
        $this->assertSame(Order::STATUS_PENDING, (int) $target->fresh()->status);
        $this->assertNull($target->fresh()->callback_no);
    }

    public function test_already_processed_order_with_same_callback_no_is_idempotent(): void
    {
        // 网关重复推送同一张订单的回调：订单已不是待支付，直接返回成功
        $this->makeOrder('2026120400000001', Order::STATUS_COMPLETED, 'INV-001');

        $this->assertTrue($this->handle('2026120400000001', 'INV-001'));
    }

    public function test_rejects_underpaid_callback(): void
    {
        $order = $this->makeOrder('2026120400000002', Order::STATUS_PENDING);

        $this->assertFalse($this->handle('2026120400000002', 'EP-UNDER', 989));
        $this->assertSame(Order::STATUS_PENDING, (int) $order->fresh()->status);
    }

    public function test_accepts_base_or_fee_inclusive_amount(): void
    {
        $order = $this->makeOrder('2026120400000003', Order::STATUS_PENDING, null, 50);

        $this->assertTrue(\App\Services\OrderService::isExpectedPaidAmount($order, 1000));
        $this->assertTrue(\App\Services\OrderService::isExpectedPaidAmount($order, 1050));
        // 网关随机立减容忍 10 分以内
        $this->assertTrue(\App\Services\OrderService::isExpectedPaidAmount($order, 995));
        $this->assertTrue(\App\Services\OrderService::isExpectedPaidAmount($order, 990));
        $this->assertFalse(\App\Services\OrderService::isExpectedPaidAmount($order, 989));
    }

    public function test_payment_excluded_for_plan(): void
    {
        $payment = new \App\Models\Payment(['config' => ['excluded_plan_ids' => '1, 5']]);
        $this->assertTrue(\App\Http\Controllers\V1\User\OrderController::paymentExcludedForPlan($payment, 1));
        $this->assertTrue(\App\Http\Controllers\V1\User\OrderController::paymentExcludedForPlan($payment, 5));
        $this->assertFalse(\App\Http\Controllers\V1\User\OrderController::paymentExcludedForPlan($payment, 15));

        $open = new \App\Models\Payment(['config' => []]);
        $this->assertFalse(\App\Http\Controllers\V1\User\OrderController::paymentExcludedForPlan($open, 1));
    }

    private function handle(string $tradeNo, string $callbackNo, ?int $amount = null): bool
    {
        $method = new \ReflectionMethod(PaymentController::class, 'handle');
        $method->setAccessible(true);
        return (bool) $method->invoke(new PaymentController(), $tradeNo, $callbackNo, $amount);
    }

    private function makeOrder(string $tradeNo, int $status, ?string $callbackNo = null, ?int $handling = null): Order
    {
        $now = time();
        return Order::forceCreate([
            'user_id' => 1,
            'plan_id' => 1,
            'type' => 1,
            'period' => 'month_price',
            'trade_no' => $tradeNo,
            'callback_no' => $callbackNo,
            'total_amount' => 1000,
            'handling_amount' => $handling,
            'status' => $status,
            'created_at' => $now,
            'updated_at' => $now,
        ]);
    }
}
