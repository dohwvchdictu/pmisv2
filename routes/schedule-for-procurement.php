<?php

use App\Http\Controllers\Schedules\ScheduleForPrController;
use Illuminate\Support\Facades\Route;

// Schedule for PR (v1 App\Livewire\ScheduleForPr\*), v1 URLs and Shield permissions.
Route::middleware(['auth'])->prefix('schedule-for-procurement')->name('schedule-for-procurement.')->group(function (): void {
    Route::get('/', [ScheduleForPrController::class, 'index'])
        ->name('index')
        ->middleware('can:view_any_schedule::for::procurement');

    Route::get('/create', [ScheduleForPrController::class, 'create'])
        ->name('create')
        ->middleware('can:create_schedule::for::procurement');
    Route::post('/', [ScheduleForPrController::class, 'store'])
        ->name('store')
        ->middleware('can:create_schedule::for::procurement');

    Route::get('/{id}/edit', [ScheduleForPrController::class, 'edit'])
        ->whereNumber('id')
        ->name('edit')
        ->middleware('can:edit_schedule::for::procurement');
    Route::put('/{id}', [ScheduleForPrController::class, 'update'])
        ->whereNumber('id')
        ->name('update')
        ->middleware('can:edit_schedule::for::procurement');
});
