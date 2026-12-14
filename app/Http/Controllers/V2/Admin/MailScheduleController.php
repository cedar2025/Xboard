<?php

namespace App\Http\Controllers\V2\Admin;

use App\Http\Controllers\Controller;
use App\Models\MailSchedule;
use Illuminate\Http\Request;

/**
 * 定时群发邮件列表和取消。新建在 user/sendMail 里带 send_at。
 */
class MailScheduleController extends Controller
{
    public function fetch()
    {
        $rows = MailSchedule::with('admin:id,email')
            ->orderByRaw('CASE WHEN status = 0 THEN 0 ELSE 1 END')
            ->orderByDesc('send_at')
            ->limit(100)
            ->get()
            ->map(fn (MailSchedule $m) => [
                'id' => $m->id,
                'subject' => $m->subject,
                'content' => $m->content,
                'scope' => $m->payload['scope'] ?? 'all',
                'scope_text' => $m->scope_text,
                'send_at' => $m->send_at,
                'status' => $m->status,
                'sent_count' => $m->sent_count,
                'error' => $m->error,
                'admin_email' => data_get($m, 'admin.email'),
                'created_at' => (int) $m->getRawOriginal('created_at'),
            ]);
        return $this->success($rows);
    }

    public function cancel(Request $request)
    {
        $data = $request->validate(['id' => 'required|integer']);
        $updated = MailSchedule::where('id', $data['id'])
            ->where('status', MailSchedule::STATUS_PENDING)
            ->update(['status' => MailSchedule::STATUS_CANCELLED, 'updated_at' => time()]);
        if (!$updated) {
            return $this->fail([400, '这条定时邮件已经发出或已取消']);
        }
        return $this->success(true);
    }
}
