<?php

use App\Http\Controllers\Administrator\OverviewController;
use App\Http\Controllers\Administrator\ResourceController;
use App\Http\Controllers\Administrator\UserController;
use App\Http\Controllers\Administrator\UserExportController;
use App\Http\Middleware\ShareAdminNavigation;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Facades\Route;

// Same URL prefix as the PMIS Filament panel (/administrator).
Route::middleware(['auth', ShareAdminNavigation::class])->prefix('administrator')->name('administrator.')->group(function (): void {
    Route::get('/', OverviewController::class)->name('home');

    Route::middleware('can:view_any_user')->group(function (): void {
        Route::get('users', [UserController::class, 'index'])->name('users.index');
        Route::post('users/export', UserExportController::class)
            ->middleware('throttle:6,1')
            ->name('users.export');
    });

    // System Management lookup tables (App\Admin\Registry), v1 Filament slugs.
    // Permission checks are per resource, inside the controller.
    Route::get('{resource}', [ResourceController::class, 'index'])->name('resources.index');
    Route::post('{resource}', [ResourceController::class, 'store'])->name('resources.store');
    Route::put('{resource}/{record}', [ResourceController::class, 'update'])->name('resources.update');

    // v1 Filament URLs (/{slug}/create, /{slug}/{id}/edit) open the same dialogs.
    Route::get('{resource}/create', fn (string $resource): RedirectResponse => to_route('administrator.resources.index', [$resource, 'create' => 1]))
        ->name('resources.create');
    Route::get('{resource}/{record}/edit', fn (string $resource, string $record): RedirectResponse => to_route('administrator.resources.index', [$resource, 'edit' => $record]))
        ->name('resources.edit');
});
