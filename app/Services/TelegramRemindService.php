<?php

namespace App\Services;

use App\Jobs\SendTelegramJob;
use App\Models\User;
use App\Utils\Helper;
use Illuminate\Support\Facades\DB;

/**
 * 给已绑定 Telegram 的用户发送套餐到期提醒。
 *
 * 两个阶段：提前 N 天（advance）提醒一次，到期前 24 小时内（today）再提醒一次。
 * 每个到期周期（expired_at）每个阶段只发一次，记录在 v2_telegram_remind_log；续费后 expired_at 变化，新周期会重新提醒。
 * 尊重用户的「到期提醒」开关（remind_expire）。
 */
class TelegramRemindService
{
    public const STAGE_ADVANCE = 'advance';
    public const STAGE_TODAY = 'today';

    /**
     * @param int $daysBefore 提前几天提醒；0 表示只发到期当天的提醒
     * @return array{advance:int,today:int}
     */
    public function run(int $daysBefore, bool $dryRun = false, ?int $now = null): array
    {
        $now = $now ?? time();
        $daysBefore = max(0, min(30, $daysBefore));
        $window = max(1, $daysBefore) * 86400;
        $stats = [self::STAGE_ADVANCE => 0, self::STAGE_TODAY => 0];

        User::query()
            ->select(['id', 'telegram_id', 'plan_id', 'expired_at'])
            ->whereNotNull('telegram_id')
            ->whereNotNull('plan_id')
            ->where('banned', 0)
            ->where('remind_expire', 1)
            ->where('expired_at', '>', $now)
            ->where('expired_at', '<=', $now + $window)
            ->with('plan:id,name')
            ->chunkById(500, function ($users) use ($now, $daysBefore, $dryRun, &$stats) {
                foreach ($users as $user) {
                    $remain = (int) $user->expired_at - $now;
                    if ($remain <= 86400) {
                        $stage = self::STAGE_TODAY;
                    } elseif ($daysBefore > 1 && $remain <= $daysBefore * 86400) {
                        $stage = self::STAGE_ADVANCE;
                    } else {
                        continue;
                    }
                    if ($dryRun) {
                        if (!$this->alreadySent($user->id, (int) $user->expired_at, $stage)) {
                            $stats[$stage]++;
                        }
                        continue;
                    }
                    // 先写记录再发：唯一索引保证并发或重复运行时只有一次能写进去
                    $inserted = DB::table('v2_telegram_remind_log')->insertOrIgnore([
                        'user_id' => $user->id,
                        'expired_at' => (int) $user->expired_at,
                        'stage' => $stage,
                        'created_at' => $now,
                    ]);
                    if ($inserted < 1) {
                        continue;
                    }
                    SendTelegramJob::dispatch((int) $user->telegram_id, $this->message($user, $stage, $remain));
                    $stats[$stage]++;
                }
            });

        return $stats;
    }

    private function alreadySent(int $userId, int $expiredAt, string $stage): bool
    {
        return DB::table('v2_telegram_remind_log')
            ->where('user_id', $userId)
            ->where('expired_at', $expiredAt)
            ->where('stage', $stage)
            ->exists();
    }

    public function message(User $user, string $stage, int $remain): string
    {
        $planName = Helper::escapeMarkdown((string) ($user->plan->name ?? '订阅套餐'));
        $expireText = Helper::escapeMarkdown(date('Y-m-d H:i', (int) $user->expired_at));
        if ($stage === self::STAGE_TODAY) {
            $title = '⚠️ 订阅将在 24 小时内到期';
            $tail = '到期后节点会暂停使用，续费后立即恢复，时长顺延。';
        } else {
            $days = (int) ceil($remain / 86400);
            $title = '⏰ 订阅还有 ' . $days . ' 天到期';
            $tail = '续费后时长顺延，不影响使用。';
        }
        $text = $title . "\n———————————————\n"
            . '套餐：' . $planName . "\n"
            . '到期时间：' . $expireText . "\n"
            . $tail;
        $appUrl = rtrim((string) admin_setting('app_url', ''), '/');
        if ($appUrl !== '' && preg_match('#^https?://#i', $appUrl)) {
            $text .= "\n[去续费](" . $appUrl . '/#/plan)';
        }
        return $text;
    }
}
