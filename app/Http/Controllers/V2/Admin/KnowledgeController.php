<?php

namespace App\Http\Controllers\V2\Admin;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\KnowledgeSave;
use App\Http\Requests\Admin\KnowledgeSort;
use App\Models\Knowledge;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class KnowledgeController extends Controller
{
    public function fetch(Request $request)
    {
        if ($request->input('id')) {
            $knowledge = Knowledge::find($request->input('id'))->toArray();
            if (!$knowledge)
<<<<<<< HEAD
                return $this->fail([400202, __('知识不存在')]);
=======
                return $this->fail([400202, '知识不存在']);
>>>>>>> d826a3b32f73bde24acce2a3ab033c6538ce121d
            return $this->success($knowledge);
        }
        $data = Knowledge::select(['title', 'id', 'updated_at', 'category', 'show'])
            ->orderBy('sort', 'ASC')
            ->get();
        return $this->success($data);
    }

    public function getCategory(Request $request)
    {
        return $this->success(array_keys(Knowledge::get()->groupBy('category')->toArray()));
    }

    public function save(KnowledgeSave $request)
    {
        $params = $request->validated();

        if (!$request->input('id')) {
            if (!Knowledge::create($params)) {
<<<<<<< HEAD
                return $this->fail([500, __('创建失败')]);
=======
                return $this->fail([500, '创建失败']);
>>>>>>> d826a3b32f73bde24acce2a3ab033c6538ce121d
            }
        } else {
            try {
                Knowledge::find($request->input('id'))->update($params);
            } catch (\Exception $e) {
                \Log::error($e);
<<<<<<< HEAD
                return $this->fail([500, __('创建失败')]);
=======
                return $this->fail([500, '创建失败']);
>>>>>>> d826a3b32f73bde24acce2a3ab033c6538ce121d
            }
        }

        return $this->success(true);
    }

    public function show(Request $request)
    {
        $request->validate([
            'id' => 'required|numeric'
        ], [
<<<<<<< HEAD
            'id.required' => __('知识库ID不能为空')
        ]);
        $knowledge = Knowledge::find($request->input('id'));
        if (!$knowledge) {
            throw new ApiException(__('知识不存在'));
        }
        $knowledge->show = !$knowledge->show;
        if (!$knowledge->save()) {
            throw new ApiException(__('保存失败'));
=======
            'id.required' => '知识库ID不能为空'
        ]);
        $knowledge = Knowledge::find($request->input('id'));
        if (!$knowledge) {
            throw new ApiException('知识不存在');
        }
        $knowledge->show = !$knowledge->show;
        if (!$knowledge->save()) {
            throw new ApiException('保存失败');
>>>>>>> d826a3b32f73bde24acce2a3ab033c6538ce121d
        }

        return $this->success(true);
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
                $knowledge = Knowledge::find($v);
                $knowledge->timestamps = false;
                $knowledge->update(['sort' => $k + 1]);
            }
            DB::commit();
        } catch (\Exception $e) {
            DB::rollBack();
<<<<<<< HEAD
            throw new ApiException(__('保存失败'));
=======
            throw new ApiException('保存失败');
>>>>>>> d826a3b32f73bde24acce2a3ab033c6538ce121d
        }
        return $this->success(true);
    }

    public function drop(Request $request)
    {
        $request->validate([
            'id' => 'required|numeric'
        ], [
<<<<<<< HEAD
            'id.required' => __('知识库ID不能为空')
        ]);
        $knowledge = Knowledge::find($request->input('id'));
        if (!$knowledge) {
            return $this->fail([400202, __('知识不存在')]);
        }
        if (!$knowledge->delete()) {
            return $this->fail([500, __('删除失败')]);
=======
            'id.required' => '知识库ID不能为空'
        ]);
        $knowledge = Knowledge::find($request->input('id'));
        if (!$knowledge) {
            return $this->fail([400202, '知识不存在']);
        }
        if (!$knowledge->delete()) {
            return $this->fail([500, '删除失败']);
>>>>>>> d826a3b32f73bde24acce2a3ab033c6538ce121d
        }

        return $this->success(true);
    }
}
