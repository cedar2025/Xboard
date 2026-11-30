<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class KnowledgeCategorySort extends FormRequest
{
    /**
     * Get the validation rules that apply to the request.
     *
     * @return array
     */
    public function rules()
    {
        return [
            'knowledge_category_ids' => 'required|array'
        ];
    }

    public function messages()
    {
        return [
<<<<<<< HEAD
            'knowledge_category_ids.required' => __('分类不能为空'),
            'knowledge_category_ids.array' => __('分类格式有误')
=======
            'knowledge_category_ids.required' => '分类不能为空',
            'knowledge_category_ids.array' => '分类格式有误'
>>>>>>> d826a3b32f73bde24acce2a3ab033c6538ce121d
        ];
    }
}
