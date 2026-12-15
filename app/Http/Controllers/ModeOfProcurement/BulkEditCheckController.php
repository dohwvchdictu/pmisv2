<?php

namespace App\Http\Controllers\ModeOfProcurement;

use App\Actions\ModeOfProcurement\BulkEditLots;
use App\Http\Controllers\Controller;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

/**
 * Bulk Edit per Lot, tab 1: the checks v1 runs when Edit is clicked
 * (openBulkEditModal()), before the modal opens.
 */
class BulkEditCheckController extends Controller
{
    public function __invoke(Request $request, BulkEditLots $bulk): RedirectResponse
    {
        $data = $request->validate(['items' => ['required', 'array', 'min:1'], 'items.*' => ['string']]);

        /** @var list<string> $items */
        $items = array_values($data['items']);
        $bulk->check($items);

        return back();
    }
}
