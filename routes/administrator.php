<?php

use App\Http\Controllers\Administrator\ActivityLogController;
use App\Http\Controllers\Administrator\AuditController;
use App\Http\Controllers\Administrator\CheckConnectionController;
use App\Http\Controllers\Administrator\ClearHrisBlockController;
use App\Http\Controllers\Administrator\OverviewController;
use App\Http\Controllers\Administrator\ResourceController;
use App\Http\Controllers\Administrator\RoleController;
use App\Http\Controllers\Administrator\SystemController;
use App\Http\Controllers\Administrator\UnlockLoginController;
use App\Http\Controllers\Administrator\UserController;
use App\Http\Middleware\ShareAdminNavigation;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Facades\Route;

// Same URL prefix as the PMIS Filament panel (/administrator).
Route::middleware(['auth', ShareAdminNavigation::class])->prefix('administrator')->name('administrator.')->group(function (): void {
    Route::get('/', OverviewController::class)->middleware('can:view_any_administrator')->name('home');

    // Access Control > Users (v1 UserResource), before the generic {resource} routes.
    // v1's /users/create and /users/{id}/edit URLs fall through to the redirects below.
    Route::middleware('can:view_any_user')->group(function (): void {
        Route::get('users', [UserController::class, 'index'])->name('users.index');
        Route::post('users', [UserController::class, 'store'])->name('users.store');
        Route::put('users/{user}', [UserController::class, 'update'])->name('users.update');
    });

    // Access Control > Roles (v1 Filament Shield RoleResource), at v1's URL. Access is
    // checked in the controller (v1 canViewAny + Shield's RolePolicy).
    Route::get('shield/roles', [RoleController::class, 'index'])->name('roles.index');
    Route::post('shield/roles', [RoleController::class, 'store'])->name('roles.store');
    Route::put('shield/roles/{role}', [RoleController::class, 'update'])->name('roles.update');
    Route::get('shield/roles/create', fn (): RedirectResponse => to_route('administrator.roles.index', ['create' => 1]))
        ->name('roles.create');
    Route::get('shield/roles/{role}/edit', fn (string $role): RedirectResponse => to_route('administrator.roles.index', ['edit' => $role]))
        ->name('roles.edit');

    // Monitoring > Audit Trail (v1 AuditResource), read-only. v1's view page URL
    // (/audits/{id}) opens the details modal.
    Route::get('audits', [AuditController::class, 'index'])->name('audits.index');
    Route::get('audits/{audit}', fn (string $audit): RedirectResponse => to_route('administrator.audits.index', ['view' => $audit]))
        ->whereNumber('audit')
        ->name('audits.show');

    // Monitoring > Activity Log (view_activity_log, checked in the controller).
    Route::get('activity-log', [ActivityLogController::class, 'index'])->name('activity-log.index');

    // Monitoring > System Health (super admins, checked in the controllers).
    Route::get('system', [SystemController::class, 'index'])->name('system.index');
    Route::delete('system/blocked-logins/{id}', UnlockLoginController::class)->name('system.unlock');
    Route::delete('system/hris-block', ClearHrisBlockController::class)->name('system.hris-block');
    Route::post('system/connections/{system}/check', CheckConnectionController::class)
        ->whereIn('system', ['hris', 'dmas'])
        ->name('system.check');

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
