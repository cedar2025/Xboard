<?php

namespace Tests\Feature\Server;

use App\Models\Server;
use App\Models\User;
use App\Services\ServerService;
use App\Utils\Helper;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use Symfony\Component\Yaml\Yaml;
use Tests\TestCase;

class PinnedSubscriptionTest extends TestCase
{
    use RefreshDatabase;

    private User $subscriber;

    protected function setUp(): void
    {
        parent::setUp();
        $this->subscriber = User::create([
            'email' => 'subscriber@example.test',
            'password' => 'unused',
            'uuid' => Helper::guid(true),
            'token' => Helper::guid(),
            'group_id' => 1,
            'transfer_enable' => 1024,
            'expired_at' => null,
        ]);

        $trojanSettings = ['tls' => 1, 'network' => 'tcp'];
        $pin = ['certificate_sha256' => str_repeat('ab', 32)];
        $nodes = [
            'ordinary' => [Server::TYPE_TROJAN, $trojanSettings],
            'pinned' => [Server::TYPE_TROJAN, $trojanSettings + $pin],
            'pinned-anytls' => [Server::TYPE_ANYTLS, ['tls' => ['allow_insecure' => true]] + $pin],
        ];
        foreach ($nodes as $name => [$type, $settings]) {
            Server::create([
                'name' => $name,
                'type' => $type,
                'group_ids' => ['1'],
                'show' => true,
                'host' => 'proxy.example.test',
                'port' => '443',
                'server_port' => 443,
                'rate' => 1,
                'protocol_settings' => $settings,
            ]);
        }
    }

    public function test_legacy_app_excludes_pinned_nodes_from_proxies_and_groups(): void
    {
        $url = '/api/v1/client/app/getConfig?token=' . $this->subscriber->token;
        $config = Yaml::parse($this->get($url)->assertOk()->getContent());

        $this->assertContains('ordinary', array_column($config['proxies'], 'name'));
        $this->assertNotContains('pinned', array_column($config['proxies'], 'name'));
        foreach ($config['proxy-groups'] as $group) {
            $this->assertNotContains('pinned', $group['proxies']);
        }
    }

    public function test_protocol_manager_keeps_the_requested_core_version(): void
    {
        $adapter = app('protocols.manager')->matchProtocol(
            'mihomo/1.19.34',
            $this->subscriber,
            ServerService::getAvailableServers($this->subscriber),
        );
        $nodes = Yaml::parse($adapter->handle()->getContent())['proxies'];
        $this->assertSame(str_repeat('ab', 32), array_column($nodes, null, 'name')['pinned']['fingerprint'] ?? null);
    }

    public static function mihomoRequests(): iterable
    {
        yield 'Mihomo core' => ['mihomo/1.19.34', null, true];
        yield 'Clash.Meta core' => ['clash.meta/v1.19.34', null, true];
        yield 'explicit target' => ['unknown', 'mihomo/1.19.34', true];
        yield 'explicit old target' => ['unknown', 'mihomo/1.19.19', false];
        yield 'format alone' => ['unknown', 'meta', true];
        yield 'bare format with core UA' => ['mihomo/1.19.34', 'meta', true];
        yield 'alias with old core UA' => ['mihomo/1.19.19', 'verge', false];
        yield 'GUI target with old core UA' => ['clash.meta/v1.19.19', 'verge/2.4.0', false];
        yield 'wrapper reporting core' => ['ClashVerge/2.4.0 mihomo/1.19.34', null, true];
        yield 'old core' => ['mihomo/1.19.19', null, false];
        yield 'versionless core' => ['mihomo', null, true];
        yield 'wrapper version alone' => ['ClashVerge/1.0.0', null, true];
        yield 'unrelated version' => ['reader/99.0 mihomo', null, true];
        yield 'Clash Party' => ['mihomo.party/v2.0.4 (clash.meta)', null, true];
        yield 'Clash Party with explicit format' => ['mihomo.party/v2.0.4 (clash.meta)', 'mihomo', true];
    }

    #[DataProvider('mihomoRequests')]
    public function test_pins_follow_the_requested_mihomo_format(string $agent, ?string $flag, bool $expectPin): void
    {
        $url = route('client.subscribe', ['token' => $this->subscriber->token, 'flag' => $flag]);
        $response = $this->get($url, ['User-Agent' => $agent])->assertOk();
        $this->assertStringContainsString('text/yaml', $response->headers->get('content-type'));
        $config = Yaml::parse($response->getContent());
        $nodes = array_column($config['proxies'], null, 'name');
        $this->assertArrayHasKey('ordinary', $nodes);
        $this->assertArrayNotHasKey('fingerprint', $nodes['ordinary']);

        foreach (['pinned', 'pinned-anytls'] as $name) {
            if ($expectPin) {
                $this->assertSame(str_repeat('ab', 32), $nodes[$name]['fingerprint'] ?? null);
                $this->assertFalse($nodes[$name]['skip-cert-verify']);
            } else {
                $this->assertArrayNotHasKey($name, $nodes);
            }
        }
    }

    public function test_generic_links_use_the_actual_hysteria_client_capability(): void
    {
        Server::create([
            'name' => 'pinned-hy2',
            'type' => Server::TYPE_HYSTERIA,
            'group_ids' => ['1'],
            'show' => true,
            'host' => 'proxy.example.test',
            'port' => '443',
            'server_port' => 443,
            'rate' => 1,
            'protocol_settings' => [
                'version' => 2,
                'tls' => ['allow_insecure' => true],
                'certificate_sha256' => str_repeat('cd', 32),
            ],
        ]);
        $url = route('client.subscribe', ['token' => $this->subscriber->token, 'flag' => 'general']);
        $forNative = $this->get($url, ['User-Agent' => 'hysteria/2.6.4'])->assertOk();
        $this->assertStringContainsString('pinSHA256=' . str_repeat('cd', 32), base64_decode($forNative->getContent(), true));

        $forImporter = $this->get($url, ['User-Agent' => 'v2rayN/7.25.6'])->assertOk();
        $links = base64_decode($forImporter->getContent(), true);
        $this->assertStringContainsString('#ordinary', $links);
        $this->assertStringNotContainsString('hysteria2://', $links);
    }
}
