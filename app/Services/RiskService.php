<?php

namespace App\Services;

use App\Models\CommissionLog;
use App\Models\InviteReward;
use App\Models\StatUser;
use App\Models\User;
use Illuminate\Support\Collection;

/**
 * 后台「异常用户」：疑似共享账号、流量突增、邀请异常、同 IP 批量注册。
 * 只做识别和列出，处理（封禁等）由管理员在页面上决定。
 */
class RiskService
{
    /** 没设设备数限制的用户，同时在线 IP 超过这个数才算可疑 */
    public const DEFAULT_IP_THRESHOLD = 3;

    public function __construct(private readonly DeviceStateService $devices)
    {
    }

    /**
     * 疑似共享账号：最近 N 天里，某天同时在线 IP 数超过设备限制（没设限制的超过 DEFAULT_IP_THRESHOLD）。
     */
    public function sharedAccounts(int $days = 7): array
    {
        $peaks = [];
        for ($i = 0; $i < $days; $i++) {
            $date = date('Y-m-d', strtotime("-{$i} days"));
            foreach ($this->devices->getPeaks($date) as $uid => $p) {
                $n = (int) ($p['n'] ?? 0);
                if (!isset($peaks[$uid])) {
                    $peaks[$uid] = ['peak' => 0, 'peak_date' => null, 'ips' => [], 'days_seen' => [], 'peak_at' => null];
                }
                $peaks[$uid]['days_seen'][] = ['date' => $date, 'n' => $n];
                if ($n > $peaks[$uid]['peak']) {
                    $peaks[$uid]['peak'] = $n;
                    $peaks[$uid]['peak_date'] = $date;
                    $peaks[$uid]['peak_at'] = (int) ($p['at'] ?? 0);
                    $peaks[$uid]['ips'] = array_values((array) ($p['ips'] ?? []));
                }
            }
        }
        if (!$peaks) {
            return [];
        }

        $rows = [];
        foreach (array_chunk(array_keys($peaks), 1000) as $chunk) {
            $users = User::with('plan:id,name')->whereIn('id', $chunk)
                ->get(['id', 'email', 'plan_id', 'device_limit', 'banned', 'online_count', 'expired_at']);
            foreach ($users as $u) {
                $limit = $u->device_limit ? (int) $u->device_limit : null;
                $threshold = $limit ?? self::DEFAULT_IP_THRESHOLD;
                $p = $peaks[$u->id];
                $overDays = count(array_filter($p['days_seen'], fn ($d) => $d['n'] > $threshold));
                if ($p['peak'] <= $threshold) {
                    continue;
                }
                $rows[] = [
                    'id' => $u->id,
                    'email' => $u->email,
                    'plan_name' => $u->plan?->name,
                    'banned' => (int) $u->banned,
                    'device_limit' => $limit,
                    'threshold' => $threshold,
                    'peak' => $p['peak'],
                    'peak_date' => $p['peak_date'],
                    'peak_at' => $p['peak_at'],
                    'over_days' => $overDays,
                    'ips' => $p['ips'],
                    'subnets' => count(array_unique(array_map([self::class, 'subnet'], $p['ips']))),
                    'online_count' => (int) $u->online_count,
                ];
            }
        }
        usort($rows, fn ($a, $b) => [$b['over_days'], $b['peak']] <=> [$a['over_days'], $a['peak']]);
        return $rows;
    }

    /** IPv4 取 /16，IPv6 取前 4 段：粗略区分「不同网络」 */
    public static function subnet(string $ip): string
    {
        if (str_contains($ip, ':')) {
            return implode(':', array_slice(explode(':', $ip), 0, 4));
        }
        return implode('.', array_slice(explode('.', $ip), 0, 2));
    }

    /**
     * 流量突增：某天用量 ≥ minGb，且是此前 7 天日均的 ratio 倍以上（此前没用过流量的也算）。
     */
    public function trafficSpikes(string $date, float $minGb = 20, float $ratio = 3): array
    {
        $day = strtotime($date);
        $minBytes = (int) ($minGb * 1073741824);

        $dayUsage = StatUser::where('record_type', 'd')->where('record_at', $day)
            ->groupBy('user_id')
            ->havingRaw('SUM(u + d) >= ?', [$minBytes])
            ->selectRaw('user_id, SUM(u + d) as total')
            ->pluck('total', 'user_id');
        if ($dayUsage->isEmpty()) {
            return [];
        }

        $rows = [];
        foreach ($dayUsage->keys()->chunk(1000) as $chunk) {
            $before = StatUser::where('record_type', 'd')
                ->whereIn('user_id', $chunk->all())
                ->where('record_at', '>=', strtotime('-7 days', $day))
                ->where('record_at', '<', $day)
                ->groupBy('user_id')
                ->selectRaw('user_id, SUM(u + d) as total')
                ->pluck('total', 'user_id');
            $users = User::with('plan:id,name')->whereIn('id', $chunk->all())
                ->get(['id', 'email', 'plan_id', 'banned', 'transfer_enable', 'u', 'd', 'speed_limit'])
                ->keyBy('id');
            foreach ($chunk as $uid) {
                $u = $users[$uid] ?? null;
                if (!$u) {
                    continue;
                }
                $today = (int) $dayUsage[$uid];
                $avg = (int) round(((int) ($before[$uid] ?? 0)) / 7);
                $r = $avg > 0 ? round($today / $avg, 1) : null;
                if ($r !== null && $r < $ratio) {
                    continue;
                }
                $rows[] = [
                    'id' => $u->id,
                    'email' => $u->email,
                    'plan_name' => $u->plan?->name,
                    'banned' => (int) $u->banned,
                    'speed_limit' => $u->speed_limit,
                    'day_usage' => $today,
                    'avg_7d' => $avg,
                    'ratio' => $r,
                    'transfer_enable' => (int) $u->transfer_enable,
                    'used' => (int) $u->u + (int) $u->d,
                ];
            }
        }
        usort($rows, fn ($a, $b) => $b['day_usage'] <=> $a['day_usage']);
        return $rows;
    }

    /**
     * 邀请异常：最近 N 天邀请了 3 人及以上的邀请人，统计被邀请人里同 IP 注册、和邀请人同 IP、
     * 一直没付款的人数，以及邀请人拿到的邀请奖励和佣金。按可疑程度排序。
     */
    public function inviteAbuse(int $days = 90, int $minInvitees = 3): array
    {
        $since = time() - $days * 86400;
        $inviters = User::where('created_at', '>=', $since)
            ->whereNotNull('invite_user_id')
            ->groupBy('invite_user_id')
            ->havingRaw('COUNT(*) >= ?', [$minInvitees])
            ->selectRaw('invite_user_id, COUNT(*) as cnt')
            ->pluck('cnt', 'invite_user_id');
        if ($inviters->isEmpty()) {
            return [];
        }

        $rows = [];
        foreach ($inviters->keys()->chunk(500) as $chunk) {
            $owners = User::whereIn('id', $chunk->all())->get(['id', 'email', 'register_ip', 'banned'])->keyBy('id');
            $invitees = User::whereIn('invite_user_id', $chunk->all())
                ->where('created_at', '>=', $since)
                ->get(['id', 'invite_user_id', 'register_ip'])
                ->groupBy('invite_user_id');
            $paidIds = AnalyticsService::paidOrders()
                ->whereIn('user_id', $invitees->flatten()->pluck('id')->all())
                ->distinct()->pluck('user_id')->flip();
            $rewards = InviteReward::whereIn('user_id', $chunk->all())->where('created_at', '>=', $since)
                ->groupBy('user_id')->selectRaw('user_id, COUNT(*) as cnt')->pluck('cnt', 'user_id');
            $commission = CommissionLog::whereIn('invite_user_id', $chunk->all())->where('created_at', '>=', $since)
                ->groupBy('invite_user_id')->selectRaw('invite_user_id, SUM(get_amount) as total')->pluck('total', 'invite_user_id');

            foreach ($chunk as $inviterId) {
                $owner = $owners[$inviterId] ?? null;
                /** @var Collection $list */
                $list = $invitees[$inviterId] ?? collect();
                if (!$owner || $list->isEmpty()) {
                    continue;
                }
                $ipCounts = $list->pluck('register_ip')->filter()->countBy();
                $sameIpMax = (int) ($ipCounts->max() ?? 0);
                $sameAsInviter = $owner->register_ip ? $list->where('register_ip', $owner->register_ip)->count() : 0;
                $paid = $list->filter(fn ($u) => isset($paidIds[$u->id]))->count();
                $total = $list->count();
                $flags = [];
                if ($sameIpMax >= 3) {
                    $flags[] = 'same_ip';
                }
                if ($sameAsInviter >= 1) {
                    $flags[] = 'inviter_ip';
                }
                if ($total >= 5 && $paid / $total < 0.1) {
                    $flags[] = 'no_pay';
                }
                $rows[] = [
                    'id' => $owner->id,
                    'email' => $owner->email,
                    'banned' => (int) $owner->banned,
                    'invitees' => $total,
                    'paid_invitees' => $paid,
                    'same_ip_max' => $sameIpMax,
                    'same_as_inviter' => $sameAsInviter,
                    'ip_known' => $ipCounts->sum(),
                    'rewards' => (int) ($rewards[$inviterId] ?? 0),
                    'commission' => (int) ($commission[$inviterId] ?? 0),
                    'flags' => $flags,
                ];
            }
        }
        usort($rows, fn ($a, $b) => [count($b['flags']), $b['same_ip_max'], $b['invitees']] <=> [count($a['flags']), $a['same_ip_max'], $a['invitees']]);
        return $rows;
    }

    /**
     * 同 IP 批量注册：最近 N 天同一注册 IP 注册了 minCount 个及以上账号。
     */
    public function registerIpClusters(int $days = 30, int $minCount = 3): array
    {
        $since = time() - $days * 86400;
        $ips = User::where('created_at', '>=', $since)
            ->whereNotNull('register_ip')
            ->groupBy('register_ip')
            ->havingRaw('COUNT(*) >= ?', [$minCount])
            ->selectRaw('register_ip, COUNT(*) as cnt, MIN(created_at) as first_at, MAX(created_at) as last_at')
            ->orderByDesc('cnt')
            ->limit(200)
            ->toBase()
            ->get();
        if ($ips->isEmpty()) {
            return [];
        }
        $users = User::where('created_at', '>=', $since)
            ->whereIn('register_ip', $ips->pluck('register_ip')->all())
            ->orderBy('id')
            ->get(['id', 'email', 'register_ip', 'invite_user_id', 'banned'])
            ->groupBy('register_ip');
        $paidIds = AnalyticsService::paidOrders()
            ->whereIn('user_id', $users->flatten()->pluck('id')->all())
            ->distinct()->pluck('user_id')->flip();

        return $ips->map(function ($row) use ($users, $paidIds) {
            $list = $users[$row->register_ip] ?? collect();
            return [
                'ip' => $row->register_ip,
                'count' => (int) $row->cnt,
                'first_at' => (int) $row->first_at,
                'last_at' => (int) $row->last_at,
                'paid' => $list->filter(fn ($u) => isset($paidIds[$u->id]))->count(),
                'invited' => $list->whereNotNull('invite_user_id')->count(),
                'inviter_ids' => $list->pluck('invite_user_id')->filter()->unique()->values()->all(),
                'banned' => $list->where('banned', 1)->count(),
                'users' => $list->take(50)->map(fn ($u) => ['id' => $u->id, 'email' => $u->email, 'banned' => (int) $u->banned])->values()->all(),
            ];
        })->values()->all();
    }
}
