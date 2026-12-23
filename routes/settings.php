<?php

use Illuminate\Support\Facades\Route;

Route::middleware(['auth'])->group(function (): void {
    Route::redirect('settings', '/settings/appearance');

    Route::inertia('settings/appearance', 'settings/appearance')->name('appearance.edit');
});
