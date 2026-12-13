<?php

namespace App\Http\Controllers\V1\User;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Resources\ComissionLogResource;
use App\Http\Resources\InviteCodeResource;
use App\Models\CommissionLog;
use App\Models\Coupon;
use App\Models\InviteCode;
use App\Models\Order;
use App\Models\User;
use App\Utils\Helper;
use Illuminate\Http\Request;

class InviteController extends Controller
{
    public function save(Request $request)
    {
        if (InviteCode::where('user_id', $request->user()->id)->where('status', 0)->count() >= admin_setting('invite_gen_limit', 5)) {
            return $this->fail([400,__('The maximum number of creations has been reached')]);
        }
        $inviteCode = new InviteCode();
        $inviteCode->user_id = $request->user()->id;
        $inviteCode->code = Helper::randomChar(8);
        return $this->success($inviteCode->save());
    }

    public function details(Request $request)
    {
        $current = $request->input('current') ? $request->input('current') : 1;
        $pageSize = $request->input('page_size') >= 10 ? $request->input('page_size') : 10;
        $builder = CommissionLog::where('invite_user_id', $request->user()->id)
            ->where('get_amount', '>', 0)
            ->orderBy('created_at', 'DESC');
        $total = $builder->count();
        $details = $builder->forPage($current, $pageSize)
            ->get();
        return response([
            'data' => ComissionLogResource::collection($details),
            'total' => $total
        ]);
    }

    public function fetch(Request $request)
    {
        $commission_rate = admin_setting('invite_commission', 10);
        $user = User::find($request->user()->id)
                ->load(['codes' => fn($query) => $query->where('status', 0)]);
        if ($user->commission_rate) {
            $commission_rate = $user->commission_rate;
        }
        $uncheck_commission_balance = (int)Order::where('status', 3)
            ->where('commission_status', 0)
            ->where('invite_user_id', $user->id)
            ->sum('commission_balance');
        if (admin_setting('commission_distribution_enable', 0)) {
            $uncheck_commission_balance = $uncheck_commission_balance * (admin_setting('commission_distribution_l1') / 100);
        }
        $stat = [
            //已注册用户数
            (int)User::where('invite_user_id', $user->id)->count(),
            //有效的佣金
            (int)CommissionLog::where('invite_user_id', $user->id)
                ->sum('get_amount'),
            //确认中的佣金
            $uncheck_commission_balance,
            //佣金比例
            (int)$commission_rate,
            //可用佣金
            (int)$user->commission_balance
        ];
        $data = [
            'codes' => InviteCodeResource::collection($user->codes),
            'stat' => $stat,
            'coupon' => self::couponPayload($user->id),
        ];
        return $this->success($data);
    }

    /**
     * 用户专属 9 折邀请优惠码：每人一个，朋友首单使用即绑定邀请关系。
     * 适用全部月付套餐（含 50G），体验包与流量包不可用，每位朋友限用 1 次。
     */
    public function coupon(Request $request)
    {
        $userId = $request->user()->id;
        $coupon = Coupon::where('user_id', $userId)->first();
        if (!$coupon) {
            do {
                $code = strtoupper(Helper::randomChar(8));
            } while (Coupon::where('code', $code)->exists());
            $coupon = Coupon::create([
                'user_id' => $userId,
                'code' => $code,
                'name' => '好友9折邀请码',
                'type' => 2,
                'value' => 10,
                'show' => 1,
                'limit_use' => null,
                'limit_use_with_user' => 1,
                'limit_plan_ids' => [15, 10, 16, 11, 12, 17],
                'limit_period' => [],
                'started_at' => time(),
                'ended_at' => strtotime('2030-12-31'),
            ]);
        }
        return $this->success(self::couponPayload($userId));
    }

    private static function couponPayload(int $userId): ?array
    {
        $coupon = Coupon::where('user_id', $userId)->first();
        if (!$coupon) {
            return null;
        }
        return [
            'code' => $coupon->code,
            'used_count' => (int) Order::where('coupon_id', $coupon->id)
                ->where('status', Order::STATUS_COMPLETED)
                ->count(),
        ];
    }
}
