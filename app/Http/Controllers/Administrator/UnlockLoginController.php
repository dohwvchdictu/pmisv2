<?php

namespace App\Http\Controllers\Administrator;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Support\Alert;
use App\Support\BlockedLogins;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\RedirectResponse;

class UnlockLoginController extends Controller
{
    public function __invoke(string $id, #[CurrentUser] User $user): RedirectResponse
    {
        abort_unless($user->isSuperAdmin(), 403);

        BlockedLogins::unlock($id);
        Alert::success(__('Sign-in unlocked'));

        return back();
    }
}
