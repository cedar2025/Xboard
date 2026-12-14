<?php

namespace App\Console\Commands;

use App\Models\Server;
use App\Models\ServerOnlineLog;
use Illuminate\Console\Command;

/**
 * 每 5 分钟记录一次各节点在线人数和是否在线，供后台「节点趋势」使用；顺带清理 30 天前的记录。
 * 已停用的节点不记录。
 */
class SampleServerOnline extends Command
{
    protected $signature = 'server:sample-online';

    protected $description = '记录各节点在线人数（供后台节点趋势）';

    public const KEEP_DAYS = 30;

    public function handle(): int
    {
        $now = time();
        // 对齐到 5 分钟，同一时段重复执行不会多记
        $slot = $now - $now % 300;
        $rows = [];
        foreach (Server::query()->get() as $server) {
            if ($server->enabled === false) {
                continue;
            }
            $rows[] = [
                'server_id' => $server->id,
                'online' => (int) $server->online,
                'is_online' => (bool) $server->is_online,
                'recorded_at' => $slot,
            ];
        }
        ServerOnlineLog::where('recorded_at', $slot)->delete();
        foreach (array_chunk($rows, 500) as $chunk) {
            ServerOnlineLog::insert($chunk);
        }
        ServerOnlineLog::where('recorded_at', '<', $now - self::KEEP_DAYS * 86400)->delete();
        $this->info('记录了 ' . count($rows) . ' 个节点');
        return self::SUCCESS;
    }
}
