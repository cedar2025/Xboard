<?php

namespace App\Http\Controllers\V2\Admin;

use App\Http\Controllers\Controller;
use App\Models\MailLog;
use Illuminate\Http\Request;

/**
 * 邮件发送记录（v2_mail_log）：按邮箱/模板搜索、只看失败，以及近 24 小时 / 7 天的发送与失败数。
 */
class MailLogController extends Controller
{
    public function fetch(Request $request)
    {
        $data = $request->validate([
            'email' => 'nullable|string|max:64',
            'template_name' => 'nullable|string|max:255',
            'failed' => 'nullable|boolean',
            'current' => 'nullable|integer|min:1',
            'pageSize' => 'nullable|integer|min:1|max:100',
        ]);
        $query = MailLog::query()
            ->when($data['email'] ?? null, fn ($q, $v) => $q->where('email', 'like', '%' . $v . '%'))
            ->when($data['template_name'] ?? null, fn ($q, $v) => $q->where('template_name', $v))
            ->when(!empty($data['failed']), fn ($q) => $q->whereNotNull('error'));
        $total = (clone $query)->count();
        $rows = $query->orderByDesc('id')
            ->forPage((int) ($data['current'] ?? 1), (int) ($data['pageSize'] ?? 20))
            ->get()
            ->map(fn (MailLog $l) => [
                'id' => $l->id,
                'email' => $l->getAttribute('email'),
                'subject' => $l->getAttribute('subject'),
                'template_name' => $l->getAttribute('template_name'),
                'error' => $l->getAttribute('error'),
                'created_at' => (int) $l->getRawOriginal('created_at'),
            ]);
        return response()->json(['data' => $rows, 'total' => $total]);
    }

    public function stats()
    {
        $now = time();
        $count = fn (int $since, bool $failed) => MailLog::where('created_at', '>=', $since)
            ->when($failed, fn ($q) => $q->whereNotNull('error'))
            ->count();
        $templates = MailLog::where('created_at', '>=', $now - 7 * 86400)
            ->groupBy('template_name')
            ->selectRaw('template_name, COUNT(*) as total, SUM(CASE WHEN error IS NULL THEN 0 ELSE 1 END) as failed')
            ->orderByDesc('total')
            ->toBase()
            ->get()
            ->map(fn ($r) => ['template_name' => (string) $r->template_name, 'total' => (int) $r->total, 'failed' => (int) $r->failed]);
        $lastError = MailLog::whereNotNull('error')->orderByDesc('id')->first();
        return $this->success([
            'sent_24h' => $count($now - 86400, false),
            'failed_24h' => $count($now - 86400, true),
            'sent_7d' => $count($now - 7 * 86400, false),
            'failed_7d' => $count($now - 7 * 86400, true),
            'templates' => $templates,
            'last_error' => $lastError ? [
                'error' => $lastError->getAttribute('error'),
                'created_at' => (int) $lastError->getRawOriginal('created_at'),
            ] : null,
        ]);
    }
}
