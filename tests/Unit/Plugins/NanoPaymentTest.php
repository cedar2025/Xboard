<?php

namespace Tests\Unit\Plugins;

use PHPUnit\Framework\TestCase;
use Plugin\Nano\NanoPayment;

require_once __DIR__ . '/../../../plugins-core/Nano/NanoPayment.php';

class NanoPaymentTest extends TestCase
{
    private const ADDRESS = 'nano_3t6k35gi95xu6tergt6p69ck76ogmitsa8mnijtpxm9fkcm736xtoncuohr3';

    public function test_address_format(): void
    {
        $this->assertTrue(NanoPayment::isValidAddress(self::ADDRESS));
        $this->assertTrue(NanoPayment::isValidAddress('xrb_1111111111111111111111111111111111111111111111111111hifc8npp'));
        $this->assertFalse(NanoPayment::isValidAddress('nano_2t6k35gi95xu6tergt6p69ck76ogmitsa8mnijtpxm9fkcm736xtoncuohr3'));
        $this->assertFalse(NanoPayment::isValidAddress('nano_3t6k35gi95xu6tergt6p69ck76ogmitsa8mnijtpxm9fkcm736xtoncuohr'));
        $this->assertFalse(NanoPayment::isValidAddress('nano_3t6k35gi95xu6tergt6p69ck76ogmitsa8mnijtpxm9fkcm736xtoncuohl3'));
        $this->assertFalse(NanoPayment::isValidAddress('bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq'));
    }

    public function test_raw_and_micro_conversion(): void
    {
        $this->assertSame(1000000, NanoPayment::rawToMicro('1000000000000000000000000000000'));
        // 39 digits: 340282366.920938 XNO, far beyond a 64-bit integer in raw
        $this->assertSame(340282366920938, NanoPayment::rawToMicro('340282366920938463463374607431768211455'));
        $this->assertSame(0, NanoPayment::rawToMicro('999999999999999999999999'));
        $this->assertSame(0, NanoPayment::rawToMicro('2'));
        $this->assertSame(0, NanoPayment::rawToMicro('12a'));
        $this->assertSame('1500000000000000000000000000000', NanoPayment::microToRaw(1500000));
        $this->assertSame('0', NanoPayment::microToRaw(0));
        $this->assertSame('1.5', NanoPayment::microToXno(1500000));
        $this->assertSame('0.000123', NanoPayment::microToXno(123));
        $this->assertSame('2', NanoPayment::microToXno(2000000));
    }

    public function test_expected_amount_rounds_up_and_tags_the_order(): void
    {
        // 10.00 CNY at 1.47 CNY per XNO = 6.802721 XNO -> 6.803 XNO + tag
        $micro = NanoPayment::expectedMicro(1000, 1.47, '2026122312345678');
        $tag = NanoPayment::tag('2026122312345678');
        $this->assertSame(6803000 + $tag, $micro);
        $this->assertGreaterThanOrEqual(0, $tag);
        $this->assertLessThan(1000, $tag);
        // an exact price still lands on a 0.001 XNO step before the tag
        $this->assertSame(5000000 + NanoPayment::tag('A'), NanoPayment::expectedMicro(500, 1.0, 'A'));
        // the same total for two orders gives two amounts
        $this->assertNotSame(NanoPayment::expectedMicro(1000, 1.47, 'order-1'), NanoPayment::expectedMicro(1000, 1.47, 'order-2'));
        $this->assertSame(
            'nano:' . self::ADDRESS . '?amount=6803000000000000000000000000000',
            NanoPayment::paymentUri(self::ADDRESS, 6803000)
        );
    }

    public function test_expected_amount_refuses_bad_input(): void
    {
        $this->expectException(\InvalidArgumentException::class);
        NanoPayment::expectedMicro(1000, 0.0, 'x');
    }

    public function test_parse_history(): void
    {
        $send = str_repeat('A', 64);
        $legacy = str_repeat('B', 64);
        $history = ['history' => [
            ['type' => 'state', 'subtype' => 'receive', 'link' => $send, 'amount' => '6803123000000000000000000000000', 'local_timestamp' => '1766500000', 'confirmed' => 'true', 'hash' => str_repeat('C', 64)],
            ['type' => 'receive', 'source' => strtolower($legacy), 'amount' => '1000000000000000000000000000000', 'local_timestamp' => '1766500100', 'hash' => str_repeat('D', 64)],
            ['type' => 'state', 'subtype' => 'send', 'link' => str_repeat('E', 64), 'amount' => '5', 'local_timestamp' => '1766500200', 'confirmed' => 'true'],
            ['type' => 'state', 'subtype' => 'receive', 'link' => str_repeat('F', 64), 'amount' => '5', 'local_timestamp' => '1766500300', 'confirmed' => 'false'],
            ['type' => 'state', 'subtype' => 'epoch', 'link' => str_repeat('0', 64), 'amount' => '0', 'confirmed' => 'true'],
        ]];
        $this->assertSame([
            ['hash' => $send, 'micro' => 6803123, 'time' => 1766500000],
            ['hash' => $legacy, 'micro' => 1000000, 'time' => 1766500100],
        ], NanoPayment::parseHistory($history));
        $this->assertSame([], NanoPayment::parseHistory(['history' => '']));
    }

    public function test_parse_history_of_an_account_that_was_never_opened(): void
    {
        // rainstorm.city answers this for an account with no blocks (node.somenano.com: "history": "")
        $this->assertSame([], NanoPayment::parseHistory(['error' => 'Account not found']));
        $this->expectException(\RuntimeException::class);
        $this->expectExceptionMessage('Bad account number');
        NanoPayment::parseHistory(['error' => 'Bad account number']);
    }

    public function test_parse_receivable_with_times(): void
    {
        $a = str_repeat('1', 64);
        $b = str_repeat('2', 64);
        $receivable = ['blocks' => [
            $a => ['amount' => '6803123000000000000000000000000', 'source' => 'nano_1111111111111111111111111111111111111111111111111111hifc8npp'],
            $b => ['amount' => '1', 'source' => 'nano_1111111111111111111111111111111111111111111111111111hifc8npp'],
        ]];
        $info = ['blocks' => [
            $a => ['local_timestamp' => '1766500400', 'confirmed' => 'true'],
            $b => ['local_timestamp' => '1766500500', 'confirmed' => 'false'],
        ]];
        $this->assertSame([['hash' => $a, 'micro' => 6803123, 'time' => 1766500400]], NanoPayment::parseReceivable($receivable, $info));
        // a node with nothing receivable answers "blocks": ""
        $this->assertSame([], NanoPayment::parseReceivable(['blocks' => ''], []));
    }

    public function test_find_payment(): void
    {
        $payments = [
            ['hash' => 'OLD', 'micro' => 6803123, 'time' => 1000],
            ['hash' => 'USED', 'micro' => 6803123, 'time' => 3000],
            ['hash' => 'WRONG', 'micro' => 6803124, 'time' => 3000],
            ['hash' => 'UNTIMED', 'micro' => 6803123, 'time' => 0],
            ['hash' => 'GOOD', 'micro' => 6803123, 'time' => 3001],
        ];
        $this->assertSame('GOOD', NanoPayment::findPayment($payments, 6803123, 2000, ['used'])['hash']);
        $this->assertNull(NanoPayment::findPayment($payments, 6803123, 2000, ['USED', 'GOOD']));
        $this->assertNull(NanoPayment::findPayment($payments, 1, 0, []));
    }
}
