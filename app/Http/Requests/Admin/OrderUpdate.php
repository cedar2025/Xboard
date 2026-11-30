<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class OrderUpdate extends FormRequest
{
    /**
     * Get the validation rules that apply to the request.
     *
     * @return array
     */
    public function rules()
    {
        return [
            'status' => 'in:0,1,2,3',
            'commission_status' => 'in:0,1,3'
        ];
    }

    public function messages()
    {
        return [
<<<<<<< HEAD
            'status.in' => __('销售状态格式不正确'),
            'commission_status.in' => __('佣金状态格式不正确')
=======
            'status.in' => '销售状态格式不正确',
            'commission_status.in' => '佣金状态格式不正确'
>>>>>>> d826a3b32f73bde24acce2a3ab033c6538ce121d
        ];
    }
}
