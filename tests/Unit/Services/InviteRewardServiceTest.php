<?php

namespace Tests\Unit\Services;

use App\Models\InviteReward;
use App\Models\Order;
use App\Models\Plan;
use App\Models\User;
use App\Services\InviteRewardService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class InviteRewardServiceTest extends TestCase
{
    use RefreshDatabase;

    private int $userSeq = 0;

    private Plan $trialPlan;

    protected function setUp(): void
    {
        parent::setUp();
        // 体验包固定占用 plan_id=1，其余测试套餐从 2 开始
        $this->trialPlan = $this->makePlan(['name' => 'Trial Plan']);
    }

    // ---------- 发放 ----------

    public function test_grants_reset_card_to_inviter_on_invitee_first_order(): void
    {
        $inviter = $this->makeUser();
        $invitee = $this->makeUser(['invite_user_id' => $inviter->id]);
        $order = $this->makeCompletedOrder($invitee, $this->makePlan());

        $before = time();
        $reward = $this->service()->grantForOrder($order);

        $this->assertNotNull($reward);
        $this->assertSame($inviter->id, (int) $reward->user_id);
        $this->assertSame($invitee->id, (int) $reward->invitee_user_id);
        $this->assertSame($order->id, (int) $reward->order_id);
        $this->assertSame(InviteReward::TYPE_RESET, $reward->type);
        $this->assertSame(0, (int) $reward->amount);
        $this->assertSame(InviteReward::STATUS_UNUSED, (int) $reward->status);
        $this->assertGreaterThanOrEqual($before + InviteRewardService::VALID_DAYS * 86400, (int) $reward->expires_at);
    }

    public function test_no_reward_when_first_order_paid_below_threshold(): void
    {
        foreach ([0, InviteRewardService::MIN_PAID_AMOUNT - 1] as $amount) {
            $inviter = $this->makeUser();
            $invitee = $this->makeUser(['invite_user_id' => $inviter->id]);
            $order = $this->makeCompletedOrder($invitee, $this->makePlan(), ['total_amount' => $amount]);

            $this->assertNull($this->service()->grantForOrder($order), "total_amount={$amount}");
        }
    }

    public function test_grants_reward_when_first_order_paid_exactly_threshold(): void
    {
        $inviter = $this->makeUser();
        $invitee = $this->makeUser(['invite_user_id' => $inviter->id]);
        $order = $this->makeCompletedOrder($invitee, $this->makePlan(), ['total_amount' => InviteRewardService::MIN_PAID_AMOUNT]);

        $this->assertNotNull($this->service()->grantForOrder($order));
    }

    public function test_grants_topup_at_ten_percent_when_inviter_on_group_4_plan(): void
    {
        $inviterPlan = $this->makePlan(['group_id' => 4]);
        $inviter = $this->makeUser(['plan_id' => $inviterPlan->id]);
        $invitee = $this->makeUser(['invite_user_id' => $inviter->id]);
        $order = $this->makeCompletedOrder($invitee, $this->makePlan(['transfer_enable' => 200]));

        $reward = $this->service()->grantForOrder($order);

        $this->assertNotNull($reward);
        $this->assertSame(InviteReward::TYPE_TOPUP, $reward->type);
        $this->assertSame(20 * InviteRewardService::BYTES_PER_GB, (int) $reward->amount);
    }

    public function test_topup_amount_is_capped_at_100_gb(): void
    {
        $inviterPlan = $this->makePlan(['group_id' => 4]);
        $inviter = $this->makeUser(['plan_id' => $inviterPlan->id]);
        $invitee = $this->makeUser(['invite_user_id' => $inviter->id]);
        $order = $this->makeCompletedOrder($invitee, $this->makePlan(['transfer_enable' => 5000]));

        $reward = $this->service()->grantForOrder($order);

        $this->assertSame(InviteRewardService::TOPUP_CAP_GB * InviteRewardService::BYTES_PER_GB, (int) $reward->amount);
    }

    public function test_order_inviter_takes_precedence_over_user_inviter(): void
    {
        $userInviter = $this->makeUser();
        $orderInviter = $this->makeUser();
        $invitee = $this->makeUser(['invite_user_id' => $userInviter->id]);
        $order = $this->makeCompletedOrder($invitee, $this->makePlan(), ['invite_user_id' => $orderInviter->id]);

        $reward = $this->service()->grantForOrder($order);

        $this->assertSame($orderInviter->id, (int) $reward->user_id);
    }

    public function test_does_not_grant_for_non_completed_order(): void
    {
        $inviter = $this->makeUser();
        $invitee = $this->makeUser(['invite_user_id' => $inviter->id]);
        $order = $this->makeCompletedOrder($invitee, $this->makePlan(), ['status' => Order::STATUS_PENDING]);

        $this->assertNull($this->service()->grantForOrder($order));
        $this->assertSame(0, InviteReward::count());
    }

    public function test_does_not_grant_for_trial_plan_order(): void
    {
        $this->assertSame(InviteRewardService::TRIAL_PLAN_ID, $this->trialPlan->id);
        $inviter = $this->makeUser();
        $invitee = $this->makeUser(['invite_user_id' => $inviter->id]);
        $order = $this->makeCompletedOrder($invitee, $this->trialPlan);

        $this->assertNull($this->service()->grantForOrder($order));
    }

    public function test_does_not_grant_for_reset_traffic_order(): void
    {
        $inviter = $this->makeUser();
        $invitee = $this->makeUser(['invite_user_id' => $inviter->id]);
        $order = $this->makeCompletedOrder($invitee, $this->makePlan(), ['period' => Plan::PERIOD_RESET_TRAFFIC]);

        $this->assertNull($this->service()->grantForOrder($order));
    }

    public function test_does_not_grant_without_inviter(): void
    {
        $invitee = $this->makeUser();
        $order = $this->makeCompletedOrder($invitee, $this->makePlan());

        $this->assertNull($this->service()->grantForOrder($order));
    }

    public function test_does_not_grant_for_second_completed_order(): void
    {
        $inviter = $this->makeUser();
        $invitee = $this->makeUser(['invite_user_id' => $inviter->id]);
        $plan = $this->makePlan();
        $this->makeCompletedOrder($invitee, $plan);
        $second = $this->makeCompletedOrder($invitee, $plan);

        $this->assertNull($this->service()->grantForOrder($second));
        $this->assertSame(0, InviteReward::count());
    }

    public function test_does_not_grant_twice_for_same_invitee(): void
    {
        $inviter = $this->makeUser();
        $invitee = $this->makeUser(['invite_user_id' => $inviter->id]);
        $order = $this->makeCompletedOrder($invitee, $this->makePlan());

        $this->assertNotNull($this->service()->grantForOrder($order));
        $this->assertNull($this->service()->grantForOrder($order));
        $this->assertSame(1, InviteReward::count());
    }

    public function test_does_not_grant_when_inviter_already_holds_max_unused(): void
    {
        $inviter = $this->makeUser();
        for ($i = 0; $i < InviteRewardService::MAX_HOLD; $i++) {
            $this->makeReward($inviter, ['invitee_user_id' => $this->makeUser()->id]);
        }
        $invitee = $this->makeUser(['invite_user_id' => $inviter->id]);
        $order = $this->makeCompletedOrder($invitee, $this->makePlan());

        $this->assertNull($this->service()->grantForOrder($order));
        $this->assertSame(InviteRewardService::MAX_HOLD, InviteReward::count());
    }

    public function test_used_rewards_do_not_count_towards_hold_limit(): void
    {
        $inviter = $this->makeUser();
        for ($i = 0; $i < InviteRewardService::MAX_HOLD; $i++) {
            $this->makeReward($inviter, [
                'invitee_user_id' => $this->makeUser()->id,
                'status' => InviteReward::STATUS_USED,
            ]);
        }
        $invitee = $this->makeUser(['invite_user_id' => $inviter->id]);
        $order = $this->makeCompletedOrder($invitee, $this->makePlan());

        $this->assertNotNull($this->service()->grantForOrder($order));
    }

    // ---------- 过期 ----------

    public function test_list_summary_exposes_rule_fields_and_next_reward_type(): void
    {
        $monthly = $this->makeUser(['plan_id' => $this->makePlan()->id]);
        $summary = $this->service()->listForUser($monthly)['summary'];
        $this->assertSame(InviteReward::TYPE_RESET, $summary['next_reward_type']);
        $this->assertSame(InviteRewardService::MIN_PAID_AMOUNT, $summary['min_paid_amount']);
        $this->assertSame(InviteRewardService::MAX_HOLD, $summary['max_hold']);

        $traffic = $this->makeUser(['plan_id' => $this->makePlan(['group_id' => 4])->id]);
        $this->assertSame(InviteReward::TYPE_TOPUP, $this->service()->listForUser($traffic)['summary']['next_reward_type']);
    }

    public function test_expire_overdue_only_expires_unused_rewards_past_deadline(): void
    {
        $user = $this->makeUser();
        $overdue = $this->makeReward($user, ['expires_at' => time() - 10]);
        $fresh = $this->makeReward($user, ['expires_at' => time() + 3600]);
        $usedOverdue = $this->makeReward($user, ['expires_at' => time() - 10, 'status' => InviteReward::STATUS_USED]);

        $this->assertSame(1, $this->service()->expireOverdue());

        $this->assertSame(InviteReward::STATUS_EXPIRED, (int) $overdue->fresh()->status);
        $this->assertSame(InviteReward::STATUS_UNUSED, (int) $fresh->fresh()->status);
        $this->assertSame(InviteReward::STATUS_USED, (int) $usedOverdue->fresh()->status);
    }

    public function test_expire_overdue_with_user_id_only_touches_that_user(): void
    {
        $alice = $this->makeUser();
        $bob = $this->makeUser();
        $aliceReward = $this->makeReward($alice, ['expires_at' => time() - 10]);
        $bobReward = $this->makeReward($bob, ['expires_at' => time() - 10]);

        $this->assertSame(1, $this->service()->expireOverdue($alice->id));

        $this->assertSame(InviteReward::STATUS_EXPIRED, (int) $aliceReward->fresh()->status);
        $this->assertSame(InviteReward::STATUS_UNUSED, (int) $bobReward->fresh()->status);
    }

    public function test_expire_command_expires_overdue_rewards(): void
    {
        $reward = $this->makeReward($this->makeUser(), ['expires_at' => time() - 10]);

        $this->artisan('invite-reward:expire')
            ->expectsOutput('Expired 1 invite reward(s).')
            ->assertExitCode(0);

        $this->assertSame(InviteReward::STATUS_EXPIRED, (int) $reward->fresh()->status);
    }

    // ---------- 作废（后台接口） ----------

    public function test_admin_can_void_unused_reward(): void
    {
        $reward = $this->makeReward($this->makeUser());
        Sanctum::actingAs($this->makeUser(['is_admin' => 1]));

        $this->postJson($this->adminUrl('/invite-reward/void'), ['id' => $reward->id])
            ->assertOk()
            ->assertJson(['message' => '已作废']);

        $this->assertSame(InviteReward::STATUS_EXPIRED, (int) $reward->fresh()->status);
    }

    public function test_admin_cannot_void_used_reward(): void
    {
        $reward = $this->makeReward($this->makeUser(), ['status' => InviteReward::STATUS_USED]);
        Sanctum::actingAs($this->makeUser(['is_admin' => 1]));

        $this->postJson($this->adminUrl('/invite-reward/void'), ['id' => $reward->id])
            ->assertStatus(400);

        $this->assertSame(InviteReward::STATUS_USED, (int) $reward->fresh()->status);
    }

    public function test_non_admin_cannot_void_reward(): void
    {
        $reward = $this->makeReward($this->makeUser());
        Sanctum::actingAs($this->makeUser());

        $this->postJson($this->adminUrl('/invite-reward/void'), ['id' => $reward->id])
            ->assertStatus(403);

        $this->assertSame(InviteReward::STATUS_UNUSED, (int) $reward->fresh()->status);
    }

    // ---------- 辅助方法 ----------

    private function service(): InviteRewardService
    {
        return new InviteRewardService();
    }

    private function adminUrl(string $path): string
    {
        $securePath = admin_setting('secure_path', admin_setting('frontend_admin_path', hash('crc32b', config('app.key'))));
        return '/api/v2/' . $securePath . $path;
    }

    private function makeUser(array $overrides = []): User
    {
        $n = ++$this->userSeq;
        return User::create(array_merge([
            'email' => "invite-test-{$n}@example.com",
            'password' => 'password',
            'uuid' => sprintf('00000000-0000-0000-0000-%012d', $n),
            'token' => md5('invite-test-' . $n),
            'balance' => 0,
            'commission_balance' => 0,
            'transfer_enable' => 0,
            'u' => 0,
            'd' => 0,
            'created_at' => time(),
            'updated_at' => time(),
        ], $overrides));
    }

    private function makePlan(array $overrides = []): Plan
    {
        return Plan::create(array_merge([
            'group_id' => null,
            'transfer_enable' => 100,
            'name' => 'Invite Test Plan',
            'speed_limit' => null,
            'show' => 1,
            'sort' => 0,
            'renew' => 1,
            'prices' => [Plan::PERIOD_MONTHLY => 10],
            'reset_traffic_method' => Plan::RESET_TRAFFIC_MONTHLY,
            'capacity_limit' => null,
            'sell' => 1,
            'device_limit' => null,
            'created_at' => time(),
            'updated_at' => time(),
        ], $overrides));
    }

    private function makeCompletedOrder(User $user, Plan $plan, array $overrides = []): Order
    {
        return Order::create(array_merge([
            'user_id' => $user->id,
            'plan_id' => $plan->id,
            'type' => Order::TYPE_NEW_PURCHASE,
            'period' => Plan::PERIOD_MONTHLY,
            'trade_no' => uniqid('invite_', true),
            'total_amount' => 1000,
            'balance_amount' => 0,
            'status' => Order::STATUS_COMPLETED,
            'commission_status' => 0,
            'commission_balance' => 0,
            'created_at' => time(),
            'updated_at' => time(),
        ], $overrides));
    }

    private function makeReward(User $owner, array $overrides = []): InviteReward
    {
        $now = time();
        return InviteReward::create(array_merge([
            'user_id' => $owner->id,
            'invitee_user_id' => null,
            'order_id' => null,
            'type' => InviteReward::TYPE_RESET,
            'amount' => 0,
            'status' => InviteReward::STATUS_UNUSED,
            'created_at' => $now,
            'updated_at' => $now,
            'expires_at' => $now + InviteRewardService::VALID_DAYS * 86400,
            'used_at' => null,
        ], $overrides));
    }
}
