<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * 抽奖记录（每抽一次一条，谢谢参与也记）
 *
 * @property int $id
 * @property int $user_id
 * @property int|null $prize_id
 * @property string $prize_name
 * @property string $type traffic/days/balance/coupon/none
 * @property int $value
 * @property string|null $detail
 * @property bool $free
 * @property string|null $rate_group 抽奖时的概率分组：standard / trial，新手加 +newbie
 * @property bool $is_test 测试账号抽的（不扣库存、不进中奖播报）
 * @property int $created_at
 * @property-read User|null $user
 */
class LotteryRecord extends Model
{
    protected $table = 'v2_lottery_record';
    protected $dateFormat = 'U';
    protected $guarded = ['id'];
    protected $casts = [
        'created_at' => 'timestamp',
        'updated_at' => 'timestamp',
        'value' => 'integer',
        'free' => 'boolean',
        'is_test' => 'boolean',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }
}
