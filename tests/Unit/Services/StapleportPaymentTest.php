<?php

namespace Tests\Unit\Services;

use App\Exceptions\ApiException;
use App\Http\Controllers\V1\Guest\PaymentController;
use App\Http\Controllers\V1\User\OrderController;
use App\Jobs\OrderHandleJob;
use App\Models\Order;
use App\Models\Payment;
use App\Models\Plugin;
use App\Services\PaymentService;
use App\Services\Plugin\HookManager;
use App\Services\Plugin\PluginManager;
use App\Support\Setting;
use Illuminate\Contracts\Http\Kernel;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class StapleportPaymentTest extends TestCase
{
    private const ORIGIN = 'https://pay.example.org';
    private const TRADE = '1234567890123456789012345';
    private const REMOTE = '0123456789abcdef0123456789abcdef';
    private const URL = self::ORIGIN . '/pay/abcdef0123456789abcdef0123456789';

    private Payment $payment;
    private Order $order;
    private string|false $oldKey;
    private string $key;
    private string $directory;
    private array $sent = [];
    private array $query = [];
    private string $checkout = self::URL;
    private bool $checkoutCheck = true;
    private ?\Closure $duringCreation = null;

    protected function setUp(): void
    {
        parent::setUp();
        $this->oldKey = getenv('STAPLEPORT_EPAY_KEY');
        $this->key = bin2hex(random_bytes(32));
        putenv('STAPLEPORT_EPAY_KEY=' . $this->key);
        config(['database.default' => 'gateway_test', 'database.connections.gateway_test' => [
            'driver' => 'sqlite', 'database' => ':memory:',
        ]]);
        Schema::create('v2_plugins', function (Blueprint $table) {
            $table->id();
            foreach (['code', 'version', 'config', 'type', 'name', 'installed_at'] as $key) {
                $table->string($key);
            }
            $table->boolean('is_enabled');
            $table->timestamps();
        });
        Schema::create('v2_payment', function (Blueprint $table) {
            $table->id();
            foreach (['uuid', 'payment', 'config', 'notify_domain'] as $key) {
                $table->string($key);
            }
            $table->boolean('enable');
            $table->integer('handling_fee_fixed')->nullable();
            $table->integer('handling_fee_percent')->nullable();
            $table->timestamps();
        });
        Schema::create('v2_order', function (Blueprint $table) {
            $table->id();
            $table->string('trade_no')->unique();
            foreach (['payment_id', 'user_id', 'total_amount', 'handling_amount', 'status', 'paid_at'] as $key) {
                $table->integer($key)->nullable();
            }
            $table->string('callback_no')->nullable();
            $table->timestamps();
        });
        $settings = $this->mock(Setting::class);
        $settings->shouldReceive('get')->with('currency')->andReturn('CNY');
        $settings->shouldReceive('get')->with('app_url')->andReturn('https://panel.example.org');
        $settings->shouldReceive('get')->with('force_https')->andReturn(true);
        HookManager::reset();
        $this->directory = storage_path('framework/testing/' . bin2hex(random_bytes(12)));
        File::ensureDirectoryExists($this->directory);
        $manager = new class ($this->directory) extends PluginManager {
            public function __construct(string $directory)
            {
                $this->pluginPath = $directory;
                $this->corePluginPath = $directory . '/core';
            }
        };
        $archive = $this->directory . '/plugin.zip';
        $zip = new \ZipArchive();
        $zip->open($archive, \ZipArchive::CREATE);
        foreach (['Plugin.php', 'config.json', 'README.md'] as $file) {
            $zip->addFile(base_path('docs/en/development/examples/Stapleport/' . $file), 'Stapleport/' . $file);
        }
        $zip->close();
        $this->assertTrue($manager->upload(new UploadedFile($archive, 'plugin.zip', null, null, true)));
        $this->app->instance(PluginManager::class, $manager);
        $manager->install('stapleport');
        $manager->enable('stapleport');
        File::copyDirectory(base_path('plugins-core/Epay'), $this->directory . '/core/Epay');
        $manager->install('epay');
        $manager->enable('epay');
        $this->payment = Payment::create([
            'payment' => 'Stapleport', 'enable' => true, 'uuid' => 'aBcD1234',
            'handling_fee_fixed' => 1,
            'notify_domain' => 'https://panel.example.org',
            'config' => ['origin' => self::ORIGIN, 'pid' => '72', 'network' => 'bsc', 'currency' => 'CNY', 'rate' => '720'],
        ]);
        $this->order = Order::create([
            'user_id' => 42, 'payment_id' => $this->payment->id, 'trade_no' => self::TRADE,
            'status' => Order::STATUS_PENDING, 'total_amount' => 7200, 'handling_amount' => 1,
        ]);
        Bus::fake();
        Http::preventStrayRequests();
        Http::fake([
            self::ORIGIN . '/mapi.php' => function ($request) {
                $this->sent = $request->data();
                if ($this->duringCreation) {
                    ($this->duringCreation)();
                }
                $result = ['code' => 1, 'payurl' => $this->checkout, 'trade_no' => self::REMOTE];
                return Http::response($this->checkoutCheck ? $result + ['checkout_check' => true] : $result);
            },
            self::ORIGIN . '/api.php' => function ($request) {
                $this->assertSame('POST', $request->method());
                $this->assertSame($this->signature($request->data()), $request['sign']);
                $this->assertSame(self::TRADE, $request['out_trade_no']);
                $this->assertSame(self::REMOTE, $request['trade_no']);
                $this->assertSame('order', $request['act']);
                return Http::response($this->query + [
                    'code' => 1, 'pid' => 72, 'status' => 1, 'network' => 'bsc', 'collect_status' => 'paid',
                    'currency' => 'USDT', 'trade_no' => self::REMOTE,
                ] + array_intersect_key($this->sent, array_flip(['money', 'type', 'param', 'name', 'out_trade_no'])));
            },
        ]);
    }

    protected function tearDown(): void
    {
        HookManager::reset();
        if (isset($this->directory)) {
            File::deleteDirectory($this->directory);
        }
        putenv($this->oldKey === false ? 'STAPLEPORT_EPAY_KEY' : 'STAPLEPORT_EPAY_KEY=' . $this->oldKey);
        parent::tearDown();
    }

    private function signature(array $fields): string
    {
        unset($fields['sign'], $fields['sign_type']);
        ksort($fields);
        return md5(urldecode(http_build_query($fields)) . $this->key);
    }

    private function pay(): void
    {
        $service = new PaymentService('Stapleport', $this->payment->id);
        $this->assertArrayHasKey('rate', $service->form());
        $response = $service->pay([
            'trade_no' => self::TRADE, 'user_id' => 42, 'total_amount' => 7201, 'stripe_token' => null,
        ]);
        $this->assertSame(['type' => 1, 'data' => self::URL], $response);
        $this->assertSame($this->signature($this->sent), $this->sent['sign']);
        $this->assertSame('10.01', $this->sent['money']);
        $this->assertSame('https://panel.example.org/api/v1/guest/payment/notify/Stapleport/aBcD1234', $this->sent['notify_url']);
        $this->assertArrayNotHasKey('return_url', $this->sent);
    }

    private function notifyPanel(array $override = [], string $extra = ''): mixed
    {
        $params = $override + ['trade_no' => self::REMOTE, 'trade_status' => 'TRADE_SUCCESS', 'sign_type' => 'MD5']
            + array_intersect_key($this->sent, array_flip(['money', 'type', 'param', 'name', 'out_trade_no', 'pid']));
        $params['sign'] ??= $this->signature($params);
        $request = Request::create($this->sent['notify_url'] . '?' . http_build_query($params) . $extra);
        $this->app->instance('request', $request);
        return (new PaymentController())->notify('Stapleport', 'aBcD1234', $request);
    }

    private function checkoutPanel(Payment $payment): array
    {
        $request = Request::create('https://panel.example.org/api/v1/user/order/checkout', 'POST', [
            'trade_no' => self::TRADE, 'method' => (string) $payment->id,
        ]);
        $this->app->instance('request', $request);
        $request->setUserResolver(fn () => (object) ['id' => 42]);
        return (new OrderController())->checkout($request)->getOriginalContent();
    }

    private function epay(): Payment
    {
        return Payment::create([
            'payment' => 'EPay', 'enable' => true, 'uuid' => 'other',
            'notify_domain' => 'https://panel.example.org', 'handling_fee_fixed' => 30,
            'config' => ['pid' => '123', 'url' => 'https://other.example.org', 'key' => 'another-key'],
        ]);
    }

    private function preflight(array $override = [], string $extra = '', string $query = ''): array
    {
        $params = $override + ['trade_no' => self::REMOTE, 'trade_status' => 'CHECKOUT', 'sign_type' => 'MD5']
            + array_intersect_key($this->sent, array_flip(['money', 'type', 'out_trade_no', 'pid']));
        $params['sign'] ??= $this->signature($params);
        $request = Request::create($this->sent['notify_url'] . $query, 'POST', $params, [], [], [
            'CONTENT_TYPE' => 'application/x-www-form-urlencoded', 'HTTP_X_COLLECT_CHECKOUT' => '1',
        ], http_build_query($params) . $extra);
        $response = $this->app->make(Kernel::class)->handle($request);
        return [$response->getStatusCode(), $response->getContent()];
    }

    public function test_original_epay_checkout_survives_failed_collect_replacement(): void
    {
        $this->order->update(['payment_id' => null, 'handling_amount' => null]);
        $epay = $this->epay();
        $result = $this->checkoutPanel($epay);
        $this->assertStringStartsWith('https://other.example.org/submit.php?', $result['data']);
        $this->assertStringContainsString('money=72.3', $result['data']);
        $this->duringCreation = function () use ($epay) {
            $this->assertSame($epay->id, $this->order->refresh()->payment_id);
            $this->assertSame(30, $this->order->handling_amount);
        };
        $this->checkoutCheck = false;
        try {
            $this->checkoutPanel($this->payment);
            $this->fail('Unsafe checkout returned.');
        } catch (ApiException $e) {
            $this->assertStringContainsString('EPAY_CHECKOUT_URL', $e->getMessage());
        }
        $this->assertSame($epay->id, $this->order->refresh()->payment_id);
        $this->assertSame(30, $this->order->handling_amount);
        $this->checkoutCheck = true;
        $this->assertSame(self::URL, $this->checkoutPanel($this->payment)['data']);
        $this->assertSame($this->payment->id, $this->order->refresh()->payment_id);
        $this->assertSame(1, $this->order->handling_amount);
        $this->assertSame('10.01', $this->sent['money']);
        $this->assertSame('success', $this->notifyPanel());
        Bus::assertDispatchedSyncTimes(OrderHandleJob::class, 1);
    }

    public function test_new_selection_cannot_overwrite_concurrent_change(): void
    {
        $this->order->update(['payment_id' => null, 'handling_amount' => null]);
        $this->duringCreation = function () {
            Order::whereKey($this->order->id)->update(['status' => Order::STATUS_CANCELLED]);
        };
        try {
            $this->checkoutPanel($this->payment);
            $this->fail('Cancelled order must not get a payment link.');
        } catch (ApiException $e) {
            $this->assertStringContainsString('Order changed', $e->getMessage());
        }
        $this->assertNull($this->order->refresh()->payment_id);
        $this->assertNull($this->order->handling_amount);
        $this->assertSame(Order::STATUS_CANCELLED, $this->order->status);
        Bus::assertNothingDispatched();
    }

    public function test_existing_epay_callback_still_settles_after_invalid_collect_link(): void
    {
        $epay = $this->epay();
        $this->order->update(['payment_id' => $epay->id, 'handling_amount' => 30]);
        $this->checkout = self::ORIGIN . '.invalid/pay/' . self::REMOTE;
        try {
            $this->checkoutPanel($this->payment);
            $this->fail('Invalid checkout accepted.');
        } catch (ApiException $e) {
            $this->assertStringContainsString('Invalid Collect checkout', $e->getMessage());
        }
        $params = [
            'pid' => '123', 'money' => '72.30', 'trade_no' => 'original-payment',
            'out_trade_no' => self::TRADE, 'trade_status' => 'TRADE_SUCCESS',
        ];
        ksort($params);
        $params['sign'] = md5(urldecode(http_build_query($params)) . 'another-key');
        $request = Request::create('https://panel.example.org/api/v1/guest/payment/notify/EPay/other', 'GET', $params);
        $response = $this->app->make(Kernel::class)->handle($request);
        $this->assertSame('success', $response->getContent());
        $this->assertSame($epay->id, $this->order->refresh()->payment_id);
        $this->assertSame(30, $this->order->handling_amount);
        $this->assertSame('original-payment', $this->order->callback_no);
        Bus::assertDispatchedSyncTimes(OrderHandleJob::class, 1);
    }

    public function test_timeout_does_not_bind_order_and_epay_still_works(): void
    {
        $this->order->update(['payment_id' => null, 'handling_amount' => null]);
        $this->duringCreation = static fn () => throw new ConnectionException('timeout');
        try {
            $this->checkoutPanel($this->payment);
            $this->fail('Payment link returned on timeout.');
        } catch (ApiException $e) {
            $this->assertStringContainsString('unavailable', $e->getMessage());
        }
        $this->assertNull($this->order->refresh()->payment_id);
        $this->assertNull($this->order->handling_amount);
        $this->assertSame([200, 'blocked'], $this->preflight());
        $this->assertStringStartsWith('https://other.example.org/submit.php?', $this->checkoutPanel($this->epay())['data']);
        Bus::assertNothingDispatched();
    }

    public function test_upload_upgrade_preserves_previous_order_and_payment_method(): void
    {
        $this->pay();
        $manager = app(PluginManager::class);
        $path = $manager->getPluginPath('stapleport') . '/config.json';
        $config = json_decode(File::get($path), true);
        File::put($path, json_encode(['version' => '1.0.0'] + $config));
        Plugin::where('code', 'stapleport')->update(['version' => '1.0.0']);
        $archive = $this->directory . '/plugin.zip';
        $this->assertTrue($manager->upload(new UploadedFile($archive, 'plugin.zip', null, null, true)));
        $this->assertSame($config['version'], Plugin::where('code', 'stapleport')->value('version'));
        $this->assertTrue($this->payment->refresh()->enable);
        $this->query = ['code' => -1];
        $this->assertSame([503, 'unavailable'], $this->preflight());
        $this->query = [];
        $this->assertSame('success', $this->notifyPanel());
        $this->assertSame([200, 'blocked'], $this->preflight());
        Bus::assertDispatchedSyncTimes(OrderHandleJob::class, 1);
    }

    public function test_existing_collect_binding_survives_fee_and_channel_changes(): void
    {
        $this->assertSame(self::URL, $this->checkoutPanel($this->payment)['data']);
        $this->payment->update(['handling_fee_fixed' => 9]);
        foreach ([$this->payment, $this->epay()] as $replacement) {
            try {
                $this->checkoutPanel($replacement);
                $this->fail('Existing invoice replaced.');
            } catch (ApiException $e) {
                $this->assertStringContainsString('existing Collect order', $e->getMessage());
            }
            $this->assertSame($this->payment->id, $this->order->refresh()->payment_id);
            $this->assertSame(1, $this->order->handling_amount);
        }
        Http::assertSentCount(1);
        $this->assertSame('success', $this->notifyPanel());
        Bus::assertDispatchedSyncTimes(OrderHandleJob::class, 1);
    }

    public function test_preflight_authenticates_original_quote_without_settlement(): void
    {
        $this->pay();
        $this->payment->update(['config' => ['rate' => '800'] + $this->payment->config]);
        foreach (['sign' => 'wrong', 'pid' => '3', 'type' => 'usdsp', 'trade_status' => 'TRADE_SUCCESS'] as $key => $field) {
            $this->assertSame([400, 'invalid'], $this->preflight([$key => $field]));
        }
        $this->assertSame([400, 'invalid'], $this->preflight([], '&pid=72'));
        $this->assertSame([400, 'invalid'], $this->preflight([], '', '?pid=72'));
        Http::assertSentCount(1);
        foreach (['pending', 'confirming', 'unavailable'] as $state) {
            $this->query = ['status' => 0, 'collect_status' => $state];
            $this->assertSame([200, 'payable'], $this->preflight());
        }
        $this->assertSame([200, 'blocked'], $this->preflight(['money' => '10.00']));
        $this->order->update(['handling_amount' => 2]);
        $this->assertSame([200, 'blocked'], $this->preflight());
        $this->order->update(['handling_amount' => 1, 'payment_id' => 2]);
        $this->assertSame([200, 'blocked'], $this->preflight());
        $this->order->update(['payment_id' => 1, 'status' => Order::STATUS_CANCELLED]);
        $this->assertSame([200, 'blocked'], $this->preflight());
        Bus::assertNothingDispatched();
    }

    public function test_testnet_preflight_never_credits_and_rejects_paid_or_disabled(): void
    {
        $this->payment->update(['config' => ['network' => 'sp-testnet'] + $this->payment->config]);
        $this->pay();
        $this->query = ['status' => 0, 'network' => 'sp-testnet', 'currency' => 'USDSP', 'collect_status' => 'pending'];
        $this->assertSame([200, 'payable'], $this->preflight());
        $this->query['collect_status'] = 'test_paid';
        $this->assertSame([200, 'blocked'], $this->preflight());
        $this->payment->update(['enable' => false]);
        $this->assertSame([200, 'blocked'], $this->preflight());
        $this->assertSame(Order::STATUS_PENDING, $this->order->refresh()->status);
        Bus::assertNothingDispatched();
    }

    public function test_paid_order_and_retry_use_original_quote_and_dispatch_once(): void
    {
        $this->pay();
        $this->payment->update(['config' => ['rate' => '800'] + $this->payment->config]);
        $this->assertSame('success', $this->notifyPanel());
        $this->assertSame(Order::STATUS_PROCESSING, $this->order->refresh()->status);
        $this->assertSame(self::REMOTE, $this->order->callback_no);
        $this->assertSame('success', $this->notifyPanel());
        Bus::assertDispatchedSyncTimes(OrderHandleJob::class, 1);
    }

    public function test_malformed_signed_or_duplicate_callbacks_do_not_pay(): void
    {
        $this->pay();
        foreach (['pid' => '73', 'money' => '10.00', 'param' => '720.wrong', 'type' => 'usdsp',
            'trade_status' => 'WAIT', 'sign' => 'invalid', 'sign_type' => 'other'] as $key => $value) {
            $this->assertNotSame('success', $this->notifyPanel([$key => $value]), $key);
        }
        $this->assertNotSame('success', $this->notifyPanel([], '&pid=72'));
        $this->assertSame(Order::STATUS_PENDING, $this->order->refresh()->status);
        Bus::assertNothingDispatched();
    }

    public function test_mismatched_query_or_local_order_requires_review(): void
    {
        $this->pay();
        foreach (['pid' => 77, 'trade_no' => 'wrong', 'out_trade_no' => 'wrong', 'money' => '10.00',
            'network' => 'sp-testnet', 'collect_status' => 'test_paid', 'status' => 0, 'currency' => 'USDSP',
            'token' => 'wrong', 'chain_id' => 78756, 'param' => 'wrong'] as $key => $value) {
            $this->query = [$key => $value];
            $this->assertNotSame('success', $this->notifyPanel(), $key);
        }
        $this->query = [];
        $this->order->update(['handling_amount' => 2]);
        $this->assertNotSame('success', $this->notifyPanel());
        $this->order->update(['handling_amount' => 1, 'payment_id' => 2]);
        $this->assertNotSame('success', $this->notifyPanel());
        $this->order->update(['payment_id' => 1, 'status' => Order::STATUS_CANCELLED]);
        $this->assertNotSame('success', $this->notifyPanel());
        Bus::assertNothingDispatched();
    }

    public function test_testnet_cannot_fulfill_even_with_signed_success(): void
    {
        $this->payment->update(['config' => ['network' => 'sp-testnet'] + $this->payment->config]);
        $this->pay();
        $this->assertSame('usdsp', $this->sent['type']);
        $this->assertNotSame('success', $this->notifyPanel(['type' => 'usdt']));
        Http::assertSentCount(1);
        Bus::assertNothingDispatched();
    }

    public function test_pinned_network_metadata_is_checked_when_present(): void
    {
        $this->pay();
        $this->query = ['chain_id' => 56, 'token' => '0x55d398326f99059fF775485246999027B3197955'];
        $this->assertSame('success', $this->notifyPanel());
        Bus::assertDispatchedSyncTimes(OrderHandleJob::class, 1);
    }

    public function test_rejects_foreign_checkout_origin(): void
    {
        $this->checkout = self::ORIGIN . '.invalid/pay/' . self::REMOTE;
        $this->expectException(ApiException::class);
        $this->pay();
    }

    public function test_rejects_unquoted_currency(): void
    {
        $this->payment->update(['config' => ['currency' => 'USD'] + $this->payment->config]);
        $this->expectException(ApiException::class);
        $this->pay();
    }
}
