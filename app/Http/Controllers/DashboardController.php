<?php

namespace App\Http\Controllers;

use App\Support\HomeDashboard;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/**
 * PMIS v1's dashboard (HomePage). v1 loaded it lazily behind a skeleton;
 * here the figures are a deferred prop. Clicking a division card asks for
 * its cluster/committee breakdown (?division_detail=ID, partial reload).
 */
class DashboardController extends Controller
{
    public function __invoke(Request $request): Response
    {
        $dashboard = HomeDashboard::fromRequest($request);
        $detail = $request->integer('division_detail') ?: null;

        return Inertia::render('dashboard', [
            'filters' => $dashboard->filters(),
            'availableYears' => HomeDashboard::availableYears(...),
            'divisions' => HomeDashboard::divisionOptions(...),
            'stats' => Inertia::defer(fn (): array => $dashboard->stats()),
            'divisionDetail' => fn (): ?array => $detail !== null
                ? ['id' => $detail, ...$dashboard->clusterBreakdown($detail)]
                : null,
        ]);
    }
}
