<?php

namespace App\Http\Controllers\Administrator;

use App\Admin\Registry;
use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Container\Attributes\CurrentUser;
use Inertia\Inertia;
use Inertia\Response;

/**
 * /administrator: the admin home (v1 opened the Filament panel's first page).
 * Lists every table the user may manage, grouped as in the admin navigation.
 */
class OverviewController extends Controller
{
    public function __invoke(#[CurrentUser] User $user): Response
    {
        return Inertia::render('administrator/overview', [
            'groups' => Registry::navigation($user),
        ]);
    }
}
