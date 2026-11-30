<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class KnowledgeSort extends FormRequest
{
    /**
     * Get the validation rules that apply to the request.
     *
     * @return array
     */
    public function rules()
    {
        return [
            'knowledge_ids' => 'required|array'
        ];
    }

    public function messages()
    {
        return [
<<<<<<< HEAD
            'knowledge_ids.required' => __('知识ID不能为空'),
            'knowledge_ids.array' => __('知识ID格式有误')
=======
            'knowledge_ids.required' => '知识ID不能为空',
            'knowledge_ids.array' => '知识ID格式有误'
>>>>>>> d826a3b32f73bde24acce2a3ab033c6538ce121d
        ];
    }
}
