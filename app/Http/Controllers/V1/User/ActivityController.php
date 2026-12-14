<?php

namespace App\Http\Controllers\V1\User;

use App\Http\Controllers\Controller;
use App\Models\Activity;
use App\Models\User;
use App\Services\ActivityService;
use Illuminate\Http\Request;

class ActivityController extends Controller
{
    public function __construct(private ActivityService $service)
    {
    }

    public function fetch(Request $request)
    {
        /** @var User $user */
        $user = $request->user();
        return $this->success($this->service->forUser($user));
    }

    /** 浏览 / 点击按钮计数（每人每天每个活动各算一次） */
    public function track(Request $request)
    {
        $data = $request->validate([
            'id' => 'required|integer',
            'event' => 'required|in:view,click',
        ]);
        /** @var User $user */
        $user = $request->user();
        $activity = Activity::where('show', true)->find($data['id']);
        if ($activity && ActivityService::visibleTo($activity, $user, time())) {
            $this->service->track($activity, (int) $user->id, $data['event']);
        }
        return $this->success(true);
    }
}
