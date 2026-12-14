<?php

namespace App\Services;

use App\Models\MailLog;
use App\Models\Order;
use App\Models\Server;
use App\Models\Ticket;
use App\Models\VpsAsset;
use App\Utils\CacheKey;
use Illuminate\Support\Facades\Cache;
use Laravel\Horizon\Contracts\JobRepository;
use Laravel\Horizon\Contracts\MasterSupervisorRepository;

/**
 * 告警中心：把散在各处、需要管理员处理的异常汇总成一张列表。
 * level：danger 影响用户使用或收入，需要马上处理；warning 需要关注；info 待办提醒。
 */
class AlertService
{
    public const OFFLINE_THRESHOLD = 600; // 和 check:server 的默认阈值一致：心跳中断 10 分钟算掉线
    public const TRAFFIC_RATIO = 0.9;
    public const TICKET_WAIT = 86400;

    /** @return list<array{key:string,level:string,title:string,detail:string,count:int,link:string|null,items:list<string>}> */
    public function all(): array
    {
        $alerts = array_filter([
            $this->schedule(),
            $this->horizon(),
            $this->offlineServers(),
            $this->serverTraffic(),
            $this->failedJobs(),
            $this->mailFailures(),
            $this->waitingTickets(),
            $this->pendingCommissions(),
            ...$this->vpsExpiry(),
            $this->vpsTraffic(),
        ]);
        $rank = ['danger' => 0, 'warning' => 1, 'info' => 2];
        usort($alerts, fn ($a, $b) => $rank[$a['level']] <=> $rank[$b['level']]);
        return $alerts;
    }

    /** @param list<string> $items */
    private function alert(string $key, string $level, string $title, string $detail, int $count, ?string $link, array $items = []): array
    {
        return compact('key', 'level', 'title', 'detail', 'count', 'link', 'items');
    }

    private function schedule(): ?array
    {
        $last = (int) Cache::get(CacheKey::get('SCHEDULE_LAST_CHECK_AT', null));
        if ($last && time() - $last < 120) {
            return null;
        }
        return $this->alert('schedule', 'danger', '定时任务没有运行',
            $last ? '最后一次运行在 ' . date('Y-m-d H:i', $last) . '。到期提醒、佣金发放、流量重置、节点掉线告警都会停。' : '从未记录到定时任务运行。请检查服务器上的 schedule:run 是否已加入 crontab。',
            1, '/system');
    }

    private function horizon(): ?array
    {
        try {
            $masters = app(MasterSupervisorRepository::class)->all();
        } catch (\Throwable) {
            return null;
        }
        if ($masters && !collect($masters)->contains(fn ($m) => $m->status === 'paused')) {
            return null;
        }
        return $this->alert('horizon', 'danger', $masters ? '队列已暂停' : '队列没有运行',
            '邮件、Telegram 通知和订单后续处理都走队列，停了会积压。请检查 Horizon 进程。', 1, '/system');
    }

    private function failedJobs(): ?array
    {
        try {
            $failed = (int) app(JobRepository::class)->countRecentlyFailed();
        } catch (\Throwable) {
            return null;
        }
        if ($failed <= 0) {
            return null;
        }
        return $this->alert('failed_jobs', 'warning', "最近有 {$failed} 个队列任务失败", '可在系统状态里查看失败原因。', $failed, '/system');
    }

    private function offlineServers(): ?array
    {
        $now = time();
        $items = Server::query()->whereNull('parent_id')->orderBy('sort')->get()
            ->filter(fn (Server $s) => $s->enabled !== false && $s->last_check_at && $now - (int) $s->last_check_at > self::OFFLINE_THRESHOLD)
            ->map(fn (Server $s) => $s->name . '（' . self::ago($now - (int) $s->last_check_at) . '前掉线）')
            ->values()->all();
        if (!$items) {
            return null;
        }
        return $this->alert('server_offline', 'danger', count($items) . ' 个节点掉线', '启用中的主节点超过 10 分钟没有心跳。', count($items), '/server-trend', $items);
    }

    private function serverTraffic(): ?array
    {
        $items = Server::query()->where('transfer_enable', '>', 0)->orderBy('sort')->get()
            ->filter(fn (Server $s) => $s->enabled !== false && ((int) $s->u + (int) $s->d) >= $s->transfer_enable * self::TRAFFIC_RATIO)
            ->map(fn (Server $s) => sprintf('%s 已用 %d%%', $s->name, (int) round(((int) $s->u + (int) $s->d) / $s->transfer_enable * 100)))
            ->values()->all();
        if (!$items) {
            return null;
        }
        return $this->alert('server_traffic', 'warning', count($items) . ' 个节点流量将用完', '已用流量达到节点流量上限的 90%，用完后节点会被停用。', count($items), '/server-trend', $items);
    }

    private function mailFailures(): ?array
    {
        $failed = MailLog::where('created_at', '>=', time() - 86400)->whereNotNull('error')->count();
        if (!$failed) {
            return null;
        }
        $total = MailLog::where('created_at', '>=', time() - 86400)->count();
        return $this->alert('mail_failed', $failed * 2 >= $total ? 'danger' : 'warning', "近 24 小时 {$failed} 封邮件发送失败",
            "共发送 {$total} 封。验证码邮件失败会直接导致用户无法注册。", $failed, '/mail-log');
    }

    private function waitingTickets(): ?array
    {
        $count = Ticket::where('status', Ticket::STATUS_OPENING)
            ->where('reply_status', Ticket::REPLY_STATUS_WAITING)
            ->where('updated_at', '<', time() - self::TICKET_WAIT)
            ->count();
        if (!$count) {
            return null;
        }
        return $this->alert('ticket_waiting', 'warning', "{$count} 个工单超过 24 小时未回复", '', $count, '/tickets');
    }

    private function pendingCommissions(): ?array
    {
        if ((int) admin_setting('commission_auto_check_enable', 1)) {
            return null;
        }
        $count = Order::where('commission_status', 0)
            ->where('status', Order::STATUS_COMPLETED)
            ->whereNotNull('invite_user_id')
            ->where('commission_balance', '>', 0)
            ->count();
        if (!$count) {
            return null;
        }
        return $this->alert('commission_pending', 'info', "{$count} 笔佣金待确认", '已关闭佣金自动确认，需要手动确认后才会发放。', $count, '/commission');
    }

    /**
     * VPS 到期：已过期但状态仍是 active、或 3 天内到期且未自动续费 → danger；7 天内到期且未自动续费 → warning。
     * 已退订（terminated）的不提醒。
     *
     * @return list<array>
     */
    private function vpsExpiry(): array
    {
        $now = time();
        $danger = [];
        $warning = [];
        VpsAsset::query()->whereNotNull('expires_at')->where('expires_at', '<=', $now + 7 * 86400)
            ->where('status', '!=', VpsAsset::STATUS_TERMINATED)->orderBy('expires_at')->get()
            ->each(function (VpsAsset $a) use ($now, &$danger, &$warning) {
                $label = $a->name . '（' . $a->provider . '）';
                if ($a->expires_at <= $now) {
                    if ($a->status === VpsAsset::STATUS_ACTIVE) {
                        $danger[] = $label . ' 已过期 ' . max(1, intdiv($now - $a->expires_at, 86400)) . ' 天，状态仍是使用中';
                    }
                    return;
                }
                if ($a->auto_renew) {
                    return;
                }
                $days = VpsAssetService::daysLeft($a->expires_at, $now);
                $text = $label . ' ' . date('m-d', $a->expires_at) . ' 到期，还剩 ' . $days . ' 天';
                if ($days <= 3) {
                    $danger[] = $text;
                } else {
                    $warning[] = $text;
                }
            });
        $alerts = [];
        if ($danger) {
            $alerts[] = $this->alert('vps_expiry_danger', 'danger', count($danger) . ' 台 VPS 即将到期或已过期',
                '3 天内到期且没开自动续费，或已过期但状态仍是使用中。请尽快续费，或把状态改成已退订。', count($danger), '/vps', $danger);
        }
        if ($warning) {
            $alerts[] = $this->alert('vps_expiry', 'warning', count($warning) . ' 台 VPS 7 天内到期',
                '这些机器没开自动续费，到期后会被商家停机。', count($warning), '/vps', $warning);
        }
        return $alerts;
    }

    private function vpsTraffic(): ?array
    {
        $items = VpsAsset::query()->where('traffic_quota_gb', '>', 0)->whereNotNull('traffic_used_gb')
            ->where('status', '!=', VpsAsset::STATUS_TERMINATED)->orderBy('name')->get()
            ->filter(fn (VpsAsset $a) => (float) $a->traffic_used_gb >= $a->traffic_quota_gb * self::TRAFFIC_RATIO)
            ->map(fn (VpsAsset $a) => sprintf('%s 已用 %s / %d GB（%d%%）', $a->name, rtrim(rtrim(number_format((float) $a->traffic_used_gb, 2, '.', ''), '0'), '.'), $a->traffic_quota_gb, (int) round((float) $a->traffic_used_gb / $a->traffic_quota_gb * 100)))
            ->values()->all();
        if (!$items) {
            return null;
        }
        return $this->alert('vps_traffic', 'warning', count($items) . ' 台 VPS 月流量将用完', '已用流量达到商家月流量额度的 90%，超出后可能限速或额外计费。', count($items), '/vps', $items);
    }

    private static function ago(int $seconds): string
    {
        if ($seconds < 3600) {
            return intdiv($seconds, 60) . ' 分钟';
        }
        if ($seconds < 86400) {
            return intdiv($seconds, 3600) . ' 小时';
        }
        return intdiv($seconds, 86400) . ' 天';
    }
}
