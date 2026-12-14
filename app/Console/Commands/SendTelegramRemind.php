<?php

namespace App\Console\Commands;

use App\Services\TelegramRemindService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Log;

class SendTelegramRemind extends Command
{
    protected $signature = 'telegram:remind-expire
                            {--days=3 : 提前几天提醒（0 表示只在到期前 24 小时提醒）}
                            {--dry-run : 只统计会发多少条，不发送}';

    protected $description = '给已绑定 Telegram 的用户发送套餐到期提醒（提前 N 天一次、到期前 24 小时一次）';

    public function handle(TelegramRemindService $service): int
    {
        if (!(int) admin_setting('telegram_bot_enable', 0)) {
            $this->warn('Telegram 机器人未启用，跳过');
            return 0;
        }
        $dry = (bool) $this->option('dry-run');
        $stats = $service->run((int) $this->option('days'), $dry);
        $this->info(($dry ? '[试运行] 将发送' : '已发送') . "：提前提醒 {$stats['advance']} 条，到期当天提醒 {$stats['today']} 条");
        if (!$dry && ($stats['advance'] + $stats['today']) > 0) {
            Log::info('telegram:remind-expire 完成', $stats);
        }
        return 0;
    }
}
