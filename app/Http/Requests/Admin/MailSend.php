<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class MailSend extends FormRequest
{
    /**
     * Get the validation rules that apply to the request.
     *
     * @return array
     */
    public function rules()
    {
        return [
            'type' => 'required|in:1,2,3,4',
            'subject' => 'required',
            'content' => 'required',
            'receiver' => 'array'
        ];
    }

    public function messages()
    {
        return [
<<<<<<< HEAD
            'type.required' => __('发送类型不能为空'),
            'type.in' => __('发送类型格式有误'),
            'subject.required' => __('主题不能为空'),
            'content.required' => __('内容不能为空'),
            'receiver.array' => __('收件人格式有误')
=======
            'type.required' => '发送类型不能为空',
            'type.in' => '发送类型格式有误',
            'subject.required' => '主题不能为空',
            'content.required' => '内容不能为空',
            'receiver.array' => '收件人格式有误'
>>>>>>> d826a3b32f73bde24acce2a3ab033c6538ce121d
        ];
    }
}
