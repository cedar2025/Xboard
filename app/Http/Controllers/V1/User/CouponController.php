<?php

namespace App\Http\Controllers\V1\User;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Resources\CouponResource;
use App\Services\CouponService;
use Illuminate\Http\Request;

class CouponController extends Controller
{
    public function check(Request $request)
    {
        if (empty($request->input('code'))) {
            return $this->fail([422, __('Coupon cannot be empty')]);
        }
        $couponService = new CouponService($request->input('code'));
        $couponService->setPlanId($request->input('plan_id'));
        $couponService->setUserId($request->user()->id);
        $couponService->setPeriod($request->input('period'));
        try {
            $couponService->check();
        } catch (ApiException $e) {
            // 券本身有效、只是不适用于当前套餐/周期：把能用的套餐和周期一起返回，前台引导用户换过去
            $alternatives = $couponService->usableAlternatives();
            if ($alternatives === null) {
                throw $e;
            }
            $coupon = $couponService->getCoupon();
            return $this->fail([400, $e->getMessage()], [
                'reason' => 'not_applicable',
                'coupon' => [
                    'name' => $coupon->name,
                    'type' => (int) $coupon->type,
                    'value' => (int) $coupon->value,
                ],
                'alternatives' => $alternatives,
            ]);
        }
        return $this->success(CouponResource::make($couponService->getCoupon()));
    }
}
