<?php

use App\Http\Controllers\Administrator\UserController;
use Illuminate\Support\Facades\Route;

// Same URL prefix as the PMIS Filament panel (/administrator).
Route::middleware(['auth'])->prefix('administrator')->name('administrator.')->group(function () {
    Route::get('users', [UserController::class, 'index'])
        ->middleware('can:view_any_user')
        ->name('users.index');
});
