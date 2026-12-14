<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * 每日签到记录
 *
 * @property int $id
 * @property int $user_id
 * @property string $date Y-m-d
 * @property int $streak 签到后的连续天数
 * @property int $reward_bytes 应得奖励
 * @property int $granted_bytes 实际抵扣的已用流量（已用不足时少于应得）
 * @property int $created_at
 * @property-read User|null $user
 * @property int $updated_at
 */
class CheckinLog extends Model
{
    protected $table = 'v2_checkin_log';
    protected $dateFormat = 'U';
    protected $guarded = ['id'];
    protected $casts = [
        'created_at' => 'timestamp',
        'updated_at' => 'timestamp',
        'streak' => 'integer',
        'reward_bytes' => 'integer',
        'granted_bytes' => 'integer',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }
}
