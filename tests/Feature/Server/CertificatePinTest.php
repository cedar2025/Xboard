<?php

namespace Tests\Feature\Server;

use App\Http\Middleware\InitializePlugins;
use App\Http\Requests\Admin\ServerSave;
use App\Models\Server;
use App\Protocols\ClashMeta;
use App\Protocols\General;
use App\Services\Plugin\HookManager;
use App\Support\AbstractProtocol;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Route;
use PHPUnit\Framework\Attributes\DataProvider;
use Symfony\Component\Yaml\Yaml;
use Tests\TestCase;

class CertificatePinTest extends TestCase
{
    private const PIN = 'abcd0123abcd0123abcd0123abcd0123abcd0123abcd0123abcd0123abcd0123';

    protected function setUp(): void
    {
        parent::setUp();

        $this->withoutMiddleware(InitializePlugins::class);
        Cache::store('redis')->put('admin_settings', []);
        Cache::store('redis')->put('subscribe_template:clashmeta', "proxies: []\nproxy-groups: []\nrules: []\n");

        Route::post('/test/server-certificate-pin', function (ServerSave $request) {
            $server = new Server($request->validated());
            $storedSettings = json_decode($server->getAttributes()['protocol_settings'] ?? '{}', true);

            return ['stored' => $storedSettings['certificate_sha256'] ?? null];
        });
    }

    #[DataProvider('compatibleTls')]
    public function test_admin_save_stores_canonical_pin_and_accepts_null(string $type, array $settings): void
    {
        $payload = $this->savePayload($type, $settings + [
            'certificate_sha256' => implode(':', str_split(strtoupper(self::PIN), 2)),
        ]);

        $this->postJson('/test/server-certificate-pin', $payload)
            ->assertOk()
            ->assertJsonPath('stored', self::PIN);

        $payload['protocol_settings']['certificate_sha256'] = null;

        $this->postJson('/test/server-certificate-pin', $payload)
            ->assertOk()
            ->assertJsonPath('stored', null);
    }

    public static function compatibleTls(): iterable
    {
        yield 'VMess TLS' => [Server::TYPE_VMESS, ['network' => 'tcp', 'tls' => 1]];
        yield 'VLESS TLS' => [Server::TYPE_VLESS, ['network' => 'tcp', 'tls' => 1]];
        yield 'Trojan default TLS' => [Server::TYPE_TROJAN, ['network' => 'tcp']];
        yield 'HTTP TLS' => [Server::TYPE_HTTP, ['tls' => 1]];
        yield 'SOCKS TLS' => [Server::TYPE_SOCKS, ['tls' => '1']];
        yield 'AnyTLS' => [Server::TYPE_ANYTLS, []];
        yield 'Hysteria 1' => [Server::TYPE_HYSTERIA, ['version' => 1]];
        yield 'Hysteria 2' => [Server::TYPE_HYSTERIA, ['version' => 2]];
        yield 'TUIC 4' => [Server::TYPE_TUIC, ['version' => 4]];
        yield 'TUIC 5' => [Server::TYPE_TUIC, ['version' => 5]];
    }

    #[DataProvider('invalidPins')]
    public function test_admin_save_rejects_malformed_pins(mixed $pin): void
    {
        $this->postJson('/test/server-certificate-pin', $this->savePayload(Server::TYPE_ANYTLS, [
            'certificate_sha256' => $pin,
        ]))->assertJsonValidationErrors('protocol_settings.certificate_sha256');
    }

    public static function invalidPins(): iterable
    {
        yield 'non-hex' => [str_repeat('g', 64)];
        yield 'short hash' => [str_repeat('f', 62)];
        yield 'multiple hashes' => [self::PIN . ',' . self::PIN];
        yield 'invalid colon placement' => [substr(self::PIN, 0, 1) . ':' . substr(self::PIN, 1)];
        yield 'base64' => [base64_encode(hex2bin(self::PIN))];
        yield 'array' => [[self::PIN]];
        yield 'integer' => [123];
    }

    #[DataProvider('incompatibleTls')]
    public function test_admin_save_rejects_incompatible_tls(string $type, array $settings): void
    {
        $settings['certificate_sha256'] = self::PIN;

        $this->postJson('/test/server-certificate-pin', $this->savePayload($type, $settings))
            ->assertJsonValidationErrors('protocol_settings.certificate_sha256');
    }

    public static function incompatibleTls(): iterable
    {
        yield 'plaintext VMess' => [Server::TYPE_VMESS, ['network' => 'tcp', 'tls' => 0]];
        yield 'VLESS REALITY' => [Server::TYPE_VLESS, ['network' => 'tcp', 'tls' => 2]];
        yield 'Trojan REALITY' => [Server::TYPE_TROJAN, ['network' => 'tcp', 'tls' => 2]];
        yield 'plaintext HTTP' => [Server::TYPE_HTTP, ['tls' => 0]];
        yield 'plaintext SOCKS' => [Server::TYPE_SOCKS, []];
        yield 'unsupported Naive TLS' => [Server::TYPE_NAIVE, ['tls' => 1]];
        yield 'unsupported Shadowsocks' => [Server::TYPE_SHADOWSOCKS, ['cipher' => 'aes-128-gcm']];
        yield 'unsupported Hysteria version' => [Server::TYPE_HYSTERIA, ['version' => 3]];
        yield 'unsupported TUIC version' => [Server::TYPE_TUIC, ['version' => 3]];
    }

    public function test_known_mihomo_core_exports_pins_without_an_insecure_fallback(): void
    {
        $nodes = [
            $this->node('vmess', ['network' => 'tcp', 'tls' => 1, 'utls' => ['enabled' => true, 'fingerprint' => 'chrome']]),
            $this->node('vless', ['network' => 'tcp', 'tls' => 1]),
            $this->node('trojan', ['network' => 'tcp', 'tls' => null]),
            $this->node('http', ['tls' => 1]),
            $this->node('socks', ['tls' => 1]),
            $this->node('anytls'),
            $this->node('hysteria', ['version' => 1], 'hysteria1'),
            $this->node('hysteria', ['version' => 2], 'hysteria2'),
            $this->node('tuic', ['version' => 4], 'tuic4'),
            $this->node('tuic', ['version' => 5], 'tuic5'),
        ];

        $adapter = new ClashMeta($this->user(), $nodes, 'mihomo', '1.19.20', 'mihomo/v1.19.20');
        $proxies = Yaml::parse($adapter->handle()->getContent())['proxies'];

        $this->assertCount(count($nodes), $proxies);
        foreach ($proxies as $proxy) {
            $this->assertSame(self::PIN, $proxy['fingerprint']);
            $this->assertFalse($proxy['skip-cert-verify']);
        }
        $this->assertSame('chrome', $proxies[0]['client-fingerprint']);
        $this->assertArrayHasKey('token', $proxies[8]);
        $this->assertArrayHasKey('uuid', $proxies[9]);
    }

    #[DataProvider('mihomoClients')]
    public function test_mihomo_uses_recognized_core_versions_for_pin_compatibility(string $userAgent, bool $expectPin): void
    {
        $pinned = $this->node('anytls');
        $unpinned = $this->node('anytls', ['certificate_sha256' => null], 'unpinned');
        $invalid = $this->node('anytls', ['certificate_sha256' => 'bad pin'], 'malformed');
        $plaintext = $this->node('vmess', ['network' => 'tcp', 'tls' => 0], 'plaintext');
        $reality = $this->node('vless', ['network' => 'tcp', 'tls' => 2], 'reality');
        $adapter = new ClashMeta(
            $this->user(),
            [$pinned, $unpinned, $invalid, $plaintext, $reality],
            'meta',
            '1.99.0',
            $userAgent
        );

        $proxies = Yaml::parse($adapter->handle()->getContent())['proxies'];

        $this->assertSame($expectPin ? ['anytls', 'unpinned'] : ['unpinned'], array_column($proxies, 'name'));
        $this->assertArrayNotHasKey('fingerprint', end($proxies));
    }

    public static function mihomoClients(): iterable
    {
        yield 'native Clash Meta' => ['Clash.Meta/v1.19.20', true];
        yield 'native Mihomo' => ['mihomo/1.19.21', true];
        yield 'GUI with Mihomo core version' => ['clash-verge/v2.4.0 mihomo/1.19.20', true];
        yield 'native old core' => ['mihomo/v1.19.19', false];
        yield 'GUI with old Mihomo core' => ['clash-verge/v2.4.0 mihomo/1.19.19', false];
        yield 'versionless UA' => ['meta', true];
        yield 'GUI wrapper UA' => ['clash-verge/v1.0.0', true];
        yield 'unrelated version followed by a core name' => ['wrapper/8.0.0 Mihomo', true];
        yield 'non-standalone name' => ['other-mihomo/1.19.19', true];
        yield 'incomplete core version' => ['mihomo/1.0', true];
        yield 'nonstandard core version' => ['mihomo/1.19.19-custom', true];
    }

    public function test_mihomo_gates_pinned_vless_xhttp_on_the_core_version(): void
    {
        $node = $this->node('vless', ['tls' => 1, 'network' => 'xhttp']);
        $oldCore = new ClashMeta($this->user(), [$node], 'mihomo', '1.19.20', 'mihomo/v1.19.20');
        $newCore = new ClashMeta($this->user(), [$node], 'mihomo', '1.19.22', 'mihomo/v1.19.22');

        $this->assertSame([], Yaml::parse($oldCore->handle()->getContent())['proxies']);
        $this->assertSame(self::PIN, Yaml::parse($newCore->handle()->getContent())['proxies'][0]['fingerprint']);
    }

    public function test_mihomo_gates_pinned_vmess_http_on_the_core_version(): void
    {
        $httpSettings = [
            'tls' => 1,
            'network' => 'tcp',
            'network_settings' => ['header' => ['type' => 'http']],
        ];
        $nodes = [
            $this->node('vmess', $httpSettings, 'pinned-http'),
            $this->node('vmess', $httpSettings + ['certificate_sha256' => null], 'unpinned-http'),
            $this->node('vmess', ['tls' => 1, 'network' => 'tcp'], 'pinned-tcp'),
        ];
        $oldCore = new ClashMeta($this->user(), $nodes, 'mihomo', '1.19.22', 'mihomo/v1.19.22');
        $newCore = new ClashMeta($this->user(), $nodes, 'mihomo', '1.19.23', 'mihomo/v1.19.23');

        $oldProxies = Yaml::parse($oldCore->handle()->getContent())['proxies'];
        $this->assertSame(['unpinned-http', 'pinned-tcp'], array_column($oldProxies, 'name'));
        $this->assertSame('http', $oldProxies[0]['network']);
        $this->assertArrayNotHasKey('fingerprint', $oldProxies[0]);
        $this->assertSame(self::PIN, $oldProxies[1]['fingerprint']);

        $newProxies = Yaml::parse($newCore->handle()->getContent())['proxies'];
        $this->assertSame(['pinned-http', 'unpinned-http', 'pinned-tcp'], array_column($newProxies, 'name'));
        $this->assertSame('http', $newProxies[0]['network']);
        $this->assertSame(self::PIN, $newProxies[0]['fingerprint']);
        $this->assertFalse($newProxies[0]['skip-cert-verify']);
    }

    #[DataProvider('generalClients')]
    public function test_general_only_exports_pins_for_compatible_hysteria2_clients(string $userAgent, bool $expectPin): void
    {
        $adapter = new General($this->user(), [
            $this->node('hysteria', ['version' => 2], 'native Hysteria 2'),
            $this->node('hysteria', ['version' => 1], 'pinned Hysteria 1'),
            $this->node('vmess', ['network' => 'tcp', 'tls' => 1], 'pinned VMess'),
            $this->node('hysteria', ['version' => 2, 'certificate_sha256' => null], 'unpinned Hysteria 2'),
        ], null, null, $userAgent);

        $links = explode("\r\n", trim(base64_decode($adapter->handle()->getContent())));

        $this->assertCount($expectPin ? 2 : 1, $links);
        $this->assertStringEndsWith('#unpinned%20Hysteria%202', end($links));
        if ($expectPin) {
            $this->assertStringEndsWith('#native%20Hysteria%202', $links[0]);
            parse_str(parse_url($links[0], PHP_URL_QUERY), $params);
            $this->assertSame(self::PIN, $params['pinSHA256']);
            $this->assertSame('1', $params['insecure']);
        }
    }

    public static function generalClients(): iterable
    {
        yield 'native client' => ['hysteria/v2.6.4', true];
        yield 'old client' => ['hysteria/v2.6.3', false];
        yield 'versionless UA' => ['general', false];
        yield 'third-party client' => ['v2rayn/v7.30.0', false];
    }

    public function test_unsupported_adapters_filter_pins_added_by_the_server_hook(): void
    {
        $unpinned = $this->node('anytls', ['certificate_sha256' => null], 'unpinned');
        HookManager::registerFilter('protocol.servers.filtered', fn (array $nodes) => [
            ...$nodes,
            $this->node('anytls'),
        ]);
        $adapter = new class ($this->user(), [$unpinned]) extends AbstractProtocol {
            public function handle(): array
            {
                return $this->servers;
            }
        };

        $this->assertSame([$unpinned], $adapter->handle());
    }

    private function savePayload(string $type, array $settings): array
    {
        return [
            'type' => $type,
            'name' => 'test server',
            'host' => 'example.test',
            'port' => 443,
            'server_port' => 443,
            'rate' => 1,
            'protocol_settings' => $settings,
        ];
    }

    private function node(string $type, array $settings = [], ?string $name = null): array
    {
        return [
            'type' => $type,
            'name' => $name ?? $type,
            'host' => 'example.test',
            'port' => 443,
            'password' => 'test-credential',
            'protocol_settings' => $settings + [
                'certificate_sha256' => self::PIN,
                'tls' => ['allow_insecure' => true],
                'tls_settings' => ['allow_insecure' => true],
            ],
        ];
    }

    private function user(): array
    {
        return ['u' => 0, 'd' => 0, 'transfer_enable' => 1, 'expired_at' => null];
    }
}
