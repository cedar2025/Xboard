<?php

namespace App\Http\Controllers\V1\User;

use App\Http\Controllers\Controller;
use App\Models\LotteryRecord;
use App\Models\User;
use App\Services\LotteryService;
use Illuminate\Http\Request;

class LotteryController extends Controller
{
    public function __construct(private LotteryService $service)
    {
    }

    public function status(Request $request)
    {
        /** @var User $user */
        $user = $request->user();
        return $this->success($this->service->status($user));
    }

    public function draw(Request $request)
    {
        /** @var User $user */
        $user = $request->user();
        return $this->success($this->service->draw($user));
    }

    /** 我的全部中奖记录（不含谢谢参与） */
    public function records(Request $request)
    {
        /** @var User $user */
        $user = $request->user();
        $rows = LotteryRecord::where('user_id', $user->id)->whereNotNull('prize_id')->orderByDesc('id')->limit(100)->get()
            ->map(fn (LotteryRecord $r) => LotteryService::recordPublic($r))->values();
        return $this->success($rows);
    }
}
