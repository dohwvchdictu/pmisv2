<?php

namespace App\Http\Controllers\Administrator;

use App\Admin\Registry;
use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\RedirectResponse;
use Inertia\Inertia;
use Inertia\Response;

/**
 * /administrator: opens the first table the user may manage (v1 opened the
 * Filament panel's first page); the sidebar lists the rest. The page itself is
 * shown only to someone with no tables.
 */
class OverviewController extends Controller
{
    public function __invoke(#[CurrentUser] User $user): Response|RedirectResponse
    {
        $groups = Registry::navigation($user);

        if ($groups !== []) {
            return redirect($groups[0]['items'][0]['href']);
        }

        return Inertia::render('administrator/overview', [
            'groups' => $groups,
        ]);
    }
}
