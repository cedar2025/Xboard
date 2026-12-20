<?php

namespace Tests\Unit\Console;

use App\Models\Server;
use App\Models\User;
use App\Support\Setting;
use App\Utils\Helper;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Redis;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class CheckExpiredCommandTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        config([
            'cache.default' => 'array',
            // Setting explicitly resolves the named 'redis' store.
            'cache.stores.redis' => ['driver' => 'array'],
        ]);
        Cache::forgetDriver('redis');
        $this->app->forgetInstance(Setting::class);
        Cache::flush();
        admin_setting([
            'expiry_remove_enable' => 1,
            'expiry_grace_seconds' => 60,
        ]);
    }

    public function test_it_removes_expired_users_from_online_nodes_and_deduplicates(): void
    {
        $user = $this->createUser(time() - 3600, 2);
        $server = $this->createServer();

        Cache::put("node_ws_alive:{$server->id}", true);
        Redis::shouldReceive('publish')->once()->with('node:push', $this->removalPayload($server, $user))->andReturn(1);

        $this->artisan('check:expired')
            ->expectsOutputToContain('1 notified')
            ->assertExitCode(0);

        $this->assertTrue(Cache::has($this->notifiedKey($user)));

        $this->artisan('check:expired')
            ->expectsOutputToContain('0 notified, 1 already notified')
            ->assertExitCode(0);
    }

    #[DataProvider('publishFailures')]
    public function test_it_retries_a_batch_after_a_publish_failure(bool $throws): void
    {
        $user = $this->createUser(time() - 3600, 2);
        $first = $this->createServer();
        $second = $this->createServer();

        Cache::put("node_ws_alive:{$first->id}", true);
        Cache::put("node_ws_alive:{$second->id}", true);

        Redis::shouldReceive('publish')->twice()->with('node:push', $this->removalPayload($first, $user))->andReturn(1);
        $failure = Redis::shouldReceive('publish')->once()->with('node:push', $this->removalPayload($second, $user));
        if ($throws) {
            $failure->andThrow(new \RuntimeException('Redis unavailable'));
        } else {
            $failure->andReturn(0);
        }
        Redis::shouldReceive('publish')->once()->with('node:push', $this->removalPayload($second, $user))->andReturn(1);

        $this->artisan('check:expired')->assertExitCode(0);
        $this->assertFalse(Cache::has($this->notifiedKey($user)));

        $this->artisan('check:expired')
            ->expectsOutputToContain('1 notified')
            ->assertExitCode(0);
        $this->assertTrue(Cache::has($this->notifiedKey($user)));

        $this->artisan('check:expired')
            ->expectsOutputToContain('0 notified, 1 already notified')
            ->assertExitCode(0);
    }

    public static function publishFailures(): array
    {
        return ['no subscribers' => [false], 'exception' => [true]];
    }

    public function test_dry_run_neither_publishes_nor_marks_users(): void
    {
        $user = $this->createUser(time() - 3600, 2);
        $server = $this->createServer();
        Cache::put("node_ws_alive:{$server->id}", true);
        Redis::shouldReceive('publish')->never();

        $this->artisan('check:expired', ['--dry-run' => true])
            ->expectsOutputToContain('would remove 1 user(s)')
            ->assertExitCode(0);
        $this->assertFalse(Cache::has($this->notifiedKey($user)));
    }

    public function test_it_ignores_active_users_and_users_without_group(): void
    {
        $active = $this->createUser(time() + 3600, 2);
        $withoutGroup = $this->createUser(time() - 3600, null);

        $this->artisan('check:expired')->assertExitCode(0);

        $this->assertFalse(Cache::has($this->notifiedKey($active)));
        $this->assertFalse(Cache::has($this->notifiedKey($withoutGroup)));
    }

    private function createUser(int $expiredAt, ?int $groupId): User
    {
        return User::query()->create([
            'email' => 'user' . uniqid() . '@example.com',
            'password' => password_hash('password', PASSWORD_DEFAULT),
            'uuid' => Helper::guid(true),
            'token' => Helper::guid(true),
            'group_id' => $groupId,
            'expired_at' => $expiredAt,
            'transfer_enable' => 1073741824,
            'u' => 0,
            'd' => 0,
            'created_at' => time(),
            'updated_at' => time(),
        ]);
    }

    private function createServer(): Server
    {
        return Server::query()->create([
            'type' => 'vmess',
            'name' => 'test-node',
            'rate' => 1,
            'host' => '127.0.0.1',
            'port' => '443',
            'server_port' => 443,
            'group_ids' => ['2'],
            'show' => true,
            'enabled' => true,
        ]);
    }

    private function removalPayload(Server $server, User $user): string
    {
        return json_encode([
            'node_id' => $server->id,
            'event' => 'sync.user.delta',
            'data' => ['action' => 'remove', 'users' => [['id' => $user->id]]],
        ], JSON_THROW_ON_ERROR);
    }

    private function notifiedKey(User $user): string
    {
        return 'expiry_removed:' . $user->id . ':' . $user->expired_at;
    }
}
