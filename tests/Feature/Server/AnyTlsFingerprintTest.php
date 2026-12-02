<?php

namespace Tests\Feature\Server;

use App\Http\Controllers\V2\Admin\Server\ManageController;
use App\Models\Server;
use App\Models\User;
use App\Utils\Helper;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Symfony\Component\Yaml\Yaml;
use Tests\TestCase;

class AnyTlsFingerprintTest extends TestCase
{
    use RefreshDatabase;

    private User $subscriber;

    protected function setUp(): void
    {
        parent::setUp();

        $this->subscriber = User::create([
            'email' => 'anytls@example.com',
            'password' => Hash::make('test-secret'),
            'uuid' => Helper::guid(true),
            'token' => Helper::guid(),
            'group_id' => 1,
            'transfer_enable' => 1024,
            'expired_at' => null,
            'is_admin' => true,
        ]);

        Sanctum::actingAs($this->subscriber);
    }

    public function test_clash_meta_exports_only_enabled_anytls_fingerprints(): void
    {
        $this->saveFingerprintServers();

        $response = $this->get(
            route('client.subscribe', ['token' => $this->subscriber->token]),
            ['User-Agent' => 'meta/1.19.9'],
        )->assertOk();

        $nodes = array_column(Yaml::parse($response->getContent())['proxies'], null, 'name');

        $this->assertSame('firefox', $nodes['custom']['client-fingerprint'] ?? null);
        $this->assertSame('chrome', $nodes['default']['client-fingerprint'] ?? null);
        $this->assertArrayNotHasKey('client-fingerprint', $nodes['disabled']);
        $this->assertArrayNotHasKey('client-fingerprint', $nodes['omitted']);
    }

    public function test_sing_box_exports_only_enabled_anytls_fingerprints(): void
    {
        $this->saveFingerprintServers();

        $response = $this->get(
            route('client.subscribe', ['token' => $this->subscriber->token]),
            ['User-Agent' => 'sing-box/1.12.0'],
        )->assertOk();

        $nodes = array_column($response->json('outbounds'), null, 'tag');

        $this->assertSame(['enabled' => true, 'fingerprint' => 'firefox'], $nodes['custom']['tls']['utls'] ?? null);
        $this->assertSame(['enabled' => true, 'fingerprint' => 'chrome'], $nodes['default']['tls']['utls'] ?? null);
        $this->assertArrayNotHasKey('utls', $nodes['disabled']['tls']);
        $this->assertArrayNotHasKey('utls', $nodes['omitted']['tls']);
    }

    public function test_save_validates_anytls_fingerprint_settings(): void
    {
        $this->postJson(action([ManageController::class, 'save']), $this->serverPayload('invalid', [
            'utls' => ['enabled' => 'yes', 'fingerprint' => 42],
        ]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors([
                'protocol_settings.utls.enabled',
                'protocol_settings.utls.fingerprint',
            ]);
    }

    private function saveFingerprintServers(): void
    {
        $settings = [
            'custom' => ['utls' => ['enabled' => true, 'fingerprint' => 'firefox']],
            'default' => ['utls' => ['enabled' => true]],
            'disabled' => ['utls' => ['enabled' => false, 'fingerprint' => 'firefox']],
            'omitted' => [],
        ];

        foreach ($settings as $name => $protocolSettings) {
            $this->postJson(action([ManageController::class, 'save']), $this->serverPayload($name, $protocolSettings))
                ->assertOk()
                ->assertJsonPath('data', true);
        }
    }

    private function serverPayload(string $name, array $settings): array
    {
        return [
            'name' => $name,
            'type' => Server::TYPE_ANYTLS,
            'host' => 'anytls.example.com',
            'port' => 443,
            'server_port' => 443,
            'rate' => 1,
            'show' => true,
            'group_ids' => ['1'],
            'protocol_settings' => $settings,
        ];
    }
}
