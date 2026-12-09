<?php

use App\Http\Controllers\ModeOfProcurement\BulkEditCheckController;
use App\Http\Controllers\ModeOfProcurement\BulkEditController;
use App\Http\Controllers\ModeOfProcurement\BulkEditSaveController;
use App\Http\Controllers\ModeOfProcurement\BulkForwardController;
use App\Http\Controllers\ModeOfProcurement\BulkPostCheckController;
use App\Http\Controllers\ModeOfProcurement\BulkPostSaveController;
use App\Http\Controllers\ModeOfProcurement\ForwardItemsToPmuController;
use App\Http\Controllers\ModeOfProcurement\ForwardLotToPmuController;
use App\Http\Controllers\ModeOfProcurement\ItemBulkEditController;
use App\Http\Controllers\ModeOfProcurement\ItemController;
use App\Http\Controllers\ModeOfProcurement\ItemPostBulkEditController;
use App\Http\Controllers\ModeOfProcurement\ItemPostController;
use App\Http\Controllers\ModeOfProcurement\LotController;
use App\Http\Controllers\ModeOfProcurement\LotPostController;
use App\Http\Controllers\ModeOfProcurement\ModeOfProcurementController;
use App\Models\Procurement;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Facades\Route;

// Mode of Procurement (v1 App\Livewire\ModeOfProcurement\*), v1 URLs and
// Shield permissions.
Route::middleware(['auth'])->prefix('mode-of-procurement')->name('mode-of-procurement.')->group(function (): void {
    Route::get('/', [ModeOfProcurementController::class, 'index'])
        ->name('index')
        ->middleware('can:view_any_mode::of::procurement');

    // v1 ModeOfProcurementBulkEditPerLotPage: the PRs picked on the list, edited together.
    Route::middleware('can:update_mode::of::procurement')->prefix('bulk-edit')->name('bulk-edit')->group(function (): void {
        Route::get('/', [BulkEditController::class, 'index'])->name('');
        Route::put('/check', BulkEditCheckController::class)->name('.check');
        Route::put('/modes', BulkEditSaveController::class)->name('.modes');
        Route::put('/post/check', BulkPostCheckController::class)->name('.post-check');
        Route::put('/post', BulkPostSaveController::class)->name('.post');
        Route::post('/forward', BulkForwardController::class)->name('.forward');
    });

    // v1 ModeOfProcurementPerLotPage: modes and schedules, award details, Forward to PMU.
    Route::middleware('can:update_mode::of::procurement')->group(function (): void {
        Route::get('/{procurement}/update-per-lot', [LotController::class, 'edit'])->name('update-per-lot');
        Route::put('/{procurement}/update-per-lot/modes', [LotController::class, 'update'])->name('update-per-lot.modes');
        Route::put('/{procurement}/update-per-lot/post', LotPostController::class)->name('update-per-lot.post');
        Route::post('/{procurement}/update-per-lot/forward', ForwardLotToPmuController::class)->name('update-per-lot.forward');

        // v1 ModeOfProcurementPerItemPage: each item's modes (with Bulk Edit), award details (with Bulk Edit), Forward to PMU.
        Route::get('/{procurement}/update-per-item', [ItemController::class, 'edit'])->name('update-per-item');
        Route::put('/{procurement}/update-per-item/modes', [ItemController::class, 'update'])->name('update-per-item.modes');
        Route::put('/{procurement}/update-per-item/bulk', ItemBulkEditController::class)->name('update-per-item.bulk');
        Route::put('/{procurement}/update-per-item/post', ItemPostController::class)->name('update-per-item.post');
        Route::put('/{procurement}/update-per-item/post/bulk', ItemPostBulkEditController::class)->name('update-per-item.post-bulk');
        Route::post('/{procurement}/update-per-item/forward', ForwardItemsToPmuController::class)->name('update-per-item.forward');
    });

    // v1's Create (mop_groups / mops, never linked) and its generic Update,
    // Edit and View pages are not ported (user, 2026-12-07): their URLs go to
    // the list or to the PR's Update per Lot / per Item page.
    Route::redirect('/create', '/mode-of-procurement')->name('create');
    Route::get('/{procurement}/{page}', function (string $procurement): RedirectResponse {
        $type = Procurement::query()->where('procID', $procurement)->value('procurement_type');
        abort_if($type === null, 404);

        return redirect("/mode-of-procurement/{$procurement}/".($type === 'perItem' ? 'update-per-item' : 'update-per-lot'));
    })->whereIn('page', ['update', 'edit', 'view'])->middleware('can:update_mode::of::procurement');
});
