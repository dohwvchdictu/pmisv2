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
 * Lists every table the user may manage, with record counts.
 */
class OverviewController extends Controller
{
    public function __invoke(#[CurrentUser] User $user): Response
    {
        $counts = Registry::counts();

        $groups = array_map(fn (array $group): array => [
            'label' => $group['label'],
            'items' => array_map(fn (array $item): array => [
                ...$item,
                'count' => $counts[$item['href']] ?? null,
            ], $group['items']),
        ], Registry::navigation($user));

        return Inertia::render('administrator/overview', ['groups' => $groups]);
    }
}
