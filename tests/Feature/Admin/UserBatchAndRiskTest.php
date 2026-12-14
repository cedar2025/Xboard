<?php

namespace Tests\Feature\Admin;

use App\Http\Controllers\V2\Admin\UserController;
use App\Jobs\NodeUserSyncJob;
use App\Models\Order;
use App\Models\Plan;
use App\Models\StatUser;
use App\Models\User;
use App\Services\DeviceStateService;
use App\Services\RiskService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Redis;
use Tests\TestCase;

/**
 * 用户批量操作（延长到期、加流量、换套餐、解封）和异常用户识别。
 */
class UserBatchAndRiskTest extends TestCase
{
    use RefreshDatabase;

    private int $seq = 0;

    protected function tearDown(): void
    {
        foreach (Redis::keys(DeviceStateService::PEAK_PREFIX . '*') as $key) {
            Redis::del(substr($key, strlen((string) config('database.redis.options.prefix', ''))));
        }
        parent::tearDown();
    }

    public function test_extend_only_touches_active_users_unless_include_expired(): void
    {
        $now = time();
        $active = $this->user(['expired_at' => $now + 10 * 86400]);
        $expired = $this->user(['expired_at' => $now - 5 * 86400]);
        $forever = $this->user(['expired_at' => null]);

        $res = $this->batch(['action' => 'extend', 'days' => 3, 'scope' => 'all']);
        $this->assertSame(['matched' => 1, 'updated' => 1], $res);
        $this->assertSame($now + 13 * 86400, (int) $active->fresh()->expired_at);
        $this->assertSame($now - 5 * 86400, (int) $expired->fresh()->expired_at);
        $this->assertNull($forever->fresh()->expired_at);

        $res = $this->batch(['action' => 'extend', 'days' => 3, 'include_expired' => true, 'scope' => 'selected', 'user_ids' => [$expired->id]]);
        $this->assertSame(1, $res['updated']);
        $this->assertEqualsWithDelta(time() + 3 * 86400, (int) $expired->fresh()->expired_at, 5);
    }

    public function test_add_traffic_set_plan_and_unban_respect_filtered_scope(): void
    {
        $plan = Plan::create(['group_id' => 7, 'transfer_enable' => 100, 'name' => '高级', 'show' => 1, 'sort' => 0, 'renew' => 1, 'prices' => [], 'sell' => 1, 'created_at' => time(), 'updated_at' => time()]);
        $a = $this->user(['email' => 'vip-a@example.com', 'transfer_enable' => 1073741824, 'banned' => 1]);
        $b = $this->user(['email' => 'vip-b@example.com', 'transfer_enable' => 0]);
        $other = $this->user(['email' => 'other@example.com', 'transfer_enable' => 0, 'banned' => 1]);
        $filter = [['id' => 'email', 'value' => 'vip-']];

        $this->batch(['action' => 'add_traffic', 'traffic_gb' => 1.5, 'scope' => 'filtered', 'filter' => $filter]);
        $this->assertSame(1073741824 + 1610612736, (int) $a->fresh()->transfer_enable);
        $this->assertSame(1610612736, (int) $b->fresh()->transfer_enable);
        $this->assertSame(0, (int) $other->fresh()->transfer_enable);

        $this->batch(['action' => 'set_plan', 'plan_id' => $plan->id, 'scope' => 'filtered', 'filter' => $filter]);
        $this->assertSame([$plan->id, 7], [(int) $a->fresh()->plan_id, (int) $a->fresh()->group_id]);
        $this->assertNull($other->fresh()->plan_id);

        $res = $this->batch(['action' => 'unban', 'scope' => 'filtered', 'filter' => $filter]);
        $this->assertSame(['matched' => 1, 'updated' => 1], $res);
        $this->assertSame(0, (int) $a->fresh()->banned);
        $this->assertSame(1, (int) $other->fresh()->banned);
    }

    public function test_ban_saves_each_user_so_nodes_drop_them_right_away(): void
    {
        $a = $this->user(['email' => 'bad-a@example.com', 'group_id' => 3]);
        $b = $this->user(['email' => 'bad-b@example.com', 'group_id' => 3]);
        $already = $this->user(['email' => 'bad-c@example.com', 'banned' => 1]);
        $keep = $this->user(['email' => 'good@example.com']);
        $a->createToken('t');

        Queue::fake();
        $res = app(UserController::class)->ban(Request::create('/', 'POST', [
            'scope' => 'filtered', 'filter' => [['id' => 'email', 'value' => 'bad-']],
        ]));
        $this->assertSame(200, $res->getStatusCode(), $res->getContent());

        $this->assertSame([1, 1, 1, 0], [
            (int) $a->fresh()->banned, (int) $b->fresh()->banned,
            (int) $already->fresh()->banned, (int) $keep->fresh()->banned,
        ]);
        $this->assertSame(0, $a->tokens()->count());
        // 每个新封禁的用户都触发一次节点同步，已封禁的和没选中的不触发
        $synced = [];
        Queue::assertPushed(NodeUserSyncJob::class, function (NodeUserSyncJob $job) use (&$synced) {
            $synced[] = (fn () => $this->userId)->call($job);
            return true;
        });
        sort($synced);
        $this->assertSame([$a->id, $b->id], $synced);
    }

    public function test_batch_requires_parameters_for_action(): void
    {
        $this->expectException(\Illuminate\Validation\ValidationException::class);
        $this->batch(['action' => 'extend', 'scope' => 'all']);
    }

    public function test_device_peak_flags_users_over_their_device_limit(): void
    {
        $limited = $this->user(['device_limit' => 2]);
        $unlimited = $this->user(['device_limit' => null]);
        $fine = $this->user(['device_limit' => 5]);
        $devices = app(DeviceStateService::class);

        $devices->setDevices($limited->id, 1, ['1.1.1.1', '2.2.2.2:443']);
        $devices->setDevices($limited->id, 2, ['3.3.3.3']);
        $devices->setDevices($unlimited->id, 1, ['1.1.1.1', '1.1.2.2', '9.9.9.9']);
        $devices->setDevices($fine->id, 1, ['1.1.1.1', '2.2.2.2', '3.3.3.3', '4.4.4.4']);
        // 后来掉线了，峰值仍保留
        $devices->setDevices($limited->id, 1, []);

        $rows = collect(app(RiskService::class)->sharedAccounts(7))->keyBy('id');
        $this->assertSame([$limited->id], $rows->keys()->all());
        $this->assertSame(3, $rows[$limited->id]['peak']);
        $this->assertSame(2, $rows[$limited->id]['threshold']);
        $this->assertSame(date('Y-m-d'), $rows[$limited->id]['peak_date']);
        $this->assertSame(3, $rows[$limited->id]['subnets']);
    }

    public function test_traffic_spike_compares_with_previous_week_average(): void
    {
        $gb = 1073741824;
        $day = strtotime('today');
        $spiky = $this->user();
        $steady = $this->user();
        $newbie = $this->user();
        foreach (range(1, 7) as $i) {
            $this->stat($spiky, $day - $i * 86400, 2 * $gb);
            $this->stat($steady, $day - $i * 86400, 30 * $gb);
        }
        $this->stat($spiky, $day, 40 * $gb);
        $this->stat($steady, $day, 35 * $gb);
        $this->stat($newbie, $day, 25 * $gb);

        $rows = collect(app(RiskService::class)->trafficSpikes(date('Y-m-d'), 20, 3))->keyBy('id');
        $this->assertEqualsCanonicalizing([$spiky->id, $newbie->id], $rows->keys()->all());
        $this->assertSame(20.0, $rows[$spiky->id]['ratio']);
        $this->assertNull($rows[$newbie->id]['ratio']);
    }

    public function test_invite_abuse_and_register_ip_clusters(): void
    {
        $inviter = $this->user(['register_ip' => '8.8.8.8']);
        $honest = $this->user(['register_ip' => '7.7.7.7']);
        foreach (range(1, 4) as $i) {
            $this->user(['invite_user_id' => $inviter->id, 'register_ip' => $i <= 3 ? '5.5.5.5' : '8.8.8.8']);
        }
        foreach (range(1, 3) as $i) {
            $u = $this->user(['invite_user_id' => $honest->id, 'register_ip' => "6.6.6.{$i}"]);
            Order::create(['user_id' => $u->id, 'plan_id' => 1, 'type' => 1, 'period' => 'monthly', 'trade_no' => uniqid('r', true), 'total_amount' => 1000, 'balance_amount' => 0, 'status' => Order::STATUS_COMPLETED, 'commission_status' => 0, 'commission_balance' => 0]);
        }

        $rows = collect(app(RiskService::class)->inviteAbuse(90))->keyBy('id');
        $this->assertSame($inviter->id, $rows->keys()->first(), '可疑的排在前面');
        $this->assertSame(['same_ip', 'inviter_ip'], $rows[$inviter->id]['flags']);
        $this->assertSame(3, $rows[$inviter->id]['same_ip_max']);
        $this->assertSame(1, $rows[$inviter->id]['same_as_inviter']);
        $this->assertSame([], $rows[$honest->id]['flags']);
        $this->assertSame(3, $rows[$honest->id]['paid_invitees']);

        $clusters = app(RiskService::class)->registerIpClusters(30);
        $this->assertCount(1, $clusters);
        $this->assertSame('5.5.5.5', $clusters[0]['ip']);
        $this->assertSame(3, $clusters[0]['count']);
        $this->assertSame([$inviter->id], $clusters[0]['inviter_ids']);
    }

    private function batch(array $params): array
    {
        $res = app(UserController::class)->batchUpdate(Request::create('/', 'POST', $params));
        $this->assertSame(200, $res->getStatusCode(), $res->getContent());
        return $res->getData(true)['data'];
    }

    private function stat(User $u, int $recordAt, int $bytes): void
    {
        StatUser::create(['user_id' => $u->id, 'server_rate' => 1, 'u' => 0, 'd' => $bytes, 'record_type' => 'd', 'record_at' => $recordAt, 'created_at' => time(), 'updated_at' => time()]);
    }

    private function user(array $overrides = []): User
    {
        $n = ++$this->seq;
        return User::create(array_merge([
            'email' => "batch-{$n}@example.com", 'password' => 'password',
            'uuid' => sprintf('00000000-0000-0000-0001-%012d', $n), 'token' => md5('batch-' . $n),
            'balance' => 0, 'commission_balance' => 0, 'transfer_enable' => 0, 'u' => 0, 'd' => 0,
            'created_at' => time(), 'updated_at' => time(),
        ], $overrides));
    }
}
