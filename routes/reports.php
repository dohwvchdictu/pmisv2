<?php

use App\Http\Controllers\Reports\BacPrsReceivedController;
use App\Http\Controllers\Reports\PmrController;
use App\Http\Controllers\Reports\ProcurementStatusController;
use Illuminate\Support\Facades\Route;

// Reports (v1 App\Livewire\Reports\*), v1 URLs and permissions: every
// report needs view_reports; the BAC reports also need view_bac_reports.
// Exports run in the background: the report page waits for its file and
// downloads it (exports.status / exports.download); there is no Exports page.
Route::middleware(['auth', 'can:view_reports'])->prefix('reports')->name('reports.')->group(function (): void {
    foreach (['A' => 'pmr-cat-a', 'B' => 'pmr-cat-b'] as $category => $slug) {
        Route::get("/{$slug}", [PmrController::class, 'index'])->name($slug)->defaults('category', $category);
        Route::post("/{$slug}/export", [PmrController::class, 'store'])->name("{$slug}.export")->defaults('category', $category);
    }

    Route::middleware('can:view_bac_reports')->prefix('bac')->name('bac.')->group(function (): void {
        foreach (['A' => 'prs-received', 'B' => 'prs-received-b'] as $category => $slug) {
            Route::get("/{$slug}", [BacPrsReceivedController::class, 'index'])->name($slug)->defaults('category', $category);
            Route::post("/{$slug}/export", [BacPrsReceivedController::class, 'store'])->name("{$slug}.export")->defaults('category', $category);
        }

        Route::get('/procurement-status', [ProcurementStatusController::class, 'index'])->name('procurement-status');
        Route::post('/procurement-status/export', [ProcurementStatusController::class, 'store'])->name('procurement-status.export');
    });
});
