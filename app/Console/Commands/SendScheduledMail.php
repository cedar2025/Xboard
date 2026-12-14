<?php

namespace App\Console\Commands;

use App\Http\Controllers\V2\Admin\UserController;
use App\Models\MailSchedule;
use Illuminate\Console\Command;
use Illuminate\Http\Request;

/**
 * 把到点的定时群发邮件排进发送队列。每分钟由调度执行。
 * 先用条件更新把状态从「待发送」抢成「发送中」，多台机器或重叠执行时同一条不会发两次。
 */
class SendScheduledMail extends Command
{
    protected $signature = 'mail:send-scheduled';

    protected $description = '发送到点的定时群发邮件';

    public function handle(): int
    {
        $due = MailSchedule::where('status', MailSchedule::STATUS_PENDING)
            ->where('send_at', '<=', time())
            ->orderBy('send_at')
            ->get();
        foreach ($due as $item) {
            $claimed = MailSchedule::where('id', $item->id)
                ->where('status', MailSchedule::STATUS_PENDING)
                ->update(['status' => MailSchedule::STATUS_SENDING, 'updated_at' => time()]);
            if (!$claimed) {
                continue;
            }
            try {
                $request = Request::create('/', 'POST', array_merge((array) $item->payload, [
                    'subject' => $item->subject,
                    'content' => $item->content,
                ]));
                $count = app(UserController::class)->queueMassMail($request);
                $item->forceFill(['status' => MailSchedule::STATUS_SENT, 'sent_count' => $count])->save();
                $this->info("#{$item->id} 已排队 {$count} 封");
            } catch (\Throwable $e) {
                report($e);
                $item->forceFill(['status' => MailSchedule::STATUS_FAILED, 'error' => mb_substr($e->getMessage(), 0, 1000)])->save();
                $this->error("#{$item->id} 发送失败：" . $e->getMessage());
            }
        }
        return self::SUCCESS;
    }
}
