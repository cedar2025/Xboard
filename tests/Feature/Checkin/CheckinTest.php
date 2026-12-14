<?php

namespace Tests\Feature\Checkin;

use App\Exceptions\ApiException;
use App\Http\Controllers\V2\Admin\CheckinController as AdminCheckinController;
use App\Models\CheckinLog;
use App\Models\Plan;
use App\Models\User;
use App\Services\CheckinService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Tests\TestCase;

/**
 * 每日签到：资格判断、连续天数与阶梯循环、抵扣已用流量、重复签到、后台设置。
 */
class CheckinTest extends TestCase
{
    use RefreshDatabase;

    private const MB = 1048576;
    private int $seq = 0;
    private Plan $plan;
    private CheckinService $service;

    protected function setUp(): void
    {
        parent::setUp();
        Cache::flush();
        $this->plan = Plan::create([
            'group_id' => null, 'transfer_enable' => 100, 'name' => '标准', 'show' => 1, 'sort' => 0, 'renew' => 1,
            'prices' => [Plan::PERIOD_MONTHLY => 10], 'sell' => 1, 'created_at' => time(), 'updated_at' => time(),
        ]);
        $this->service = app(CheckinService::class);
        admin_setting([
            CheckinService::SETTING_ENABLE => 1,
            CheckinService::SETTING_REWARDS => '100,200,300',
            CheckinService::SETTING_PLAN_IDS => '0',
        ]);
    }

    public function test_only_active_subscribers_in_allowed_plans_can_checkin(): void
    {
        $this->assertSame('no_plan', $this->service->status($this->user(['plan_id' => null]))['reason']);
        $expired = $this->user(['expired_at' => time() - 10]);
        $this->assertSame('no_plan', $this->service->status($expired)['reason']);
        $this->assertCheckinFails($expired, '开通订阅后即可签到');

        admin_setting([CheckinService::SETTING_PLAN_IDS => (string) ($this->plan->id + 1)]);
        $this->assertSame('plan_not_allowed', $this->service->status($this->user())['reason']);

        admin_setting([CheckinService::SETTING_PLAN_IDS => '0', CheckinService::SETTING_ENABLE => 0]);
        $status = $this->service->status($this->user());
        $this->assertFalse($status['enable']);
        $this->assertFalse($status['can_checkin']);
    }

    public function test_checkin_deducts_used_traffic_and_blocks_second_time(): void
    {
        $user = $this->user(['u' => 50 * self::MB, 'd' => 500 * self::MB]);
        $before = $this->service->status($user);
        $this->assertTrue($before['can_checkin']);
        $this->assertSame(100, $before['today_reward_mb']);
        $this->assertSame(['today', 'todo', 'todo'], array_column($before['days'], 'state'));

        $res = $this->service->checkin($user);
        $this->assertSame(1, $res['streak']);
        $this->assertSame(100.0, (float) $res['granted_mb']);
        $user->refresh();
        $this->assertSame(50 * self::MB, (int) $user->u, '先扣下行，下行够就不动上行');
        $this->assertSame(400 * self::MB, (int) $user->d);
        $this->assertTrue($res['status']['checked_today']);
        $this->assertSame(['done_today', 'todo', 'todo'], array_column($res['status']['days'], 'state'));

        $this->assertCheckinFails($user, '今天已经签到过了');
        $this->assertSame(1, CheckinLog::where('user_id', $user->id)->count());
    }

    public function test_streak_continues_from_yesterday_and_cycles_tiers(): void
    {
        $user = $this->user(['u' => 0, 'd' => 1024 * self::MB]);
        $this->log($user, date('Y-m-d', strtotime('-1 day', strtotime(date('Y-m-d')))), 3);
        $status = $this->service->status($user);
        $this->assertSame(3, $status['streak']);
        $this->assertSame(100, $status['today_reward_mb'], '第 4 天回到第 1 档');

        $res = $this->service->checkin($user);
        $this->assertSame(4, $res['streak']);
        $this->assertSame(100, $res['reward_mb']);

        // 断签：前天签过、昨天没签，从第 1 天重新算
        $other = $this->user(['d' => 1024 * self::MB]);
        $this->log($other, date('Y-m-d', strtotime('-2 day', strtotime(date('Y-m-d')))), 5);
        $this->assertSame(1, $this->service->checkin($other)['streak']);
    }

    public function test_reward_is_capped_by_used_traffic(): void
    {
        $user = $this->user(['u' => 10 * self::MB, 'd' => 20 * self::MB]);
        $res = $this->service->checkin($user);
        $this->assertSame(30.0, (float) $res['granted_mb']);
        $this->assertStringContainsString('已全部抵扣', $res['message']);
        $user->refresh();
        $this->assertSame(0, (int) $user->u + (int) $user->d);
        $log = CheckinLog::first();
        $this->assertSame(100 * self::MB, $log->reward_bytes);
        $this->assertSame(30 * self::MB, $log->granted_bytes);
    }

    public function test_admin_config_and_stats(): void
    {
        $ctl = app(AdminCheckinController::class);
        $res = $ctl->saveConfig($this->req(['enable' => true, 'rewards' => [50, 80], 'plan_ids' => [$this->plan->id, $this->plan->id]]));
        $this->assertSame(['enable' => true, 'rewards' => [50, 80], 'plan_ids' => [$this->plan->id]], $res->getData(true)['data']);

        try {
            $ctl->saveConfig($this->req(['enable' => true, 'rewards' => array_fill(0, 8, 10), 'plan_ids' => []]));
            $this->fail('超过 7 档应当校验失败');
        } catch (\Illuminate\Validation\ValidationException $e) {
            $this->assertSame('最多 7 档奖励', $e->getMessage());
        }

        $this->service->checkin($this->user(['d' => 500 * self::MB]));
        $stats = $ctl->stats()->getData(true)['data'];
        $this->assertSame(1, $stats['today']);
        $this->assertSame(50.0, (float) $stats['today_granted_mb']);
        $this->assertCount(7, $stats['series']);

        $logs = $ctl->logs($this->req(['keyword' => 'chk-']))->getData(true);
        $this->assertSame(1, $logs['total']);
    }

    private function assertCheckinFails(User $user, string $message): void
    {
        try {
            $this->service->checkin($user);
            $this->fail('应当签到失败');
        } catch (ApiException $e) {
            $this->assertSame($message, $e->getMessage());
        }
    }

    private function log(User $user, string $date, int $streak): void
    {
        CheckinLog::create(['user_id' => $user->id, 'date' => $date, 'streak' => $streak, 'reward_bytes' => 0, 'granted_bytes' => 0]);
    }

    private function req(array $data): Request
    {
        return Request::create('/', 'POST', $data);
    }

    private function user(array $overrides = []): User
    {
        $n = ++$this->seq;
        return User::create(array_merge([
            'email' => "chk-{$n}@example.com", 'password' => 'password',
            'uuid' => sprintf('00000000-0000-0000-0010-%012d', $n), 'token' => md5('chk-' . $n),
            'balance' => 0, 'commission_balance' => 0, 'transfer_enable' => 0, 'u' => 0, 'd' => 0,
            'plan_id' => $this->plan->id, 'expired_at' => time() + 86400,
            'created_at' => time(), 'updated_at' => time(),
        ], $overrides));
    }
}
