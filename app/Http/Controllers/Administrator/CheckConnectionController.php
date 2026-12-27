<?php

namespace App\Http\Controllers\Administrator;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Support\Alert;
use App\Support\Connections;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\RedirectResponse;

/** System Health > Connections > "Check now". No password is used or sent. */
class CheckConnectionController extends Controller
{
    public function __invoke(string $system, #[CurrentUser] User $user): RedirectResponse
    {
        abort_unless($user->isSuperAdmin(), 403);

        $result = Connections::check($system);

        $result['ok']
            ? Alert::success($result['message'])
            : Alert::error('Check not completed', $result['message']);

        return back();
    }
}
