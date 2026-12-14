<?php

namespace App\Services;

use App\Models\AdminAuditLog;
use App\Models\CommissionLog;
use App\Models\GiftCardUsage;
use App\Models\MailLog;
use App\Models\Order;
use App\Models\Plan;
use App\Models\Ticket;
use App\Models\TrafficResetLog;
use App\Models\User;

/**
 * 用户时间线：把注册、订单、工单、流量重置、礼品卡、佣金、邮件和后台对这个用户的操作按时间合在一起。
 * 每类最多取最近 100 条，合并后按时间倒序返回前 200 条。
 */
class UserTimelineService
{
    private const PER_SOURCE = 100;
    private const LIMIT = 200;

    private const ORDER_TYPE = [
        Order::TYPE_NEW_PURCHASE => '新购',
        Order::TYPE_RENEWAL => '续费',
        Order::TYPE_UPGRADE => '升级',
        Order::TYPE_RESET_TRAFFIC => '流量重置包',
    ];

    private const ADMIN_ACTION = [
        'user.update' => '编辑了用户资料',
        'user.resetSecret' => '重置了订阅链接',
        'user.ban' => '封禁了账号',
        'user.batchUpdate' => '批量操作',
        'user.sendMail' => '发送了邮件',
        'user.resetTraffic' => '重置了流量',
        'user.destroy' => '删除了账号',
        'user.setInviteUser' => '修改了邀请人',
        'order.assign' => '给用户分配了订单',
        'order.paid' => '把订单标记为已支付',
        'order.cancel' => '取消了订单',
        'ticket.reply' => '回复了工单',
        'ticket.close' => '关闭了工单',
    ];

    /** @return list<array{type:string,at:int,title:string,detail:string,tone:string,ref:string|null}> */
    public function build(User $user): array
    {
        $events = [];
        $add = function (string $type, int $at, string $title, string $detail = '', string $tone = 'neutral', ?string $ref = null) use (&$events) {
            $events[] = compact('type', 'at', 'title', 'detail', 'tone', 'ref');
        };

        $add('register', (int) $user->getRawOriginal('created_at'), '注册账号',
            $user->invite_user_id ? '通过邀请注册（邀请人 #' . $user->invite_user_id . '）' : '', 'accent');

        $periods = Plan::getAvailablePeriods();
        Order::where('user_id', $user->id)->with('plan:id,name')->orderByDesc('id')->limit(self::PER_SOURCE)->get()
            ->each(function (Order $o) use ($add, $periods) {
                $period = $periods[PlanService::getPeriodKey((string) $o->period)]['name'] ?? $o->period;
                $title = (self::ORDER_TYPE[$o->type] ?? '订单') . ' · ' . (data_get($o, 'plan.name') ?? '已删除套餐') . ($o->type === Order::TYPE_RESET_TRAFFIC ? '' : ' · ' . $period);
                $amount = '¥' . number_format($o->total_amount / 100, 2);
                [$status, $tone] = match ((int) $o->status) {
                    Order::STATUS_PENDING => ['待支付', 'neutral'],
                    Order::STATUS_PROCESSING => ['开通中', 'info'],
                    Order::STATUS_CANCELLED => ['已取消', 'neutral'],
                    Order::STATUS_COMPLETED => ['已付款', 'success'],
                    Order::STATUS_DISCOUNTED => ['已折抵', 'neutral'],
                    default => ['', 'neutral'],
                };
                $detail = $amount . ' · ' . $status . ($o->coupon_id ? ' · 用了优惠券，优惠 ¥' . number_format(((int) $o->discount_amount) / 100, 2) : '');
                $add('order', (int) ($o->paid_at ?: $o->getRawOriginal('created_at')), $title, $detail, $tone, $o->trade_no);
            });

        Ticket::where('user_id', $user->id)->orderByDesc('id')->limit(self::PER_SOURCE)->get()
            ->each(fn (Ticket $t) => $add('ticket', (int) $t->getRawOriginal('created_at'), '提交工单：' . $t->subject,
                $t->status === Ticket::STATUS_CLOSED ? '已关闭' : ($t->reply_status === Ticket::REPLY_STATUS_WAITING ? '等待回复' : '已回复'),
                $t->status === Ticket::STATUS_CLOSED ? 'neutral' : 'warning', (string) $t->id));

        TrafficResetLog::where('user_id', $user->id)->orderByDesc('id')->limit(self::PER_SOURCE)->get()
            ->each(fn (TrafficResetLog $r) => $add('traffic_reset', $r->reset_time->getTimestamp(), '流量清零：' . $r->getResetTypeName(),
                '清零前已用 ' . self::bytes((int) $r->old_total), 'info'));

        GiftCardUsage::where('user_id', $user->id)->with('template:id,name')->orderByDesc('id')->limit(self::PER_SOURCE)->get()
            ->each(fn (GiftCardUsage $g) => $add('gift_card', (int) $g->getRawOriginal('created_at'), '兑换礼品卡' . (data_get($g, 'template.name') ? '：' . data_get($g, 'template.name') : ''), '', 'accent'));

        CommissionLog::where('invite_user_id', $user->id)->orderByDesc('id')->limit(self::PER_SOURCE)->get()
            ->each(fn (CommissionLog $c) => $add('commission', (int) $c->getRawOriginal('created_at'), '获得邀请佣金 ¥' . number_format(((int) $c->getAttribute('get_amount')) / 100, 2),
                '被邀请人 #' . $c->getAttribute('user_id') . ' 下单 ¥' . number_format(((int) $c->getAttribute('order_amount')) / 100, 2), 'success', (string) $c->getAttribute('trade_no')));

        MailLog::where('email', $user->email)->orderByDesc('id')->limit(self::PER_SOURCE)->get()
            ->each(fn (MailLog $m) => $add('mail', (int) $m->getRawOriginal('created_at'), '收到邮件：' . $m->getAttribute('subject'),
                $m->getAttribute('error') ? '发送失败：' . mb_strimwidth((string) $m->getAttribute('error'), 0, 120, '…') : '', $m->getAttribute('error') ? 'danger' : 'neutral'));

        foreach ($this->adminLogs($user) as [$at, $title, $detail]) {
            $add('admin', $at, $title, $detail, 'warning');
        }

        usort($events, fn ($a, $b) => $b['at'] <=> $a['at']);
        return array_slice($events, 0, self::LIMIT);
    }

    /**
     * 后台操作日志里涉及这个用户的记录：请求里 id / user_id 等于它，或批量操作选中了它，或分配订单填的是它的邮箱。
     * 「按筛选条件」或「全部用户」的批量操作不在这里（无法知道当时命中了谁）。
     *
     * @return list<array{0:int,1:string,2:string}>
     */
    private function adminLogs(User $user): array
    {
        $id = (string) $user->id;
        $rows = AdminAuditLog::with('admin:id,email')
            ->where(fn ($q) => $q->where('action', 'like', 'user.%')->orWhereIn('action', ['order.assign', 'order.paid', 'order.cancel']))
            ->where(fn ($q) => $q->where('request_data', 'like', '%' . $id . '%')->orWhere('request_data', 'like', '%' . $user->email . '%'))
            ->orderByDesc('id')
            ->limit(500)
            ->get();
        $out = [];
        foreach ($rows as $log) {
            $data = json_decode((string) $log->getAttribute('request_data'), true);
            if (!is_array($data)) {
                continue;
            }
            $action = (string) $log->getAttribute('action');
            $hit = (string) ($data['id'] ?? '') === $id && str_starts_with($action, 'user.')
                || (string) ($data['user_id'] ?? '') === $id
                || ($data['email'] ?? null) === $user->email
                || (($data['scope'] ?? null) === 'selected' && in_array($id, array_map('strval', (array) ($data['user_ids'] ?? [])), true));
            if (!$hit) {
                continue;
            }
            $detail = match ($action) {
                'user.batchUpdate' => self::batchText($data),
                'user.sendMail' => '主题：' . ($data['subject'] ?? ''),
                'user.update' => '改动：' . implode('、', array_diff(array_keys($data), ['id'])),
                default => '',
            };
            $admin = data_get($log, 'admin.email') ?? '管理员';
            $out[] = [(int) $log->getRawOriginal('created_at'), $admin . ' ' . (self::ADMIN_ACTION[$action] ?? $action), $detail];
            if (count($out) >= self::PER_SOURCE) {
                break;
            }
        }
        return $out;
    }

    /** @param array<string, mixed> $data */
    private static function batchText(array $data): string
    {
        return match ($data['action'] ?? null) {
            'extend' => '延长到期 ' . ($data['days'] ?? '') . ' 天',
            'add_traffic' => '增加流量 ' . ($data['traffic_gb'] ?? '') . ' GB',
            'set_plan' => '更换套餐为 #' . ($data['plan_id'] ?? ''),
            'unban' => '解除封禁',
            default => '',
        };
    }

    private static function bytes(int $b): string
    {
        return $b >= 1073741824 ? round($b / 1073741824, 2) . ' GB' : round($b / 1048576, 1) . ' MB';
    }
}
