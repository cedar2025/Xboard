<?php

namespace App\Http\Controllers\V2\Admin;

use App\Http\Controllers\Controller;
use App\Services\ServerTrendService;
use Illuminate\Support\Facades\Cache;

/**
 * 节点趋势：在线人数（5 分钟采样）、掉线时长、每日流量和流量上限用量。缓存 1 分钟。
 */
class ServerTrendController extends Controller
{
    public function overview(ServerTrendService $service)
    {
        return $this->success(Cache::remember('ADMIN_SERVER_TREND:' . intdiv(time(), 60), 60, fn () => $service->overview()));
    }
}
