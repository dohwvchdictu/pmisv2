<?php

use App\Http\Controllers\Procurements\BulkStatusController;
use App\Http\Controllers\Procurements\ProcurementController;
use App\Http\Controllers\Procurements\ProcurementStatusController;
use Illuminate\Support\Facades\Route;

// Procurements (v1 App\Livewire\Procurements\*), v1 URLs and Shield permissions.
Route::middleware(['auth'])->prefix('procurements')->name('procurements.')->group(function (): void {
    Route::get('/', [ProcurementController::class, 'index'])
        ->name('index')
        ->middleware('can:view_any_procurement');

    Route::get('/create', [ProcurementController::class, 'create'])
        ->name('create')
        ->middleware('can:create_procurement');
    Route::post('/', [ProcurementController::class, 'store'])
        ->name('store')
        ->middleware('can:create_procurement');

    // Bulk Update Status for the Per Lot PRs picked on the list (before /{procurement}).
    Route::put('/bulk-status', BulkStatusController::class)
        ->name('bulk-status')
        ->middleware('can:update_procurement');

    Route::get('/{procurement}/edit', [ProcurementController::class, 'edit'])
        ->name('edit')
        ->middleware('can:update_procurement');
    Route::put('/{procurement}', [ProcurementController::class, 'update'])
        ->name('update')
        ->middleware('can:update_procurement');

    Route::get('/{procurement}/view', [ProcurementController::class, 'show'])
        ->name('view')
        ->middleware('can:view_procurement');

    Route::get('/{procurement}/update_status', [ProcurementStatusController::class, 'edit'])
        ->name('update_status')
        ->middleware('can:update_procurement');
    Route::put('/{procurement}/update_status', [ProcurementStatusController::class, 'update'])
        ->name('update_status.save')
        ->middleware('can:update_procurement');
});
