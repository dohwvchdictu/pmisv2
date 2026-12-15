<?php

use App\Http\Controllers\BacApprovedPr\BacApprovedPrController;
use Illuminate\Support\Facades\Route;

// BAC Approved PR (v1 App\Livewire\BacApprovedPr\*), v1 URLs and Shield permissions.
Route::middleware(['auth'])->prefix('bac-approved-pr')->name('bac-approved-pr.')->group(function (): void {
    Route::get('/', [BacApprovedPrController::class, 'index'])
        ->name('index')
        ->middleware('can:view_any_b::a::c::approved::p::r');

    Route::get('/create', [BacApprovedPrController::class, 'create'])
        ->name('create')
        ->middleware('can:create_b::a::c::approved::p::r');
    Route::post('/', [BacApprovedPrController::class, 'store'])
        ->name('store')
        ->middleware('can:create_b::a::c::approved::p::r');

    Route::get('/{bacapprovedpr}/edit', [BacApprovedPrController::class, 'edit'])
        ->name('edit')
        ->middleware('can:edit_b::a::c::approved::p::r');
    Route::put('/{bacapprovedpr}', [BacApprovedPrController::class, 'update'])
        ->name('update')
        ->middleware('can:edit_b::a::c::approved::p::r');

    Route::get('/{bacapprovedpr}', [BacApprovedPrController::class, 'show'])
        ->name('view')
        ->middleware('can:view_b::a::c::approved::p::r');
});
