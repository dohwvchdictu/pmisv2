<?php

use App\Support\Breadcrumbs;
use Illuminate\Support\Facades\Route;

/*
| PMIS v1's generate_breadcrumbs(): built from the route name, v1's labels,
| trailing "index" skipped, parents link to "<parent>.index" when it exists.
*/

beforeEach(function (): void {
    Route::get('/procurements', fn (): string => '')->name('procurements.index');
    Route::get('/procurements/create', fn (): string => '')->name('procurements.create');
    Route::getRoutes()->refreshNameLookups();
});

it('returns nothing without a route name', function (): void {
    expect(Breadcrumbs::forRoute(null))->toBe([]);
});

it('skips a trailing index (the parent still links to its index, as in v1)', function (): void {
    expect(Breadcrumbs::forRoute('procurements.index'))->toBe([
        ['label' => 'Procurements', 'url' => route('procurements.index')],
    ]);
});

it('links the parent to its index page and uses v1 labels', function (): void {
    expect(Breadcrumbs::forRoute('procurements.create'))->toBe([
        ['label' => 'Procurements', 'url' => route('procurements.index')],
        ['label' => 'Create', 'url' => '#'],
    ]);
});

it('uses v1 custom labels and title-cases unknown segments', function (): void {
    expect(Breadcrumbs::forRoute('reports.bac.prs-received-b'))->toBe([
        ['label' => 'Reports', 'url' => '#'],
        ['label' => 'BAC', 'url' => '#'],
        ['label' => 'PRs Received (B)', 'url' => '#'],
    ])->and(Breadcrumbs::forRoute('schedule_for-pr.edit'))->toBe([
        ['label' => 'Schedule For Pr', 'url' => '#'],
        ['label' => 'Edit', 'url' => '#'],
    ]);
});
