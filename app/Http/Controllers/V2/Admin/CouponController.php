<?php

namespace App\Http\Controllers\V2\Admin;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\CouponGenerate;
use App\Http\Requests\Admin\CouponSave;
use App\Models\Coupon;
use App\Utils\Helper;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class CouponController extends Controller
{
    private function applyFiltersAndSorts(Request $request, $builder)
    {
        if ($request->has('filter')) {
            collect($request->input('filter'))->each(function ($filter) use ($builder) {
                $key = $filter['id'];
                $value = $filter['value'];
                $builder->where(function ($query) use ($key, $value) {
                    if (is_array($value)) {
                        $query->whereIn($key, $value);
                    } else {
                        $query->where($key, 'like', "%{$value}%");
                    }
                });
            });
        }

        if ($request->has('sort')) {
            collect($request->input('sort'))->each(function ($sort) use ($builder) {
                $key = $sort['id'];
                $value = $sort['desc'] ? 'DESC' : 'ASC';
                $builder->orderBy($key, $value);
            });
        }
    }
    public function fetch(Request $request)
    {
        $current = $request->input('current', 1);
        $pageSize = $request->input('pageSize', 10);
        $builder = Coupon::query();
        $this->applyFiltersAndSorts($request, $builder);
        $coupons = $builder
            ->orderBy('created_at', 'desc')
            ->paginate($pageSize, ["*"], 'page', $current);
        // 标注码主：用户自生成的邀请优惠码显示所属用户邮箱与已使用次数，
        // 管理员创建的码 user_id 为空。
        $ownerIds = collect($coupons->items())->pluck('user_id')->filter()->unique();
        $ownerEmails = $ownerIds->isEmpty()
            ? collect()
            : \App\Models\User::whereIn('id', $ownerIds)->pluck('email', 'id');
        $usedCounts = \App\Models\Order::whereIn('coupon_id', collect($coupons->items())->pluck('id'))
            ->where('status', \App\Models\Order::STATUS_COMPLETED)
            ->selectRaw('coupon_id, COUNT(*) as c')
            ->groupBy('coupon_id')
            ->pluck('c', 'coupon_id');
        // 优惠券效果：已付款订单（含被优惠到 0 元的）带来的实收、让出去的折扣、用券人数、其中新购单数
        $effects = self::effectQuery()
            ->whereIn('coupon_id', collect($coupons->items())->pluck('id'))
            ->groupBy('coupon_id')
            ->selectRaw('coupon_id, COUNT(*) as orders, SUM(total_amount) as paid, SUM(discount_amount) as discount, COUNT(DISTINCT user_id) as users, SUM(CASE WHEN type = 1 THEN 1 ELSE 0 END) as new_orders')
            ->toBase()
            ->get()
            ->keyBy('coupon_id');
        foreach ($coupons->items() as $coupon) {
            $coupon->setAttribute('owner_email', $coupon->user_id ? ($ownerEmails[$coupon->user_id] ?? null) : null);
            $coupon->setAttribute('used_count', (int) ($usedCounts[$coupon->id] ?? 0));
            $e = $effects[$coupon->id] ?? null;
            $coupon->setAttribute('effect', [
                'orders' => $e ? (int) $e->orders : 0,
                'paid' => $e ? (int) $e->paid : 0,
                'discount' => $e ? (int) $e->discount : 0,
                'users' => $e ? (int) $e->users : 0,
                'new_orders' => $e ? (int) $e->new_orders : 0,
            ]);
        }
        return $this->paginate($coupons);
    }

    public function update(Request $request)
    {
        $params = $request->validate([
            'id' => 'required|numeric',
            'show' => 'nullable|boolean'
        ], [
            'id.required' => '优惠券ID不能为空',
            'id.numeric' => '优惠券ID必须为数字'
        ]);
        try {
            DB::beginTransaction();
            $coupon = Coupon::find($request->input('id'));
            if (!$coupon) {
                throw new ApiException(400201, '优惠券不存在');
            }
            $coupon->update($params);
            DB::commit();
        } catch (\Exception $e) {
            \Log::error($e);
            return $this->fail([500, '保存失败']);
        }
    }

    public function show(Request $request)
    {
        $request->validate([
            'id' => 'required|numeric'
        ], [
            'id.required' => '优惠券ID不能为空',
            'id.numeric' => '优惠券ID必须为数字'
        ]);
        $coupon = Coupon::find($request->input('id'));
        if (!$coupon) {
            return $this->fail([400202, '优惠券不存在']);
        }
        $coupon->show = !$coupon->show;
        if (!$coupon->save()) {
            return $this->fail([500, '保存失败']);
        }
        return $this->success(true);
    }

    public function generate(CouponGenerate $request)
    {
        if ($request->input('generate_count')) {
            $this->multiGenerate($request);
            return;
        }

        $params = $request->validated();
        if (!$request->input('id')) {
            if (!isset($params['code'])) {
                $params['code'] = Helper::randomChar(8);
            }
            if (!Coupon::create($params)) {
                return $this->fail([500, '创建失败']);
            }
        } else {
            try {
                Coupon::find($request->input('id'))->update($params);
            } catch (\Exception $e) {
                \Log::error($e);
                return $this->fail([500, '保存失败']);
            }
        }

        return $this->success(true);
    }

    private function multiGenerate(CouponGenerate $request)
    {
        $coupons = [];
        $coupon = $request->validated();
        $coupon['created_at'] = $coupon['updated_at'] = time();
        $coupon['show'] = 1;
        unset($coupon['generate_count']);
        for ($i = 0; $i < $request->input('generate_count'); $i++) {
            $coupon['code'] = Helper::randomChar(8);
            array_push($coupons, $coupon);
        }
        try {
            DB::beginTransaction();
            if (
                !Coupon::insert(array_map(function ($item) use ($coupon) {
                    // format data
                    if (isset($item['limit_plan_ids']) && is_array($item['limit_plan_ids'])) {
                        $item['limit_plan_ids'] = json_encode($coupon['limit_plan_ids']);
                    }
                    if (isset($item['limit_period']) && is_array($item['limit_period'])) {
                        $item['limit_period'] = json_encode($coupon['limit_period']);
                    }
                    return $item;
                }, $coupons))
            ) {
                throw new \Exception();
            }
            DB::commit();
        } catch (\Exception $e) {
            DB::rollBack();
            return $this->fail([500, '生成失败']);
        }

        $data = "名称,类型,金额或比例,开始时间,结束时间,可用次数,可用于订阅,券码,生成时间\r\n";
        foreach ($coupons as $coupon) {
            $type = ['', '金额', '比例'][$coupon['type']];
            $value = ['', ($coupon['value'] / 100), $coupon['value']][$coupon['type']];
            $startTime = date('Y-m-d H:i:s', $coupon['started_at']);
            $endTime = date('Y-m-d H:i:s', $coupon['ended_at']);
            $limitUse = $coupon['limit_use'] ?? '不限制';
            $createTime = date('Y-m-d H:i:s', $coupon['created_at']);
            $limitPlanIds = isset($coupon['limit_plan_ids']) ? implode("/", $coupon['limit_plan_ids']) : '不限制';
            $data .= "{$coupon['name']},{$type},{$value},{$startTime},{$endTime},{$limitUse},{$limitPlanIds},{$coupon['code']},{$createTime}\r\n";
        }
        echo $data;
    }

    public function drop(Request $request)
    {
        $request->validate([
            'id' => 'required|numeric'
        ], [
            'id.required' => '优惠券ID不能为空',
            'id.numeric' => '优惠券ID必须为数字'
        ]);
        $coupon = Coupon::find($request->input('id'));
        if (!$coupon) {
            return $this->fail([400202, '优惠券不存在']);
        }
        if (!$coupon->delete()) {
            return $this->fail([500, '删除失败']);
        }

        return $this->success(true);
    }

    /**
     * 优惠券效果汇总：时间段内用券订单的实收、折扣成本，以及按实收排序的前 8 张券。
     */
    public function stats(Request $request)
    {
        $data = $request->validate([
            'start_date' => 'required|date_format:Y-m-d',
            'end_date' => 'required|date_format:Y-m-d|after_or_equal:start_date',
        ]);
        $start = strtotime($data['start_date']);
        $end = strtotime('+1 day', strtotime($data['end_date']));
        $base = self::effectQuery()->whereNotNull('coupon_id')->where('created_at', '>=', $start)->where('created_at', '<', $end);
        $sum = (clone $base)->selectRaw('COUNT(*) as orders, COALESCE(SUM(total_amount), 0) as paid, COALESCE(SUM(discount_amount), 0) as discount, COUNT(DISTINCT user_id) as users, SUM(CASE WHEN type = 1 THEN 1 ELSE 0 END) as new_orders')->toBase()->first();
        $allPaid = (int) \App\Services\AnalyticsService::paidOrders()->where('created_at', '>=', $start)->where('created_at', '<', $end)->sum('total_amount');
        $top = (clone $base)->groupBy('coupon_id')
            ->selectRaw('coupon_id, COUNT(*) as orders, SUM(total_amount) as paid, SUM(discount_amount) as discount')
            ->orderByDesc('paid')->limit(8)->toBase()->get();
        $coupons = Coupon::whereIn('id', $top->pluck('coupon_id')->all())->get(['id', 'name', 'code'])->keyBy('id');
        $paid = (int) ($sum->paid ?? 0);
        $discount = (int) ($sum->discount ?? 0);
        return $this->success([
            'orders' => (int) ($sum->orders ?? 0),
            'paid' => $paid,
            'discount' => $discount,
            'users' => (int) ($sum->users ?? 0),
            'new_orders' => (int) ($sum->new_orders ?? 0),
            'income_share' => $allPaid ? round($paid / $allPaid * 100, 1) : null,
            'discount_rate' => $paid + $discount ? round($discount / ($paid + $discount) * 100, 1) : null,
            'top' => $top->map(fn ($r) => [
                'coupon_id' => (int) $r->coupon_id,
                'name' => $coupons->get($r->coupon_id)->name ?? '已删除',
                'code' => $coupons->get($r->coupon_id)?->code,
                'orders' => (int) $r->orders,
                'paid' => (int) $r->paid,
                'discount' => (int) $r->discount,
            ])->values(),
        ]);
    }

    /** @return \Illuminate\Database\Eloquent\Builder<\App\Models\Order> */
    private static function effectQuery()
    {
        return \App\Models\Order::query()->whereIn('status', [
            \App\Models\Order::STATUS_PROCESSING,
            \App\Models\Order::STATUS_COMPLETED,
            \App\Models\Order::STATUS_DISCOUNTED,
        ]);
    }
}
