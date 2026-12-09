<?php

namespace App\Http\Controllers\ModeOfProcurement;

use App\Actions\ModeOfProcurement\BulkEditLotPosts;
use App\Http\Controllers\Controller;
use App\Support\Alert;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

/**
 * Bulk Edit per Lot, tab 2: v1 savePostBulkEdit(). Like v1, the values
 * themselves are not validated.
 */
class BulkPostSaveController extends Controller
{
    public function __invoke(Request $request, BulkEditLotPosts $posts): RedirectResponse
    {
        $rules = ['items' => ['required', 'array', 'min:1'], 'items.*' => ['string']];
        foreach (array_keys(BulkEditLotPosts::FIELDS) as $field) {
            $rules[$field] = ['nullable'];
        }
        $data = $request->validate($rules);

        /** @var list<string> $items */
        $items = array_values($data['items']);
        Alert::show($posts->handle($items, $data));

        return back();
    }
}
