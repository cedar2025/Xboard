<?php

namespace Tests\Feature\Mail;

use App\Http\Controllers\V2\Admin\MailTemplateController;
use App\Jobs\SendEmailJob;
use App\Models\Coupon;
use App\Models\MailLog;
use App\Models\Plan;
use App\Models\User;
use App\Services\MailService;
use App\Services\TrialUpgradeMailService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Queue;
use Tests\TestCase;

/**
 * 体验包升级邮件：流量 80% 时体验包用户收到带码版（独立去重），月付用户收到无码版；
 * 码过期/停用/用完/为空时不带码，退回普通模板；到期前提醒的体验包版本带码。
 */
class TrialUpgradeMailTest extends TestCase
{
    use RefreshDatabase;

    private const GB = 1073741824;
    private int $seq = 0;
    private Plan $trial;
    private Plan $monthly;
    private MailService $mail;

    protected function setUp(): void
    {
        parent::setUp();
        Cache::flush();
        Queue::fake([SendEmailJob::class]);
        $mk = fn (string $name, array $prices) => Plan::create([
            'group_id' => null, 'transfer_enable' => 50, 'name' => $name, 'show' => 1, 'sort' => 0, 'renew' => 1,
            'prices' => $prices, 'sell' => 1, 'created_at' => time(), 'updated_at' => time(),
        ]);
        $this->trial = $mk('体验包', [Plan::PERIOD_MONTHLY => 1]);
        $this->monthly = $mk('月付50G', [Plan::PERIOD_MONTHLY => 18.88]);
        admin_setting([
            'trial_plan_id' => $this->trial->id,
            TrialUpgradeMailService::SETTING_COUPON => 'TRIALUP8',
            TrialUpgradeMailService::SETTING_PLAN_ID => $this->monthly->id,
            'app_name' => '星屿', 'app_url' => 'https://store.example.com',
        ]);
        $this->coupon();
        $this->mail = app(MailService::class);
    }

    public function test_trial_user_gets_coupon_mail_and_monthly_user_gets_plain(): void
    {
        $this->mail->remindTraffic($this->user($this->trial));
        $this->mail->remindTraffic($this->user($this->monthly));

        $sent = $this->sent();
        $this->assertCount(2, $sent);
        $this->assertSame('trialUpgrade', $sent[0]['template_name']);
        $this->assertSame('体验包流量快用完了？升级月付8 折', $sent[0]['subject']);
        $this->assertSame('TRIALUP8', $sent[0]['template_value']['coupon_code']);
        $this->assertSame('月付50G ¥18.88/月，用码后首月 ¥15.10', $sent[0]['template_value']['price_text']);
        $this->assertSame('remindTrafficPlain', $sent[1]['template_name']);
        $this->assertArrayNotHasKey('coupon_code', $sent[1]['template_value']);
    }

    public function test_same_user_not_sent_twice_and_dedupe_is_independent_from_plain(): void
    {
        $user = $this->user($this->trial);
        // 之前已经收到过普通版流量提醒（邮件日志里有），仍要能收到带码版
        MailLog::create(['email' => $user->email, 'subject' => 'x', 'template_name' => 'mail.default.remindTrafficPlain', 'error' => null]);
        $this->mail->remindTraffic($user);
        $this->mail->remindTraffic($user);
        $this->assertSame(['trialUpgrade'], array_column($this->sent(), 'template_name'));

        // 缓存被清（例如部署）后，靠邮件日志去重
        Cache::flush();
        MailLog::create(['email' => $user->email, 'subject' => 'x', 'template_name' => 'mail.default.trialUpgrade', 'error' => null]);
        $this->mail->remindTraffic($user);
        $this->assertCount(1, $this->sent());
    }

    public function test_invalid_coupon_falls_back_to_plain_without_code(): void
    {
        $cases = [
            'expired' => fn (Coupon $c) => $c->update(['ended_at' => time() - 1]),
            'disabled' => fn (Coupon $c) => $c->update(['show' => 0]),
            'used up' => fn (Coupon $c) => $c->update(['limit_use' => 0]),
            'not started' => fn (Coupon $c) => $c->update(['started_at' => time() + 3600]),
            'missing' => fn (Coupon $c) => $c->delete(),
        ];
        foreach ($cases as $label => $break) {
            Cache::flush();
            Coupon::query()->delete();
            $break($this->coupon());
            $this->assertNull(TrialUpgradeMailService::offer(), $label);
        }
        $this->mail->remindTraffic($this->user($this->trial));
        $sent = $this->sent();
        $this->assertSame('remindTrafficPlain', $sent[0]['template_name']);

        // 配置为空 = 不带码
        $this->coupon();
        $this->assertNotNull(TrialUpgradeMailService::offer());
        admin_setting([TrialUpgradeMailService::SETTING_COUPON => '']);
        $this->assertSame('', TrialUpgradeMailService::couponCode());
        $this->assertNull(TrialUpgradeMailService::offer());
    }

    public function test_price_text_respects_coupon_limits(): void
    {
        $c = Coupon::where('code', 'TRIALUP8')->first();
        $this->assertSame('8 折', TrialUpgradeMailService::couponDesc($c));
        $c->update(['limit_plan_ids' => [$this->trial->id]]);
        $this->assertSame('', TrialUpgradeMailService::priceText($c->fresh()));
        $c->update(['limit_plan_ids' => null, 'type' => 1, 'value' => 300]);
        $this->assertSame('立减 ¥3', TrialUpgradeMailService::couponDesc($c->fresh()));
        $this->assertSame('月付50G ¥18.88/月，用码后首月 ¥15.88', TrialUpgradeMailService::priceText($c->fresh()));
        admin_setting([TrialUpgradeMailService::SETTING_PLAN_ID => 0]);
        $this->assertSame('', TrialUpgradeMailService::priceText($c->fresh()));
    }

    public function test_expire_reminder_for_trial_user_carries_code_once_per_cycle(): void
    {
        $trialUser = $this->user($this->trial, ['expired_at' => time() + 3600, 'remind_expire' => 1]);
        $monthlyUser = $this->user($this->monthly, ['expired_at' => time() + 3600, 'remind_expire' => 1]);
        $this->mail->remindExpire($trialUser);
        $this->mail->remindExpire($trialUser);
        $this->mail->remindExpire($monthlyUser);
        $sent = $this->sent();
        $this->assertSame(['remindExpireTrial', 'remindExpire'], array_column($sent, 'template_name'));
        $this->assertSame('TRIALUP8', $sent[0]['template_value']['coupon_code']);

        // 缓存丢了以后，体验包版本也被普通到期提醒的邮件日志去重认出来（模板名以 remindExpire 开头）
        Cache::flush();
        MailLog::create(['email' => $trialUser->email, 'subject' => 'x', 'template_name' => 'mail.default.remindExpireTrial', 'error' => null]);
        $this->mail->remindExpire($trialUser);
        $this->assertCount(2, $this->sent());
    }

    public function test_admin_config_reports_coupon_status(): void
    {
        $ctrl = app(MailTemplateController::class);
        $data = $ctrl->trialUpgradeConfig()->getData(true)['data'];
        $this->assertTrue($data['valid']);
        $this->assertSame('TRIALUP8', $data['coupon']);

        $data = $ctrl->saveTrialUpgradeConfig(Request::create('/', 'POST', ['coupon' => ' nope ', 'plan_id' => 0]))->getData(true)['data'];
        $this->assertSame('NOPE', $data['coupon']);
        $this->assertFalse($data['valid']);
        $this->assertSame('优惠码不存在', $data['problem']);
    }

    public function test_templates_render_and_are_editable(): void
    {
        $vars = ['name' => '星屿', 'url' => 'https://store.example.com', 'coupon_code' => 'TRIALUP8', 'coupon_desc' => '8 折',
            'coupon_expire' => '2027-01-31', 'price_text' => '月付50G ¥18.88/月，用码后首月 ¥15.10'];
        foreach (['trialUpgrade', 'remindExpireTrial'] as $name) {
            $html = view("mail.default.{$name}", $vars)->render();
            $this->assertStringContainsString('TRIALUP8', $html);
            $this->assertStringContainsString('https://store.example.com/#/plan', $html);
            $this->assertStringContainsString('用码后首月 ¥15.10', $html);
            // 后台邮件模板页能打开默认内容，必须的占位符都在
            $tpl = app(MailTemplateController::class)->get(Request::create('/', 'GET', ['name' => $name]))->getData(true)['data'];
            $this->assertStringContainsString('{{coupon_code}}', $tpl['content']);
            $this->assertStringNotContainsString('remindTraffic', $name);
        }
    }

    /** @return array<int, array<string, mixed>> 按顺序排好的已派发邮件参数 */
    private function sent(): array
    {
        return Queue::pushed(SendEmailJob::class)
            ->map(fn (SendEmailJob $job) => (fn () => $this->params)->call($job))
            ->values()->all();
    }

    private function coupon(): Coupon
    {
        return Coupon::create([
            'code' => 'TRIALUP8', 'name' => '体验包升级 8 折', 'type' => 2, 'value' => 20, 'show' => 1,
            'limit_use' => null, 'limit_use_with_user' => 1, 'limit_plan_ids' => null, 'limit_period' => null,
            'started_at' => time() - 60, 'ended_at' => time() + 4 * 86400,
        ]);
    }

    private function user(Plan $plan, array $overrides = []): User
    {
        $n = ++$this->seq;
        return User::create(array_merge([
            'email' => "tu-{$n}@example.com", 'password' => 'password',
            'uuid' => sprintf('00000000-0000-0000-0013-%012d', $n), 'token' => md5('tu-' . $n),
            'balance' => 0, 'commission_balance' => 0, 'transfer_enable' => self::GB, 'u' => 0, 'd' => (int) (self::GB * 0.85),
            'plan_id' => $plan->id, 'expired_at' => time() + 10 * 86400, 'remind_traffic' => 1, 'remind_expire' => 0,
            'created_at' => time(), 'updated_at' => time(),
        ], $overrides));
    }
}
