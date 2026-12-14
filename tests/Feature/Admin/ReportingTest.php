<?php

namespace Tests\Feature\Admin;

use App\Http\Controllers\V1\User\NoticeController as UserNoticeController;
use App\Http\Controllers\V2\Admin\CouponController;
use App\Http\Controllers\V2\Admin\MailScheduleController;
use App\Http\Controllers\V2\Admin\UserController;
use App\Http\Requests\Admin\UserSendMail;
use App\Jobs\SendEmailJob;
use App\Models\AdminAuditLog;
use App\Models\CommissionLog;
use App\Models\Coupon;
use App\Models\MailLog;
use App\Models\MailSchedule;
use App\Models\Notice;
use App\Models\Order;
use App\Models\Plan;
use App\Models\Ticket;
use App\Models\TrafficResetLog;
use App\Models\User;
use App\Services\AnalyticsService;
use App\Services\UserTimelineService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Queue;
use Tests\TestCase;

/**
 * 第三档：优惠券效果、用户时间线、月度报表、定时群发与公告定时发布。
 */
class ReportingTest extends TestCase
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

    public function test_coupon_effect_counts_paid_orders_revenue_and_discount(): void
    {
        $c = $this->coupon('SALE');
        $other = $this->coupon('OTHER');
        $a = $this->user();
        $b = $this->user();
        $this->order($a, ['coupon_id' => $c->id, 'total_amount' => 800, 'discount_amount' => 200]);
        $this->order($b, ['coupon_id' => $c->id, 'total_amount' => 0, 'discount_amount' => 1000, 'type' => Order::TYPE_RENEWAL]);
        $this->order($b, ['coupon_id' => $c->id, 'total_amount' => 800, 'discount_amount' => 200, 'status' => Order::STATUS_CANCELLED]);
        $this->order($a, ['total_amount' => 1000]);

        $res = app(CouponController::class)->fetch(Request::create('/', 'GET'))->getData(true);
        $row = collect($res['data'])->firstWhere('id', $c->id);
        $this->assertSame(['orders' => 2, 'paid' => 800, 'discount' => 1200, 'users' => 2, 'new_orders' => 1], $row['effect']);
        $this->assertSame(0, collect($res['data'])->firstWhere('id', $other->id)['effect']['orders']);

        $today = date('Y-m-d');
        $stats = app(CouponController::class)->stats(Request::create('/', 'GET', ['start_date' => $today, 'end_date' => $today]))->getData(true)['data'];
        $this->assertSame(800, $stats['paid']);
        $this->assertSame(1200, $stats['discount']);
        $this->assertEquals(60, $stats['discount_rate']);
        $this->assertSame(44.4, $stats['income_share']);
        $this->assertSame('SALE', $stats['top'][0]['code']);
    }

    public function test_timeline_merges_sources_newest_first(): void
    {
        $now = time();
        $u = $this->user(['created_at' => $now - 10 * 86400]);
        $other = $this->user();
        $this->order($u, ['created_at' => $now - 9 * 86400, 'paid_at' => $now - 9 * 86400, 'total_amount' => 1000, 'trade_no' => 'T1']);
        Ticket::create(['user_id' => $u->id, 'subject' => '连不上', 'level' => 0, 'status' => 0, 'reply_status' => 0, 'created_at' => $now - 5 * 86400, 'updated_at' => $now]);
        TrafficResetLog::create(['user_id' => $u->id, 'reset_type' => TrafficResetLog::TYPE_MANUAL, 'reset_time' => now()->subDays(3), 'old_upload' => 0, 'old_download' => 2 * 1073741824, 'old_total' => 2 * 1073741824, 'new_upload' => 0, 'new_download' => 0, 'new_total' => 0, 'trigger_source' => TrafficResetLog::SOURCE_MANUAL]);
        CommissionLog::create(['invite_user_id' => $u->id, 'user_id' => $other->id, 'trade_no' => 'T2', 'order_amount' => 3000, 'get_amount' => 300, 'created_at' => $now - 2 * 86400, 'updated_at' => $now]);
        MailLog::create(['email' => $u->email, 'subject' => '到期提醒', 'template_name' => 'remindExpire', 'error' => 'boom']);
        $admin = $this->user(['is_admin' => 1]);
        AdminAuditLog::insert([
            ['admin_id' => $admin->id, 'action' => 'user.update', 'method' => 'POST', 'uri' => '/x', 'request_data' => json_encode(['id' => $u->id, 'expired_at' => 1]), 'ip' => '1.1.1.1', 'created_at' => $now - 3600, 'updated_at' => $now],
            ['admin_id' => $admin->id, 'action' => 'user.batchUpdate', 'method' => 'POST', 'uri' => '/x', 'request_data' => json_encode(['scope' => 'selected', 'user_ids' => [$other->id, $u->id], 'action' => 'extend', 'days' => 7]), 'ip' => '1.1.1.1', 'created_at' => $now - 1800, 'updated_at' => $now],
            // 另一个用户的记录，id 里含有这个用户的 id 数字，不能混进来
            ['admin_id' => $admin->id, 'action' => 'user.update', 'method' => 'POST', 'uri' => '/x', 'request_data' => json_encode(['id' => (int) ($u->id . '0')]), 'ip' => '1.1.1.1', 'created_at' => $now - 60, 'updated_at' => $now],
        ]);

        $events = (new UserTimelineService())->build($u);
        $types = array_column($events, 'type');
        $this->assertSame(['mail', 'admin', 'admin', 'commission', 'traffic_reset', 'ticket', 'order', 'register'], $types);
        $this->assertSame('延长到期 7 天', $events[1]['detail']);
        $this->assertStringContainsString('编辑了用户资料', $events[2]['title']);
        $this->assertSame('danger', $events[0]['tone']);
        $this->assertSame('新购 · 标准 · 月付', $events[6]['title']);
        $this->assertSame('T1', $events[6]['ref']);

        $res = app(UserController::class)->timeline(Request::create('/', 'GET', ['id' => $u->id]), new UserTimelineService());
        $this->assertCount(8, $res->getData(true)['data']);
    }

    public function test_monthly_report_splits_income_and_counts_first_payers(): void
    {
        $year = (int) date('Y') - 1;
        $jan = mktime(12, 0, 0, 1, 10, $year);
        $feb = mktime(12, 0, 0, 2, 10, $year);
        $a = $this->user(['created_at' => $jan]);
        $b = $this->user(['created_at' => $feb]);
        $this->order($a, ['created_at' => $jan, 'total_amount' => 1000, 'discount_amount' => 100]);
        $this->order($a, ['created_at' => $feb, 'total_amount' => 1000, 'type' => Order::TYPE_RENEWAL, 'balance_amount' => 300]);
        $this->order($b, ['created_at' => $feb, 'total_amount' => 500, 'type' => Order::TYPE_RESET_TRAFFIC]);
        $this->order($b, ['created_at' => $feb, 'total_amount' => 900, 'status' => Order::STATUS_CANCELLED]);
        CommissionLog::create(['invite_user_id' => $a->id, 'user_id' => $b->id, 'trade_no' => 'x', 'order_amount' => 500, 'get_amount' => 50, 'created_at' => $feb, 'updated_at' => $feb]);

        $rows = (new AnalyticsService())->monthly($year);
        $this->assertCount(12, $rows);
        $this->assertSame(['month' => "{$year}-01", 'income' => 1000, 'new' => 1000, 'renew' => 0, 'upgrade' => 0, 'reset' => 0, 'orders' => 1, 'paying_users' => 1, 'first_payers' => 1, 'registered' => 1, 'discount' => 100, 'balance' => 0, 'commission' => 0, 'net' => 1000], $rows[0]);
        $this->assertSame(1500, $rows[1]['income']);
        $this->assertSame(1000, $rows[1]['renew']);
        $this->assertSame(500, $rows[1]['reset']);
        $this->assertSame(1, $rows[1]['first_payers']);
        $this->assertSame(2, $rows[1]['paying_users']);
        $this->assertSame(300, $rows[1]['balance']);
        $this->assertSame(1450, $rows[1]['net']);
        $this->assertSame(0, $rows[2]['income']);
    }

    public function test_scheduled_mail_is_stored_sent_when_due_and_can_be_cancelled(): void
    {
        Queue::fake([SendEmailJob::class]);
        $a = $this->user(['plan_id' => $this->plan->id]);
        $this->user();
        $controller = app(UserController::class);

        $tooSoon = $controller->sendMail($this->mailRequest(['scope' => 'selected', 'user_ids' => [$a->id], 'send_at' => time() + 10]));
        $this->assertSame(422, $tooSoon->getStatusCode());

        $res = $controller->sendMail($this->mailRequest(['scope' => 'all', 'send_at' => time() + 3600, 'scope_text' => '全部用户']));
        $id = $res->getData(true)['data']['scheduled_id'];
        $cancelMe = $controller->sendMail($this->mailRequest(['scope' => 'selected', 'user_ids' => [$a->id], 'send_at' => time() + 7200]))->getData(true)['data']['scheduled_id'];
        Queue::assertNotPushed(SendEmailJob::class);

        $this->artisan('mail:send-scheduled')->assertSuccessful();
        Queue::assertNotPushed(SendEmailJob::class);

        $this->assertSame(200, app(MailScheduleController::class)->cancel(Request::create('/', 'POST', ['id' => $cancelMe]))->getStatusCode());
        $this->assertSame(400, app(MailScheduleController::class)->cancel(Request::create('/', 'POST', ['id' => $cancelMe]))->getStatusCode());

        MailSchedule::query()->update(['send_at' => time() - 1]);
        $this->artisan('mail:send-scheduled')->assertSuccessful();
        Queue::assertPushed(SendEmailJob::class, 2);
        $this->assertSame(MailSchedule::STATUS_SENT, MailSchedule::find($id)->status);
        $this->assertSame(2, MailSchedule::find($id)->sent_count);
        $this->assertSame(MailSchedule::STATUS_CANCELLED, MailSchedule::find($cancelMe)->status);

        // 再跑一次不会重复发
        $this->artisan('mail:send-scheduled')->assertSuccessful();
        Queue::assertPushed(SendEmailJob::class, 2);

        $list = app(MailScheduleController::class)->fetch()->getData(true)['data'];
        $this->assertSame('全部用户', collect($list)->firstWhere('id', $id)['scope_text']);
    }

    public function test_notice_publish_at_hides_notice_until_due(): void
    {
        Notice::create(['title' => '现在', 'content' => 'x', 'show' => 1]);
        Notice::create(['title' => '以后', 'content' => 'x', 'show' => 1, 'publish_at' => time() + 3600]);
        Notice::create(['title' => '到点了', 'content' => 'x', 'show' => 1, 'publish_at' => time() - 10]);
        $res = app(UserNoticeController::class)->fetch(Request::create('/', 'GET'));
        $titles = collect(json_decode($res->getContent(), true)['data'])->pluck('title')->sort()->values()->all();
        $this->assertSame(['到点了', '现在'], $titles);
    }

    private function mailRequest(array $params): UserSendMail
    {
        $req = UserSendMail::create('/', 'POST', array_merge(['subject' => '活动', 'content' => '你好'], $params));
        $req->setContainer(app())->setRedirector(app('redirect'));
        $req->validateResolved();
        return $req;
    }

    private function coupon(string $code): Coupon
    {
        return Coupon::create([
            'code' => $code, 'name' => $code . ' 券', 'type' => 1, 'value' => 200, 'show' => 1,
            'started_at' => time() - 60, 'ended_at' => time() + 86400, 'created_at' => time(), 'updated_at' => time(),
        ]);
    }

    private function user(array $overrides = []): User
    {
        $n = ++$this->seq;
        return User::create(array_merge([
            'email' => "rep-{$n}@example.com", 'password' => 'password',
            'uuid' => sprintf('00000000-0000-0000-0003-%012d', $n), 'token' => md5('rep-' . $n),
            'balance' => 0, 'commission_balance' => 0, 'transfer_enable' => 0, 'u' => 0, 'd' => 0,
            'created_at' => time(), 'updated_at' => time(),
        ], $overrides));
    }

    private function order(User $user, array $overrides = []): Order
    {
        return Order::create(array_merge([
            'user_id' => $user->id, 'plan_id' => $this->plan->id, 'type' => Order::TYPE_NEW_PURCHASE,
            'period' => Plan::PERIOD_MONTHLY, 'trade_no' => uniqid('rep_', true), 'balance_amount' => 0,
            'status' => Order::STATUS_COMPLETED, 'commission_status' => 0, 'commission_balance' => 0,
            'total_amount' => 1000, 'created_at' => time(), 'updated_at' => time(),
        ], $overrides));
    }
}
