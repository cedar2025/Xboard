<?php

namespace App\Http\Controllers\V2\Admin;

use App\Http\Controllers\Controller;
use App\Models\CommissionLog;
use App\Models\Order;
use App\Models\User;
use App\Services\AnalyticsService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * 佣金管理：佣金流水、统计与邀请人排行、待确认佣金的批量确认/作废。
 * 佣金状态：0 待确认、1 发放中、2 有效（已发放）、3 无效。和单个订单一样，只有已完成订单的待确认佣金能改成 1 或 3。
 */
class CommissionController extends Controller
{
    public function logs(Request $request)
    {
        $data = $request->validate([
            'email' => 'nullable|string|max:64',
            'start_date' => 'nullable|date_format:Y-m-d',
            'end_date' => 'nullable|date_format:Y-m-d',
            'current' => 'nullable|integer|min:1',
            'pageSize' => 'nullable|integer|min:1|max:100',
        ]);
        $logTable = (new CommissionLog())->getTable();
        $userTable = (new User())->getTable();
        $query = CommissionLog::query()
            ->leftJoin("{$userTable} as inviter", 'inviter.id', '=', "{$logTable}.invite_user_id")
            ->leftJoin("{$userTable} as invitee", 'invitee.id', '=', "{$logTable}.user_id")
            ->select(["{$logTable}.*", 'inviter.email as inviter_email', 'invitee.email as user_email']);
        if (!empty($data['email'])) {
            $email = '%' . User::normalizeEmail($data['email']) . '%';
            $query->where(fn ($q) => $q->where('inviter.email', 'like', $email)->orWhere('invitee.email', 'like', $email));
        }
        if (!empty($data['start_date'])) {
            $query->where("{$logTable}.created_at", '>=', strtotime($data['start_date']));
        }
        if (!empty($data['end_date'])) {
            $query->where("{$logTable}.created_at", '<', strtotime('+1 day', strtotime($data['end_date'])));
        }
        $total = (clone $query)->count();
        $rows = $query->orderByDesc("{$logTable}.id")
            ->forPage((int) ($data['current'] ?? 1), (int) ($data['pageSize'] ?? 20))
            ->get()
            ->map(fn ($l) => [
                'id' => $l->id,
                'invite_user_id' => (int) $l->invite_user_id,
                'inviter_email' => $l->getAttribute('inviter_email'),
                'user_id' => (int) $l->user_id,
                'user_email' => $l->getAttribute('user_email'),
                'trade_no' => $l->trade_no,
                'order_amount' => (int) $l->order_amount,
                'get_amount' => (int) $l->get_amount,
                'created_at' => (int) $l->getRawOriginal('created_at'),
            ]);
        return response()->json(['data' => $rows, 'total' => $total]);
    }

    public function stats(Request $request)
    {
        $data = $request->validate([
            'start_date' => 'required|date_format:Y-m-d',
            'end_date' => 'required|date_format:Y-m-d|after_or_equal:start_date',
        ]);
        $start = strtotime($data['start_date']);
        $end = strtotime('+1 day', strtotime($data['end_date']));
        $logs = CommissionLog::where('created_at', '>=', $start)->where('created_at', '<', $end);
        $paid = (int) (clone $logs)->sum('get_amount');
        $income = (int) AnalyticsService::paidOrders()->where('created_at', '>=', $start)->where('created_at', '<', $end)->sum('total_amount');

        $top = (clone $logs)->groupBy('invite_user_id')
            ->selectRaw('invite_user_id, SUM(get_amount) as amount, COUNT(*) as cnt, SUM(order_amount) as order_amount')
            ->orderByDesc('amount')
            ->limit(10)
            ->toBase()
            ->get();
        $emails = User::whereIn('id', $top->pluck('invite_user_id')->all())->pluck('email', 'id');

        $pendingBase = $this->pendingQuery();
        return $this->success([
            'paid' => $paid,
            'paid_count' => (int) (clone $logs)->count(),
            'inviters' => (int) (clone $logs)->distinct()->count('invite_user_id'),
            'income' => $income,
            'rate' => $income ? round($paid / $income * 100, 1) : null,
            'pending_count' => (int) (clone $pendingBase)->where('commission_status', 0)->count(),
            'pending_amount' => (int) (clone $pendingBase)->where('commission_status', 0)->sum('commission_balance'),
            'approved_count' => (int) (clone $pendingBase)->where('commission_status', 1)->count(),
            'approved_amount' => (int) (clone $pendingBase)->where('commission_status', 1)->sum('commission_balance'),
            'top' => $top->map(fn ($r) => [
                'invite_user_id' => (int) $r->invite_user_id,
                'email' => $emails[$r->invite_user_id] ?? null,
                'amount' => (int) $r->amount,
                'count' => (int) $r->cnt,
                'order_amount' => (int) $r->order_amount,
            ])->values(),
        ]);
    }

    /** 待处理佣金：有邀请人、佣金 > 0、订单已付款，状态为待确认或发放中 */
    public function pending(Request $request)
    {
        $data = $request->validate([
            'status' => 'nullable|in:0,1',
            'current' => 'nullable|integer|min:1',
            'pageSize' => 'nullable|integer|min:1|max:100',
        ]);
        $query = $this->pendingQuery()->with(['user:id,email', 'invite_user:id,email']);
        $query->where('commission_status', (int) ($data['status'] ?? 0));
        $total = (clone $query)->count();
        $rows = $query->orderByDesc('id')
            ->forPage((int) ($data['current'] ?? 1), (int) ($data['pageSize'] ?? 20))
            ->get()
            ->map(fn (Order $o) => [
                'id' => $o->id,
                'trade_no' => $o->trade_no,
                'status' => (int) $o->status,
                'total_amount' => (int) $o->total_amount,
                'commission_balance' => (int) $o->commission_balance,
                'commission_status' => (int) $o->commission_status,
                'user_email' => data_get($o, 'user.email'),
                'invite_user_id' => (int) $o->invite_user_id,
                'inviter_email' => data_get($o, 'invite_user.email'),
                'created_at' => (int) $o->getRawOriginal('created_at'),
            ]);
        return response()->json(['data' => $rows, 'total' => $total]);
    }

    public function batchUpdate(Request $request)
    {
        $data = $request->validate([
            'ids' => 'required|array|min:1|max:1000',
            'ids.*' => 'integer',
            'commission_status' => 'required|in:1,3',
        ], [
            'ids.required' => '请选择订单',
            'commission_status.in' => '只能改为「发放中」或「无效」',
        ]);
        $updated = DB::transaction(fn () => Order::whereIn('id', $data['ids'])
            ->where('commission_status', 0)
            ->where('status', Order::STATUS_COMPLETED)
            ->whereNotNull('invite_user_id')
            ->update(['commission_status' => (int) $data['commission_status']]));
        return $this->success(['updated' => $updated, 'skipped' => count(array_unique($data['ids'])) - $updated]);
    }

    /** @return \Illuminate\Database\Eloquent\Builder<Order> */
    private function pendingQuery()
    {
        return Order::query()
            ->whereNotNull('invite_user_id')
            ->where('commission_balance', '>', 0)
            ->whereNotIn('status', [Order::STATUS_PENDING, Order::STATUS_CANCELLED]);
    }
}
