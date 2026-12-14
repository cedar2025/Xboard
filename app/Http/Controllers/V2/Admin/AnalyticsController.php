<?php

namespace App\Http\Controllers\V2\Admin;

use App\Http\Controllers\Controller;
use App\Services\AnalyticsService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;

/**
 * 经营分析：收入构成、续费与流失、到期日历、续费留存、到期未续名单。
 * 聚合结果缓存 5 分钟，多人同时打开或来回切换时间段不会反复扫订单表。
 */
class AnalyticsController extends Controller
{
    private const CACHE_TTL = 300;

    public function __construct(private readonly AnalyticsService $service)
    {
    }

    public function overview(Request $request)
    {
        $data = $request->validate([
            'start_date' => 'required|date_format:Y-m-d',
            'end_date' => 'required|date_format:Y-m-d|after_or_equal:start_date',
        ]);
        $start = strtotime($data['start_date']);
        $end = strtotime('+1 day', strtotime($data['end_date']));
        if ($end - $start > 367 * 86400) {
            return $this->fail([422, '时间范围最长一年']);
        }
        $key = 'ADMIN_ANALYTICS_OVERVIEW:' . $start . ':' . $end;
        return $this->success(Cache::remember($key, self::CACHE_TTL, fn () => $this->service->overview($start, $end)));
    }

    public function funnel(Request $request)
    {
        [$start, $end] = $this->range($request);
        if ($end - $start > 367 * 86400) {
            return $this->fail([422, '时间范围最长一年']);
        }
        return $this->success(Cache::remember('ADMIN_ANALYTICS_FUNNEL:' . $start . ':' . $end, self::CACHE_TTL, fn () => $this->service->funnel($start, $end)));
    }

    public function monthly(Request $request)
    {
        $data = $request->validate(['year' => 'required|integer|min:2015|max:2100']);
        $year = (int) $data['year'];
        // 往年的数据不会再变，缓存久一点
        $ttl = $year < (int) date('Y') ? 86400 : self::CACHE_TTL;
        return $this->success(Cache::remember('ADMIN_ANALYTICS_MONTHLY:' . $year, $ttl, fn () => $this->service->monthly($year)));
    }

    /** @return array{0:int,1:int} */
    private function range(Request $request): array
    {
        $data = $request->validate([
            'start_date' => 'required|date_format:Y-m-d',
            'end_date' => 'required|date_format:Y-m-d|after_or_equal:start_date',
        ]);
        return [strtotime($data['start_date']), strtotime('+1 day', strtotime($data['end_date']))];
    }

    public function retention(Request $request)
    {
        return $this->success(Cache::remember('ADMIN_ANALYTICS_RETENTION:' . date('Y-m-d-H'), self::CACHE_TTL, fn () => [
            'calendar' => $this->service->expiryCalendar(30),
            'cohorts' => $this->service->cohorts(6),
        ]));
    }

    public function churn(Request $request)
    {
        $data = $request->validate([
            'days' => 'nullable|integer|min:1|max:365',
            'current' => 'nullable|integer|min:1',
            'pageSize' => 'nullable|integer|min:1|max:100',
            'ids_only' => 'nullable|boolean',
        ]);
        $days = (int) ($data['days'] ?? 30);
        if (!empty($data['ids_only'])) {
            return $this->success($this->service->churnIds($days));
        }
        $result = $this->service->churnList($days, (int) ($data['current'] ?? 1), (int) ($data['pageSize'] ?? 10));
        return response()->json($result);
    }
}
