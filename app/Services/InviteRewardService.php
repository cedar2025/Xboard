<?php

namespace App\Services;

use App\Exceptions\ApiException;
use App\Models\InviteReward;
use App\Models\Order;
use App\Models\Plan;
use App\Models\TrafficResetLog;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

/**
 * 邀请奖励服务：重置卡 / 流量加油包的发放与使用。
 *
 * 注意：本服务只做加法，不动订阅生成、支付流程与订单状态机。
 * 发放入口由 OrderService::open() 在订单完成后调用，且调用方已用
 * try/catch 包住，发放失败只记日志，绝不阻断订单完成。
 */
class InviteRewardService
{
    public const MAX_HOLD = 3; // 每人每种奖励最多持有未使用数
    public const VALID_DAYS = 30; // 自发放起有效天数
    public const MONTHLY_RESET_LIMIT = 1; // 每自然月最多用几张重置卡
    public const TOPUP_RATE = 0.10; // 加油包额度 = 被邀请人所购套餐流量的 10%
    public const TOPUP_CAP_GB = 100; // 加油包额度上限（GB）
    public const TRIAL_PLAN_ID = 1; // 体验包 plan_id，不触发奖励
    public const BYTES_PER_GB = 1073741824;
    public const MIN_PAID_AMOUNT = 1000; // 被邀请人首单实付门槛（分），不足 10 元不发奖励，防 0 元单和低价小号刷奖励

    /*
     * 以上常量是默认值。运营参数可在后台「邀请奖励管理」页修改，存在 v2_settings 里，
     * 代码统一通过下面的 getter 读取，改参数不用再发版。
     */
    public const SETTING_MAX_HOLD = 'invite_reward_max_hold';
    public const SETTING_VALID_DAYS = 'invite_reward_valid_days';
    public const SETTING_MONTHLY_RESET_LIMIT = 'invite_reward_monthly_reset_limit';
    public const SETTING_TOPUP_RATE = 'invite_reward_topup_rate';
    public const SETTING_TOPUP_CAP_GB = 'invite_reward_topup_cap_gb';
    public const SETTING_MIN_PAID_AMOUNT = 'invite_reward_min_paid_amount';
    public const SETTING_TRIAL_PLAN_ID = 'trial_plan_id';

    public static function maxHold(): int
    {
        return max(1, (int) admin_setting(self::SETTING_MAX_HOLD, self::MAX_HOLD));
    }

    public static function validDays(): int
    {
        return max(1, (int) admin_setting(self::SETTING_VALID_DAYS, self::VALID_DAYS));
    }

    public static function monthlyResetLimit(): int
    {
        return max(0, (int) admin_setting(self::SETTING_MONTHLY_RESET_LIMIT, self::MONTHLY_RESET_LIMIT));
    }

    public static function topupRate(): float
    {
        return min(1.0, max(0.0, (float) admin_setting(self::SETTING_TOPUP_RATE, self::TOPUP_RATE)));
    }

    public static function topupCapGb(): float
    {
        return max(0.0, (float) admin_setting(self::SETTING_TOPUP_CAP_GB, self::TOPUP_CAP_GB));
    }

    /** 首单实付门槛，单位：分 */
    public static function minPaidAmount(): int
    {
        return max(0, (int) admin_setting(self::SETTING_MIN_PAID_AMOUNT, self::MIN_PAID_AMOUNT));
    }

    /** 体验包套餐 ID，0 表示没有体验包 */
    public static function trialPlanId(): int
    {
        return max(0, (int) admin_setting(self::SETTING_TRIAL_PLAN_ID, self::TRIAL_PLAN_ID));
    }

    /**
     * 当前生效的全部参数（后台设置页展示用）。
     */
    public static function currentSettings(): array
    {
        return [
            'max_hold' => self::maxHold(),
            'valid_days' => self::validDays(),
            'monthly_reset_limit' => self::monthlyResetLimit(),
            'topup_rate_percent' => round(self::topupRate() * 100, 2),
            'topup_cap_gb' => self::topupCapGb(),
            'min_paid_amount_yuan' => round(self::minPaidAmount() / 100, 2),
            'trial_plan_id' => self::trialPlanId(),
            'fixed_credential_excluded_plan_ids' => ServerService::fixedCredentialExcludedPlanIds(),
        ];
    }

    /**
     * 订单完成时给邀请人发奖励。返回新建的奖励，条件不满足返回 null。
     * 本方法内部消化所有异常（调用方也包了 try/catch，双保险）。
     */
    public function grantForOrder(Order $order): ?InviteReward
    {
        try {
            return $this->doGrantForOrder($order);
        } catch (\Throwable $e) {
            Log::error('邀请奖励发放失败', [
                'order_id' => $order->id,
                'user_id' => $order->user_id,
                'error' => $e->getMessage(),
            ]);
            return null;
        }
    }

    private function doGrantForOrder(Order $order): ?InviteReward
    {
        // 只认已完成的订单
        if ((int) $order->status !== Order::STATUS_COMPLETED) {
            return null;
        }
        // 体验包不触发；流量重置包订单不是套餐购买，也不触发
        if ((int) $order->plan_id === self::trialPlanId()) {
            return null;
        }
        if ($order->period === Plan::PERIOD_RESET_TRAFFIC) {
            return null;
        }
        // 实付金额门槛：0 元单、低价单不触发
        if ((int) $order->total_amount < self::minPaidAmount()) {
            return null;
        }

        $invitee = User::find($order->user_id);
        if (!$invitee) {
            return null;
        }
        // 邀请关系：订单上的邀请人优先（¥0 订单不写邀请人时回退到用户表）
        $inviterId = $order->invite_user_id ?: $invitee->invite_user_id;
        if (!$inviterId) {
            return null;
        }
        $inviter = User::find($inviterId);
        if (!$inviter) {
            return null;
        }

        // 只认被邀请人的首单：已完成、非体验包、非重置包订单仅此一单
        $completedCount = Order::where('user_id', $invitee->id)
            ->where('status', Order::STATUS_COMPLETED)
            ->where('plan_id', '!=', self::trialPlanId())
            ->where('period', '!=', Plan::PERIOD_RESET_TRAFFIC)
            ->count();
        if ($completedCount !== 1) {
            return null;
        }

        // 已发过（唯一索引兜底，正常情况下到不了这里）
        if (InviteReward::where('invitee_user_id', $invitee->id)->exists()) {
            return null;
        }

        // 按邀请人当前套餐定奖品
        $inviterPlan = $inviter->plan;
        $groupId = $inviterPlan ? (int) $inviterPlan->group_id : null;
        if ($groupId === 4) {
            $type = InviteReward::TYPE_TOPUP;
            $amount = $this->calcTopupAmount($order);
        } else {
            // 月付套餐、没套餐、体验包及其他分组：一律重置卡
            $type = InviteReward::TYPE_RESET;
            $amount = 0;
        }

        // 持有上限：该种未使用奖励已满 maxHold() 个就不再发
        $holding = InviteReward::where('user_id', $inviter->id)
            ->where('type', $type)
            ->where('status', InviteReward::STATUS_UNUSED)
            ->count();
        if ($holding >= self::maxHold()) {
            Log::info('邀请奖励未发放：邀请人持有已达上限', [
                'inviter_id' => $inviter->id,
                'invitee_id' => $invitee->id,
                'type' => $type,
            ]);
            return null;
        }

        $now = time();
        try {
            return InviteReward::create([
                'user_id' => $inviter->id,
                'invitee_user_id' => $invitee->id,
                'order_id' => $order->id,
                'type' => $type,
                'amount' => $amount,
                'status' => InviteReward::STATUS_UNUSED,
                'created_at' => $now,
                'updated_at' => $now,
                'expires_at' => $now + self::validDays() * 86400,
                'used_at' => null,
            ]);
        } catch (QueryException $e) {
            // 唯一索引冲突：并发下重复发放，直接视为已发过
            Log::info('邀请奖励未发放：被邀请人已有奖励记录', [
                'invitee_id' => $invitee->id,
                'order_id' => $order->id,
            ]);
            return null;
        }
    }

    /**
     * 加油包额度 = 被邀请人所购套餐流量的 10%，上限 100GB，返回字节数。
     */
    private function calcTopupAmount(Order $order): int
    {
        $plan = Plan::find($order->plan_id);
        $gb = $plan ? (float) $plan->transfer_enable : 0;
        $gb = min($gb * self::topupRate(), self::topupCapGb());
        return (int) ($gb * self::BYTES_PER_GB);
    }

    /**
     * 把已过期未使用的奖励批量置为过期。传 userId 只处理该用户，不传全表。
     */
    public function expireOverdue(?int $userId = null): int
    {
        $query = InviteReward::where('status', InviteReward::STATUS_UNUSED)
            ->where('expires_at', '<=', time());
        if ($userId) {
            $query->where('user_id', $userId);
        }
        return $query->update([
            'status' => InviteReward::STATUS_EXPIRED,
            'updated_at' => time(),
        ]);
    }

    /**
     * 本自然月已用重置卡张数。
     */
    public function monthlyResetUsedCount(User $user): int
    {
        $monthStart = Carbon::now(config('app.timezone'))->startOfMonth()->timestamp;
        return InviteReward::where('user_id', $user->id)
            ->where('type', InviteReward::TYPE_RESET)
            ->where('status', InviteReward::STATUS_USED)
            ->where('used_at', '>=', $monthStart)
            ->count();
    }

    /**
     * 我的奖励汇总 + 历史（先懒过期再查）。
     */
    public function listForUser(User $user, int $current = 1, int $pageSize = 10): array
    {
        $this->expireOverdue($user->id);

        $unusedReset = InviteReward::where('user_id', $user->id)
            ->where('type', InviteReward::TYPE_RESET)
            ->where('status', InviteReward::STATUS_UNUSED)
            ->orderBy('expires_at', 'ASC')
            ->get();
        $unusedTopup = InviteReward::where('user_id', $user->id)
            ->where('type', InviteReward::TYPE_TOPUP)
            ->where('status', InviteReward::STATUS_UNUSED)
            ->orderBy('expires_at', 'ASC')
            ->get();

        $builder = InviteReward::with('invitee:id,email')
            ->where('user_id', $user->id)
            ->orderBy('created_at', 'DESC');
        $total = $builder->count();
        $rows = $builder->forPage($current, $pageSize)->get();

        $typeNames = InviteReward::typeNames();
        $statusNames = InviteReward::statusNames();

        return [
            'summary' => [
                'reset_count' => $unusedReset->count(),
                'reset_nearest_expires_at' => $unusedReset->first()?->expires_at,
                'reset_used_this_month' => $this->monthlyResetUsedCount($user),
                'reset_monthly_limit' => self::monthlyResetLimit(),
                'valid_days' => self::validDays(),
                'topup_count' => $unusedTopup->count(),
                'topup_total_amount' => (int) $unusedTopup->sum('amount'),
                'topup_nearest_expires_at' => $unusedTopup->first()?->expires_at,
                // 以下给前台「邀请规则」展示用
                'next_reward_type' => self::nextRewardTypeFor($user),
                'max_hold' => self::maxHold(),
                'min_paid_amount' => self::minPaidAmount(),
                'topup_rate_percent' => round(self::topupRate() * 100, 2),
                'topup_cap_gb' => self::topupCapGb(),
            ],
            'list' => $rows->map(function (InviteReward $r) use ($typeNames, $statusNames) {
                return [
                    'id' => $r->id,
                    'type' => $r->type,
                    'type_name' => $typeNames[$r->type] ?? $r->type,
                    'amount' => (int) $r->amount,
                    'amount_gb' => round($r->amount / self::BYTES_PER_GB, 2),
                    'status' => (int) $r->status,
                    'status_name' => $statusNames[$r->status] ?? '',
                    'invitee_email' => $r->invitee ? self::maskEmail($r->invitee->email) : '',
                    'created_at' => (int) $r->created_at,
                    'expires_at' => (int) $r->expires_at,
                    'used_at' => $r->used_at ? (int) $r->used_at : null,
                ];
            })->values(),
            'total' => $total,
        ];
    }

    /**
     * 按邀请人当前套餐，好友首单后会发哪种奖励（与 doGrantForOrder 的判断一致）。
     */
    public static function nextRewardTypeFor(User $user): string
    {
        $plan = $user->plan;
        return ($plan && (int) $plan->group_id === 4) ? InviteReward::TYPE_TOPUP : InviteReward::TYPE_RESET;
    }

    public static function maskEmail(?string $email): string
    {
        if (!$email || !str_contains($email, '@')) {
            return '';
        }
        [$name] = explode('@', $email, 2);
        return substr($name, 0, 3) . '***@***';
    }

    /**
     * 使用重置卡：月付套餐有效期内，把 u/d 置 0。
     */
    public function useResetCard(User $user, int $rewardId): array
    {
        $this->expireOverdue($user->id);
        $freshUser = User::find($user->id);
        if (!$freshUser) {
            throw new ApiException('用户不存在');
        }

        return DB::transaction(function () use ($freshUser, $rewardId) {
            // 先锁用户行，把同一用户的重置卡使用串行化：只锁单张卡时，
            // 并发提交两张不同的卡会同时通过“每月 1 张”的检查
            $freshUser = User::where('id', $freshUser->id)->lockForUpdate()->first() ?? $freshUser;
            $reward = InviteReward::where('user_id', $freshUser->id)
                ->where('id', $rewardId)
                ->lockForUpdate()
                ->first();
            if (!$reward) {
                throw new ApiException('奖励不存在');
            }
            if ($reward->type !== InviteReward::TYPE_RESET) {
                throw new ApiException('该奖励不是重置卡');
            }
            if ((int) $reward->status !== InviteReward::STATUS_UNUSED) {
                throw new ApiException('该重置卡已使用或已过期');
            }
            if ($reward->expires_at <= time()) {
                throw new ApiException('该重置卡已过期');
            }
            if ($this->monthlyResetUsedCount($freshUser) >= self::monthlyResetLimit()) {
                throw new ApiException('本月重置卡使用次数已达上限，每月最多使用 ' . self::monthlyResetLimit() . ' 张');
            }

            // 仅限月付套餐（group_id=1）有效期内
            $plan = $freshUser->plan;
            $planValid = $plan
                && (int) $plan->group_id === 1
                && ($freshUser->expired_at === null || $freshUser->expired_at > time());
            if (!$planValid) {
                throw new ApiException('重置卡仅限月付套餐有效期内使用');
            }

            $used = ($freshUser->u ?? 0) + ($freshUser->d ?? 0);
            if ($used <= 0) {
                throw new ApiException('当前已用流量为 0，无需使用重置卡');
            }

            // 先标记已用，再执行重置；重置失败则整个事务回滚，卡不会被消耗
            $reward->update(['status' => InviteReward::STATUS_USED, 'used_at' => time()]);
            $ok = app(TrafficResetService::class)->performReset($freshUser, TrafficResetLog::SOURCE_INVITE_REWARD);
            if (!$ok) {
                throw new \RuntimeException('流量重置失败，请稍后重试');
            }

            return [
                'message' => '流量已重置为 0',
                'reset_gb' => round($used / self::BYTES_PER_GB, 2),
            ];
        });
    }

    /**
     * 使用流量加油包：transfer_enable += 额度（字节）。
     */
    public function useTopup(User $user, int $rewardId): array
    {
        $this->expireOverdue($user->id);
        $freshUser = User::find($user->id);
        if (!$freshUser) {
            throw new ApiException('用户不存在');
        }

        return DB::transaction(function () use ($freshUser, $rewardId) {
            $reward = InviteReward::where('user_id', $freshUser->id)
                ->where('id', $rewardId)
                ->lockForUpdate()
                ->first();
            if (!$reward) {
                throw new ApiException('奖励不存在');
            }
            if ($reward->type !== InviteReward::TYPE_TOPUP) {
                throw new ApiException('该奖励不是流量加油包');
            }
            if ((int) $reward->status !== InviteReward::STATUS_UNUSED) {
                throw new ApiException('该加油包已使用或已过期');
            }
            if ($reward->expires_at <= time()) {
                throw new ApiException('该加油包已过期');
            }

            // 任何有效套餐下都能用
            $planValid = $freshUser->plan_id !== null
                && ($freshUser->expired_at === null || $freshUser->expired_at > time());
            if (!$planValid) {
                throw new ApiException('当前没有有效套餐，无法使用加油包');
            }

            $reward->update(['status' => InviteReward::STATUS_USED, 'used_at' => time()]);
            $freshUser->transfer_enable = ($freshUser->transfer_enable ?? 0) + (int) $reward->amount;
            $freshUser->save();

            // 订阅 Userinfo 读缓存，顺手清掉，保证用量立即更新
            foreach (["user_traffic_{$freshUser->id}", "user_subscription_{$freshUser->token}"] as $key) {
                Cache::forget($key);
            }

            return [
                'message' => '加油包已到账',
                'added_gb' => round($reward->amount / self::BYTES_PER_GB, 2),
                'transfer_enable_gb' => round($freshUser->transfer_enable / self::BYTES_PER_GB, 2),
            ];
        });
    }
}
