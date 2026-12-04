<?php

use App\Http\Controllers\Administrator\UserController;
use App\Http\Controllers\Administrator\UserExportController;
use Illuminate\Support\Facades\Route;

// Same URL prefix as the PMIS Filament panel (/administrator).
Route::middleware(['auth'])->prefix('administrator')->name('administrator.')->group(function () {
    Route::middleware('can:view_any_user')->group(function () {
        Route::get('users', [UserController::class, 'index'])->name('users.index');
        Route::post('users/export', UserExportController::class)
            ->middleware('throttle:6,1')
            ->name('users.export');
    });
});
