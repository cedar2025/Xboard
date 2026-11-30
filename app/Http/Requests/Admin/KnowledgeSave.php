<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class KnowledgeSave extends FormRequest
{
    /**
     * Get the validation rules that apply to the request.
     *
     * @return array
     */
    public function rules()
    {
        return [
            'category' => 'required',
            'language' => 'required',
            'title' => 'required',
            'body' => 'required',
            'show' => 'nullable|boolean'
        ];
    }

    public function messages()
    {
        return [
<<<<<<< HEAD
            'title.required' => __('标题不能为空'),
            'category.required' => __('分类不能为空'),
            'body.required' => __('内容不能为空'),
            'language.required' => __('语言不能为空'),
            'show.boolean' => __('显示状态必须为布尔值')
=======
            'title.required' => '标题不能为空',
            'category.required' => '分类不能为空',
            'body.required' => '内容不能为空',
            'language.required' => '语言不能为空',
            'show.boolean' => '显示状态必须为布尔值'
>>>>>>> d826a3b32f73bde24acce2a3ab033c6538ce121d
        ];
    }
}
