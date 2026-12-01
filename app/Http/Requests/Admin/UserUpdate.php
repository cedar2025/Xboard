<?php

namespace App\Http\Requests\Admin;

use App\Services\Plugin\HookManager;
use App\Http\Requests\Concerns\NormalizesEmail;
use Illuminate\Foundation\Http\FormRequest;

class UserUpdate extends FormRequest
{
    use NormalizesEmail;
    /**
     * Get the validation rules that apply to the request.
     *
     * @return array
     */
    public function rules()
    {
        $rules = [
            'id' => 'required|integer',
            'email' => 'email:strict|max:64',
            'password' => 'nullable|min:8',
            'transfer_enable' => 'numeric',
            'expired_at' => 'nullable|integer',
            'banned' => 'bool',
            'plan_id' => 'nullable|integer',
            'commission_rate' => 'nullable|integer|min:0|max:100',
            'discount' => 'nullable|integer|min:0|max:100',
            'is_admin' => 'boolean',
            'is_staff' => 'boolean',
            'u' => 'integer',
            'd' => 'integer',
            'balance' => 'numeric',
            'commission_type' => 'integer',
            'commission_balance' => 'numeric',
            'remarks' => 'nullable',
            'speed_limit' => 'nullable|integer',
            'device_limit' => 'nullable|integer'
        ];

        return HookManager::filter('admin.user.update.rules', $rules, $this);
    }

    public function messages()
    {
        $messages = [
<<<<<<< HEAD
            'email.required' => __('邮箱不能为空'),
            'email.email' => __('邮箱格式不正确'),
            'transfer_enable.numeric' => __('流量格式不正确'),
            'expired_at.integer' => __('到期时间格式不正确'),
            'banned.in' => __('是否封禁格式不正确'),
            'is_admin.required' => __('是否管理员不能为空'),
            'is_admin.in' => __('是否管理员格式不正确'),
            'is_staff.required' => __('是否员工不能为空'),
            'is_staff.in' => __('是否员工格式不正确'),
            'plan_id.integer' => __('订阅计划格式不正确'),
            'commission_rate.integer' => __('推荐返利比例格式不正确'),
            'commission_rate.nullable' => __('推荐返利比例格式不正确'),
            'commission_rate.min' => __('推荐返利比例最小为0'),
            'commission_rate.max' => __('推荐返利比例最大为100'),
            'discount.integer' => __('专属折扣比例格式不正确'),
            'discount.nullable' => __('专属折扣比例格式不正确'),
            'discount.min' => __('专属折扣比例最小为0'),
            'discount.max' => __('专属折扣比例最大为100'),
            'u.integer' => __('上行流量格式不正确'),
            'd.integer' => __('下行流量格式不正确'),
            'balance.integer' => __('余额格式不正确'),
            'commission_balance.integer' => __('佣金格式不正确'),
            'password.min' => __('密码长度最小8位'),
            'speed_limit.integer' => __('限速格式不正确'),
            'device_limit.integer' => __('设备数量格式不正确')
=======
            'email.required' => '邮箱不能为空',
            'email.email' => '邮箱格式不正确',
            'transfer_enable.numeric' => '流量格式不正确',
            'expired_at.integer' => '到期时间格式不正确',
            'banned.in' => '是否封禁格式不正确',
            'is_admin.required' => '是否管理员不能为空',
            'is_admin.in' => '是否管理员格式不正确',
            'is_staff.required' => '是否员工不能为空',
            'is_staff.in' => '是否员工格式不正确',
            'plan_id.integer' => '订阅计划格式不正确',
            'commission_rate.integer' => '推荐返利比例格式不正确',
            'commission_rate.nullable' => '推荐返利比例格式不正确',
            'commission_rate.min' => '推荐返利比例最小为0',
            'commission_rate.max' => '推荐返利比例最大为100',
            'discount.integer' => '专属折扣比例格式不正确',
            'discount.nullable' => '专属折扣比例格式不正确',
            'discount.min' => '专属折扣比例最小为0',
            'discount.max' => '专属折扣比例最大为100',
            'u.integer' => '上行流量格式不正确',
            'd.integer' => '下行流量格式不正确',
            'balance.integer' => '余额格式不正确',
            'commission_balance.integer' => '佣金格式不正确',
            'password.min' => '密码长度最小8位',
            'speed_limit.integer' => '限速格式不正确',
            'device_limit.integer' => '设备数量格式不正确'
>>>>>>> d826a3b32f73bde24acce2a3ab033c6538ce121d
        ];

        return HookManager::filter('admin.user.update.messages', $messages, $this);
    }
}
