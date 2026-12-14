<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * 额外抽奖机会（签到、下单、邀请好友首单送的），used 记已用掉的次数
 *
 * @property int $id
 * @property int $user_id
 * @property string $source checkin/order/invite/admin
 * @property int $ref_id
 * @property int $amount
 * @property int $used
 */
class LotteryChance extends Model
{
    protected $table = 'v2_lottery_chance';
    protected $dateFormat = 'U';
    protected $guarded = ['id'];
    protected $casts = [
        'created_at' => 'timestamp',
        'updated_at' => 'timestamp',
        'amount' => 'integer',
        'used' => 'integer',
        'ref_id' => 'integer',
    ];
}
