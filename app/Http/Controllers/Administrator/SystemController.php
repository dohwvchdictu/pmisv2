<?php

namespace App\Http\Controllers\Administrator;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\Hris\HrisClient;
use App\Support\BlockedLogins;
use App\Support\Connections;
use App\Support\SystemStatus;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Support\Facades\Cache;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Administrator > System Health (super admins only): blocked sign-ins and whether the
 * background parts are running.
 */
class SystemController extends Controller
{
    public function index(#[CurrentUser] User $user): Response
    {
        abort_unless($user->isSuperAdmin(), 403);

        return Inertia::render('administrator/system', [
            'blocked' => BlockedLogins::all(),
            'hrisBlocked' => Cache::has(HrisClient::COOLDOWN_KEY),
            'services' => SystemStatus::services(),
            'connections' => Connections::all(),
            'failed' => SystemStatus::failedJobs(),
        ]);
    }
}
