<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * VPS 资产（台账）。只存资产信息，不存任何密码、私钥、API 密钥或 token。
 *
 * @property int $id
 * @property string $name
 * @property string $provider
 * @property string|null $product
 * @property string $region
 * @property string|null $ip
 * @property int|null $ssh_port
 * @property string|null $cpu
 * @property string|null $ram
 * @property string|null $disk
 * @property string|null $bandwidth
 * @property int|null $traffic_quota_gb
 * @property int|null $traffic_reset_day
 * @property float|null $traffic_used_gb
 * @property float|null $price_amount
 * @property string $price_currency
 * @property string $billing_cycle
 * @property int|null $purchased_at
 * @property int|null $expires_at
 * @property bool $auto_renew
 * @property string|null $purpose
 * @property string $status
 * @property string|null $panel_url
 * @property int|null $machine_id
 * @property string|null $notes
 * @property int $created_at
 * @property int $updated_at
 * @property-read ServerMachine|null $machine
 */
class VpsAsset extends Model
{
    public const STATUS_ACTIVE = 'active';
    public const STATUS_EXPIRING = 'expiring';
    public const STATUS_TERMINATED = 'terminated';
    public const STATUS_STANDBY = 'standby';
    public const STATUSES = [self::STATUS_ACTIVE, self::STATUS_EXPIRING, self::STATUS_STANDBY, self::STATUS_TERMINATED];

    public const CURRENCIES = ['USD', 'CNY', 'JPY'];

    /** 计费周期 => 折算成月的月数 */
    public const CYCLE_MONTHS = ['monthly' => 1, 'quarterly' => 3, 'semiannually' => 6, 'yearly' => 12];

    protected $table = 'v2_vps_asset';
    protected $dateFormat = 'U';
    protected $guarded = ['id'];
    protected $casts = [
        'ssh_port' => 'integer',
        'traffic_quota_gb' => 'integer',
        'traffic_reset_day' => 'integer',
        'traffic_used_gb' => 'float',
        'price_amount' => 'float',
        'purchased_at' => 'integer',
        'expires_at' => 'integer',
        'auto_renew' => 'boolean',
        'machine_id' => 'integer',
        'created_at' => 'timestamp',
        'updated_at' => 'timestamp',
    ];

    /** @return BelongsTo<ServerMachine, $this> */
    public function machine(): BelongsTo
    {
        return $this->belongsTo(ServerMachine::class, 'machine_id');
    }

    /** 每月费用（原币种）；没有价格时为 null */
    public function monthlyCost(): ?float
    {
        if ($this->price_amount === null) {
            return null;
        }
        return (float) $this->price_amount / (self::CYCLE_MONTHS[$this->billing_cycle] ?? 1);
    }
}
