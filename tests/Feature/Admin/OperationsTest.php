<?php

namespace Tests\Feature\Admin;

use App\Http\Controllers\V2\Admin\CommissionController;
use App\Http\Controllers\V2\Admin\MailLogController;
use App\Models\CommissionLog;
use App\Models\MailLog;
use App\Models\Order;
use App\Models\Plan;
use App\Models\Server;
use App\Models\ServerOnlineLog;
use App\Models\StatServer;
use App\Models\Ticket;
use App\Models\User;
use App\Services\AlertService;
use App\Services\AnalyticsService;
use App\Services\ServerTrendService;
use App\Utils\CacheKey;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Tests\TestCase;

/**
 * 第二档：转化漏斗、佣金管理、节点趋势、邮件记录、告警中心。
 */
class OperationsTest extends TestCase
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

    public function test_funnel_splits_invited_and_organic_users(): void
    {
        $d = 86400;
        $now = time();
        $inviter = $this->user(['created_at' => $now - 90 * $d]);
        // 自然注册：当天付款，之后又续费一次
        $a = $this->user(['created_at' => $now - 10 * $d]);
        $this->order($a, ['created_at' => $now - 10 * $d + 3600, 'total_amount' => 1000]);
        $this->order($a, ['created_at' => $now - 2 * $d, 'total_amount' => 1000, 'type' => Order::TYPE_RENEWAL]);
        // 自然注册未付款（只有取消单）
        $b = $this->user(['created_at' => $now - 9 * $d]);
        $this->order($b, ['created_at' => $now - 9 * $d, 'total_amount' => 1000, 'status' => Order::STATUS_CANCELLED]);
        // 邀请注册：第 9 天才付款
        $c = $this->user(['created_at' => $now - 12 * $d, 'invite_user_id' => $inviter->id]);
        $this->order($c, ['created_at' => $now - 3 * $d, 'total_amount' => 500]);

        $end = strtotime('tomorrow');
        $data = (new AnalyticsService())->funnel(strtotime('-30 days', $end), $end);

        $this->assertSame(['registered' => 3, 'paid' => 2, 'paid_7d' => 1, 'repeat' => 1], $data['groups']['all']);
        $this->assertSame(['registered' => 1, 'paid' => 1, 'paid_7d' => 0, 'repeat' => 0], $data['groups']['invite']);
        $this->assertSame(['registered' => 2, 'paid' => 1, 'paid_7d' => 1, 'repeat' => 1], $data['groups']['organic']);
        $this->assertSame(50.0, $data['same_day_share']);
        $this->assertCount(30, $data['daily']);
        $this->assertSame(3, array_sum(array_column($data['daily'], 'registered')));
        $this->assertSame(2, array_sum(array_column($data['daily'], 'converted')));
    }

    public function test_commission_stats_and_batch_update_only_touch_pending_completed_orders(): void
    {
        $inviter = $this->user();
        $invitee = $this->user(['invite_user_id' => $inviter->id]);
        $ok = $this->order($invitee, ['total_amount' => 1000, 'invite_user_id' => $inviter->id, 'commission_balance' => 100]);
        $processing = $this->order($invitee, ['total_amount' => 1000, 'invite_user_id' => $inviter->id, 'commission_balance' => 100, 'status' => Order::STATUS_PROCESSING]);
        $done = $this->order($invitee, ['total_amount' => 1000, 'invite_user_id' => $inviter->id, 'commission_balance' => 100, 'commission_status' => 2]);
        CommissionLog::create(['invite_user_id' => $inviter->id, 'user_id' => $invitee->id, 'trade_no' => $done->trade_no, 'order_amount' => 1000, 'get_amount' => 100, 'created_at' => time(), 'updated_at' => time()]);

        $c = app(CommissionController::class);
        $today = date('Y-m-d');
        $stats = $c->stats(Request::create('/', 'GET', ['start_date' => $today, 'end_date' => $today]))->getData(true)['data'];
        $this->assertSame(100, $stats['paid']);
        $this->assertSame(3000, $stats['income']);
        $this->assertSame(2, $stats['pending_count']);
        $this->assertSame($inviter->email, $stats['top'][0]['email']);

        $logs = $c->logs(Request::create('/', 'GET', ['email' => $invitee->email]))->getData(true);
        $this->assertSame(1, $logs['total']);
        $this->assertSame($inviter->email, $logs['data'][0]['inviter_email']);

        $pending = $c->pending(Request::create('/', 'GET'))->getData(true);
        $this->assertSame(2, $pending['total']);

        $res = $c->batchUpdate(Request::create('/', 'POST', ['ids' => [$ok->id, $processing->id, $done->id], 'commission_status' => 1]))->getData(true)['data'];
        $this->assertSame(['updated' => 1, 'skipped' => 2], $res);
        $this->assertSame(1, (int) $ok->fresh()->commission_status);
        $this->assertSame(0, (int) $processing->fresh()->commission_status);
        $this->assertSame(2, (int) $done->fresh()->commission_status);
    }

    public function test_sample_online_and_trend_overview(): void
    {
        $up = $this->server('香港 01', ['transfer_enable' => 1000, 'u' => 600, 'd' => 350]);
        $down = $this->server('日本 01');
        $off = $this->server('停用', ['enabled' => false]);
        $up->forceFill(['last_check_at' => time()])->save();
        Cache::put(CacheKey::get('SERVER_VMESS_LAST_CHECK_AT', $up->id), time());
        Cache::put(CacheKey::get('SERVER_VMESS_ONLINE_USER', $up->id), 7);

        $this->artisan('server:sample-online')->assertSuccessful();
        $this->artisan('server:sample-online')->assertSuccessful();
        $this->assertSame(2, ServerOnlineLog::count());
        $this->assertSame(0, ServerOnlineLog::where('server_id', $off->id)->count());
        ServerOnlineLog::insert(['server_id' => $up->id, 'online' => 1, 'is_online' => true, 'recorded_at' => time() - 31 * 86400]);
        $this->artisan('server:sample-online')->assertSuccessful();
        $this->assertSame(2, ServerOnlineLog::count());

        $today = strtotime('today');
        StatServer::create(['server_id' => $up->id, 'server_type' => 'vmess', 'u' => 10, 'd' => 20, 'record_type' => 'd', 'record_at' => $today]);
        StatServer::create(['server_id' => $up->id, 'server_type' => 'vmess', 'u' => 1, 'd' => 2, 'record_type' => 'd', 'record_at' => strtotime('-3 days', $today)]);

        $nodes = collect((new ServerTrendService())->overview()['nodes'])->keyBy('id');
        $n = $nodes[$up->id];
        $this->assertSame(7, $n['online']);
        $this->assertSame(7, $n['online_24h'][23]);
        $this->assertSame(30, $n['traffic_today']);
        $this->assertSame(33, $n['traffic_7d']);
        $this->assertCount(14, $n['traffic_14d']);
        $this->assertSame(30, end($n['traffic_14d']));
        $this->assertSame(0, $n['offline_minutes_7d']);
        $this->assertSame(5, $nodes[$down->id]['offline_minutes_7d']);
    }

    public function test_mail_log_list_and_stats(): void
    {
        MailLog::create(['email' => 'a@example.com', 'subject' => '验证码', 'template_name' => 'verify', 'error' => null]);
        MailLog::create(['email' => 'b@example.com', 'subject' => '验证码', 'template_name' => 'verify', 'error' => 'SMTP timeout']);
        MailLog::create(['email' => 'a@example.com', 'subject' => '到期提醒', 'template_name' => 'remindExpire', 'error' => null]);

        $c = app(MailLogController::class);
        $this->assertSame(3, $c->fetch(Request::create('/', 'GET'))->getData(true)['total']);
        $failed = $c->fetch(Request::create('/', 'GET', ['failed' => 1]))->getData(true);
        $this->assertSame(1, $failed['total']);
        $this->assertSame('SMTP timeout', $failed['data'][0]['error']);
        $this->assertSame(2, $c->fetch(Request::create('/', 'GET', ['email' => 'a@']))->getData(true)['total']);

        $stats = $c->stats()->getData(true)['data'];
        $this->assertSame(3, $stats['sent_24h']);
        $this->assertSame(1, $stats['failed_24h']);
        $this->assertSame(['template_name' => 'verify', 'total' => 2, 'failed' => 1], $stats['templates'][0]);
        $this->assertSame('SMTP timeout', $stats['last_error']['error']);
    }

    public function test_alerts_collect_problems_ordered_by_level(): void
    {
        Cache::put(CacheKey::get('SCHEDULE_LAST_CHECK_AT', null), time());
        $s = $this->server('香港 01', ['transfer_enable' => 1000, 'u' => 500, 'd' => 450]);
        $s->forceFill(['last_check_at' => time() - 3600])->save();
        $this->server('从未上线'); // 没有心跳记录的节点不报掉线
        MailLog::create(['email' => 'a@example.com', 'subject' => 's', 'template_name' => 'verify', 'error' => 'boom']);
        MailLog::create(['email' => 'b@example.com', 'subject' => 's', 'template_name' => 'verify', 'error' => null]);
        MailLog::create(['email' => 'c@example.com', 'subject' => 's', 'template_name' => 'verify', 'error' => null]);
        $u = $this->user();
        Ticket::create(['user_id' => $u->id, 'subject' => '连不上', 'level' => 0, 'status' => 0, 'reply_status' => 0, 'created_at' => time() - 2 * 86400, 'updated_at' => time() - 2 * 86400]);
        Ticket::create(['user_id' => $u->id, 'subject' => '新的', 'level' => 0, 'status' => 0, 'reply_status' => 0, 'created_at' => time(), 'updated_at' => time()]);

        $alerts = collect((new AlertService())->all())->keyBy('key');
        $this->assertFalse($alerts->has('schedule'));
        $this->assertSame('danger', $alerts['server_offline']['level']);
        $this->assertSame(['香港 01（1 小时前掉线）'], $alerts['server_offline']['items']);
        $this->assertSame(['香港 01 已用 95%'], $alerts['server_traffic']['items']);
        $this->assertSame('warning', $alerts['mail_failed']['level']);
        $this->assertSame(1, $alerts['ticket_waiting']['count']);
        $this->assertFalse($alerts->has('commission_pending'));

        $levels = $alerts->pluck('level')->values()->all();
        $sorted = $levels;
        usort($sorted, fn ($a, $b) => ['danger' => 0, 'warning' => 1, 'info' => 2][$a] <=> ['danger' => 0, 'warning' => 1, 'info' => 2][$b]);
        $this->assertSame($sorted, $levels);

        Cache::forget(CacheKey::get('SCHEDULE_LAST_CHECK_AT', null));
        $this->assertSame('schedule', (new AlertService())->all()[0]['key']);
    }

    private function server(string $name, array $overrides = []): Server
    {
        static $sort = 0;
        return Server::create(array_merge([
            'name' => $name, 'type' => Server::TYPE_VMESS, 'host' => '127.0.0.1', 'port' => 443, 'server_port' => 443,
            'rate' => '1', 'group_ids' => ['1'], 'show' => true, 'sort' => ++$sort, 'enabled' => true, 'protocol_settings' => [],
        ], $overrides));
    }

    private function user(array $overrides = []): User
    {
        $n = ++$this->seq;
        return User::create(array_merge([
            'email' => "ops-{$n}@example.com", 'password' => 'password',
            'uuid' => sprintf('00000000-0000-0000-0002-%012d', $n), 'token' => md5('ops-' . $n),
            'balance' => 0, 'commission_balance' => 0, 'transfer_enable' => 0, 'u' => 0, 'd' => 0,
            'created_at' => time(), 'updated_at' => time(),
        ], $overrides));
    }

    private function order(User $user, array $overrides = []): Order
    {
        return Order::create(array_merge([
            'user_id' => $user->id, 'plan_id' => $this->plan->id, 'type' => Order::TYPE_NEW_PURCHASE,
            'period' => Plan::PERIOD_MONTHLY, 'trade_no' => uniqid('ops_', true), 'balance_amount' => 0,
            'status' => Order::STATUS_COMPLETED, 'commission_status' => 0, 'commission_balance' => 0,
            'total_amount' => 1000, 'created_at' => time(), 'updated_at' => time(),
        ], $overrides));
    }
}
