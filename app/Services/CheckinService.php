<?php

namespace App\Services;

use App\Exceptions\ApiException;
use App\Models\CheckinLog;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * 每日签到：按连续天数阶梯奖励流量，奖励直接抵扣本期已用流量（减 u/d），
 * 下次流量重置或续费时自然清零，不改套餐总流量。
 */
class CheckinService
{
    public const SETTING_ENABLE = 'checkin_enable';
    /** 阶梯奖励（MB），逗号分隔，第 N 档对应连续第 N 天，超过档数后从第 1 档循环 */
    public const SETTING_REWARDS = 'checkin_rewards';
    /** 可签到的套餐 ID，逗号分隔；空或 0 表示全部套餐 */
    public const SETTING_PLAN_IDS = 'checkin_plan_ids';

    public const DEFAULT_REWARDS = [100, 100, 200, 200, 300, 300, 1024];
    public const MAX_TIERS = 7;
    public const MB = 1048576;

    public static function enabled(): bool
    {
        return (bool) (int) admin_setting(self::SETTING_ENABLE, 0);
    }

    /** @return array<int, int> 每档奖励（MB） */
    public static function rewards(): array
    {
        $raw = admin_setting(self::SETTING_REWARDS);
        if ($raw === null || $raw === '') {
            return self::DEFAULT_REWARDS;
        }
        $list = array_values(array_filter(
            array_map('intval', is_array($raw) ? $raw : explode(',', (string) $raw)),
            fn ($v) => $v >= 0
        ));
        return $list ? array_slice($list, 0, self::MAX_TIERS) : self::DEFAULT_REWARDS;
    }

    /** @return array<int, int> */
    public static function planIds(): array
    {
        $raw = admin_setting(self::SETTING_PLAN_IDS);
        $ids = is_array($raw) ? $raw : explode(',', (string) $raw);
        return array_values(array_filter(array_map('intval', $ids), fn ($id) => $id > 0));
    }

    /** @return array{enable: bool, rewards: array<int, int>, plan_ids: array<int, int>} */
    public static function settings(): array
    {
        return ['enable' => self::enabled(), 'rewards' => self::rewards(), 'plan_ids' => self::planIds()];
    }

    public static function rewardMbFor(int $streak): int
    {
        $rewards = self::rewards();
        return $rewards[($streak - 1) % count($rewards)];
    }

    /** 不能签到的原因；能签到返回 null */
    public static function blockReason(User $user, int $now): ?string
    {
        if (!self::enabled()) {
            return 'disabled';
        }
        if (empty($user->plan_id) || (!empty($user->expired_at) && $user->expired_at <= $now)) {
            return 'no_plan';
        }
        $planIds = self::planIds();
        if ($planIds && !in_array((int) $user->plan_id, $planIds, true)) {
            return 'plan_not_allowed';
        }
        return null;
    }

    public static function reasonText(?string $reason): ?string
    {
        return match ($reason) {
            'disabled' => '签到活动未开启',
            'no_plan' => '开通订阅后即可签到',
            'plan_not_allowed' => '当前套餐不参与签到',
            default => null,
        };
    }

    /**
     * 抵扣已用流量（先 d 后 u），返回实际抵扣的字节数。调用方负责事务和加锁。
     * 抽奖的流量奖品也用这个。
     */
    public static function deductUsed(User $user, int $bytes): int
    {
        $d = (int) $user->d;
        $u = (int) $user->u;
        $granted = min(max($bytes, 0), $u + $d);
        if ($granted <= 0) {
            return 0;
        }
        $fromD = min($d, $granted);
        $user->d = $d - $fromD;
        $user->u = $u - ($granted - $fromD);
        $user->save();
        foreach (["user_traffic_{$user->id}", "user_subscription_{$user->token}"] as $key) {
            Cache::forget($key);
        }
        return $granted;
    }

    private static function today(int $now): string
    {
        return date('Y-m-d', $now);
    }

    private static function yesterday(int $now): string
    {
        return date('Y-m-d', strtotime('-1 day', strtotime(self::today($now))));
    }

    /** 用户端签到卡数据 */
    public function status(User $user): array
    {
        $now = time();
        $reason = self::blockReason($user, $now);
        $rewards = self::rewards();
        $n = count($rewards);

        $logs = CheckinLog::where('user_id', $user->id)
            ->whereIn('date', [self::today($now), self::yesterday($now)])
            ->get()
            ->keyBy('date');
        $todayLog = $logs->get(self::today($now));
        $yesterdayLog = $logs->get(self::yesterday($now));

        $checked = (bool) $todayLog;
        $streak = $checked ? (int) $todayLog->streak : ($yesterdayLog ? (int) $yesterdayLog->streak : 0);
        // 今天是本轮第几档（0 起）：已签到时是刚领的那档，否则是将要领的那档
        $pos = $checked ? ($streak - 1) % $n : $streak % $n;

        $days = [];
        foreach ($rewards as $i => $mb) {
            $days[] = [
                'day' => $i + 1,
                'mb' => $mb,
                'state' => $i < $pos ? 'done' : ($i === $pos ? ($checked ? 'done_today' : 'today') : 'todo'),
            ];
        }

        $monthStart = date('Y-m-01', $now);
        $month = CheckinLog::where('user_id', $user->id)->where('date', '>=', $monthStart);

        return [
            'enable' => self::enabled(),
            'can_checkin' => $reason === null && !$checked,
            'reason' => $reason,
            'reason_text' => self::reasonText($reason),
            'checked_today' => $checked,
            'streak' => $streak,
            'today_reward_mb' => $checked ? (int) round($todayLog->reward_bytes / self::MB) : $rewards[$pos],
            'today_granted_mb' => $checked ? round($todayLog->granted_bytes / self::MB, 1) : null,
            'days' => $days,
            'month_days' => (clone $month)->count(),
            'month_granted_mb' => round((int) (clone $month)->sum('granted_bytes') / self::MB, 1),
            'used_mb' => round(((int) $user->u + (int) $user->d) / self::MB, 1),
        ];
    }

    /** 签到并发奖 */
    public function checkin(User $user): array
    {
        $now = time();
        $reason = self::blockReason($user, $now);
        if ($reason !== null) {
            throw new ApiException(self::reasonText($reason));
        }
        $today = self::today($now);

        try {
            $log = DB::transaction(function () use ($user, $now, $today) {
                /** @var User $fresh */
                $fresh = User::lockForUpdate()->find($user->id);
                if (CheckinLog::where('user_id', $fresh->id)->where('date', $today)->exists()) {
                    throw new ApiException('今天已经签到过了');
                }
                $prev = CheckinLog::where('user_id', $fresh->id)->where('date', self::yesterday($now))->first();
                $streak = $prev ? (int) $prev->streak + 1 : 1;
                $reward = self::rewardMbFor($streak) * self::MB;
                $log = CheckinLog::create([
                    'user_id' => $fresh->id,
                    'date' => $today,
                    'streak' => $streak,
                    'reward_bytes' => $reward,
                    'granted_bytes' => 0,
                ]);
                $log->granted_bytes = self::deductUsed($fresh, $reward);
                $log->save();
                return $log;
            });
        } catch (QueryException $e) {
            // 并发重复签到撞上唯一索引
            if ((string) $e->getCode() === '23000') {
                throw new ApiException('今天已经签到过了');
            }
            throw $e;
        }

        // 抽奖进行中时，签到送抽奖机会
        $lotteryChance = LotteryService::grantChance((int) $user->id, 'checkin', (int) $log->id);

        $user->refresh();
        $rewardMb = (int) round($log->reward_bytes / self::MB);
        $grantedMb = round($log->granted_bytes / self::MB, 1);
        $message = $log->granted_bytes >= $log->reward_bytes
            ? "签到成功，已抵扣 {$rewardMb} MB 已用流量（流量上限不变）"
            : ($log->granted_bytes > 0
                ? "签到成功，本期已用流量不足 {$rewardMb} MB，已全部抵扣（{$grantedMb} MB）"
                : '签到成功，本期还没有已用流量，这次奖励没有可抵扣的');
        if ($lotteryChance > 0) {
            $message .= "，另得 {$lotteryChance} 次抽奖机会";
        }

        return [
            'message' => $message,
            'streak' => (int) $log->streak,
            'reward_mb' => $rewardMb,
            'granted_mb' => $grantedMb,
            'lottery_chance' => $lotteryChance,
            'status' => $this->status($user),
        ];
    }

    /** 后台统计：今天、昨天、近 7 天每天人数和抵扣流量 */
    public function stats(): array
    {
        $now = time();
        $from = date('Y-m-d', strtotime('-6 day', strtotime(self::today($now))));
        $rows = CheckinLog::where('date', '>=', $from)
            ->groupBy('date')
            ->selectRaw('date, COUNT(*) as users, SUM(granted_bytes) as granted')
            ->get()
            ->keyBy('date');
        $series = [];
        for ($i = 6; $i >= 0; $i--) {
            $d = date('Y-m-d', strtotime("-{$i} day", strtotime(self::today($now))));
            $row = $rows->get($d);
            $series[] = [
                'date' => $d,
                'users' => $row ? (int) $row->getAttribute('users') : 0,
                'granted_mb' => $row ? round((int) $row->getAttribute('granted') / self::MB, 1) : 0,
            ];
        }
        $today = end($series);
        return [
            'today' => $today['users'],
            'today_granted_mb' => $today['granted_mb'],
            'week_users' => (int) CheckinLog::where('date', '>=', $from)->distinct()->count('user_id'),
            'week_granted_mb' => round(array_sum(array_column($series, 'granted_mb')), 1),
            'max_streak' => (int) CheckinLog::where('date', '>=', self::yesterday($now))->max('streak'),
            'series' => $series,
        ];
    }
}
