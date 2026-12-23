<?php

namespace Plugin\Stapleport;

use App\Contracts\PaymentInterface;
use App\Exceptions\ApiException;
use App\Models\Order;
use App\Models\Payment;
use App\Services\Plugin\AbstractPlugin;
use App\Services\Plugin\HookManager;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;

class Plugin extends AbstractPlugin implements PaymentInterface
{
    private const TOKEN = '0x55d398326f99059ff775485246999027b3197955';
    private const SELECTION = 'stapleport.checkout.selection';

    public function boot(): void
    {
        $this->filter('available_payment_methods', function ($methods) {
            $methods['Stapleport'] = [
                'name' => 'Stapleport Collect',
                'icon' => '💳',
                'plugin_code' => $this->getPluginCode(),
                'type' => 'plugin',
            ];
            return $methods;
        });
        $this->deferCheckoutSelection();
        $this->listen('payment.notify.before', function (array $event) {
            [$method, $uuid, $request] = $event;
            if ($method === 'Stapleport' && $request->isMethod('POST') && $request->header('X-Collect-Checkout') === '1') {
                try {
                    [$body, $status] = $this->preflight($uuid);
                } catch (ApiException) {
                    [$body, $status] = ['unavailable', 503];
                }
                $this->intercept(response($body, $status, ['Content-Type' => 'text/plain', 'Cache-Control' => 'no-store']));
            }
        });
    }

    private function deferCheckoutSelection(): void
    {
        static $registered;
        $registered ??= new \WeakMap();
        $events = Order::getEventDispatcher();
        if (!isset($registered[$events])) {
            Order::saving(static function (Order $order) {
                if ($order->exists && (int) $order->status === Order::STATUS_PENDING
                    && app()->bound('request') && request()->isMethod('POST') && request()->is('api/v1/user/order/checkout')) {
                    HookManager::call(self::SELECTION, $order);
                }
            });
            $registered[$events] = true;
        }
        $this->listen(self::SELECTION, static function (Order $order) {
            if (!$order->isDirty(['payment_id', 'handling_amount'])) {
                return;
            }
            $previous = $order->getRawOriginal('payment_id');
            $methods = Payment::whereIn('id', [$previous, $order->payment_id])->pluck('payment', 'id');
            if ($methods->get($previous) === 'Stapleport') {
                throw new ApiException('Check the existing Collect order before changing the payment method or fee.');
            }
            if ($methods->get((int) $order->payment_id) === 'Stapleport') {
                $order->payment_id = (int) $order->payment_id;
                request()->attributes->set(self::SELECTION, clone $order);
                $order->syncOriginalAttributes(['payment_id', 'handling_amount']);
            }
        });
    }

    private function confirmSelection(Order $selection): void
    {
        DB::transaction(static function () use ($selection) {
            $current = Order::whereKey($selection->id)->lockForUpdate()->firstOrFail();
            foreach (['trade_no', 'user_id', 'status', 'payment_id', 'total_amount', 'handling_amount'] as $field) {
                if ($current->getRawOriginal($field) !== $selection->getRawOriginal($field)) {
                    throw new ApiException('Order changed during checkout. Check its status before retrying.');
                }
            }
            if ($selection->isDirty(['payment_id', 'handling_amount'])) {
                Order::whereKey($selection->id)->update($selection->only(['payment_id', 'handling_amount']));
            }
        });
    }

    public function form(): array
    {
        return [
            'origin' => [
                'type' => 'string', 'label' => 'Collect EPay HTTPS 地址',
                'description' => '例如 https://pay.example.org，密钥由服务进程环境变量 STAPLEPORT_EPAY_KEY 提供',
            ],
            'pid' => ['type' => 'string', 'label' => 'EPAY_PID'],
            'network' => ['type' => 'string', 'label' => '网络', 'default' => 'sp-testnet',
                'description' => 'sp-testnet 仅测试，bsc 正式收取 USDT'],
            'currency' => ['type' => 'string', 'label' => '站点货币代码', 'description' => '必须与站点设置一致'],
            'rate' => ['type' => 'string', 'label' => '每枚代币对应的站点分数',
                'description' => '整数，按站点货币的百分之一计价。应付代币向上取整到两位小数。'],
        ];
    }

    private function settings(): array
    {
        $key = getenv('STAPLEPORT_EPAY_KEY');
        $origin = $this->getConfig('origin');
        $pid = (string) $this->getConfig('pid');
        $network = $this->getConfig('network');
        $currency = $this->getConfig('currency');
        if (!is_string($origin) || !filter_var($origin, FILTER_VALIDATE_URL)
            || !preg_match('~^https://[a-z0-9.-]+\.[a-z]{2,}$~D', $origin)
            || !preg_match('/^[1-9][0-9]{0,11}$/D', $pid)
            || !is_string($key) || !preg_match('/^[!-~]{32,128}$/D', $key)
            || !in_array($network, ['bsc', 'sp-testnet'], true)
            || !is_string($currency) || !preg_match('/^[A-Z]{3,5}$/D', $currency)
            || $currency !== admin_setting('currency', 'CNY')) {
            throw new ApiException('Invalid Stapleport gateway settings.');
        }
        return compact('origin', 'pid', 'network', 'currency', 'key');
    }

    private function quote(Order $order, array $cfg, string $rate): array
    {
        $amount = (int) $order->total_amount + (int) $order->handling_amount;
        if (!preg_match('/^[1-9][0-9]{0,7}$/D', $rate) || $amount < 1 || $amount > 999999999999
            || (int) $order->payment_id !== (int) $this->getConfig('id')
            || !preg_match('/^[0-9]{1,64}$/D', $order->trade_no)) {
            throw new ApiException('Invalid Stapleport order or quote.');
        }
        $minor = intdiv($amount * 100 + (int) $rate - 1, (int) $rate);
        $binding = implode('|', [
            $order->id, $order->trade_no, $order->user_id, $order->payment_id, $order->total_amount,
            (int) $order->handling_amount, $cfg['currency'], $cfg['network'], $rate,
        ]);
        return [
            'pid' => $cfg['pid'],
            'type' => $cfg['network'] === 'bsc' ? 'usdt' : 'usdsp',
            'name' => 'Order ' . $order->trade_no,
            'out_trade_no' => $order->trade_no,
            'money' => sprintf('%d.%02d', intdiv($minor, 100), $minor % 100),
            'param' => $rate . '.' . hash_hmac('sha256', $binding, $cfg['key']),
        ];
    }

    private function sign(array $fields, string $key): string
    {
        unset($fields['sign'], $fields['sign_type']);
        ksort($fields, SORT_STRING);
        $pairs = [];
        foreach ($fields as $name => $value) {
            $pairs[] = $name . '=' . $value;
        }
        return md5(implode('&', $pairs) . $key);
    }

    private function post(array $cfg, string $path, array $fields): array
    {
        $fields['sign'] = $this->sign($fields, $cfg['key']);
        $fields['sign_type'] = 'MD5';
        try {
            $response = Http::asForm()->withoutRedirecting()->connectTimeout(3)->timeout($path === '/api.php' ? 5 : 20)
                ->post($cfg['origin'] . $path, $fields);
            $data = $response->ok() ? $response->json() : null;
            if (is_array($data) && ($data['code'] ?? null) === 1) {
                return $data;
            }
        } catch (ConnectionException) {
            throw new ApiException('Collect unavailable. Retry the same order.');
        }
        throw new ApiException('Check the existing Collect order before retrying.');
    }

    public function pay($order): array
    {
        $cfg = $this->settings();
        $local = request()->attributes->get(self::SELECTION)
            ?? Order::where('trade_no', $order['trade_no'])->where('user_id', $order['user_id'])
            ->where('status', Order::STATUS_PENDING)->firstOrFail();
        if ($local->trade_no !== (string) $order['trade_no'] || (int) $local->user_id !== (int) $order['user_id']
            || (int) $local->status !== Order::STATUS_PENDING
            || (int) $local->total_amount + (int) $local->handling_amount !== $order['total_amount']
            || !preg_match('~^https://[a-z0-9.-]+/api/v1/guest/payment/notify/Stapleport/[A-Za-z0-9-]+$~D', $order['notify_url'])
            || !str_ends_with($order['notify_url'], '/' . $this->getConfig('uuid'))) {
            throw new ApiException('Check the order amount and HTTPS notification URL.');
        }
        $fields = $this->quote($local, $cfg, (string) $this->getConfig('rate'));
        $data = $this->post($cfg, '/mapi.php', $fields + [
            'notify_url' => $order['notify_url'],
            'clientip' => request()->ip(),
        ]);
        if (($data['checkout_check'] ?? null) !== true) {
            throw new ApiException('Collect requires EPay 0.1.1 or later. Set EPAY_CHECKOUT_URL to the Xboard notification URL.');
        }
        $pattern = '~^' . preg_quote($cfg['origin'], '~') . '/pay/[a-f0-9]{32}$~D';
        if (!is_string($data['payurl'] ?? null) || !preg_match($pattern, $data['payurl'])
            || !is_string($data['trade_no'] ?? null) || !preg_match('/^[a-f0-9]{32}$/D', $data['trade_no'])) {
            throw new ApiException('Invalid Collect checkout.');
        }
        $this->confirmSelection($local);
        return ['type' => 1, 'data' => $data['payurl']];
    }

    private function validFields(array $params, array $cfg, bool $checkout): bool
    {
        $fields = ['pid', 'type', 'trade_no', 'out_trade_no', 'money', 'trade_status', 'sign', 'sign_type'];
        $raw = (string) request()->server('QUERY_STRING');
        if ($checkout) {
            if ($raw !== '' || strtolower(trim(explode(';', (string) request()->header('Content-Type'))[0]))
                !== 'application/x-www-form-urlencoded') {
                return false;
            }
            $raw = request()->getContent();
        } else {
            $fields[] = 'name';
            $fields[] = 'param';
        }
        if (!request()->isMethod($checkout ? 'POST' : 'GET') || count($params) !== count($fields)) {
            return false;
        }
        $seen = [];
        foreach (explode('&', $raw) as $pair) {
            $parts = explode('=', $pair, 2);
            $key = $parts[0];
            if (count($parts) !== 2 || isset($seen[$key]) || !in_array($key, $fields, true)
                || ($params[$key] ?? null) !== urldecode($parts[1])
                || preg_match('/[\x00-\x1f\x7f&]/', $params[$key])) {
                return false;
            }
            $seen[$key] = true;
        }
        return count($seen) === count($fields) && $params['pid'] === $cfg['pid']
            && $params['type'] === ($cfg['network'] === 'bsc' ? 'usdt' : 'usdsp')
            && $params['sign_type'] === 'MD5' && $params['trade_status'] === ($checkout ? 'CHECKOUT' : 'TRADE_SUCCESS')
            && preg_match('/^[0-9]{1,64}$/D', $params['out_trade_no'])
            && preg_match('/^[a-f0-9]{32}$/D', $params['trade_no'])
            && hash_equals($this->sign($params, $cfg['key']), $params['sign']);
    }

    private function preflight(string $uuid): array
    {
        $payment = Payment::where('uuid', $uuid)->where('payment', 'Stapleport')->first();
        if (!$payment || $payment->uuid !== $uuid || !is_array($payment->config)) {
            return ['invalid', 400];
        }
        $gateway = clone $this;
        $gateway->setConfig(['id' => $payment->id] + $payment->config);
        $cfg = $gateway->settings();
        $params = request()->request->all();
        if (!$gateway->validFields($params, $cfg, true)) {
            return ['invalid', 400];
        }
        $ids = ['out_trade_no' => $params['out_trade_no'], 'trade_no' => $params['trade_no']];
        $pending = Order::where('trade_no', $ids['out_trade_no'])->where('status', Order::STATUS_PENDING)
            ->where('payment_id', $payment->id);
        if (!$payment->enable || !$pending->exists()) {
            return ['blocked', 200];
        }
        $result = $gateway->post($cfg, '/api.php', $ids + ['act' => 'order', 'pid' => $cfg['pid']]);
        if (!is_string($result['param'] ?? null)) {
            return ['invalid', 502];
        }
        $order = $pending->first();
        if (!$order || $order->trade_no !== $ids['out_trade_no']
            || !in_array($result['collect_status'] ?? null, ['pending', 'confirming', 'unavailable'], true)) {
            return ['blocked', 200];
        }
        $quote = $gateway->quote($order, $cfg, explode('.', $result['param'], 2)[0]);
        $expected = ['pid' => (int) $cfg['pid'], 'status' => 0, 'network' => $cfg['network'],
            'currency' => strtoupper($quote['type'])] + $ids + $quote;
        foreach ($expected as $key => $value) {
            if (($result[$key] ?? null) !== $value) {
                return ['blocked', 200];
            }
        }
        return [$params['money'] === $quote['money'] ? 'payable' : 'blocked', 200];
    }

    public function notify($params): array|bool
    {
        $cfg = $this->settings();
        if ($cfg['network'] !== 'bsc' || !is_array($params) || !$this->validFields($params, $cfg, false)) {
            return false;
        }
        $ids = ['out_trade_no' => $params['out_trade_no'], 'trade_no' => $params['trade_no']];
        $result = $this->post($cfg, '/api.php', $ids + ['act' => 'order', 'pid' => $cfg['pid']]);
        $order = Order::where('trade_no', $ids['out_trade_no'])->first();
        if (!$order || $order->trade_no !== $ids['out_trade_no']
            || !in_array((int) $order->status, [Order::STATUS_PENDING, Order::STATUS_PROCESSING, Order::STATUS_COMPLETED], true)
            || ((int) $order->status !== Order::STATUS_PENDING && $order->callback_no !== $ids['trade_no'])) {
            return false;
        }
        $quote = $this->quote($order, $cfg, explode('.', $params['param'], 2)[0]);
        foreach ($quote as $key => $value) {
            if ($params[$key] !== $value) {
                return false;
            }
        }
        $expected = ['pid' => (int) $cfg['pid'], 'status' => 1, 'collect_status' => 'paid',
            'network' => 'bsc', 'currency' => 'USDT'] + $ids + $quote;
        foreach ($expected as $key => $value) {
            if (($result[$key] ?? null) !== $value) {
                return false;
            }
        }
        if (array_key_exists('chain_id', $result) || array_key_exists('token', $result)) {
            if (($result['chain_id'] ?? null) !== 56 || !is_string($result['token'] ?? null)
                || strtolower($result['token']) !== self::TOKEN) {
                return false;
            }
        }
        return ['trade_no' => $order->trade_no, 'callback_no' => $ids['trade_no']];
    }
}
