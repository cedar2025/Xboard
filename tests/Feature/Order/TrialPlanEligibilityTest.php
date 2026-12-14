<?php

namespace Tests\Feature\Order;

use App\Exceptions\ApiException;
use App\Http\Controllers\V1\User\PlanController as UserPlanController;
use App\Http\Controllers\V1\User\UserController;
use App\Http\Controllers\V2\Admin\OrderController as AdminOrderController;
use App\Http\Requests\Admin\OrderAssign;
use App\Models\GiftCardCode;
use App\Models\GiftCardTemplate;
use App\Models\Order;
use App\Models\Plan;
use App\Models\User;
use App\Services\GiftCardService;
use App\Services\InviteRewardService;
use App\Services\OrderService;
use App\Services\PlanService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Tests\TestCase;

/**
 * 一元体验套餐：只有从没买过任何套餐的新用户能买，每人只能买一次。
 * 下单、续费、换套餐、试算、套餐列表、后台指派、礼品卡都走同一个资格判断。
 */
class TrialPlanEligibilityTest extends TestCase
{
    use RefreshDatabase;

    private int $seq = 0;
    private Plan $trial;
    private Plan $monthly;

    protected function setUp(): void
    {
        parent::setUp();
        Cache::flush();
        $this->monthly = $this->plan('标准月付', [Plan::PERIOD_MONTHLY => 20]);
        $this->trial = $this->plan('一元体验', [Plan::PERIOD_ONETIME => 1, Plan::PERIOD_RESET_TRAFFIC => 1]);
        admin_setting([
            InviteRewardService::SETTING_TRIAL_PLAN_ID => $this->trial->id,
            'try_out_plan_id' => 0,
        ]);
    }

    public function test_brand_new_user_can_buy_trial_once(): void
    {
        $user = $this->user();
        $this->assertNull(PlanService::trialBlockReason($user, $this->trial->id));
        $this->assertContains($this->trial->id, $this->listedPlanIds($user));

        $quote = OrderService::preview($user, $this->trial, Plan::PERIOD_ONETIME);
        $this->assertSame(100, $quote['payable_amount']);

        $order = OrderService::createFromRequest($user, $this->trial, Plan::PERIOD_ONETIME);
        $this->assertSame($this->trial->id, (int) $order->plan_id);

        // 付款开通后就不能再买第二次
        $order->update(['status' => Order::STATUS_COMPLETED]);
        $user->update(['plan_id' => $this->trial->id, 'expired_at' => time() + 86400]);
        $this->assertBlocked($user->fresh(), 'once');
    }

    public function test_user_who_bought_another_plan_cannot_buy_trial_even_after_expiry(): void
    {
        $user = $this->user(['plan_id' => $this->monthly->id, 'expired_at' => time() - 86400]);
        $this->order($user, $this->monthly, Order::STATUS_COMPLETED);

        $this->assertBlocked($user, 'new');
        $this->assertNotContains($this->trial->id, $this->listedPlanIds($user));
        // 其他套餐照常显示
        $this->assertContains($this->monthly->id, $this->listedPlanIds($user));

        // 按 id 取套餐直接给出原因
        $res = app(UserPlanController::class)->fetch($this->request($user, ['id' => $this->trial->id]));
        $this->assertSame(400, $res->getStatusCode());
        $this->assertSame($this->msg('new'), $res->getData(true)['message']);
    }

    public function test_processing_and_discounted_orders_count_but_cancelled_do_not(): void
    {
        $cancelled = $this->user();
        $this->order($cancelled, $this->monthly, Order::STATUS_CANCELLED);
        $this->order($cancelled, $this->trial, Order::STATUS_CANCELLED);
        $this->assertNull(PlanService::trialBlockReason($cancelled, $this->trial->id));

        $processing = $this->user();
        $this->order($processing, $this->monthly, Order::STATUS_PROCESSING);
        $this->assertBlocked($processing, 'new');

        $discounted = $this->user();
        $this->order($discounted, $this->trial, Order::STATUS_DISCOUNTED);
        $this->assertBlocked($discounted, 'once');
    }

    public function test_plan_held_without_order_counts_except_register_trial(): void
    {
        // 礼品卡或后台直接改出来的套餐：算老用户
        $gifted = $this->user(['plan_id' => $this->monthly->id, 'expired_at' => time() + 86400]);
        $this->assertBlocked($gifted, 'new');

        // 注册即送的试用套餐不算购买
        admin_setting(['try_out_plan_id' => $this->monthly->id]);
        $this->assertNull(PlanService::trialBlockReason($gifted, $this->trial->id));
    }

    public function test_trial_holder_can_still_buy_reset_package_but_not_renew(): void
    {
        $user = $this->user(['plan_id' => $this->trial->id, 'expired_at' => time() + 86400, 'transfer_enable' => 10 * 1073741824]);
        $this->order($user, $this->trial, Order::STATUS_COMPLETED);

        (new PlanService($this->trial))->validatePurchase($user, Plan::PERIOD_RESET_TRAFFIC);

        $this->expectException(ApiException::class);
        (new PlanService($this->trial))->validatePurchase($user, Plan::PERIOD_ONETIME);
    }

    public function test_subscribe_info_marks_trial_plan_not_renewable(): void
    {
        $user = $this->user(['plan_id' => $this->trial->id, 'expired_at' => time() + 86400]);
        $this->order($user, $this->trial, Order::STATUS_COMPLETED);
        $data = app(UserController::class)->getSubscribe($this->request($user))->getData(true)['data'];
        $this->assertFalse($data['plan_renewable']);

        $paid = $this->user(['plan_id' => $this->monthly->id, 'expired_at' => time() + 86400]);
        $this->order($paid, $this->monthly, Order::STATUS_COMPLETED);
        $data = app(UserController::class)->getSubscribe($this->request($paid))->getData(true)['data'];
        $this->assertTrue($data['plan_renewable']);
    }

    public function test_admin_assign_trial_to_old_user_is_refused(): void
    {
        $user = $this->user(['plan_id' => $this->monthly->id, 'expired_at' => time() - 10]);
        $this->order($user, $this->monthly, Order::STATUS_COMPLETED);

        $res = app(AdminOrderController::class)->assign(OrderAssign::create('/', 'POST', [
            'email' => $user->email, 'plan_id' => $this->trial->id, 'period' => 'onetime_price', 'total_amount' => 100,
        ]));
        $this->assertSame(400, $res->getStatusCode());
        $this->assertSame(1, Order::where('user_id', $user->id)->count());

        $fresh = $this->user();
        $res = app(AdminOrderController::class)->assign(OrderAssign::create('/', 'POST', [
            'email' => $fresh->email, 'plan_id' => $this->trial->id, 'period' => 'onetime_price', 'total_amount' => 100,
        ]));
        $this->assertSame(200, $res->getStatusCode(), $res->getContent());
    }

    public function test_gift_card_granting_trial_plan_is_refused_for_old_user(): void
    {
        $template = GiftCardTemplate::create([
            'name' => '体验卡', 'admin_id' => 1, 'type' => GiftCardTemplate::TYPE_PLAN, 'status' => 1,
            'conditions' => [], 'limits' => [], 'rewards' => ['plan_id' => $this->trial->id, 'plan_validity_days' => 3],
        ]);
        GiftCardCode::create(['template_id' => $template->id, 'code' => 'TRIALCARD1', 'status' => 0, 'max_usage' => 1]);

        $old = $this->user(['plan_id' => $this->monthly->id, 'expired_at' => time() - 10]);
        $this->order($old, $this->monthly, Order::STATUS_COMPLETED);
        $check = (new GiftCardService('TRIALCARD1'))->setUser($old)->checkUserEligibility();
        $this->assertFalse($check['can_redeem']);
        $this->assertSame($this->msg('new'), $check['reason']);

        $check = (new GiftCardService('TRIALCARD1'))->setUser($this->user())->checkUserEligibility();
        $this->assertTrue($check['can_redeem']);
    }

    public function test_no_restriction_when_trial_plan_not_configured(): void
    {
        admin_setting([InviteRewardService::SETTING_TRIAL_PLAN_ID => 0]);
        $user = $this->user(['plan_id' => $this->monthly->id, 'expired_at' => time() + 86400]);
        $this->order($user, $this->monthly, Order::STATUS_COMPLETED);
        $this->assertNull(PlanService::trialBlockReason($user, $this->trial->id));
    }

    private function assertBlocked(User $user, string $which): void
    {
        $this->assertSame($this->msg($which), PlanService::trialBlockReason($user, $this->trial->id));
        try {
            OrderService::preview($user, $this->trial, Plan::PERIOD_ONETIME);
            $this->fail('试算应拒绝体验套餐');
        } catch (ApiException $e) {
            $this->assertSame($this->msg($which), $e->getMessage());
        }
    }

    private function msg(string $which): string
    {
        return $which === 'once'
            ? __('The trial plan can only be purchased once per account. Please choose another plan')
            : __('The trial plan is only for new users who have never purchased a plan. Please choose another plan');
    }

    private function listedPlanIds(User $user): array
    {
        $res = app(UserPlanController::class)->fetch($this->request($user));
        return array_map(fn ($p) => (int) $p['id'], $res->getData(true)['data']);
    }

    private function request(User $user, array $query = []): Request
    {
        $req = Request::create('/', 'GET', $query);
        $req->setUserResolver(fn () => $user);
        return $req;
    }

    private function plan(string $name, array $prices): Plan
    {
        return Plan::create([
            'group_id' => null, 'transfer_enable' => 10, 'name' => $name, 'show' => 1, 'sort' => 0, 'renew' => 1,
            'prices' => $prices, 'sell' => 1, 'capacity_limit' => null, 'reset_traffic_method' => Plan::RESET_TRAFFIC_MONTHLY,
            'created_at' => time(), 'updated_at' => time(),
        ]);
    }

    private function order(User $user, Plan $plan, int $status): Order
    {
        $n = ++$this->seq;
        return Order::create([
            'user_id' => $user->id, 'plan_id' => $plan->id, 'type' => Order::TYPE_NEW_PURCHASE,
            'period' => array_key_first($plan->prices), 'trade_no' => sprintf('2026121400%05d', $n),
            'total_amount' => 100, 'status' => $status, 'created_at' => time(), 'updated_at' => time(),
        ]);
    }

    private function user(array $overrides = []): User
    {
        $n = ++$this->seq;
        return User::create(array_merge([
            'email' => "trial-{$n}@example.com", 'password' => 'password',
            'uuid' => sprintf('00000000-0000-0000-0002-%012d', $n), 'token' => md5('trial-' . $n),
            'balance' => 0, 'commission_balance' => 0, 'transfer_enable' => 0, 'u' => 0, 'd' => 0,
            'banned' => 0, 'is_admin' => 0, 'is_staff' => 0, 'plan_id' => null, 'expired_at' => null,
            'remind_expire' => 1, 'remind_traffic' => 1, 'created_at' => time(), 'updated_at' => time(),
        ], $overrides));
    }
}
