<?php

use App\Http\Controllers\Api\PerLotContractController;
use App\Http\Controllers\Api\ProcurementController;
use App\Http\Middleware\RequireApiToken;
use Illuminate\Support\Facades\Route;

// v1 routes/api.php: other systems read these. v1 left them public; they now
// need the API token (docs/v1-quirks.md "API"). The token is checked first, so
// callers without it cannot use up the limit: behind Docker everyone has one IP.
Route::middleware([RequireApiToken::class, 'throttle:300,1'])->group(function (): void {
    Route::get('spr-per-lot-prs', PerLotContractController::class)->name('api.spr-per-lot-prs');

    // v1 registered the full apiResource, but store/update/destroy were empty stubs.
    Route::apiResource('procurements', ProcurementController::class)
        ->only(['index', 'show'])
        ->names(['index' => 'api.procurements.index', 'show' => 'api.procurements.show']);
});
