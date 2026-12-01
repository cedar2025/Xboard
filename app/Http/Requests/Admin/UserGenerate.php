<?php

namespace App\Http\Requests\Admin;

use App\Models\User;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Validator;

class UserGenerate extends FormRequest
{
    /**
     * Get the validation rules that apply to the request.
     *
     * @return array
     */
    public function rules()
    {
        return [
            'generate_count' => 'nullable|integer|max:500',
            'expired_at' => 'nullable|integer',
            'plan_id' => 'nullable|integer',
            'email_prefix' => 'nullable|string',
            'email_suffix' => 'required|string',
            'password' => 'nullable'
        ];
    }

    protected function withValidator($validator): void
    {
        $validator->after(function ($validator) {
            if ($validator->errors()->isNotEmpty()) {
                return;
            }

            $prefix = $this->input('email_prefix');
            $count = (int) $this->input('generate_count', 0);
            $prefix = $prefix
                ? $prefix . ($count ? '_' . $count : '')
                : 'xxxxxx';

            $email = User::normalizeEmail($prefix . '@' . $this->input('email_suffix'));
            if (Validator::make(['email' => $email], ['email' => 'required|email:strict|max:64'])->fails()) {
<<<<<<< HEAD
                $validator->errors()->add('email_suffix', __('生成邮箱格式无效或规范化后长度超过64个字符'));
=======
                $validator->errors()->add('email_suffix', '生成邮箱格式无效或规范化后长度超过64个字符');
>>>>>>> d826a3b32f73bde24acce2a3ab033c6538ce121d
            }
        });
    }

    public function messages()
    {
        return [
<<<<<<< HEAD
            'generate_count.integer' => __('生成数量必须为数字'),
            'generate_count.max' => __('生成数量最大为500个')
=======
            'generate_count.integer' => '生成数量必须为数字',
            'generate_count.max' => '生成数量最大为500个'
>>>>>>> d826a3b32f73bde24acce2a3ab033c6538ce121d
        ];
    }
}
