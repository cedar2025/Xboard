<?php

namespace App\Services;

use App\Models\Coupon;
use App\Models\Plan;
use App\Models\User;

/**
 * 体验包升级邮件：体验包用户流量用到 80%、或到期前 24 小时，提醒邮件里带上升级优惠码和升级引导。
 *
 * 优惠码只在「存在、启用、已开始、未过期、还有次数」时才带；否则返回 null，调用方退回普通模板（不带码），
 * 绝不把过期码发给客户。
 */
class TrialUpgradeMailService
{
    public const SETTING_COUPON = 'trial_upgrade_coupon';
    public const SETTING_PLAN_ID = 'trial_upgrade_plan_id';
    public const DEFAULT_COUPON = 'TRIALUP8';

    /** 80% 流量提醒的体验包版本。名字里不能带 remindTraffic：普通流量提醒按邮件日志 like '%remindTraffic%' 去重 */
    public const TEMPLATE_TRAFFIC = 'trialUpgrade';
    /** 到期提醒的体验包版本。故意以 remindExpire 开头，和普通到期提醒共用「每个到期周期一次」的去重 */
    public const TEMPLATE_EXPIRE = 'remindExpireTrial';

    public static function couponCode(): string
    {
        return strtoupper(trim((string) admin_setting(self::SETTING_COUPON, self::DEFAULT_COUPON)));
    }

    public static function planId(): int
    {
        return max(0, (int) admin_setting(self::SETTING_PLAN_ID, 0));
    }

    /** 用户当前套餐是不是体验包（trial_plan_id 没配置时谁都不是） */
    public static function isTrialUser(User $user): bool
    {
        $trialPlanId = InviteRewardService::trialPlanId();
        return $trialPlanId > 0 && (int) $user->plan_id === $trialPlanId;
    }

    /**
     * 配置的升级码现在能不能用；不能用返回原因，能用返回 null。
     */
    public static function couponProblem(?Coupon $coupon, ?int $now = null): ?string
    {
        $now ??= time();
        if (!$coupon) {
            return self::couponCode() === '' ? '没有配置升级优惠码' : '优惠码不存在';
        }
        if (!$coupon->show) {
            return '优惠码已停用';
        }
        if ($coupon->started_at && $coupon->started_at > $now) {
            return '优惠码还没开始';
        }
        if ($coupon->ended_at && $coupon->ended_at <= $now) {
            return '优惠码已过期';
        }
        if ($coupon->limit_use !== null && (int) $coupon->limit_use <= 0) {
            return '优惠码次数已用完';
        }
        return null;
    }

    public static function coupon(): ?Coupon
    {
        $code = self::couponCode();
        return $code === '' ? null : Coupon::where('code', $code)->first();
    }

    /**
     * 邮件里要用的升级信息；码不可用时返回 null（调用方发普通版）。
     *
     * @return array{coupon_code: string, coupon_desc: string, coupon_expire: string, price_text: string}|null
     */
    public static function offer(?int $now = null): ?array
    {
        $coupon = self::coupon();
        if (self::couponProblem($coupon, $now) !== null) {
            return null;
        }
        return [
            'coupon_code' => $coupon->code,
            'coupon_desc' => self::couponDesc($coupon),
            'coupon_expire' => $coupon->ended_at ? date('Y-m-d', (int) $coupon->ended_at) : '长期有效',
            'price_text' => self::priceText($coupon),
        ];
    }

    /** 20（减 20%）→「8 折」；减金额 → 「立减 ¥3」 */
    public static function couponDesc(Coupon $coupon): string
    {
        if ((int) $coupon->type === 1) {
            return '立减 ¥' . self::yuan((int) $coupon->value);
        }
        $zhe = (100 - (int) $coupon->value) / 10;
        return rtrim(rtrim(number_format($zhe, 1, '.', ''), '0'), '.') . ' 折';
    }

    /**
     * 「升级目标套餐」的月付价和用码后价格，例如「月付50G ¥18.88/月，用码后首月 ¥15.10」。
     * 没配置套餐、套餐没有月付价、或这个码不适用于该套餐月付时返回空字符串（邮件里就不写价格）。
     */
    public static function priceText(Coupon $coupon): string
    {
        $planId = self::planId();
        $plan = $planId ? Plan::find($planId) : null;
        $price = $plan ? ($plan->prices[Plan::PERIOD_MONTHLY] ?? null) : null;
        if (!$plan || !$price || (float) $price <= 0) {
            return '';
        }
        if ($coupon->limit_plan_ids && !in_array($plan->id, array_map('intval', (array) $coupon->limit_plan_ids), true)) {
            return '';
        }
        if ($coupon->limit_period && !in_array(Plan::PERIOD_MONTHLY, (array) $coupon->limit_period, true)) {
            return '';
        }
        $cents = (int) round((float) $price * 100);
        $discount = (int) $coupon->type === 1 ? (int) $coupon->value : (int) round($cents * ((int) $coupon->value / 100));
        $after = max(0, $cents - $discount);
        return "{$plan->name} ¥" . self::price($cents) . '/月，用码后首月 ¥' . self::price($after);
    }

    /** 后台显示用：当前配置和码的状态 */
    public static function status(): array
    {
        $coupon = self::coupon();
        $problem = self::couponProblem($coupon);
        return [
            'coupon' => self::couponCode(),
            'plan_id' => self::planId(),
            'trial_plan_id' => InviteRewardService::trialPlanId(),
            'valid' => $problem === null,
            'problem' => $problem,
            'coupon_expire' => $coupon?->ended_at ? (int) $coupon->ended_at : null,
            'coupon_desc' => $coupon ? self::couponDesc($coupon) : null,
            'price_text' => $coupon && $problem === null ? self::priceText($coupon) : '',
        ];
    }

    /** 价格：整数元不带小数，否则保留两位（¥15.10） */
    private static function price(int $cents): string
    {
        return $cents % 100 === 0 ? (string) intdiv($cents, 100) : number_format($cents / 100, 2, '.', '');
    }

    private static function yuan(int $cents): string
    {
        return rtrim(rtrim(number_format($cents / 100, 2, '.', ''), '0'), '.');
    }
}
