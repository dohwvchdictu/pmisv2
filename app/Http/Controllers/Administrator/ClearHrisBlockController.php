<?php

namespace App\Http\Controllers\Administrator;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\Hris\HrisClient;
use App\Support\Alert;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Facades\Cache;

/** Ends the pause after HRIS answered "too many requests", which stops everyone's sign-in. */
class ClearHrisBlockController extends Controller
{
    public function __invoke(#[CurrentUser] User $user): RedirectResponse
    {
        abort_unless($user->isSuperAdmin(), 403);

        Cache::forget(HrisClient::COOLDOWN_KEY);
        Alert::success(__('HRIS sign-in allowed again'));

        return back();
    }
}
