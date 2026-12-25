<?php

namespace Plugin\Nano;

/**
 * Framework-free helpers for the Nano (XNO) payment plugin.
 *
 * Amounts are kept as integer micro-XNO (1 XNO = 1,000,000 micro-XNO).
 * The chain counts in raw (1 XNO = 10^30 raw), so a raw amount is converted
 * by cutting or appending 24 digits. No bcmath or gmp is needed.
 */
class NanoPayment
{
    public const RAW_PER_MICRO_DIGITS = 24;

    /** Every order amount is rounded up to 0.001 XNO before the per-order tag is added. */
    public const STEP_MICRO = 1000;

    public static function isValidAddress(string $address): bool
    {
        return (bool) preg_match('/^(nano|xrb)_[13][13456789abcdefghijkmnopqrstuwxyz]{59}$/', $address);
    }

    /**
     * Raw amount (decimal string) to micro-XNO, dropping dust below 0.000001 XNO.
     */
    public static function rawToMicro(string $raw): int
    {
        $raw = ltrim(trim($raw), '0');
        if ($raw === '' || !ctype_digit($raw)) {
            return 0;
        }
        if (strlen($raw) <= self::RAW_PER_MICRO_DIGITS) {
            return 0;
        }
        return (int) substr($raw, 0, -self::RAW_PER_MICRO_DIGITS);
    }

    public static function microToRaw(int $micro): string
    {
        if ($micro <= 0) {
            return '0';
        }
        return $micro . str_repeat('0', self::RAW_PER_MICRO_DIGITS);
    }

    public static function microToXno(int $micro): string
    {
        $whole = intdiv($micro, 1000000);
        $fraction = rtrim(str_pad((string) ($micro % 1000000), 6, '0', STR_PAD_LEFT), '0');
        return $fraction === '' ? (string) $whole : $whole . '.' . $fraction;
    }

    /**
     * Amount to ask for, in micro-XNO.
     *
     * @param int    $totalCents order total in hundredths of the site currency
     * @param float  $price      price of 1 XNO in the site currency
     * @param string $tradeNo    order number; it picks the tag in the last three micro digits,
     *                           so two orders of the same price ask for different amounts
     */
    public static function expectedMicro(int $totalCents, float $price, string $tradeNo): int
    {
        if ($totalCents <= 0 || $price <= 0) {
            throw new \InvalidArgumentException('order total and XNO price must be positive');
        }
        $micro = (int) ceil(round($totalCents * 10000 / $price, 6));
        $micro = (int) (ceil($micro / self::STEP_MICRO) * self::STEP_MICRO);
        return $micro + self::tag($tradeNo);
    }

    public static function tag(string $tradeNo): int
    {
        return crc32($tradeNo) % self::STEP_MICRO;
    }

    public static function paymentUri(string $address, int $micro): string
    {
        return 'nano:' . $address . '?amount=' . self::microToRaw($micro);
    }

    /**
     * Receives already pocketed by the account, from `account_history` with `raw: true`.
     *
     * @return array<int, array{hash: string, micro: int, time: int}> keyed by nothing; hash is the
     *         sender's send-block hash, the same one `receivable` reports before the receive
     */
    public static function parseHistory(array $response): array
    {
        if (isset($response['error'])) {
            // An account that has never received a block: some nodes answer "Account not found"
            // (others "history": ""). Any other error is a real failure.
            if ($response['error'] === 'Account not found') {
                return [];
            }
            throw new \RuntimeException('RPC account_history failed: ' . $response['error']);
        }
        $history = $response['history'] ?? [];
        if (!is_array($history)) {
            // a new account answers "history": ""
            return [];
        }
        $payments = [];
        foreach ($history as $block) {
            if (!is_array($block) || ($block['confirmed'] ?? 'true') !== 'true') {
                continue;
            }
            $type = $block['type'] ?? '';
            $subtype = $block['subtype'] ?? '';
            if ($type === 'state' && $subtype === 'receive') {
                $hash = $block['link'] ?? '';
            } elseif ($type === 'receive' || $type === 'open') {
                $hash = $block['source'] ?? '';
            } else {
                continue;
            }
            if (!preg_match('/^[0-9A-F]{64}$/i', $hash)) {
                continue;
            }
            $payments[] = [
                'hash' => strtoupper($hash),
                'micro' => self::rawToMicro((string) ($block['amount'] ?? '0')),
                'time' => (int) ($block['local_timestamp'] ?? 0),
            ];
        }
        return $payments;
    }

    /**
     * Sends not pocketed yet, from `receivable` with `source: true`, timed by one `blocks_info` call.
     */
    public static function parseReceivable(array $receivable, array $blocksInfo): array
    {
        $blocks = $receivable['blocks'] ?? [];
        if (!is_array($blocks)) {
            return [];
        }
        $info = $blocksInfo['blocks'] ?? [];
        $payments = [];
        foreach ($blocks as $hash => $entry) {
            if (!preg_match('/^[0-9A-F]{64}$/i', (string) $hash)) {
                continue;
            }
            $amount = is_array($entry) ? ($entry['amount'] ?? '0') : $entry;
            $details = $info[$hash] ?? [];
            if (($details['confirmed'] ?? 'false') !== 'true') {
                continue;
            }
            $payments[] = [
                'hash' => strtoupper((string) $hash),
                'micro' => self::rawToMicro((string) $amount),
                'time' => (int) ($details['local_timestamp'] ?? 0),
            ];
        }
        return $payments;
    }

    /**
     * First payment of exactly the expected amount, made after the order was priced,
     * whose send-block hash has not paid another order.
     *
     * @param array<int, array{hash: string, micro: int, time: int}> $payments
     * @param string[] $usedHashes
     */
    public static function findPayment(array $payments, int $expectedMicro, int $notBefore, array $usedHashes): ?array
    {
        $used = array_flip(array_map('strtoupper', $usedHashes));
        foreach ($payments as $payment) {
            if ($payment['micro'] !== $expectedMicro) {
                continue;
            }
            if ($payment['time'] <= 0 || $payment['time'] < $notBefore) {
                continue;
            }
            if (isset($used[$payment['hash']])) {
                continue;
            }
            return $payment;
        }
        return null;
    }
}
