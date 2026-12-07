<?php

use App\Http\Controllers\Pmu\ForwardToSupplyController;
use App\Http\Controllers\Pmu\PmuController;
use App\Http\Controllers\Pmu\PmuPoController;
use App\Http\Controllers\Pmu\PmuRemarksController;
use App\Http\Controllers\Pmu\ReceivePmuController;
use Illuminate\Support\Facades\Route;

// PMU (v1 App\Livewire\PMU\*), v1 URLs and Shield permissions. {id} is the
// Notice of Award number, as in v1.
Route::middleware(['auth'])->prefix('pmu')->name('pmu.')->group(function (): void {
    Route::get('/', [PmuController::class, 'index'])
        ->name('index')
        ->middleware('can:view_any_pmu');

    // v1's bulk "Mark as Received" (shown to update_pmu).
    Route::post('/receive', ReceivePmuController::class)
        ->name('receive')
        ->middleware('can:update_pmu');

    Route::get('/create', [PmuController::class, 'create'])
        ->name('create')
        ->middleware('can:create_pmu');

    Route::get('/{id}/edit', [PmuController::class, 'edit'])
        ->name('edit')
        ->middleware('can:update_pmu');
    Route::put('/{id}/po', [PmuPoController::class, 'update'])
        ->name('po.update')
        ->middleware('can:update_pmu');
    Route::post('/{id}/forward', ForwardToSupplyController::class)
        ->name('forward')
        ->middleware('can:update_pmu');
    Route::put('/{id}/remarks', PmuRemarksController::class)
        ->name('remarks')
        ->middleware('can:update_pmu');

    Route::get('/{id}/view', [PmuController::class, 'show'])
        ->name('view')
        ->middleware('can:view_pmu');
});
