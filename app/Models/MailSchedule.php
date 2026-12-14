<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * 定时群发邮件
 *
 * @property int $id
 * @property string $subject
 * @property string $content
 * @property array<string, mixed> $payload 发送范围：scope / user_ids / filter / sort / sort_type
 * @property string|null $scope_text 后台展示用的范围说明
 * @property int $send_at
 * @property int $status
 * @property int $sent_count
 * @property int|null $admin_id
 * @property string|null $error
 * @property int $created_at
 * @property int $updated_at
 */
class MailSchedule extends Model
{
    public const STATUS_PENDING = 0;
    public const STATUS_SENDING = 1;
    public const STATUS_SENT = 2;
    public const STATUS_CANCELLED = 3;
    public const STATUS_FAILED = 4;

    protected $table = 'v2_mail_schedule';
    protected $dateFormat = 'U';
    protected $guarded = ['id'];
    protected $casts = [
        'payload' => 'array',
        'send_at' => 'integer',
        'status' => 'integer',
        'sent_count' => 'integer',
        'created_at' => 'timestamp',
        'updated_at' => 'timestamp',
    ];

    public function admin(): BelongsTo
    {
        return $this->belongsTo(User::class, 'admin_id');
    }
}
