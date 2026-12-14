<?php

namespace Tests\Feature\Console;

use App\Jobs\SendTelegramJob;
use App\Models\Plan;
use App\Models\User;
use App\Services\TelegramRemindService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Queue;
use Tests\TestCase;

class TelegramRemindTest extends TestCase
{
    use RefreshDatabase;

    private int $now;

    protected function setUp(): void
    {
        parent::setUp();
        $this->now = 1800000000;
    }

    public function test_sends_advance_and_same_day_reminders_once_per_cycle(): void
    {
        Queue::fake();
        $plan = $this->makePlan();
        $advance = $this->makeUser($plan, $this->now + 2 * 86400 + 600, 111);
        $today = $this->makeUser($plan, $this->now + 3600, 222);
        $this->makeUser($plan, $this->now + 10 * 86400, 333); // 还早
        $this->makeUser($plan, $this->now - 60, 444); // 已过期
        $this->makeUser($plan, $this->now + 3600, null); // 未绑定
        $this->makeUser($plan, $this->now + 3600, 555, remindExpire: false); // 关了到期提醒
        $this->makeUser($plan, $this->now + 3600, 666, banned: true);

        $service = new TelegramRemindService();
        $stats = $service->run(3, false, $this->now);
        $this->assertSame(['advance' => 1, 'today' => 1], $stats);

        $sent = [];
        Queue::assertPushed(SendTelegramJob::class, function (SendTelegramJob $job) use (&$sent) {
            $sent[] = [(fn () => $this->telegramId)->call($job), (fn () => $this->text)->call($job)];
            return true;
        });
        Queue::assertPushed(SendTelegramJob::class, 2);
        $byId = array_column($sent, 1, 0);
        $this->assertStringContainsString('还有 3 天到期', $byId[111]);
        $this->assertStringContainsString('24 小时内到期', $byId[222]);

        // 同一周期再跑（例如每小时调度、或部署后缓存被清）不会重复发
        $this->assertSame(['advance' => 0, 'today' => 0], $service->run(3, false, $this->now + 1800));
        Queue::assertPushed(SendTelegramJob::class, 2);

        // 进入到期前 24 小时，提前提醒过的用户再收到当天提醒
        $this->assertSame(['advance' => 0, 'today' => 1], $service->run(3, false, $this->now + 2 * 86400));
        Queue::assertPushed(SendTelegramJob::class, 3);

        // 续费后 expired_at 变化，新周期重新提醒
        $today->expired_at = $this->now + 2 * 86400 + 1200;
        $today->save();
        $this->assertSame(['advance' => 1, 'today' => 0], $service->run(3, false, $this->now + 1));
        $this->assertNotNull($advance->fresh());
    }

    public function test_zero_days_only_sends_same_day_and_dry_run_sends_nothing(): void
    {
        Queue::fake();
        $plan = $this->makePlan();
        $this->makeUser($plan, $this->now + 2 * 86400, 111);
        $this->makeUser($plan, $this->now + 3600, 222);

        $service = new TelegramRemindService();
        $this->assertSame(['advance' => 0, 'today' => 1], $service->run(0, true, $this->now));
        Queue::assertNotPushed(SendTelegramJob::class);

        $this->assertSame(['advance' => 0, 'today' => 1], $service->run(0, false, $this->now));
        Queue::assertPushed(SendTelegramJob::class, 1);
    }

    public function test_command_skips_when_bot_disabled(): void
    {
        Queue::fake();
        admin_setting(['telegram_bot_enable' => 0]);
        $this->makeUser($this->makePlan(), time() + 3600, 111);
        $this->artisan('telegram:remind-expire')->assertSuccessful();
        Queue::assertNotPushed(SendTelegramJob::class);
    }

    private function makePlan(): Plan
    {
        return Plan::create([
            'group_id' => null,
            'transfer_enable' => 100,
            'name' => '日常相伴',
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
        ]);
    }

    private function makeUser(Plan $plan, int $expiredAt, ?int $telegramId, bool $remindExpire = true, bool $banned = false): User
    {
        static $n = 0;
        $n++;
        $user = new User();
        $user->forceFill([
            'email' => "tg{$n}@example.com",
            'password' => password_hash('password', PASSWORD_DEFAULT),
            'uuid' => sprintf('00000000-0000-0000-0000-%012d', $n),
            'token' => md5('tg' . $n),
            'plan_id' => $plan->id,
            'balance' => 0,
            'commission_balance' => 0,
            'transfer_enable' => 100,
            'u' => 0,
            'd' => 0,
            'is_admin' => 0,
            'is_staff' => 0,
            'remind_traffic' => 1,
            'expired_at' => $expiredAt,
            'telegram_id' => $telegramId,
            'remind_expire' => $remindExpire ? 1 : 0,
            'banned' => $banned ? 1 : 0,
            'created_at' => time(),
            'updated_at' => time(),
        ])->save();
        return $user;
    }
}
