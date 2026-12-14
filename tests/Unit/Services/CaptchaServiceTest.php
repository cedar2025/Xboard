<?php

namespace Tests\Unit\Services;

use App\Http\Controllers\V1\Passport\CommController;
use App\Http\Requests\Passport\CommSendEmailVerify;
use App\Services\Auth\RegisterService;
use App\Services\CaptchaService;
use App\Utils\CacheKey;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use Tests\TestCase;

class CaptchaServiceTest extends TestCase
{
    use RefreshDatabase;

    private const SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

    protected function setUp(): void
    {
        parent::setUp();
        Cache::flush();
        admin_setting([
            'captcha_enable' => 1,
            'captcha_type' => 'turnstile',
            'turnstile_secret_key' => 'secret',
            'email_verify' => 1,
            'email_whitelist_enable' => 0,
            'email_gmail_limit_enable' => 0,
            'stop_register' => 0,
            'invite_force' => 0,
            'register_limit_by_ip_enable' => 0,
        ]);
    }

    public function test_turnstile_rejects_missing_token_without_calling_cloudflare(): void
    {
        Http::fake();

        [$ok, $error] = app(CaptchaService::class)->verify(Request::create('/', 'POST'));

        $this->assertFalse($ok);
        $this->assertSame(400, $error[0]);
        Http::assertNothingSent();
    }

    public function test_turnstile_accepts_a_token_cloudflare_confirms(): void
    {
        Http::fake([self::SITEVERIFY => Http::response(['success' => true])]);

        [$ok] = app(CaptchaService::class)->verify(Request::create('/', 'POST', ['turnstile_token' => 'tok']));

        $this->assertTrue($ok);
        Http::assertSent(fn ($req) => $req['response'] === 'tok' && $req['secret'] === 'secret');
    }

    public function test_turnstile_treats_cloudflare_failures_as_not_passed(): void
    {
        Http::fake([self::SITEVERIFY => Http::response(['success' => false, 'error-codes' => ['timeout-or-duplicate']])]);
        [$ok] = app(CaptchaService::class)->verify(Request::create('/', 'POST', ['turnstile_token' => 'tok']));
        $this->assertFalse($ok);

        Http::fake([self::SITEVERIFY => Http::response('<html>bad gateway</html>', 502)]);
        [$ok] = app(CaptchaService::class)->verify(Request::create('/', 'POST', ['turnstile_token' => 'tok']));
        $this->assertFalse($ok);

        Http::fake(fn () => throw new ConnectionException('timeout'));
        [$ok, $error] = app(CaptchaService::class)->verify(Request::create('/', 'POST', ['turnstile_token' => 'tok']));
        $this->assertFalse($ok);
        $this->assertSame(400, $error[0]);
    }

    public function test_send_email_verify_requires_captcha_before_sending(): void
    {
        Queue::fake();
        Http::fake([self::SITEVERIFY => Http::response(['success' => false])]);

        $response = app(CommController::class)->sendEmailVerify(
            CommSendEmailVerify::create('/api/v1/passport/comm/sendEmailVerify', 'POST', ['email' => 'user@example.com', 'turnstile_token' => 'bad'])
        );

        $this->assertSame(400, $response->getStatusCode());
        $this->assertNull(Cache::get(CacheKey::get('EMAIL_VERIFY_CODE', 'user@example.com')));
        Queue::assertNothingPushed();
    }

    public function test_send_email_verify_sends_code_after_captcha_passes(): void
    {
        Queue::fake();
        Http::fake([self::SITEVERIFY => Http::response(['success' => true])]);

        $response = app(CommController::class)->sendEmailVerify(
            CommSendEmailVerify::create('/api/v1/passport/comm/sendEmailVerify', 'POST', ['email' => 'user@example.com', 'turnstile_token' => 'tok'])
        );

        $this->assertSame(200, $response->getStatusCode());
        $this->assertNotNull(Cache::get(CacheKey::get('EMAIL_VERIFY_CODE', 'user@example.com')));
    }

    public function test_register_does_not_reverify_captcha_when_email_code_is_required(): void
    {
        Http::fake();
        Cache::put(CacheKey::get('EMAIL_VERIFY_CODE', 'user@example.com'), 123456, 300);

        [$ok, $error] = app(RegisterService::class)->validateRegister(Request::create('/', 'POST', [
            'email' => 'user@example.com',
            'password' => 'password123',
            'email_code' => '123456',
        ]));

        $this->assertTrue($ok, json_encode($error));
        Http::assertNothingSent();
    }

    public function test_register_verifies_captcha_when_email_verification_is_off(): void
    {
        admin_setting(['email_verify' => 0]);
        Http::fake();

        [$ok, $error] = app(RegisterService::class)->validateRegister(Request::create('/', 'POST', [
            'email' => 'user@example.com',
            'password' => 'password123',
        ]));

        $this->assertFalse($ok);
        $this->assertSame(400, $error[0]);
    }
}
