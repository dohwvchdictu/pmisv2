<?php

namespace App\Http\Controllers;

use App\Support\DashboardStats;
use Inertia\Inertia;
use Inertia\Response;

class DashboardController extends Controller
{
    public function __invoke(): Response
    {
        return Inertia::render('dashboard', [
            // Deferred: the page renders at once, then fetches the figures.
            'stats' => Inertia::defer(fn (): array => DashboardStats::get()),
        ]);
    }
}
