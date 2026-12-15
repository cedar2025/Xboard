<?php

namespace Tests\Feature\Lottery;

use App\Exceptions\ApiException;
use App\Http\Controllers\V2\Admin\LotteryController as AdminLotteryController;
use App\Models\Coupon;
use App\Models\LotteryChance;
use App\Models\LotteryPrize;
use App\Models\LotteryRecord;
use App\Models\Order;
use App\Models\Plan;
use App\Models\User;
use App\Services\CheckinService;
use App\Services\CouponService;
use App\Services\LotteryService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Validation\ValidationException;
use Tests\TestCase;

/**
 * 抽奖：次数（免费 / 额外 / 每日上限）、发奖、库存、谢谢参与、机会来源、后台保存校验。
 */
class LotteryTest extends TestCase
{
    use RefreshDatabase;

    private const MB = 1048576;
    private int $seq = 0;
    private Plan $plan;
    private LotteryService $service;

    protected function setUp(): void
    {
        parent::setUp();
        Cache::flush();
        $this->plan = Plan::create([
            'group_id' => null, 'transfer_enable' => 100, 'name' => '标准', 'show' => 1, 'sort' => 0, 'renew' => 1,
            'prices' => [Plan::PERIOD_MONTHLY => 10], 'sell' => 1, 'created_at' => time(), 'updated_at' => time(),
        ]);
        $this->service = app(LotteryService::class);
        admin_setting([
            'lottery_enable' => 1, 'lottery_start_at' => 0, 'lottery_end_at' => 0,
            'lottery_free_per_day' => 1, 'lottery_daily_max' => 3,
            'lottery_chance_checkin' => 1, 'lottery_chance_order' => 3, 'lottery_chance_invite' => 2, 'trial_plan_id' => 0,
            CheckinService::SETTING_ENABLE => 1, CheckinService::SETTING_REWARDS => '100', CheckinService::SETTING_PLAN_IDS => '0',
        ]);
    }

    public function test_free_then_extra_chances_and_daily_cap(): void
    {
        $this->prize(['type' => 'balance', 'value' => 500, 'rate' => 10000, 'name' => '¥5 余额']);
        $user = $this->user();
        $this->assertSame(1, $this->service->status($user)['chance']['left']);

        $res = $this->service->draw($user);
        $this->assertSame('¥5 余额', $res['record']['name']);
        $this->assertSame(500, (int) $user->fresh()->balance);
        $this->assertSame(0, $res['status']['chance']['left']);
        $this->assertDrawFails($user, '没有抽奖机会了');

        LotteryChance::create(['user_id' => $user->id, 'source' => 'admin', 'ref_id' => 1, 'amount' => 5, 'used' => 0]);
        $this->service->draw($user);
        $this->service->draw($user);
        $this->assertDrawFails($user, '今天的抽奖次数已达上限，明天再来');
        $this->assertSame(2, LotteryChance::first()->used);
        $this->assertSame([true, false, false], LotteryRecord::orderBy('id')->pluck('free')->all());
    }

    public function test_only_active_subscribers_within_window(): void
    {
        $this->assertDrawFails($this->user(['plan_id' => null]), '开通订阅后即可抽奖');
        admin_setting(['lottery_end_at' => time() - 10]);
        $this->assertDrawFails($this->user(), '抽奖活动已结束');
        admin_setting(['lottery_end_at' => 0, 'lottery_enable' => 0]);
        $this->assertDrawFails($this->user(), '抽奖活动未开启');
    }

    public function test_prizes_are_granted(): void
    {
        $user = $this->user(['d' => 2048 * self::MB, 'expired_at' => time() + 86400]);
        $traffic = $this->prize(['type' => 'traffic', 'value' => 1024, 'rate' => 10000, 'stock' => 1]);
        $first = $this->service->draw($user);
        $this->assertSame(1024 * self::MB, (int) $user->fresh()->d);
        // 流量奖品返回抵扣前后的已用流量，并在说明里写明上限不变
        $this->assertEquals(2048, $first['traffic']['used_before_mb']);
        $this->assertEquals(1024, $first['traffic']['used_after_mb']);
        $this->assertStringContainsString('流量上限不变', (string) $first['record']['detail']);
        $this->assertSame(0, $traffic->fresh()->stock);
        $this->assertSame(1, $traffic->fresh()->sent);

        // 库存用完 → 谢谢参与
        LotteryChance::create(['user_id' => $user->id, 'source' => 'admin', 'ref_id' => 1, 'amount' => 3, 'used' => 0]);
        $res = $this->service->draw($user);
        $this->assertNull($res['record']['prize_id']);
        $this->assertSame('none', $res['record']['type']);
        $this->assertNull($res['traffic']);

        $traffic->delete();
        $before = (int) $user->fresh()->expired_at;
        $this->prize(['type' => 'days', 'value' => 7, 'rate' => 10000]);
        $this->service->draw($user);
        $this->assertSame($before + 7 * 86400, (int) $user->fresh()->expired_at);
    }

    public function test_coupon_prize_creates_single_use_code(): void
    {
        $this->prize(['type' => 'coupon', 'value' => 20, 'coupon_type' => 2, 'coupon_days' => 10, 'rate' => 10000, 'name' => '8 折券']);
        $user = $this->user();
        $res = $this->service->draw($user);
        $this->assertMatchesRegularExpression('/^优惠码 LT[A-Z0-9]{8}$/', $res['record']['detail']);
        $code = substr($res['record']['detail'], strlen('优惠码 '));
        $coupon = Coupon::where('code', $code)->first();
        $this->assertNull($coupon->user_id, '不能写 user_id，否则中奖人自己用不了');
        $this->assertSame(1, (int) $coupon->limit_use);
        $this->assertSame(20, (int) $coupon->value);

        $check = new CouponService($code);
        $check->setUserId($user->id);
        $check->check(); // 中奖人自己能用，不抛异常
    }

    public function test_chance_sources(): void
    {
        $inviter = $this->user();
        $user = $this->user(['invite_user_id' => $inviter->id]);

        $order = $this->order($user);
        LotteryService::grantForOrder($order);
        LotteryService::grantForOrder($order);
        $this->assertSame(3, (int) LotteryChance::where('user_id', $user->id)->sum('amount'), '同一订单只发一次');
        $this->assertSame(2, (int) LotteryChance::where('user_id', $inviter->id)->where('source', 'invite')->sum('amount'));

        // 第二单不再给邀请人
        LotteryService::grantForOrder($this->order($user));
        $this->assertSame(2, (int) LotteryChance::where('user_id', $inviter->id)->sum('amount'));

        // 签到送 1 次；活动关了就不送
        $res = app(CheckinService::class)->checkin($user);
        $this->assertSame(1, $res['lottery_chance']);
        admin_setting(['lottery_enable' => 0]);
        $this->assertSame(0, app(CheckinService::class)->checkin($inviter)['lottery_chance']);
    }

    public function test_register_grants_chance_once_when_configured(): void
    {
        admin_setting(['email_verify' => 0, 'email_whitelist_enable' => 0, 'email_gmail_limit_enable' => 0, 'stop_register' => 0,
            'invite_force' => 0, 'captcha_enable' => 0, 'register_limit_by_ip_enable' => 0, 'lottery_chance_register' => 2]);
        $register = function (string $email) {
            return app(\App\Services\Auth\RegisterService::class)->register(
                Request::create('/api/v1/passport/auth/register', 'POST', ['email' => $email, 'password' => 'password123']));
        };
        [$ok, $user] = $register('new-lottery@example.com');
        $this->assertTrue($ok);
        $this->assertSame(2, (int) LotteryChance::where('user_id', $user->id)->where('source', 'register')->sum('amount'));
        // 重复调用不会多发
        $this->assertSame(0, LotteryService::grantForRegister($user));
        // 注册送的机会要开通订阅后才能用
        $this->assertSame('开通订阅后即可抽奖', LotteryService::blockReason($user->fresh(), time()));

        // 默认 0 不送；活动没开也不送
        admin_setting(['lottery_chance_register' => 0]);
        [, $u2] = $register('new-lottery2@example.com');
        $this->assertSame(0, LotteryChance::where('user_id', $u2->id)->count());
        admin_setting(['lottery_chance_register' => 2, 'lottery_enable' => 0]);
        [, $u3] = $register('new-lottery3@example.com');
        $this->assertSame(0, LotteryChance::where('user_id', $u3->id)->count());
    }

    public function test_rarity_follows_rate(): void
    {
        $this->assertSame('common', LotteryService::rarity(2000));
        $this->assertSame('rare', LotteryService::rarity(1999));
        $this->assertSame('rare', LotteryService::rarity(500));
        $this->assertSame('epic', LotteryService::rarity(100));
        $this->assertSame('legendary', LotteryService::rarity(99));
        $p = $this->prize(['rate' => 300]);
        $this->assertSame('epic', LotteryService::prizePublic($p)['rarity']);
    }

    public function test_draw_reveals_two_other_cards_without_won_or_sold_out_prize(): void
    {
        $won = $this->prize(['name' => '必中', 'rate' => 10000, 'sort' => 0]);
        $this->prize(['name' => '已抽完', 'rate' => 0, 'stock' => 0, 'sort' => 1]);
        $other = $this->prize(['name' => '其他', 'rate' => 0, 'sort' => 2]);
        $res = $this->service->draw($this->user());
        $this->assertSame($won->id, $res['record']['prize_id']);
        $this->assertCount(2, $res['others']);
        $ids = array_map(fn ($c) => $c['id'] ?? null, $res['others']);
        $this->assertNotContains($won->id, $ids);
        $this->assertContains($other->id, $ids);
        $this->assertContains(null, $ids);
    }

    public function test_recent_wins_masks_email(): void
    {
        $this->prize(['name' => '7 天会员', 'type' => 'days', 'value' => 7, 'rate' => 10000]);
        $this->service->draw($this->user(['email' => 'jason@gmail.com']));
        Cache::forget('lottery_recent_wins');
        $wins = $this->service->status($this->user())['recent_wins'];
        $this->assertSame('j***@gmail.com', $wins[0]['user']);
        $this->assertSame('7 天会员', $wins[0]['name']);
        $this->assertSame('用户***', LotteryService::maskEmail('no-at-sign'));
    }

    public function test_admin_save_validates_and_replaces_prizes(): void
    {
        $ctl = app(AdminLotteryController::class);
        $settings = ['enable' => true, 'title' => '幸运九宫格', 'start_at' => 0, 'end_at' => 0, 'free_per_day' => 1, 'daily_max' => 5,
            'chance_checkin' => 1, 'chance_order' => 3, 'chance_invite' => 2, 'chance_register' => 1];
        $old = $this->prize(['name' => '旧奖品']);

        $res = $ctl->save($this->req(['settings' => $settings, 'prizes' => [
            ['name' => '1GB 流量', 'type' => 'traffic', 'value' => 1024, 'rate' => 3000, 'stock' => null],
            ['id' => $old->id, 'name' => '¥5', 'type' => 'balance', 'value' => 500, 'rate' => 500, 'stock' => 10],
        ]]))->getData(true)['data'];
        $this->assertSame(['1GB 流量', '¥5'], array_column($res['prizes'], 'name'));
        $this->assertSame($old->id, $res['prizes'][1]['id']);
        $this->assertSame(5, $res['settings']['daily_max']);
        $this->assertSame(1, $res['settings']['chance_register']);

        $this->assertSaveFails($ctl, ['settings' => $settings, 'prizes' => [
            ['name' => 'a', 'type' => 'balance', 'value' => 1, 'rate' => 6000], ['name' => 'b', 'type' => 'balance', 'value' => 1, 'rate' => 6000],
        ]], '奖品概率加起来不能超过 100%');
        $eight = array_fill(0, 8, ['name' => 'x', 'type' => 'balance', 'value' => 1, 'rate' => 100]);
        $this->assertSaveFails($ctl, ['settings' => $settings, 'prizes' => $eight], '8 格都放了奖品时概率要加满 100%，或者少放一个奖品留给「谢谢参与」');

        $ctl->save($this->req(['settings' => $settings, 'prizes' => []]));
        $this->assertSame(0, LotteryPrize::count());
    }

    private function assertSaveFails(AdminLotteryController $ctl, array $body, string $message): void
    {
        try {
            $ctl->save($this->req($body));
            $this->fail('应当校验失败');
        } catch (ValidationException $e) {
            $this->assertSame($message, $e->getMessage());
        }
    }

    private function assertDrawFails(User $user, string $message): void
    {
        try {
            $this->service->draw($user);
            $this->fail('应当抽奖失败');
        } catch (ApiException $e) {
            $this->assertSame($message, $e->getMessage());
        }
    }

    private function prize(array $attrs): LotteryPrize
    {
        return LotteryPrize::create(array_merge(['name' => '奖品', 'type' => 'balance', 'value' => 100, 'rate' => 0, 'stock' => null, 'sort' => 0], $attrs));
    }

    private function order(User $user): Order
    {
        static $n = 0;
        $n++;
        return Order::create([
            'user_id' => $user->id, 'plan_id' => $this->plan->id, 'period' => Plan::PERIOD_MONTHLY, 'trade_no' => 'LT' . $user->id . '-' . $n,
            'total_amount' => 1000, 'status' => Order::STATUS_COMPLETED, 'type' => Order::TYPE_NEW_PURCHASE,
            'created_at' => time(), 'updated_at' => time(),
        ]);
    }

    private function req(array $data): Request
    {
        return Request::create('/', 'POST', $data);
    }

    private function user(array $overrides = []): User
    {
        $n = ++$this->seq;
        return User::create(array_merge([
            'email' => "lt-{$n}@example.com", 'password' => 'password',
            'uuid' => sprintf('00000000-0000-0000-0011-%012d', $n), 'token' => md5('lt-' . $n),
            'balance' => 0, 'commission_balance' => 0, 'transfer_enable' => 0, 'u' => 0, 'd' => 0,
            'plan_id' => $this->plan->id, 'expired_at' => time() + 86400,
            'created_at' => time(), 'updated_at' => time(),
        ], $overrides));
    }
}
