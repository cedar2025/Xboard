<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * 节点在线人数采样
 *
 * @property int $id
 * @property int $server_id
 * @property int $online
 * @property bool $is_online
 * @property int $recorded_at
 */
class ServerOnlineLog extends Model
{
    protected $table = 'v2_server_online_log';
    public $timestamps = false;
    protected $guarded = ['id'];
    protected $casts = [
        'online' => 'integer',
        'is_online' => 'boolean',
        'recorded_at' => 'integer',
    ];
}
