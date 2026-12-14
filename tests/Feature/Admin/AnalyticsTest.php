<?php

namespace Tests\Feature\Admin;

use App\Http\Controllers\V2\Admin\AnalyticsController;
use App\Models\CommissionLog;
use App\Models\Order;
use App\Models\Payment;
use App\Models\Plan;
use App\Models\User;
use App\Services\AnalyticsService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Tests\TestCase;

/**
 * 经营分析的统计口径：只算实付 > 0 的付费订单；续费、流失、转化、留存的定义见 AnalyticsService。
 */
class AnalyticsTest extends TestCase
{
    use RefreshDatabase;

    private int $seq = 0;
    private int $now;
    private Plan $plan;
    private Payment $payment;
    private array $u = [];

    protected function setUp(): void
    {
        parent::setUp();
        Cache::flush();
        $this->now = time();
        $this->plan = Plan::create([
            'group_id' => null, 'transfer_enable' => 100, 'name' => '标准', 'show' => 1, 'sort' => 0, 'renew' => 1,
            'prices' => [Plan::PERIOD_MONTHLY => 10], 'sell' => 1, 'created_at' => time(), 'updated_at' => time(),
        ]);
        $this->payment = Payment::create([
            'uuid' => 'pay-1', 'payment' => 'EPay', 'name' => '支付宝', 'config' => [], 'enable' => 1,
            'created_at' => time(), 'updated_at' => time(),
        ]);

        $d = 86400;
        // 老客：40 天前首购，10 天前续费，2 天前买了流量重置包；20 天后到期
        $this->u[1] = $this->user(['created_at' => $this->now - 40 * $d, 'plan_id' => $this->plan->id, 'expired_at' => $this->now + 20 * $d]);
        $this->order($this->u[1], ['created_at' => $this->now - 40 * $d, 'total_amount' => 1000]);
        $this->order($this->u[1], ['created_at' => $this->now - 10 * $d, 'total_amount' => 1000, 'type' => Order::TYPE_RENEWAL, 'payment_id' => $this->payment->id]);
        $this->order($this->u[1], ['created_at' => $this->now - 2 * $d, 'total_amount' => 500, 'type' => Order::TYPE_RESET_TRAFFIC, 'period' => Plan::PERIOD_RESET_TRAFFIC]);
        // 新客：5 天前注册并首购；3 天后到期，开了到期提醒
        $this->u[2] = $this->user(['created_at' => $this->now - 5 * $d, 'plan_id' => $this->plan->id, 'expired_at' => $this->now + 3 * $d, 'remind_expire' => 1]);
        $this->order($this->u[2], ['created_at' => $this->now - 5 * $d, 'total_amount' => 2000, 'payment_id' => $this->payment->id]);
        // 只注册没付款；另有已取消订单和 0 元单，都不算
        $this->u[3] = $this->user(['created_at' => $this->now - 5 * $d]);
        $this->order($this->u[3], ['created_at' => $this->now - 3 * $d, 'total_amount' => 9999, 'status' => Order::STATUS_CANCELLED]);
        $this->order($this->u[3], ['created_at' => $this->now - 3 * $d, 'total_amount' => 0]);
        // 流失：100 天前付过款，10 天前到期至今没续
        $this->u[4] = $this->user(['created_at' => $this->now - 100 * $d, 'plan_id' => $this->plan->id, 'expired_at' => $this->now - 10 * $d]);
        $this->order($this->u[4], ['created_at' => $this->now - 100 * $d, 'total_amount' => 1500]);
        // 封禁的过期用户不算流失
        $this->u[5] = $this->user(['created_at' => $this->now - 100 * $d, 'plan_id' => $this->plan->id, 'expired_at' => $this->now - 5 * $d, 'banned' => 1]);
        $this->order($this->u[5], ['created_at' => $this->now - 100 * $d, 'total_amount' => 800]);

        CommissionLog::create(['invite_user_id' => $this->u[1]->id, 'user_id' => $this->u[2]->id, 'trade_no' => 'x', 'order_amount' => 2000, 'get_amount' => 100, 'created_at' => $this->now - 3 * $d, 'updated_at' => $this->now]);
    }

    public function test_overview_counts_only_paid_orders_and_splits_by_type_plan_payment(): void
    {
        [$start, $end] = $this->last30Days();
        $data = (new AnalyticsService())->overview($start, $end);

        $c = $data['current'];
        $this->assertSame(3500, $c['income']);
        $this->assertSame(3, $c['order_count']);
        $this->assertSame(2, $c['paying_users']);
        $this->assertSame(1750, $c['arpu']);
        $this->assertSame(2, $c['registered']);
        $this->assertSame(1, $c['converted']);
        $this->assertSame(50.0, $c['conversion_rate']);
        $this->assertSame(100, $c['commission']);
        $this->assertSame(2.9, $c['commission_rate']);
        $this->assertSame(1, $c['renewed']);
        $this->assertSame(1, $c['churned']);
        $this->assertSame(50.0, $c['renewal_rate']);

        $this->assertSame(1000, $data['previous']['income']);

        $this->assertCount(30, $data['daily']);
        $sum = fn ($k) => array_sum(array_column($data['daily'], $k));
        $this->assertSame([2000, 1000, 0, 500], [$sum('new'), $sum('renew'), $sum('upgrade'), $sum('reset')]);

        $plans = collect($data['by_plan'])->keyBy('name');
        $this->assertSame(3000, $plans['标准']['amount']);
        $this->assertSame(Plan::PERIOD_MONTHLY, $plans['标准']['period']);
        $this->assertSame(500, $plans['流量重置包']['amount']);

        $pays = collect($data['by_payment'])->keyBy('name');
        $this->assertSame(3000, $pays['支付宝']['amount']);
        $this->assertSame(500, $pays['余额或后台开通']['amount']);
    }

    public function test_churn_list_has_paid_users_still_expired_sorted_by_spending(): void
    {
        $service = new AnalyticsService();
        $list = $service->churnList(30, 1, 10);

        $this->assertSame(1, $list['total']);
        $row = $list['data'][0];
        $this->assertSame($this->u[4]->id, $row['id']);
        $this->assertSame('标准', $row['plan_name']);
        $this->assertSame(1500, $row['total_paid']);
        $this->assertSame(1, $row['paid_count']);
        $this->assertSame([$this->u[4]->id], $service->churnIds(30));
    }

    public function test_expiry_calendar_counts_upcoming_expirations(): void
    {
        $cal = (new AnalyticsService())->expiryCalendar(30);

        $this->assertCount(30, $cal['days']);
        $this->assertSame(2, array_sum(array_column($cal['days'], 'count')));
        $byDate = collect($cal['days'])->pluck('count', 'date');
        $this->assertSame(1, $byDate[date('Y-m-d', $this->now + 20 * 86400)]);
        $this->assertSame(1, $cal['within_7']);
        $this->assertSame(1, $cal['within_7_remind']);
    }

    public function test_coverage_extends_on_early_renewal_and_restarts_after_lapse(): void
    {
        $t = strtotime('2026-01-10 12:00:00');
        $grace = AnalyticsService::RENEW_GRACE_SECONDS;
        $service = new AnalyticsService();

        // 到期前续费：从原到期日顺延
        $iv = $service->coverage([
            ['created_at' => $t, 'period' => 'monthly'],
            ['created_at' => strtotime('2026-02-05 12:00:00'), 'period' => 'month_price'],
        ]);
        $this->assertSame([[$t, strtotime('2026-03-10 12:00:00') + $grace]], $iv);

        // 过期很久后再买：另起一段；流量重置包不影响有效期
        $iv = $service->coverage([
            ['created_at' => $t, 'period' => 'monthly'],
            ['created_at' => strtotime('2026-02-20 12:00:00'), 'period' => 'reset_traffic'],
            ['created_at' => strtotime('2026-04-01 00:00:00'), 'period' => 'quarterly'],
        ]);
        $this->assertSame([
            [$t, strtotime('2026-02-10 12:00:00') + $grace],
            [strtotime('2026-04-01 00:00:00'), strtotime('2026-07-01 00:00:00') + $grace],
        ], $iv);
    }

    public function test_cohorts_report_share_still_active_after_k_months(): void
    {
        $cohorts = (new AnalyticsService())->cohorts(6);
        $this->assertCount(6, $cohorts);
        $month = collect($cohorts)->firstWhere('month', date('Y-m', $this->now - 40 * 86400));
        $this->assertNotNull($month);
        $this->assertSame(1, $month['users']);
        $this->assertSame(100.0, $month['rates']['1']);
        $this->assertNull($month['rates']['3']);
    }

    public function test_overview_rejects_range_over_one_year(): void
    {
        $controller = app(AnalyticsController::class);
        $res = $controller->overview(Request::create('/', 'GET', ['start_date' => '2024-01-01', 'end_date' => '2025-06-01']));
        $this->assertSame(422, $res->getStatusCode());

        $res = $controller->overview(Request::create('/', 'GET', ['start_date' => date('Y-m-d', strtotime('-6 days')), 'end_date' => date('Y-m-d')]));
        $this->assertSame(200, $res->getStatusCode());
        $this->assertCount(7, $res->getData(true)['data']['daily']);
    }

    private function last30Days(): array
    {
        $end = strtotime('tomorrow');
        return [strtotime('-30 days', $end), $end];
    }

    private function user(array $overrides = []): User
    {
        $n = ++$this->seq;
        return User::create(array_merge([
            'email' => "analytics-{$n}@example.com", 'password' => 'password',
            'uuid' => sprintf('00000000-0000-0000-0000-%012d', $n), 'token' => md5('analytics-' . $n),
            'balance' => 0, 'commission_balance' => 0, 'transfer_enable' => 0, 'u' => 0, 'd' => 0,
            'updated_at' => time(),
        ], $overrides));
    }

    private function order(User $user, array $overrides = []): Order
    {
        return Order::create(array_merge([
            'user_id' => $user->id, 'plan_id' => $this->plan->id, 'type' => Order::TYPE_NEW_PURCHASE,
            'period' => Plan::PERIOD_MONTHLY, 'trade_no' => uniqid('an_', true), 'balance_amount' => 0,
            'status' => Order::STATUS_COMPLETED, 'commission_status' => 0, 'commission_balance' => 0,
            'updated_at' => time(),
        ], $overrides));
    }
}
