<?php

use App\Http\Controllers\Supply\ReceiveSupplyController;
use App\Http\Controllers\Supply\SupplyController;
use App\Http\Controllers\Supply\SupplyPoController;
use App\Http\Controllers\Supply\SupplyRemarksController;
use Illuminate\Support\Facades\Route;

// Supply (v1 App\Livewire\Supply\*), v1 URLs and Shield permissions. {id}
// is supplies.id, as in v1.
Route::middleware(['auth'])->prefix('supply')->name('supply.')->group(function (): void {
    Route::get('/', [SupplyController::class, 'index'])
        ->name('index')
        ->middleware('can:view_any_supply');

    // v1's bulk "Mark as Received" (shown to update_supply).
    Route::post('/receive', ReceiveSupplyController::class)
        ->name('receive')
        ->middleware('can:update_supply');

    Route::get('/{id}/edit', [SupplyController::class, 'edit'])
        ->name('edit')
        ->whereNumber('id')
        ->middleware('can:update_supply');
    Route::put('/{id}/po', [SupplyPoController::class, 'update'])
        ->name('po.update')
        ->whereNumber('id')
        ->middleware('can:update_supply');
    Route::put('/{id}/remarks', SupplyRemarksController::class)
        ->name('remarks')
        ->whereNumber('id')
        ->middleware('can:update_supply');
});
