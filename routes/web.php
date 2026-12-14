<?php

use App\Http\Controllers\Auth\LoginPageController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\EmployeePhotoController;
use App\Http\Controllers\ExportDownloadController;
use App\Http\Controllers\ExportStatusController;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Facades\Route;

// The login page is the home page (as in DDMS). Fortify handles POST /login and /logout.
Route::middleware('guest')->group(function (): void {
    Route::get('/', LoginPageController::class)->name('login');
    Route::get('login', fn (): RedirectResponse => to_route('login'));
});

Route::middleware(['auth'])->group(function (): void {
    Route::get('dashboard', DashboardController::class)->name('dashboard');
    Route::get('user/photo', EmployeePhotoController::class)->name('user.photo');
    Route::get('exports/{export}/status', ExportStatusController::class)->name('exports.status');
    Route::get('exports/{export}/download', ExportDownloadController::class)->name('exports.download');
});

require __DIR__.'/settings.php';
require __DIR__.'/procurements.php';
require __DIR__.'/bac-approved-pr.php';
require __DIR__.'/schedule-for-procurement.php';
require __DIR__.'/pmu.php';
require __DIR__.'/supply.php';
require __DIR__.'/reports.php';
require __DIR__.'/mode-of-procurement.php';
require __DIR__.'/administrator.php';

// An unknown URL goes through the web middleware too, so a signed-in visitor
// sees the 404 page inside the PMIS layout.
// Any method, so a POST to an unknown URL is a 404 and not a 405.
Route::any('{fallbackPlaceholder}', fn () => abort(404))->where('fallbackPlaceholder', '.*')->fallback();
