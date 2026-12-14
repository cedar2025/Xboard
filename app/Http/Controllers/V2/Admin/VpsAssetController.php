<?php

namespace App\Http\Controllers\V2\Admin;

use App\Http\Controllers\Controller;
use App\Models\ServerMachine;
use App\Models\VpsAsset;
use App\Services\VpsAssetService;
use Illuminate\Http\Request;

/**
 * VPS 资产台账。数据一般由运维助手用 php artisan vps:import 导入，管理员在这里查看和编辑。
 * 只存资产信息，不存任何密码、私钥、API 密钥或 token。
 */
class VpsAssetController extends Controller
{
    public function __construct(private VpsAssetService $service)
    {
    }

    public function fetch()
    {
        $assets = VpsAsset::with('machine:id,name')->orderByRaw('CASE WHEN expires_at IS NULL THEN 1 ELSE 0 END')
            ->orderBy('expires_at')->orderBy('id')->get();
        return $this->success([
            'items' => $assets->map(fn (VpsAsset $a) => $a->only(VpsAssetService::FIELDS) + [
                'id' => $a->id,
                'machine_name' => $a->machine?->name,
                'monthly_cost' => $a->monthlyCost(),
                'created_at' => (int) $a->getRawOriginal('created_at'),
                'updated_at' => (int) $a->getRawOriginal('updated_at'),
            ])->values(),
            'summary' => $this->service->summary($assets),
            'machines' => ServerMachine::orderBy('id')->get(['id', 'name']),
        ]);
    }

    public function save(Request $request)
    {
        $asset = null;
        if ($request->filled('id')) {
            $asset = VpsAsset::find($request->input('id'));
            if (!$asset) {
                return $this->fail([400, '这台机器不存在或已被删除']);
            }
        }
        $asset = $this->service->save($request->except('id'), $asset);
        return $this->success(['id' => $asset->id]);
    }

    public function drop(Request $request)
    {
        $data = $request->validate(['id' => 'required|integer']);
        $deleted = VpsAsset::where('id', $data['id'])->delete();
        if (!$deleted) {
            return $this->fail([400, '这台机器不存在或已被删除']);
        }
        VpsAssetService::forgetAlertCache();
        return $this->success(true);
    }

    public function rates(Request $request)
    {
        $data = $request->validate([
            'USD' => 'required|numeric|gt:0|max:1000',
            'JPY' => 'required|numeric|gt:0|max:1000',
        ], [
            'USD.gt' => '汇率要大于 0',
            'JPY.gt' => '汇率要大于 0',
        ]);
        $this->service->saveRates((float) $data['USD'], (float) $data['JPY']);
        return $this->success($this->service->rates());
    }
}
