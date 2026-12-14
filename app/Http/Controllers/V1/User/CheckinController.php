<?php

namespace App\Http\Controllers\V1\User;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\CheckinService;
use Illuminate\Http\Request;

class CheckinController extends Controller
{
    public function __construct(private CheckinService $service)
    {
    }

    public function status(Request $request)
    {
        /** @var User $user */
        $user = $request->user();
        return $this->success($this->service->status($user));
    }

    public function checkin(Request $request)
    {
        /** @var User $user */
        $user = $request->user();
        return $this->success($this->service->checkin($user));
    }
}
