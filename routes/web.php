<?php

use App\Http\Controllers\DashboardController;
use App\Http\Controllers\EmployeePhotoController;
use App\Http\Controllers\ExportController;
use App\Http\Controllers\ExportDownloadController;
use Illuminate\Support\Facades\Route;

Route::inertia('/', 'welcome')->name('home');

Route::middleware(['auth'])->group(function (): void {
    Route::get('dashboard', DashboardController::class)->name('dashboard');
    Route::get('user/photo', EmployeePhotoController::class)->name('user.photo');
    Route::get('exports', [ExportController::class, 'index'])->name('exports.index');
    Route::get('exports/{export}/download', ExportDownloadController::class)->name('exports.download');
});

require __DIR__.'/settings.php';
require __DIR__.'/administrator.php';
