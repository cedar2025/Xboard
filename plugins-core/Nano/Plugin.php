<?php

namespace Plugin\Nano;

require_once __DIR__ . '/NanoPayment.php';

use App\Contracts\PaymentInterface;
use App\Exceptions\ApiException;
use App\Models\Order;
use App\Models\Payment;
use App\Services\OrderService;
use App\Services\Plugin\AbstractPlugin;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * Nano (XNO) payments straight to the admin's own account, with no payment provider.
 *
 * Nano has no memo field, so each order asks for its own exact amount: the price in
 * XNO rounded up to 0.001 XNO plus a tag in the last three micro-XNO digits. Nano has
 * no fees, so the account receives exactly that amount. A scheduled check reads the
 * account from a public node every minute and marks the order paid; there is no webhook.
 */
class Plugin extends AbstractPlugin implements PaymentInterface
{
    public const METHOD = 'Nano';

    private const DEFAULT_RPC = 'https://node.somenano.com/proxy';

    /** Pending orders are cancelled after 2 hours (OrderHandleJob); keep the quote a bit longer. */
    private const QUOTE_TTL = 3 * 3600;

    public function boot(): void
    {
        $this->filter('available_payment_methods', function ($methods) {
            if ($this->getConfig('enabled', true)) {
                $methods[self::METHOD] = [
                    'name' => $this->getConfig('display_name', 'Nano (XNO)'),
                    'icon' => $this->getConfig('icon', 'Ӿ'),
                    'plugin_code' => $this->getPluginCode(),
                    'type' => 'plugin'
                ];
            }
            return $methods;
        });
    }

    public function form(): array
    {
        return [
            'nano_address' => [
                'label' => '收款地址',
                'type' => 'string',
                'required' => true,
                'description' => '你自己的 Nano 账户地址（nano_ 开头）。用户直接付款到这个地址，无需第三方服务。'
            ],
            'xno_price' => [
                'label' => 'XNO 价格',
                'type' => 'string',
                'description' => '1 XNO 等于多少站点货币。留空则每 5 分钟从 CoinGecko 获取（按站点货币设置）。'
            ],
            'rpc_url' => [
                'label' => '节点 RPC 地址',
                'type' => 'string',
                'description' => '用于读取账户的 Nano 节点 RPC，留空使用公共节点 ' . self::DEFAULT_RPC
            ],
        ];
    }

    public function pay($order): array
    {
        $address = trim((string) $this->getConfig('nano_address'));
        if (!NanoPayment::isValidAddress($address)) {
            throw new ApiException('Nano 收款地址无效');
        }
        $key = self::quoteKey((int) $this->getConfig('id'), $order['trade_no']);
        $quote = Cache::get($key);
        if (!is_array($quote) || ($quote['total'] ?? null) !== (int) $order['total_amount']) {
            $price = $this->price();
            if ($price <= 0) {
                throw new ApiException('暂时无法获取 XNO 价格，请稍后再试');
            }
            $quote = [
                'total' => (int) $order['total_amount'],
                'micro' => NanoPayment::expectedMicro((int) $order['total_amount'], $price, $order['trade_no']),
                'since' => time(),
            ];
            Cache::put($key, $quote, self::QUOTE_TTL);
        }

        return [
            'type' => 0,
            'data' => NanoPayment::paymentUri($address, $quote['micro']),
        ];
    }

    /**
     * Nano has no payment provider to call us back; payments are found by the scheduled check.
     */
    public function notify($params): array|bool
    {
        return false;
    }

    public function schedule(Schedule $schedule): void
    {
        $schedule->call(function () {
            $this->checkPendingOrders();
        })->everyMinute()->name('nano-payment-check')->withoutOverlapping(5)->onOneServer();
    }

    public function checkPendingOrders(): void
    {
        $payments = Payment::where('payment', self::METHOD)->where('enable', true)->get();
        foreach ($payments as $payment) {
            try {
                $this->checkPayment($payment);
            } catch (\Throwable $e) {
                Log::warning('Nano payment check failed for payment ' . $payment->id . ': ' . $e->getMessage());
            }
        }
    }

    private function checkPayment(Payment $payment): void
    {
        $config = is_array($payment->config) ? $payment->config : [];
        $address = trim((string) ($config['nano_address'] ?? ''));
        if (!NanoPayment::isValidAddress($address)) {
            return;
        }
        $orders = Order::where('payment_id', $payment->id)
            ->where('status', Order::STATUS_PENDING)
            ->get();
        $quotes = [];
        foreach ($orders as $order) {
            $quote = Cache::get(self::quoteKey($payment->id, $order->trade_no));
            if (is_array($quote)) {
                $quotes[] = [$order, $quote];
            }
        }
        if (!$quotes) {
            return;
        }

        $rpc = trim((string) ($config['rpc_url'] ?? '')) ?: self::DEFAULT_RPC;
        // parseHistory reads the node's error itself: an account that has never received
        // anything is "Account not found" on some nodes, and its first payment is still receivable.
        $found = NanoPayment::parseHistory($this->rpc($rpc, [
            'action' => 'account_history',
            'account' => $address,
            'count' => '100',
            'raw' => 'true',
        ], false));
        $receivable = $this->rpc($rpc, [
            'action' => 'receivable',
            'account' => $address,
            'count' => '100',
            'source' => 'true',
        ]);
        $hashes = is_array($receivable['blocks'] ?? null) ? array_keys($receivable['blocks']) : [];
        if ($hashes) {
            $blocksInfo = $this->rpc($rpc, ['action' => 'blocks_info', 'hashes' => $hashes]);
            $found = array_merge($found, NanoPayment::parseReceivable($receivable, $blocksInfo));
        }
        if (!$found) {
            return;
        }

        $used = Order::whereIn('callback_no', array_column($found, 'hash'))->pluck('callback_no')->all();
        foreach ($quotes as [$order, $quote]) {
            $match = NanoPayment::findPayment($found, (int) $quote['micro'], (int) $quote['since'] - 60, $used);
            if (!$match) {
                continue;
            }
            if ((new OrderService($order))->paid($match['hash'])) {
                $used[] = $match['hash'];
                Log::info('Nano payment ' . $match['hash'] . ' paid order ' . $order->trade_no
                    . ' (' . NanoPayment::microToXno($match['micro']) . ' XNO), https://nanexplorer.com/nano/blocks/' . $match['hash']);
            }
        }
    }

    private function rpc(string $url, array $body, bool $failOnError = true): array
    {
        $response = Http::timeout(15)->acceptJson()->post($url, $body);
        if (!$response->successful()) {
            throw new \RuntimeException('RPC ' . $body['action'] . ' answered HTTP ' . $response->status());
        }
        $data = $response->json();
        if (!is_array($data) || ($failOnError && isset($data['error']))) {
            throw new \RuntimeException('RPC ' . $body['action'] . ' failed: ' . (is_array($data) ? $data['error'] : 'not JSON'));
        }
        return $data;
    }

    private function price(): float
    {
        $fixed = trim((string) $this->getConfig('xno_price'));
        if ($fixed !== '') {
            return is_numeric($fixed) ? (float) $fixed : 0.0;
        }
        $currency = strtolower((string) admin_setting('currency', 'CNY'));
        $key = 'nano_xno_price_' . $currency;
        $cached = Cache::get($key);
        if (is_numeric($cached) && $cached > 0) {
            return (float) $cached;
        }
        $response = Http::timeout(10)->acceptJson()->get('https://api.coingecko.com/api/v3/simple/price', [
            'ids' => 'nano',
            'vs_currencies' => $currency,
        ]);
        $price = $response->successful() ? (float) ($response->json('nano.' . $currency) ?? 0) : 0.0;
        if ($price > 0) {
            Cache::put($key, $price, 300);
        }
        return $price;
    }

    private static function quoteKey(int $paymentId, string $tradeNo): string
    {
        return 'nano_payment_quote:' . $paymentId . ':' . $tradeNo;
    }
}
