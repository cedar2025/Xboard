<?php

namespace Tests\Feature\Client;

use App\Http\Controllers\V1\Client\ClientController;
use App\Models\Server;
use App\Models\SubscribeTemplate;
use App\Models\User;
use App\Protocols\Clash;
use App\Protocols\ClashMeta;
use App\Protocols\General;
use App\Protocols\Loon;
use App\Protocols\QuantumultX;
use App\Protocols\Shadowrocket;
use App\Protocols\Shadowsocks;
use App\Protocols\SingBox;
use App\Protocols\Stash;
use App\Protocols\Surfboard;
use App\Protocols\Surge;
use App\Services\Plugin\HookManager;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use PHPUnit\Framework\Attributes\DataProvider;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Yaml\Yaml;
use Tests\TestCase;

class SubscriptionConfigHookTest extends TestCase
{
    use RefreshDatabase;

    #[DataProvider('yamlProtocols')]
    public function test_filters_yaml_after_building_groups_and_rules(string $flag, string $template, string $protocol): void
    {
        SubscribeTemplate::setContent($template, <<<'YAML'
            proxies: []
            proxy-groups:
              - name: $app_name
                type: select
                proxies: [paid-pool, '/^free-/']
              - name: paid-pool
                type: select
                proxies: ['/^paid-/']
            rules: ['MATCH,DIRECT']
            YAML);
        admin_setting(['app_name' => 'Example']);
        $user = $this->makeSubscriber();

        $original = $this->subscribe($flag, $user);
        $originalConfig = Yaml::parse($original->getContent());
        $this->assertSame(['paid-pool', 'free-node'], $originalConfig['proxy-groups'][0]['proxies']);

        HookManager::registerFilter('protocol.config.generated', function (
            array $config,
            User $subscriber,
            string $handler,
            ?string $clientName,
            ?string $clientVersion
        ) use ($user, $protocol, $flag): array {
            $this->assertSame($user, $subscriber);
            $this->assertSame($protocol, $handler);
            $this->assertSame($flag, $clientName);
            $this->assertSame('3.4.0', $clientVersion);
            $this->assertSame(['free-node'], array_column($config['proxies'], 'name'));
            $this->assertSame(['$app_name'], array_column($config['proxy-groups'], 'name'));
            $this->assertSame(['paid-pool', 'free-node'], $config['proxy-groups'][0]['proxies']);
            $this->assertSame('DOMAIN,subscription.example.test,DIRECT', $config['rules'][0]);

            $config['proxy-groups'][0]['proxies'] = ['free-node'];
            return $config;
        });

        $filtered = $this->subscribe($flag, $user);
        $filteredConfig = Yaml::parse($filtered->getContent());
        $this->assertSame('Example', $filteredConfig['proxy-groups'][0]['name']);
        $this->assertSame(['free-node'], $filteredConfig['proxy-groups'][0]['proxies']);
        $this->assertSame('text/yaml', $filtered->headers->get('content-type'));
    }

    public static function yamlProtocols(): array
    {
        return [
            'Clash' => ['clash', 'clash', Clash::class],
            'Clash Meta' => ['meta', 'clashmeta', ClashMeta::class],
            'Stash' => ['stash', 'stash', Stash::class],
        ];
    }

    #[DataProvider('nonYamlProtocols')]
    public function test_filters_generated_subscription_before_output(string $flag, string $protocol, string $encoding): void
    {
        $decode = match ($encoding) {
            'json' => fn(string $body) => json_decode($body, true, flags: JSON_THROW_ON_ERROR),
            'base64' => fn(string $body) => base64_decode($body, true),
            'plain' => fn(string $body) => $body,
        };
        $user = $this->makeSubscriber();
        $original = $this->subscribe($flag, $user);
        $originalConfig = $decode($original->getContent());
        $filteredConfig = is_array($originalConfig)
            ? [...$originalConfig, 'filtered' => true]
            : $originalConfig . "# Filtered\r\n";
        $calls = 0;

        HookManager::registerFilter('protocol.config.generated', function (
            array|string $config,
            User $subscriber,
            string $handler
        ) use ($originalConfig, $filteredConfig, $user, $protocol, &$calls): array|string {
            $this->assertSame($originalConfig, $config);
            $this->assertSame($user, $subscriber);
            $this->assertSame($protocol, $handler);
            $calls++;

            return $filteredConfig;
        });

        $filtered = $this->subscribe($flag, $user);
        $this->assertSame(1, $calls);
        $this->assertSame($filteredConfig, $decode($filtered->getContent()));
        $this->assertSame($original->headers->get('content-type'), $filtered->headers->get('content-type'));
    }

    public static function nonYamlProtocols(): array
    {
        return [
            'Sing-box' => ['sing-box', SingBox::class, 'json'],
            'Shadowsocks SIP008' => ['shadowsocks', Shadowsocks::class, 'json'],
            'General fallback' => ['unknown-client', General::class, 'base64'],
            'Quantumult X' => ['quantumult-x', QuantumultX::class, 'base64'],
            'Shadowrocket' => ['shadowrocket', Shadowrocket::class, 'base64'],
            'Loon' => ['loon', Loon::class, 'plain'],
            'Surfboard' => ['surfboard', Surfboard::class, 'plain'],
            'Surge' => ['surge', Surge::class, 'plain'],
        ];
    }

    private function makeSubscriber(): User
    {
        return new User([
            'uuid' => 'test-subscriber',
            'token' => 'test-token',
            'u' => 0,
            'd' => 0,
            'transfer_enable' => 1024,
            'expired_at' => null,
        ]);
    }

    private function subscribe(string $flag, User $user): Response
    {
        $request = Request::create('https://subscription.example.test/', 'GET', ['flag' => "$flag/3.4.0"]);
        $this->app->instance('request', $request);

        return app(ClientController::class)->doSubscribe($request, $user, [[
            'id' => 1,
            'type' => Server::TYPE_SHADOWSOCKS,
            'name' => 'free-node',
            'host' => 'node.example.test',
            'port' => 443,
            'password' => 'test-node-secret',
            'protocol_settings' => ['cipher' => 'aes-128-gcm'],
        ]]);
    }
}
