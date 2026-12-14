<?php

namespace App\Http\Controllers\V2\Admin;

use App\Http\Controllers\Controller;
use App\Services\RiskService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;

/**
 * 异常用户：疑似共享账号、流量突增、邀请异常、同 IP 批量注册。结果缓存 2 分钟。
 */
class RiskController extends Controller
{
    private const CACHE_TTL = 120;

    public function __construct(private readonly RiskService $service)
    {
    }

    public function shared(Request $request)
    {
        $days = (int) ($request->validate(['days' => 'nullable|integer|min:1|max:7'])['days'] ?? 7);
        return $this->success(Cache::remember("ADMIN_RISK_SHARED:{$days}", self::CACHE_TTL, fn () => $this->service->sharedAccounts($days)));
    }

    public function traffic(Request $request)
    {
        $data = $request->validate([
            'date' => 'nullable|date_format:Y-m-d',
            'min_gb' => 'nullable|numeric|min:1|max:100000',
            'ratio' => 'nullable|numeric|min:1|max:1000',
        ]);
        $date = $data['date'] ?? date('Y-m-d');
        $min = (float) ($data['min_gb'] ?? 20);
        $ratio = (float) ($data['ratio'] ?? 3);
        return $this->success(Cache::remember("ADMIN_RISK_TRAFFIC:{$date}:{$min}:{$ratio}", self::CACHE_TTL, fn () => $this->service->trafficSpikes($date, $min, $ratio)));
    }

    public function invite(Request $request)
    {
        $days = (int) ($request->validate(['days' => 'nullable|integer|min:1|max:365'])['days'] ?? 90);
        return $this->success(Cache::remember("ADMIN_RISK_INVITE:{$days}", self::CACHE_TTL, fn () => $this->service->inviteAbuse($days)));
    }

    public function registerIp(Request $request)
    {
        $days = (int) ($request->validate(['days' => 'nullable|integer|min:1|max:365'])['days'] ?? 30);
        return $this->success(Cache::remember("ADMIN_RISK_REGIP:{$days}", self::CACHE_TTL, fn () => $this->service->registerIpClusters($days)));
    }
}
