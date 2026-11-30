<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class UserSendMail extends FormRequest
{
    /**
     * Get the validation rules that apply to the request.
     *
     * @return array
     */
    public function rules()
    {
        return [
            'subject' => 'required',
            'content' => 'required',
        ];
    }

    public function messages()
    {
        return [
<<<<<<< HEAD
            'subject.required' => __('主题不能为空'),
            'content.required' => __('发送内容不能为空')
=======
            'subject.required' => '主题不能为空',
            'content.required' => '发送内容不能为空'
>>>>>>> d826a3b32f73bde24acce2a3ab033c6538ce121d
        ];
    }
}
