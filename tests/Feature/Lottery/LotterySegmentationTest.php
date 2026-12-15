<?php

namespace Tests\Feature\Lottery;

use App\Http\Controllers\V2\Admin\LotteryController as AdminLotteryController;
use App\Models\LotteryChance;
use App\Models\LotteryPrize;
use App\Models\LotteryRecord;
use App\Models\Plan;
use App\Models\User;
use App\Services\LotteryService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Tests\TestCase;

/**
 * 抽奖按用户分组调整概率：新手好运（非现金 ×N）、体验包（优惠码 ×N、现金 ×N）叠乘，
 * 以及测试账号不扣库存、不受每日上限、不进中奖播报。
 */
class LotterySegmentationTest extends TestCase
{
    use RefreshDatabase;

    private int $seq = 0;
    private Plan $plan;
    private Plan $trialPlan;
    private LotteryService $service;

    protected function setUp(): void
    {
        parent::setUp();
        Cache::flush();
        $mk = fn (string $name) => Plan::create([
            'group_id' => null, 'transfer_enable' => 100, 'name' => $name, 'show' => 1, 'sort' => 0, 'renew' => 1,
            'prices' => [Plan::PERIOD_MONTHLY => 10], 'sell' => 1, 'created_at' => time(), 'updated_at' => time(),
        ]);
        $this->plan = $mk('月付');
        $this->trialPlan = $mk('体验包');
        $this->service = app(LotteryService::class);
        admin_setting([
            'lottery_enable' => 1, 'lottery_start_at' => 0, 'lottery_end_at' => 0,
            'lottery_free_per_day' => 1, 'lottery_daily_max' => 10,
            'lottery_rate_newbie' => 2, 'lottery_rate_trial_coupon' => 3, 'lottery_rate_trial_balance' => 0.5,
            'lottery_test_user_ids' => '',
            'trial_plan_id' => $this->trialPlan->id,
        ]);
    }

    public function test_groups_by_plan_and_draw_count(): void
    {
        $now = time();
        $std = $this->user();
        $trial = $this->user(['plan_id' => $this->trialPlan->id]);
        $this->assertSame('standard+newbie', LotteryService::groupOf($std, $now)['label']);
        $this->assertSame('trial+newbie', LotteryService::groupOf($trial, $now)['label']);
        // 没有生效订阅也算体验包组（目前抽不了，只是规则写全）
        $this->assertTrue(LotteryService::groupOf($this->user(['plan_id' => null]), $now)['trial']);

        // 累计抽满 3 次后不再是新手：第 4 抽起恢复标准概率
        foreach (range(1, 3) as $i) {
            LotteryRecord::create(['user_id' => $std->id, 'prize_name' => '谢谢参与', 'type' => 'none', 'value' => 0, 'free' => true]);
        }
        $this->assertSame('standard', LotteryService::groupOf($std, $now)['label']);

        // 没配体验包套餐时（trial_plan_id = 0），体验包组不存在
        admin_setting(['trial_plan_id' => 0]);
        $this->assertFalse(LotteryService::groupOf($trial, $now)['trial']);
    }

    public function test_multipliers_stack_and_newbie_never_doubles_cash(): void
    {
        $g = fn (bool $trial, bool $newbie) => ['trial' => $trial, 'newbie' => $newbie, 'label' => ''];
        // 标准老用户：全部 ×1
        foreach (['traffic', 'days', 'balance', 'coupon'] as $type) {
            $this->assertSame(1.0, LotteryService::multiplier($type, $g(false, false)));
        }
        // 标准新手：非现金 ×2，现金不变
        $this->assertSame(2.0, LotteryService::multiplier('traffic', $g(false, true)));
        $this->assertSame(2.0, LotteryService::multiplier('coupon', $g(false, true)));
        $this->assertSame(1.0, LotteryService::multiplier('balance', $g(false, true)));
        // 体验包老用户：优惠码 ×3，现金 ×0.5，其余 ×1
        $this->assertSame(3.0, LotteryService::multiplier('coupon', $g(true, false)));
        $this->assertSame(0.5, LotteryService::multiplier('balance', $g(true, false)));
        $this->assertSame(1.0, LotteryService::multiplier('days', $g(true, false)));
        // 体验包新手：优惠码 ×6、现金 ×0.5（不是 ×2）、流量/会员 ×2
        $this->assertSame(6.0, LotteryService::multiplier('coupon', $g(true, true)));
        $this->assertSame(0.5, LotteryService::multiplier('balance', $g(true, true)));
        $this->assertSame(2.0, LotteryService::multiplier('traffic', $g(true, true)));
        $this->assertSame(2.0, LotteryService::multiplier('days', $g(true, true)));

        // 倍率填 0 = 不调整
        admin_setting(['lottery_rate_newbie' => 0, 'lottery_rate_trial_coupon' => 0, 'lottery_rate_trial_balance' => 0]);
        foreach (['traffic', 'balance', 'coupon'] as $type) {
            $this->assertSame(1.0, LotteryService::multiplier($type, $g(true, true)));
        }
    }

    public function test_effective_weights_scale_down_when_over_100_percent_and_skip_sold_out(): void
    {
        $coupon = $this->prize(['type' => 'coupon', 'rate' => 3000]);
        $traffic = $this->prize(['type' => 'traffic', 'rate' => 2000]);
        $soldOut = $this->prize(['type' => 'traffic', 'rate' => 1000, 'stock' => 0]);
        $prizes = LotteryService::prizes();

        // 标准老用户：原样（万分比 × 100）
        $w = LotteryService::effectiveWeights($prizes, ['trial' => false, 'newbie' => false, 'label' => '']);
        $this->assertSame([$coupon->id => 300000, $traffic->id => 200000, $soldOut->id => 0], $w);

        // 体验包新手：优惠码 30%×6=180%、流量 20%×2=40%，合计 220% → 按比例缩到 100%
        $w = LotteryService::effectiveWeights($prizes, ['trial' => true, 'newbie' => true, 'label' => '']);
        $this->assertSame(0, $w[$soldOut->id]);
        $this->assertLessThanOrEqual(1000000, array_sum($w));
        $this->assertEqualsWithDelta(1000000 * 180 / 220, $w[$coupon->id], 1);
        $this->assertEqualsWithDelta(1000000 * 40 / 220, $w[$traffic->id], 1);
    }

    public function test_distribution_roughly_follows_multipliers(): void
    {
        $balance = $this->prize(['type' => 'balance', 'rate' => 1000, 'sort' => 0]);
        $coupon = $this->prize(['type' => 'coupon', 'rate' => 1000, 'sort' => 1]);
        $traffic = $this->prize(['type' => 'traffic', 'rate' => 1000, 'sort' => 2]);
        $roll = (new \ReflectionClass(LotteryService::class))->getMethod('roll');
        $roll->setAccessible(true);
        $n = 3000;
        $sample = function (bool $trial, bool $newbie) use ($roll, $n) {
            $hits = [];
            $group = ['trial' => $trial, 'newbie' => $newbie, 'label' => ''];
            for ($i = 0; $i < $n; $i++) {
                $p = $roll->invoke($this->service, $group);
                $k = $p?->id ?? 0;
                $hits[$k] = ($hits[$k] ?? 0) + 1;
            }
            return fn (int $id) => ($hits[$id] ?? 0) / $n;
        };

        // 标准老用户：三个都是 10%
        $f = $sample(false, false);
        foreach ([$balance, $coupon, $traffic] as $p) {
            $this->assertEqualsWithDelta(0.10, $f($p->id), 0.03);
        }
        // 标准新手：现金 10%，优惠码/流量 20%
        $f = $sample(false, true);
        $this->assertEqualsWithDelta(0.10, $f($balance->id), 0.03);
        $this->assertEqualsWithDelta(0.20, $f($coupon->id), 0.04);
        $this->assertEqualsWithDelta(0.20, $f($traffic->id), 0.04);
        // 体验包新手：现金 5%（×0.5，不是 ×2），优惠码 60%，流量 20%
        $f = $sample(true, true);
        $this->assertEqualsWithDelta(0.05, $f($balance->id), 0.025);
        $this->assertEqualsWithDelta(0.60, $f($coupon->id), 0.05);
        $this->assertEqualsWithDelta(0.20, $f($traffic->id), 0.04);
    }

    public function test_draw_records_group_and_newbie_ends_after_three_draws(): void
    {
        $this->prize(['type' => 'traffic', 'value' => 1, 'rate' => 10000]);
        $user = $this->user(['plan_id' => $this->trialPlan->id]);
        LotteryChance::create(['user_id' => $user->id, 'source' => 'admin', 'ref_id' => 1, 'amount' => 10, 'used' => 0]);
        foreach (range(1, 4) as $i) {
            $this->service->draw($user);
        }
        $this->assertSame(
            ['trial+newbie', 'trial+newbie', 'trial+newbie', 'trial'],
            LotteryRecord::orderBy('id')->pluck('rate_group')->all()
        );
        $this->assertSame([false, false, false, false], LotteryRecord::orderBy('id')->pluck('is_test')->all());
    }

    public function test_test_account_keeps_stock_and_skips_daily_cap_and_broadcast(): void
    {
        $cash = $this->prize(['type' => 'balance', 'value' => 300, 'rate' => 10000, 'stock' => 5, 'name' => '¥3 余额']);
        admin_setting(['lottery_daily_max' => 2]);
        $tester = $this->user(['email' => 'tester@example.com']);
        admin_setting(['lottery_test_user_ids' => "99999, {$tester->id}"]);
        LotteryChance::create(['user_id' => $tester->id, 'source' => 'admin', 'ref_id' => 1, 'amount' => 10, 'used' => 0]);

        $this->assertGreaterThan(2, $this->service->status($tester)['chance']['left']);
        foreach (range(1, 4) as $i) {
            $res = $this->service->draw($tester);
            $this->assertSame('¥3 余额', $res['record']['name']);
        }
        // 照常发奖到账，但库存和已发数不变；超过每日上限 2 次也能抽
        $this->assertSame(1200, (int) $tester->fresh()->balance);
        $cash->refresh();
        $this->assertSame(5, (int) $cash->stock);
        $this->assertSame(0, (int) $cash->sent);
        $this->assertTrue(LotteryRecord::first()->is_test);
        // 不进中奖播报
        Cache::forget('lottery_recent_wins');
        $this->assertSame([], LotteryService::recentWins());

        // 管理员自动算测试账号
        $admin = $this->user(['is_admin' => 1]);
        $this->assertTrue(LotteryService::isTestUser($admin));
        // 普通用户照常扣库存
        $this->service->draw($this->user());
        $cash->refresh();
        $this->assertSame(4, (int) $cash->stock);
        $this->assertSame(1, (int) $cash->sent);
    }

    public function test_admin_saves_rates_and_test_ids(): void
    {
        $ctrl = app(AdminLotteryController::class);
        $settings = LotteryService::settings();
        $settings['rate_newbie'] = 1.5;
        $settings['rate_trial_coupon'] = 0;
        $settings['rate_trial_balance'] = 0.25;
        $settings['test_user_ids'] = ' 3，5, 3 ';
        $ctrl->save(Request::create('/', 'POST', ['settings' => $settings, 'prizes' => []]));
        $s = LotteryService::settings();
        $this->assertSame(1.5, $s['rate_newbie']);
        $this->assertSame(0.0, $s['rate_trial_coupon']);
        $this->assertSame(0.25, $s['rate_trial_balance']);
        $this->assertSame('3,5', $s['test_user_ids']);
        $this->assertSame([3, 5], LotteryService::testUserIds());

        // 旧版后台不提交这几个字段：保持原值
        unset($settings['rate_newbie'], $settings['test_user_ids']);
        $ctrl->save(Request::create('/', 'POST', ['settings' => $settings, 'prizes' => []]));
        $this->assertSame(1.5, LotteryService::settings()['rate_newbie']);
        $this->assertSame('3,5', LotteryService::settings()['test_user_ids']);
    }

    private function prize(array $attrs): LotteryPrize
    {
        return LotteryPrize::create(array_merge(['name' => '奖品', 'type' => 'balance', 'value' => 100, 'rate' => 0, 'stock' => null, 'sort' => 0], $attrs));
    }

    private function user(array $overrides = []): User
    {
        $n = ++$this->seq;
        return User::create(array_merge([
            'email' => "seg-{$n}@example.com", 'password' => 'password',
            'uuid' => sprintf('00000000-0000-0000-0012-%012d', $n), 'token' => md5('seg-' . $n),
            'balance' => 0, 'commission_balance' => 0, 'transfer_enable' => 1048576 * 1024, 'u' => 0, 'd' => 1048576 * 100,
            'plan_id' => $this->plan->id, 'expired_at' => time() + 86400,
            'created_at' => time(), 'updated_at' => time(),
        ], $overrides));
    }
}
