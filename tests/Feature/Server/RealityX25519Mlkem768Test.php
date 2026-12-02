<?php

namespace Tests\Feature\Server;

use App\Http\Requests\Admin\ServerSave;
use App\Models\Server;
use App\Protocols\ClashMeta;
use App\Protocols\General;
use Illuminate\Support\Facades\Validator;
use Tests\TestCase;

class RealityX25519Mlkem768Test extends TestCase
{
    private const UUID = '00000000-0000-0000-0000-000000000001';

    private const PUBLIC_KEY = 'test-public-key';

    private const SHORT_ID = '00112233';

    public function test_reality_model_casts_support_flag_for_vless_and_trojan(): void
    {
        foreach ([Server::TYPE_VLESS, Server::TYPE_TROJAN] as $type) {
            $this->assertFalse($this->readModelFlag($type, ['public_key' => self::PUBLIC_KEY]));
            $this->assertFalse($this->readModelFlag($type, ['support_x25519mlkem768' => null]));
            $this->assertFalse($this->readModelFlag($type, ['support_x25519mlkem768' => false]));
            $this->assertFalse($this->readModelFlag($type, ['support_x25519mlkem768' => 0]));
            $this->assertTrue($this->readModelFlag($type, ['support_x25519mlkem768' => true]));
            $this->assertTrue($this->readModelFlag($type, ['support_x25519mlkem768' => 1]));
        }
    }

    public function test_reality_model_keeps_flag_disabled_when_reality_settings_absent(): void
    {
        foreach ([Server::TYPE_VLESS, Server::TYPE_TROJAN] as $type) {
            $settings = $this->makeModel($type, ['tls' => 2])->protocol_settings;

            $this->assertFalse((bool) data_get($settings, 'reality_settings.support_x25519mlkem768', false));
        }
    }

    public function test_server_save_accepts_boolean_and_null_reality_support_flag(): void
    {
        foreach ([Server::TYPE_VLESS, Server::TYPE_TROJAN] as $type) {
            foreach ([true, false, null, 1, 0, '1', '0'] as $value) {
                $this->assertTrue(
                    $this->passesRealityFlagRule($type, $value),
                    sprintf('%s should accept %s', $type, var_export($value, true))
                );
            }

            foreach (['invalid', 2, []] as $value) {
                $this->assertFalse(
                    $this->passesRealityFlagRule($type, $value),
                    sprintf('%s should reject %s', $type, var_export($value, true))
                );
            }
        }
    }

    public function test_clash_meta_vless_reality_emits_flag_only_when_enabled(): void
    {
        $enabled = ClashMeta::buildVless(self::UUID, $this->makeServerArray([
            'tls' => 2,
            'reality_settings' => [
                'public_key' => self::PUBLIC_KEY,
                'short_id' => self::SHORT_ID,
                'support_x25519mlkem768' => true,
            ],
        ]));

        $this->assertTrue($enabled['reality-opts']['support-x25519mlkem768']);
        $this->assertSame(self::PUBLIC_KEY, $enabled['reality-opts']['public-key']);
        $this->assertSame(self::SHORT_ID, $enabled['reality-opts']['short-id']);

        $disabled = ClashMeta::buildVless(self::UUID, $this->makeServerArray([
            'tls' => 2,
            'reality_settings' => [
                'public_key' => self::PUBLIC_KEY,
                'short_id' => self::SHORT_ID,
                'support_x25519mlkem768' => false,
            ],
        ]));

        $this->assertArrayNotHasKey('support-x25519mlkem768', $disabled['reality-opts']);

        $absent = ClashMeta::buildVless(self::UUID, $this->makeServerArray([
            'tls' => 2,
            'reality_settings' => [
                'public_key' => self::PUBLIC_KEY,
                'short_id' => self::SHORT_ID,
            ],
        ]));

        $this->assertArrayNotHasKey('support-x25519mlkem768', $absent['reality-opts']);

        $null = ClashMeta::buildVless(self::UUID, $this->makeServerArray([
            'tls' => 2,
            'reality_settings' => [
                'public_key' => self::PUBLIC_KEY,
                'short_id' => self::SHORT_ID,
                'support_x25519mlkem768' => null,
            ],
        ]));

        $this->assertSame($disabled['reality-opts'], $null['reality-opts']);
        $this->assertSame($absent['reality-opts'], $null['reality-opts']);

        $tls = ClashMeta::buildVless(self::UUID, $this->makeServerArray([
            'tls' => 1,
            'reality_settings' => ['support_x25519mlkem768' => true],
        ]));

        $this->assertArrayNotHasKey('reality-opts', $tls);
    }

    public function test_clash_meta_trojan_reality_emits_flag_only_when_enabled(): void
    {
        $enabled = ClashMeta::buildTrojan(self::UUID, $this->makeServerArray([
            'tls' => 2,
            'reality_settings' => [
                'public_key' => self::PUBLIC_KEY,
                'short_id' => self::SHORT_ID,
                'support_x25519mlkem768' => true,
            ],
        ]));

        $this->assertTrue($enabled['reality-opts']['support-x25519mlkem768']);
        $this->assertSame(self::PUBLIC_KEY, $enabled['reality-opts']['public-key']);
        $this->assertSame(self::SHORT_ID, $enabled['reality-opts']['short-id']);

        $disabled = ClashMeta::buildTrojan(self::UUID, $this->makeServerArray([
            'tls' => 2,
            'reality_settings' => [
                'public_key' => self::PUBLIC_KEY,
                'short_id' => self::SHORT_ID,
                'support_x25519mlkem768' => false,
            ],
        ]));

        $this->assertArrayNotHasKey('support-x25519mlkem768', $disabled['reality-opts']);

        $absent = ClashMeta::buildTrojan(self::UUID, $this->makeServerArray([
            'tls' => 2,
            'reality_settings' => [
                'public_key' => self::PUBLIC_KEY,
                'short_id' => self::SHORT_ID,
            ],
        ]));

        $this->assertArrayNotHasKey('support-x25519mlkem768', $absent['reality-opts']);

        $null = ClashMeta::buildTrojan(self::UUID, $this->makeServerArray([
            'tls' => 2,
            'reality_settings' => [
                'public_key' => self::PUBLIC_KEY,
                'short_id' => self::SHORT_ID,
                'support_x25519mlkem768' => null,
            ],
        ]));

        $this->assertSame($disabled['reality-opts'], $null['reality-opts']);
        $this->assertSame($absent['reality-opts'], $null['reality-opts']);

        $tls = ClashMeta::buildTrojan(self::UUID, $this->makeServerArray([
            'tls' => 1,
            'reality_settings' => ['support_x25519mlkem768' => true],
        ]));

        $this->assertArrayNotHasKey('reality-opts', $tls);
    }

    public function test_general_vless_reality_emits_flag_only_when_enabled(): void
    {
        $enabled = $this->queryOf(General::buildVless(self::UUID, $this->makeServerArray([
            'tls' => 2,
            'reality_settings' => [
                'public_key' => self::PUBLIC_KEY,
                'short_id' => self::SHORT_ID,
                'server_name' => 'example.com',
                'support_x25519mlkem768' => true,
            ],
        ])));

        $this->assertSame('true', $enabled['support-x25519mlkem768']);
        $this->assertSame(self::PUBLIC_KEY, $enabled['pbk']);
        $this->assertSame(self::SHORT_ID, $enabled['sid']);

        $disabled = $this->queryOf(General::buildVless(self::UUID, $this->makeServerArray([
            'tls' => 2,
            'reality_settings' => [
                'public_key' => self::PUBLIC_KEY,
                'short_id' => self::SHORT_ID,
                'support_x25519mlkem768' => false,
            ],
        ])));

        $this->assertArrayNotHasKey('support-x25519mlkem768', $disabled);

        $absent = $this->queryOf(General::buildVless(self::UUID, $this->makeServerArray([
            'tls' => 2,
            'reality_settings' => [
                'public_key' => self::PUBLIC_KEY,
                'short_id' => self::SHORT_ID,
            ],
        ])));

        $this->assertArrayNotHasKey('support-x25519mlkem768', $absent);

        $null = $this->queryOf(General::buildVless(self::UUID, $this->makeServerArray([
            'tls' => 2,
            'reality_settings' => [
                'public_key' => self::PUBLIC_KEY,
                'short_id' => self::SHORT_ID,
                'support_x25519mlkem768' => null,
            ],
        ])));

        $this->assertSame($disabled, $null);
        $this->assertSame($absent, $null);

        $tls = $this->queryOf(General::buildVless(self::UUID, $this->makeServerArray([
            'tls' => 1,
            'reality_settings' => ['support_x25519mlkem768' => true],
        ])));

        $this->assertArrayNotHasKey('support-x25519mlkem768', $tls);
    }

    public function test_general_trojan_reality_never_emits_flag(): void
    {
        $query = $this->queryOf(General::buildTrojan(self::UUID, $this->makeServerArray([
            'tls' => 2,
            'reality_settings' => [
                'public_key' => self::PUBLIC_KEY,
                'short_id' => self::SHORT_ID,
                'support_x25519mlkem768' => true,
            ],
        ])));

        $this->assertArrayNotHasKey('support-x25519mlkem768', $query);
        $this->assertSame(self::PUBLIC_KEY, $query['pbk']);
        $this->assertSame(self::SHORT_ID, $query['sid']);
    }

    private function readModelFlag(string $type, array $realitySettings): mixed
    {
        $settings = $this->makeModel($type, [
            'tls' => 2,
            'reality_settings' => $realitySettings,
        ])->protocol_settings;

        return $settings['reality_settings']['support_x25519mlkem768'];
    }

    private function makeModel(string $type, array $settings): Server
    {
        $server = new Server();
        $server->setRawAttributes([
            'type' => $type,
            'protocol_settings' => json_encode($settings),
        ], true);

        return $server;
    }

    private function makeServerArray(array $settings): array
    {
        $settings['utls'] ??= ['enabled' => true, 'fingerprint' => 'chrome'];

        return [
            'name' => 'reality-node',
            'host' => '127.0.0.1',
            'port' => 443,
            'protocol_settings' => $settings,
        ];
    }

    private function passesRealityFlagRule(string $type, mixed $value): bool
    {
        $request = new ServerSave();
        $request->merge(['type' => $type]);
        $rules = $request->rules();

        return Validator::make(
            ['protocol_settings' => ['reality_settings' => ['support_x25519mlkem768' => $value]]],
            ['protocol_settings.reality_settings.support_x25519mlkem768' => $rules['protocol_settings.reality_settings.support_x25519mlkem768']]
        )->passes();
    }

    private function queryOf(string $link): array
    {
        $query = parse_url(trim($link), PHP_URL_QUERY) ?? '';
        parse_str($query, $params);

        return $params;
    }
}
