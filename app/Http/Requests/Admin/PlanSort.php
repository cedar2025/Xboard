<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class PlanSort extends FormRequest
{
    /**
     * Get the validation rules that apply to the request.
     *
     * @return array
     */
    public function rules()
    {
        return [
            'plan_ids' => 'required|array'
        ];
    }

    public function messages()
    {
        return [
<<<<<<< HEAD
            'plan_ids.required' => __('订阅计划ID不能为空'),
            'plan_ids.array' => __('订阅计划ID格式有误')
=======
            'plan_ids.required' => '订阅计划ID不能为空',
            'plan_ids.array' => '订阅计划ID格式有误'
>>>>>>> d826a3b32f73bde24acce2a3ab033c6538ce121d
        ];
    }
}
