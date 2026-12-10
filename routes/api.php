<?php

use App\Http\Controllers\Api\PerLotContractController;
use App\Http\Controllers\Api\ProcurementController;
use Illuminate\Support\Facades\Route;

// v1 routes/api.php. Public as in v1 (no auth, no rate limit): other systems
// read these. See docs/v1-quirks.md "API".
Route::get('spr-per-lot-prs', PerLotContractController::class)->name('api.spr-per-lot-prs');

// v1 registered the full apiResource, but store/update/destroy were empty stubs.
Route::apiResource('procurements', ProcurementController::class)
    ->only(['index', 'show'])
    ->names(['index' => 'api.procurements.index', 'show' => 'api.procurements.show']);
