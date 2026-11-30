<?php

namespace App\Http\Controllers\V2\Admin;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\Payment;
use App\Services\PaymentService;
use App\Utils\Helper;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class PaymentController extends Controller
{
    public function getPaymentMethods()
    {
        $methods = [];

        $pluginMethods = PaymentService::getAllPaymentMethodNames();
        $methods = array_merge($methods, $pluginMethods);

        return $this->success(array_unique($methods));
    }

    public function fetch()
    {
        $payments = Payment::orderBy('sort', 'ASC')->get()->makeVisible('config');
        foreach ($payments as $k => $v) {
            $notifyUrl = url("/api/v1/guest/payment/notify/{$v->payment}/{$v->uuid}");
            if ($v->notify_domain) {
                $parseUrl = parse_url($notifyUrl);
                $notifyUrl = $v->notify_domain . $parseUrl['path'];
            }
            $payments[$k]['notify_url'] = $notifyUrl;
        }
        return $this->success($payments);
    }

    public function getPaymentForm(Request $request)
    {
        try {
            $paymentService = new PaymentService($request->input('payment'), $request->input('id'));
            return $this->success(collect($paymentService->form()));
        } catch (\Exception $e) {
<<<<<<< HEAD
            return $this->fail([400, __('支付方式不存在或未启用')]);
=======
            return $this->fail([400, '支付方式不存在或未启用']);
>>>>>>> d826a3b32f73bde24acce2a3ab033c6538ce121d
        }
    }

    public function show(Request $request)
    {
        $payment = Payment::find($request->input('id'));
        if (!$payment)
<<<<<<< HEAD
            return $this->fail([400202, __('支付方式不存在')]);
        $payment->enable = !$payment->enable;
        if (!$payment->save())
            return $this->fail([500, __('保存失败')]);
=======
            return $this->fail([400202, '支付方式不存在']);
        $payment->enable = !$payment->enable;
        if (!$payment->save())
            return $this->fail([500, '保存失败']);
>>>>>>> d826a3b32f73bde24acce2a3ab033c6538ce121d
        return $this->success(true);
    }

    public function save(Request $request)
    {
        if (!admin_setting('app_url')) {
<<<<<<< HEAD
            return $this->fail([400, __('请在站点配置中配置站点地址')]);
=======
            return $this->fail([400, '请在站点配置中配置站点地址']);
>>>>>>> d826a3b32f73bde24acce2a3ab033c6538ce121d
        }
        $params = $request->validate([
            'name' => 'required',
            'icon' => 'nullable',
            'payment' => 'required',
            'config' => 'required',
            'notify_domain' => 'nullable|url',
            'handling_fee_fixed' => 'nullable|integer',
            'handling_fee_percent' => 'nullable|numeric|between:0,100'
        ], [
<<<<<<< HEAD
            'name.required' => __('显示名称不能为空'),
            'payment.required' => __('网关参数不能为空'),
            'config.required' => __('配置参数不能为空'),
            'notify_domain.url' => __('自定义通知域名格式有误'),
            'handling_fee_fixed.integer' => __('固定手续费格式有误'),
            'handling_fee_percent.between' => __('百分比手续费范围须在0-100之间')
=======
            'name.required' => '显示名称不能为空',
            'payment.required' => '网关参数不能为空',
            'config.required' => '配置参数不能为空',
            'notify_domain.url' => '自定义通知域名格式有误',
            'handling_fee_fixed.integer' => '固定手续费格式有误',
            'handling_fee_percent.between' => '百分比手续费范围须在0-100之间'
>>>>>>> d826a3b32f73bde24acce2a3ab033c6538ce121d
        ]);
        if ($request->input('id')) {
            $payment = Payment::find($request->input('id'));
            if (!$payment)
<<<<<<< HEAD
                return $this->fail([400202, __('支付方式不存在')]);
=======
                return $this->fail([400202, '支付方式不存在']);
>>>>>>> d826a3b32f73bde24acce2a3ab033c6538ce121d
            try {
                $payment->update($params);
            } catch (\Exception $e) {
                Log::error($e);
<<<<<<< HEAD
                return $this->fail([500, __('保存失败')]);
=======
                return $this->fail([500, '保存失败']);
>>>>>>> d826a3b32f73bde24acce2a3ab033c6538ce121d
            }
            return $this->success(true);
        }
        $params['uuid'] = Helper::randomChar(8);
        if (!Payment::create($params)) {
<<<<<<< HEAD
            return $this->fail([500, __('保存失败')]);
=======
            return $this->fail([500, '保存失败']);
>>>>>>> d826a3b32f73bde24acce2a3ab033c6538ce121d
        }
        return $this->success(true);
    }

    public function drop(Request $request)
    {
        $payment = Payment::find($request->input('id'));
        if (!$payment)
<<<<<<< HEAD
            return $this->fail([400202, __('支付方式不存在')]);
=======
            return $this->fail([400202, '支付方式不存在']);
>>>>>>> d826a3b32f73bde24acce2a3ab033c6538ce121d
        return $this->success($payment->delete());
    }


    public function sort(Request $request)
    {
        $request->validate([
            'ids' => 'required|array'
        ], [
<<<<<<< HEAD
            'ids.required' => __('参数有误'),
            'ids.array' => __('参数有误')
=======
            'ids.required' => '参数有误',
            'ids.array' => '参数有误'
>>>>>>> d826a3b32f73bde24acce2a3ab033c6538ce121d
        ]);
        try {
            DB::beginTransaction();
            foreach ($request->input('ids') as $k => $v) {
                if (!Payment::find($v)->update(['sort' => $k + 1])) {
                    throw new \Exception();
                }
            }
            DB::commit();
        } catch (\Exception $e) {
            DB::rollBack();
<<<<<<< HEAD
            return $this->fail([500, __('保存失败')]);
=======
            return $this->fail([500, '保存失败']);
>>>>>>> d826a3b32f73bde24acce2a3ab033c6538ce121d
        }

        return $this->success(true);
    }
}
