<?php

namespace App\Http\Controllers\ModeOfProcurement;

use App\Actions\ModeOfProcurement\BulkEditLotPosts;
use App\Http\Controllers\Controller;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

/**
 * Bulk Edit per Lot, tab 2: the checks v1 runs when Edit is clicked
 * (openPostBulkEditModal()), before the modal opens.
 */
class BulkPostCheckController extends Controller
{
    public function __invoke(Request $request, BulkEditLotPosts $posts): RedirectResponse
    {
        $data = $request->validate(['items' => ['required', 'array', 'min:1'], 'items.*' => ['string']]);

        /** @var list<string> $items */
        $items = array_values($data['items']);
        $posts->check($items);

        return back();
    }
}
