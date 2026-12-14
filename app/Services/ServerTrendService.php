<?php

namespace App\Services;

use App\Models\Server;
use App\Models\ServerOnlineLog;
use App\Models\StatServer;

/**
 * 后台「节点趋势」：每个节点近 24 小时在线人数、近 7 天掉线时长、今日/7 天/本月流量、近 14 天每日流量、流量上限用量。
 */
class ServerTrendService
{
    public function overview(): array
    {
        $now = time();
        $hourStart = $now - $now % 3600 - 23 * 3600;
        $today = strtotime('today');
        $day14 = strtotime('-13 days', $today);
        $day7 = strtotime('-6 days', $today);
        $month = strtotime(date('Y-m-01'));

        // 每小时在线人数峰值
        $online = [];
        ServerOnlineLog::where('recorded_at', '>=', $hourStart)
            ->select(['server_id', 'online', 'recorded_at'])
            ->orderBy('id')
            ->chunk(5000, function ($logs) use (&$online, $hourStart) {
                foreach ($logs as $l) {
                    $h = intdiv($l->recorded_at - $hourStart, 3600);
                    if ($h >= 0 && $h < 24) {
                        $online[$l->server_id][$h] = max($online[$l->server_id][$h] ?? 0, $l->online);
                    }
                }
            });

        $since7 = $now - 7 * 86400;
        $samples = ServerOnlineLog::where('recorded_at', '>=', $since7)
            ->groupBy('server_id')
            ->selectRaw('server_id, COUNT(*) as total, SUM(CASE WHEN is_online THEN 0 ELSE 1 END) as offline')
            ->toBase()->get()->keyBy('server_id');

        // 每日流量（stat_server 的日记录）
        $traffic = [];
        StatServer::where('record_type', 'd')->where('record_at', '>=', min($day14, $month))
            ->select(['server_id', 'record_at', 'u', 'd'])
            ->orderBy('id')
            ->chunk(5000, function ($rows) use (&$traffic) {
                foreach ($rows as $r) {
                    $day = (int) $r->getRawOriginal('record_at');
                    $traffic[$r->server_id][$day] = ($traffic[$r->server_id][$day] ?? 0) + (int) $r->u + (int) $r->d;
                }
            });

        $list = [];
        foreach (Server::query()->orderBy('sort')->get() as $s) {
            $days = $traffic[$s->id] ?? [];
            $daily = [];
            for ($t = $day14; $t <= $today; $t = strtotime('+1 day', $t)) {
                $daily[] = $days[$t] ?? 0;
            }
            $sum = fn (int $from) => array_sum(array_filter($days, fn ($k) => $k >= $from, ARRAY_FILTER_USE_KEY));
            $hours = [];
            for ($h = 0; $h < 24; $h++) {
                $hours[] = $online[$s->id][$h] ?? null;
            }
            $sample = $samples[$s->id] ?? null;
            $list[] = [
                'id' => $s->id,
                'name' => $s->name,
                'type' => $s->type,
                'parent_id' => $s->parent_id,
                'enabled' => $s->enabled !== false,
                'is_online' => (int) $s->is_online,
                'last_check_at' => $s->last_check_at ? (int) $s->last_check_at : null,
                'online' => (int) $s->online,
                'online_24h' => $hours,
                'samples_7d' => $sample ? (int) $sample->total : 0,
                'offline_minutes_7d' => $sample ? (int) $sample->offline * 5 : 0,
                'traffic_today' => $days[$today] ?? 0,
                'traffic_7d' => $sum($day7),
                'traffic_month' => $sum($month),
                'traffic_14d' => $daily,
                'u' => (int) $s->u,
                'd' => (int) $s->d,
                'transfer_enable' => (int) $s->transfer_enable,
            ];
        }
        return ['hour_start' => $hourStart, 'day_start' => $day14, 'nodes' => $list];
    }
}
