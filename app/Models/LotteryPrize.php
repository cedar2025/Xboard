<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * 抽奖奖品（九宫格最多 8 格，概率之和不足 100% 的部分算「谢谢参与」）
 *
 * @property int $id
 * @property string $name
 * @property string $type traffic/days/balance/coupon
 * @property int $value 流量 MB / 天数 / 余额分 / 优惠码面额（减金额为分，打折为减的百分比）
 * @property int $rate 万分比
 * @property int|null $stock 剩余库存，空为不限
 * @property int $sent
 * @property int|null $coupon_type 1 减金额 / 2 打折
 * @property int|null $coupon_days
 * @property array<int, int>|null $coupon_plan_ids
 * @property array<int, string>|null $coupon_period
 * @property int $sort
 */
class LotteryPrize extends Model
{
    public const TYPES = ['traffic', 'days', 'balance', 'coupon'];
    public const TYPE_NAMES = ['traffic' => '流量', 'days' => '会员天数', 'balance' => '余额', 'coupon' => '优惠码', 'none' => '谢谢参与'];

    protected $table = 'v2_lottery_prize';
    protected $dateFormat = 'U';
    protected $guarded = ['id'];
    protected $casts = [
        'created_at' => 'timestamp',
        'updated_at' => 'timestamp',
        'value' => 'integer',
        'rate' => 'integer',
        'stock' => 'integer',
        'sent' => 'integer',
        'coupon_type' => 'integer',
        'coupon_days' => 'integer',
        'coupon_plan_ids' => 'array',
        'coupon_period' => 'array',
        'sort' => 'integer',
    ];
}
