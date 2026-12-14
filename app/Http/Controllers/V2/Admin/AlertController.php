<?php

namespace App\Http\Controllers\V2\Admin;

use App\Http\Controllers\Controller;
use App\Services\AlertService;
use Illuminate\Support\Facades\Cache;

/**
 * 告警中心。仪表盘横幅也读这个接口，缓存 1 分钟。
 */
class AlertController extends Controller
{
    public function fetch(AlertService $service)
    {
        return $this->success(Cache::remember('ADMIN_ALERTS:' . intdiv(time(), 60), 60, fn () => $service->all()));
    }
}
