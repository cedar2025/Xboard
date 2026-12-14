<?php

namespace Tests\Feature\Activity;

use App\Http\Controllers\V1\User\ActivityController as UserActivityController;
use App\Http\Controllers\V2\Admin\ActivityController as AdminActivityController;
use App\Models\Activity;
use App\Models\Coupon;
use App\Models\Order;
use App\Models\Plan;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Tests\TestCase;

/**
 * 活动：后台增删改、用户端按时间和人群过滤、关联优惠码的展示与统计、浏览点击计数。
 */
class ActivityTest extends TestCase
{
    use RefreshDatabase;

    private int $seq = 0;
    private Plan $plan;

    protected function setUp(): void
    {
        parent::setUp();
        Cache::flush();
        $this->plan = Plan::create([
            'group_id' => null, 'transfer_enable' => 100, 'name' => '标准', 'show' => 1, 'sort' => 0, 'renew' => 1,
            'prices' => [Plan::PERIOD_MONTHLY => 10], 'sell' => 1, 'created_at' => time(), 'updated_at' => time(),
        ]);
    }

    public function test_admin_save_validates_and_normalizes(): void
    {
        $ctl = app(AdminActivityController::class);
        $res = $ctl->save($this->req($this->payload(['action_type' => 'url', 'action_value' => 'not-a-url'])));
        $this->assertSame(422, $res->getStatusCode());

        $res = $ctl->save($this->req($this->payload([
            'action_type' => 'invite', 'action_value' => '5', 'action_period' => 'year_price', 'plan_ids' => [$this->plan->id, $this->plan->id],
        ])))->getData(true);
        $a = Activity::find($res['data']['id']);
        $this->assertNull($a->action_value, '非套餐 / 链接动作不保存动作值');
        $this->assertNull($a->action_period);
        $this->assertSame([$this->plan->id], $a->plan_ids);

        // 新活动排在最前；排序、显示开关、删除
        $second = $ctl->save($this->req($this->payload(['title' => '第二个'])))->getData(true)['data']['id'];
        $this->assertLessThan($a->fresh()->sort, Activity::find($second)->sort);
        $ctl->sort($this->req(['ids' => [$a->id, $second]]));
        $this->assertSame(0, $a->fresh()->sort);
        $ctl->show($this->req(['id' => $a->id, 'show' => false]));
        $this->assertFalse($a->fresh()->show);
        $ctl->drop($this->req(['id' => $second]));
        $this->assertNull(Activity::find($second));
    }

    public function test_user_sees_activities_by_time_and_audience(): void
    {
        $now = time();
        $this->activity(['title' => '进行中', 'start_at' => $now - 60, 'end_at' => $now + 3600]);
        $this->activity(['title' => '未开始', 'start_at' => $now + 3600, 'end_at' => $now + 7200]);
        $this->activity(['title' => '刚结束', 'start_at' => $now - 7200, 'end_at' => $now - 60]);
        $this->activity(['title' => '早就结束', 'start_at' => $now - 90 * 86400, 'end_at' => $now - 40 * 86400]);
        $this->activity(['title' => '隐藏', 'show' => false]);
        $this->activity(['title' => '只给未订阅', 'audience' => 'none']);
        $this->activity(['title' => '只给过期', 'audience' => 'expired']);
        $this->activity(['title' => '只给其他套餐', 'plan_ids' => [$this->plan->id + 100]]);

        $active = $this->user(['plan_id' => $this->plan->id, 'expired_at' => $now + 86400]);
        $titles = collect($this->fetch($active))->pluck('status', 'title')->all();
        $this->assertSame(['进行中' => 'ongoing', '未开始' => 'upcoming', '刚结束' => 'ended'], $titles);

        $fresh = $this->user();
        $this->assertContains('只给未订阅', collect($this->fetch($fresh))->pluck('title'));
        $this->assertNotContains('只给其他套餐', collect($this->fetch($fresh))->pluck('title'));

        $expired = $this->user(['plan_id' => $this->plan->id, 'expired_at' => $now - 60]);
        $this->assertContains('只给过期', collect($this->fetch($expired))->pluck('title'));
    }

    public function test_coupon_code_and_joined_count(): void
    {
        $now = time();
        $coupon = Coupon::create([
            'code' => 'YEAR80', 'name' => '年付券', 'type' => 2, 'value' => 20, 'show' => 1,
            'started_at' => $now - 60, 'ended_at' => $now + 86400, 'created_at' => $now, 'updated_at' => $now,
        ]);
        $a = $this->activity(['coupon_id' => $coupon->id, 'start_at' => $now - 3600, 'end_at' => $now + 3600, 'action_type' => 'plan', 'action_text' => '领券']);
        $this->activity(['title' => '未开始带券', 'coupon_id' => $coupon->id, 'start_at' => $now + 3600, 'end_at' => $now + 7200, 'action_type' => 'plan', 'action_text' => '领券']);
        $buyer = $this->user();
        $this->order($buyer, ['coupon_id' => $coupon->id, 'total_amount' => 800]);
        $this->order($buyer, ['coupon_id' => $coupon->id, 'total_amount' => 800]);
        $this->order($this->user(), ['coupon_id' => $coupon->id, 'status' => Order::STATUS_CANCELLED]);
        $this->order($this->user(), ['coupon_id' => $coupon->id, 'created_at' => $now - 7200]);

        $list = collect($this->fetch($this->user()))->keyBy('title');
        $this->assertSame('YEAR80', $list[$a->title]['coupon_code']);
        $this->assertSame(1, $list[$a->title]['joined']);
        $this->assertNull($list['未开始带券']['coupon_code'], '未开始的活动不露码');
        $this->assertSame('none', $list['未开始带券']['action_type'], '未开始的活动不给按钮');

        $row = collect(app(AdminActivityController::class)->fetch()->getData(true)['data'])->firstWhere('id', $a->id);
        $this->assertSame(['orders' => 2, 'users' => 1, 'paid' => 1600], $row['effect']);
        $this->assertSame('ongoing', $row['status']);
    }

    public function test_track_counts_once_per_user_per_day(): void
    {
        $a = $this->activity();
        $u = $this->user();
        $ctl = app(UserActivityController::class);
        foreach ([1, 2, 3] as $_) {
            $ctl->track($this->req(['id' => $a->id, 'event' => 'view'], $u));
        }
        $ctl->track($this->req(['id' => $a->id, 'event' => 'click'], $u));
        $ctl->track($this->req(['id' => $a->id, 'event' => 'view'], $this->user()));
        $hidden = $this->activity(['show' => false]);
        $ctl->track($this->req(['id' => $hidden->id, 'event' => 'view'], $u));
        $this->assertSame(2, $a->fresh()->views);
        $this->assertSame(1, $a->fresh()->clicks);
        $this->assertSame(0, $hidden->fresh()->views);
    }

    /** @return array<int, array<string, mixed>> */
    private function fetch(User $user): array
    {
        return app(UserActivityController::class)->fetch($this->req([], $user))->getData(true)['data'];
    }

    private function req(array $data, ?User $user = null): Request
    {
        $r = Request::create('/', 'POST', $data);
        if ($user) {
            $r->setUserResolver(fn () => $user);
        }
        return $r;
    }

    private function payload(array $overrides = []): array
    {
        return array_merge([
            'title' => '年付 8 折', 'type' => 'coupon', 'color' => 'sunset', 'start_at' => time() - 60, 'end_at' => time() + 86400,
            'show' => true, 'home' => true, 'popup' => false, 'audience' => 'all', 'action_type' => 'plan', 'action_text' => '领券购买',
        ], $overrides);
    }

    private function activity(array $overrides = []): Activity
    {
        return Activity::create(array_merge([
            'title' => '活动' . (++$this->seq), 'type' => 'coupon', 'color' => 'sunset', 'start_at' => time() - 60, 'end_at' => time() + 86400,
            'show' => true, 'home' => true, 'popup' => false, 'audience' => 'all', 'action_type' => 'none',
        ], $overrides));
    }

    private function user(array $overrides = []): User
    {
        $n = ++$this->seq;
        return User::create(array_merge([
            'email' => "act-{$n}@example.com", 'password' => 'password',
            'uuid' => sprintf('00000000-0000-0000-0009-%012d', $n), 'token' => md5('act-' . $n),
            'balance' => 0, 'commission_balance' => 0, 'transfer_enable' => 0, 'u' => 0, 'd' => 0,
            'created_at' => time(), 'updated_at' => time(),
        ], $overrides));
    }

    private function order(User $user, array $overrides = []): Order
    {
        return Order::create(array_merge([
            'user_id' => $user->id, 'plan_id' => $this->plan->id, 'type' => Order::TYPE_NEW_PURCHASE,
            'period' => Plan::PERIOD_MONTHLY, 'trade_no' => uniqid('act_', true), 'balance_amount' => 0,
            'status' => Order::STATUS_COMPLETED, 'commission_status' => 0, 'commission_balance' => 0,
            'total_amount' => 1000, 'created_at' => time(), 'updated_at' => time(),
        ], $overrides));
    }
}
