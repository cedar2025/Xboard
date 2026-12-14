<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * 站方活动（后台「活动管理」配置，用户端首页和活动中心展示）
 *
 * @property int $id
 * @property string $title
 * @property string|null $subtitle
 * @property string $type general/coupon/invite/giftcard/node
 * @property string|null $badge_value 票券左侧大字，如「8」「×2」
 * @property string|null $badge_unit 大字下的单位，如「折」「返佣」
 * @property string $color 预设配色键
 * @property string|null $img_url
 * @property string|null $content 活动规则（Markdown）
 * @property int $start_at
 * @property int|null $end_at 为空表示长期有效
 * @property bool $show
 * @property bool $home 是否在首页展示
 * @property bool $popup 打开用户端时弹窗（每人只弹一次）
 * @property string $audience all/active/expired/none
 * @property array<int, int>|null $plan_ids 只对这些套餐的用户可见
 * @property string $action_type none/plan/invite/giftcard/url
 * @property string|null $action_text
 * @property string|null $action_value 套餐 ID 或链接
 * @property string|null $action_period 预选周期（month_price 等）
 * @property int|null $coupon_id
 * @property int $sort
 * @property int $views
 * @property int $clicks
 * @property int $created_at
 * @property int $updated_at
 * @property-read Coupon|null $coupon
 */
class Activity extends Model
{
    public const TYPES = ['general', 'coupon', 'invite', 'giftcard', 'node'];
    public const COLORS = ['sunset', 'ocean', 'mint', 'amber', 'violet', 'rose', 'slate'];
    public const AUDIENCES = ['all', 'active', 'expired', 'none'];
    public const ACTIONS = ['none', 'plan', 'invite', 'giftcard', 'url'];
    public const PERIODS = ['month_price', 'quarter_price', 'half_year_price', 'year_price', 'two_year_price', 'three_year_price', 'onetime_price'];

    protected $table = 'v2_activity';
    protected $dateFormat = 'U';
    protected $guarded = ['id', 'views', 'clicks'];
    protected $casts = [
        'start_at' => 'integer',
        'end_at' => 'integer',
        'show' => 'boolean',
        'home' => 'boolean',
        'popup' => 'boolean',
        'plan_ids' => 'array',
        'coupon_id' => 'integer',
        'sort' => 'integer',
        'views' => 'integer',
        'clicks' => 'integer',
        'created_at' => 'timestamp',
        'updated_at' => 'timestamp',
    ];

    public function coupon(): BelongsTo
    {
        return $this->belongsTo(Coupon::class, 'coupon_id');
    }

    /** upcoming / ongoing / ended */
    public function statusAt(int $now): string
    {
        if ($this->start_at > $now) {
            return 'upcoming';
        }
        if ($this->end_at && $this->end_at <= $now) {
            return 'ended';
        }
        return 'ongoing';
    }
}
