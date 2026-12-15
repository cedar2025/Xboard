<?php

namespace App\Services;

use App\Exceptions\ApiException;
use App\Models\Coupon;
use App\Models\LotteryChance;
use App\Models\LotteryPrize;
use App\Models\LotteryRecord;
use App\Models\Order;
use App\Models\Plan;
use App\Models\User;
use App\Utils\Helper;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

/**
 * 幸运抽奖（翻牌、九宫格两种玩法，共用次数和奖池）。结果只在服务端算；扣次数、扣库存、发奖、记记录在同一个事务里。
 * 概率按万分比配置，奖品概率之和不足 100% 的部分是「谢谢参与」，库存用完的奖品也算谢谢参与。
 */
class LotteryService
{
    public const MAX_PRIZES = 8;
    public const RATE_BASE = 10000;

    /** 设置键 => 默认值 */
    public const DEFAULTS = [
        'lottery_enable' => 0,
        'lottery_title' => '幸运抽奖',
        'lottery_start_at' => 0,
        'lottery_end_at' => 0,
        'lottery_free_per_day' => 1,
        'lottery_daily_max' => 10,
        'lottery_chance_checkin' => 1,
        'lottery_chance_order' => 3,
        'lottery_chance_invite' => 2,
        // 新用户注册送的次数，默认不送；注册时抽奖不在进行中则不发
        'lottery_chance_register' => 0,
    ];

    /** @return array<string, mixed> 不带 lottery_ 前缀的设置 */
    public static function settings(): array
    {
        $out = [];
        foreach (self::DEFAULTS as $key => $default) {
            $v = admin_setting($key, $default);
            $out[substr($key, 8)] = is_int($default) ? (int) $v : (string) $v;
        }
        $out['enable'] = (bool) $out['enable'];
        return $out;
    }

    /** 活动是否在进行（开关开着且在时间窗口内） */
    public static function running(?int $now = null): bool
    {
        $now ??= time();
        $s = self::settings();
        return $s['enable']
            && (!$s['start_at'] || $s['start_at'] <= $now)
            && (!$s['end_at'] || $s['end_at'] > $now);
    }

    private static function hasActivePlan(User $user, int $now): bool
    {
        return !empty($user->plan_id) && (empty($user->expired_at) || $user->expired_at > $now);
    }

    private static function todayStart(int $now): int
    {
        return strtotime(date('Y-m-d', $now));
    }

    /**
     * 稀有度按中奖概率自动分档（万分比）：≥20% 普通，≥5% 稀有，≥1% 史诗，其余传说。
     * 后台不单独配，避免「标着传说、概率却很高」这种对不上的情况。
     */
    public static function rarity(int $rate): string
    {
        if ($rate >= 2000) {
            return 'common';
        }
        if ($rate >= 500) {
            return 'rare';
        }
        if ($rate >= 100) {
            return 'epic';
        }
        return 'legendary';
    }

    /**
     * 奖池里的奖品（按排序，最多 8 个）
     *
     * @return \Illuminate\Database\Eloquent\Collection<int, LotteryPrize>
     */
    public static function prizes(): \Illuminate\Database\Eloquent\Collection
    {
        return LotteryPrize::orderBy('sort')->orderBy('id')->limit(self::MAX_PRIZES)->get();
    }

    public static function prizePublic(LotteryPrize $p): array
    {
        return [
            'id' => $p->id,
            'name' => $p->name,
            'type' => $p->type,
            'value' => $p->value,
            'coupon_type' => $p->coupon_type,
            'rarity' => self::rarity((int) $p->rate),
            'sold_out' => $p->stock !== null && $p->stock <= 0,
        ];
    }

    /** @return array{free_left: int, extra_left: int, today_used: int, left: int} */
    public function chances(User $user, ?int $now = null): array
    {
        $now ??= time();
        $s = self::settings();
        $today = LotteryRecord::where('user_id', $user->id)->where('created_at', '>=', self::todayStart($now));
        $todayUsed = (clone $today)->count();
        $freeUsed = (clone $today)->where('free', true)->count();
        $freeLeft = max(0, $s['free_per_day'] - $freeUsed);
        $extraLeft = (int) LotteryChance::where('user_id', $user->id)->whereColumn('used', '<', 'amount')->sum(DB::raw('amount - used'));
        $capLeft = max(0, $s['daily_max'] - $todayUsed);
        return ['free_left' => $freeLeft, 'extra_left' => $extraLeft, 'today_used' => $todayUsed, 'left' => min($capLeft, $freeLeft + $extraLeft)];
    }

    /** 不能抽的原因；能抽返回 null（不含次数判断） */
    public static function blockReason(User $user, int $now): ?string
    {
        $s = self::settings();
        if (!$s['enable']) {
            return '抽奖活动未开启';
        }
        if ($s['start_at'] && $s['start_at'] > $now) {
            return '抽奖活动还没开始';
        }
        if ($s['end_at'] && $s['end_at'] <= $now) {
            return '抽奖活动已结束';
        }
        if (!self::hasActivePlan($user, $now)) {
            return '开通订阅后即可抽奖';
        }
        return null;
    }

    /** 用户端抽奖页数据 */
    public function status(User $user): array
    {
        $now = time();
        $s = self::settings();
        $reason = self::blockReason($user, $now);
        $records = LotteryRecord::where('user_id', $user->id)->orderByDesc('id')->limit(10)->get()
            ->map(fn (LotteryRecord $r) => self::recordPublic($r))->values();
        return [
            'enable' => $s['enable'],
            'title' => $s['title'],
            'start_at' => $s['start_at'] ?: null,
            'end_at' => $s['end_at'] ?: null,
            'running' => self::running($now),
            'reason' => $reason,
            'free_per_day' => $s['free_per_day'],
            'daily_max' => $s['daily_max'],
            'chance' => $this->chances($user, $now),
            'sources' => ['checkin' => $s['chance_checkin'], 'order' => $s['chance_order'], 'invite' => $s['chance_invite'], 'register' => $s['chance_register']],
            'prizes' => self::prizes()->map(fn (LotteryPrize $p) => self::prizePublic($p))->values(),
            'records' => $records,
            'recent_wins' => self::recentWins(),
        ];
    }

    /**
     * 最近中奖播报：最近 7 天的 8 条中奖记录，邮箱打码（j***@gmail.com），缓存 1 分钟。
     *
     * @return array<int, array{user: string, name: string, created_at: int}>
     */
    public static function recentWins(): array
    {
        return Cache::remember('lottery_recent_wins', 60, function () {
            $rows = LotteryRecord::query()
                ->whereNotNull('prize_id')
                ->where('created_at', '>=', time() - 7 * 86400)
                ->orderByDesc('id')->limit(8)
                ->get(['id', 'user_id', 'prize_name', 'created_at']);
            $emails = User::whereIn('id', $rows->pluck('user_id')->unique()->all())->pluck('email', 'id');
            return $rows->map(fn (LotteryRecord $r) => [
                'user' => self::maskEmail((string) ($emails[$r->user_id] ?? '')),
                'name' => $r->prize_name,
                'created_at' => (int) $r->getRawOriginal('created_at'),
            ])->values()->all();
        });
    }

    public static function maskEmail(string $email): string
    {
        $at = strrpos($email, '@');
        if ($at === false || $at === 0) {
            return '用户***';
        }
        return mb_substr($email, 0, 1) . '***' . substr($email, $at);
    }

    /**
     * 揭晓时另外两张牌的内容：从奖池里（排除抽中的、已抽完的）随机挑，不够用谢谢参与补。只用来展示。
     *
     * @return array<int, array<string, mixed>|null>
     */
    private static function otherCards(?int $wonId): array
    {
        $pool = self::prizes()
            ->filter(fn (LotteryPrize $p) => $p->id !== $wonId && ($p->stock === null || $p->stock > 0))
            ->map(fn (LotteryPrize $p) => self::prizePublic($p))
            ->values()->all();
        // 抽中的是谢谢参与时，另外两张至少一张是奖品；抽中奖品时也可能露出一张谢谢参与
        if ($wonId !== null) {
            $pool[] = null;
        }
        shuffle($pool);
        $out = array_slice($pool, 0, 2);
        while (count($out) < 2) {
            $out[] = null;
        }
        return $out;
    }

    public static function recordPublic(LotteryRecord $r): array
    {
        return [
            'id' => $r->id,
            'prize_id' => $r->prize_id,
            'name' => $r->prize_name,
            'type' => $r->type,
            'detail' => $r->detail,
            'created_at' => (int) $r->getRawOriginal('created_at'),
        ];
    }

    /** 抽一次 */
    public function draw(User $user): array
    {
        $now = time();
        $reason = self::blockReason($user, $now);
        if ($reason !== null) {
            throw new ApiException($reason);
        }
        $s = self::settings();

        $usedBefore = null;
        $record = DB::transaction(function () use ($user, $now, $s, &$usedBefore) {
            /** @var User $fresh */
            $fresh = User::lockForUpdate()->find($user->id);
            $today = LotteryRecord::where('user_id', $fresh->id)->where('created_at', '>=', self::todayStart($now));
            if ((clone $today)->count() >= $s['daily_max']) {
                throw new ApiException('今天的抽奖次数已达上限，明天再来');
            }

            // 先用每日免费次数，再用额外机会
            $free = (clone $today)->where('free', true)->count() < $s['free_per_day'];
            if (!$free) {
                $chance = LotteryChance::where('user_id', $fresh->id)->whereColumn('used', '<', 'amount')
                    ->orderBy('id')->lockForUpdate()->first();
                if (!$chance) {
                    throw new ApiException('没有抽奖机会了');
                }
                $chance->increment('used');
            }

            $prize = $this->roll();
            $detail = null;
            if ($prize) {
                if ($prize->type === 'traffic') {
                    $usedBefore = (int) $fresh->u + (int) $fresh->d;
                }
                $detail = $this->grant($fresh, $prize);
                $prize->sent += 1;
                if ($prize->stock !== null) {
                    $prize->stock -= 1;
                }
                $prize->save();
            }

            return LotteryRecord::create([
                'user_id' => $fresh->id,
                'prize_id' => $prize?->id,
                'prize_name' => $prize ? $prize->name : '谢谢参与',
                'type' => $prize ? $prize->type : 'none',
                'value' => $prize ? $prize->value : 0,
                'detail' => $detail,
                'free' => $free,
            ]);
        });

        $user->refresh();
        // 流量奖品是抵扣已用流量，返回抵扣前后的已用和不变的上限，让中奖弹窗讲清楚
        $traffic = $usedBefore === null ? null : [
            'used_before_mb' => round($usedBefore / CheckinService::MB, 1),
            'used_after_mb' => round(((int) $user->u + (int) $user->d) / CheckinService::MB, 1),
            'limit_mb' => round((int) $user->transfer_enable / CheckinService::MB, 1),
        ];
        return [
            'record' => self::recordPublic($record),
            'traffic' => $traffic,
            'others' => self::otherCards($record->prize_id),
            'message' => $record->prize_id ? "恭喜抽中 {$record->prize_name}" : '差一点点，下次好运',
            'status' => $this->status($user),
        ];
    }

    /** 按概率选奖品（锁住选中的奖品行）；返回 null 表示谢谢参与 */
    private function roll(): ?LotteryPrize
    {
        $prizes = self::prizes();
        $point = random_int(1, self::RATE_BASE);
        $acc = 0;
        foreach ($prizes as $p) {
            $acc += $p->rate;
            if ($point <= $acc) {
                $locked = LotteryPrize::lockForUpdate()->find($p->id);
                // 库存用完的奖品概率归到谢谢参与
                return $locked && ($locked->stock === null || $locked->stock > 0) ? $locked : null;
            }
        }
        return null;
    }

    /** 发奖，返回给用户看的发放说明。调用方已在事务里锁住用户行 */
    private function grant(User $user, LotteryPrize $prize): string
    {
        switch ($prize->type) {
            case 'traffic':
                $bytes = $prize->value * CheckinService::MB;
                $granted = CheckinService::deductUsed($user, $bytes);
                if ($granted >= $bytes) {
                    return "已抵扣 {$prize->value} MB 已用流量（流量上限不变）";
                }
                return '本期已用流量不足，已抵扣 ' . round($granted / CheckinService::MB, 1) . ' MB 已用流量（流量上限不变）';
            case 'days':
                if (empty($user->expired_at)) {
                    return '当前是长期套餐，无需延长';
                }
                $user->expired_at = max((int) $user->expired_at, time()) + $prize->value * 86400;
                $user->save();
                foreach (["user_subscription_{$user->token}"] as $key) {
                    Cache::forget($key);
                }
                return "到期时间已延长 {$prize->value} 天，新到期 " . date('Y-m-d', (int) $user->expired_at);
            case 'balance':
                $user->balance = (int) $user->balance + $prize->value;
                $user->save();
                return '余额 +¥' . self::yuan($prize->value);
            case 'coupon':
                return '优惠码 ' . $this->makeCoupon($user, $prize);
        }
        return '';
    }

    private function makeCoupon(User $user, LotteryPrize $prize): string
    {
        do {
            $code = 'LT' . strtoupper(Helper::randomChar(8));
        } while (Coupon::where('code', $code)->exists());
        $days = max(1, (int) ($prize->coupon_days ?: 30));
        Coupon::create([
            // user_id 留空：这个字段表示「邀请码主人、自己不能用」，抽奖券要让中奖人自己用
            'user_id' => null,
            'code' => $code,
            'name' => "抽奖 · {$prize->name} · 用户 {$user->id}",
            'type' => (int) ($prize->coupon_type ?: 2),
            'value' => $prize->value,
            'show' => 1,
            'limit_use' => 1,
            'limit_use_with_user' => 1,
            'limit_plan_ids' => $prize->coupon_plan_ids ?: null,
            'limit_period' => $prize->coupon_period ?: null,
            'started_at' => time(),
            'ended_at' => time() + $days * 86400,
        ]);
        return $code;
    }

    private static function yuan(int $cents): string
    {
        return rtrim(rtrim(number_format($cents / 100, 2, '.', ''), '0'), '.');
    }

    /**
     * 发额外机会。source+ref_id 唯一，重复调用不会多发。活动没在进行或该来源次数为 0 时不发。
     */
    public static function grantChance(int $userId, string $source, int $refId): int
    {
        $amount = (int) (self::settings()['chance_' . $source] ?? 0);
        if ($amount <= 0 || !self::running()) {
            return 0;
        }
        try {
            LotteryChance::create(['user_id' => $userId, 'source' => $source, 'ref_id' => $refId, 'amount' => $amount, 'used' => 0]);
            return $amount;
        } catch (QueryException $e) {
            return 0;
        }
    }

    /**
     * 新用户注册成功后送抽奖机会（ref_id 用用户 ID，每人只发一次）。fail-safe，不影响注册。
     */
    public static function grantForRegister(User $user): int
    {
        try {
            return self::grantChance((int) $user->id, 'register', (int) $user->id);
        } catch (\Throwable $e) {
            Log::error('注册抽奖机会发放失败', ['user_id' => $user->id, 'error' => $e->getMessage()]);
            return 0;
        }
    }

    /**
     * 订单完成后：下单人 +N；被邀请人首单时邀请人 +N。fail-safe，不影响订单。
     */
    public static function grantForOrder(Order $order): void
    {
        try {
            if ((int) $order->status !== Order::STATUS_COMPLETED || (int) $order->total_amount <= 0) {
                return;
            }
            if ((int) $order->plan_id === InviteRewardService::trialPlanId() || $order->period === Plan::PERIOD_RESET_TRAFFIC) {
                return;
            }
            self::grantChance((int) $order->user_id, 'order', (int) $order->id);

            $user = User::find($order->user_id);
            if ($user && $user->invite_user_id) {
                $completed = Order::where('user_id', $user->id)->where('status', Order::STATUS_COMPLETED)
                    ->where('total_amount', '>', 0)->count();
                if ($completed === 1) {
                    self::grantChance((int) $user->invite_user_id, 'invite', (int) $order->id);
                }
            }
        } catch (\Throwable $e) {
            Log::error('抽奖机会发放失败', ['order_id' => $order->id, 'error' => $e->getMessage()]);
        }
    }

    /** 后台统计 */
    public function stats(): array
    {
        $start = self::todayStart(time());
        $today = LotteryRecord::where('created_at', '>=', $start);
        return [
            'today_draws' => (clone $today)->count(),
            'today_users' => (int) (clone $today)->distinct()->count('user_id'),
            'today_wins' => (clone $today)->whereNotNull('prize_id')->count(),
            'total_draws' => LotteryRecord::count(),
            'total_wins' => LotteryRecord::whereNotNull('prize_id')->count(),
            'chances_left' => (int) LotteryChance::whereColumn('used', '<', 'amount')->sum(DB::raw('amount - used')),
        ];
    }
}
