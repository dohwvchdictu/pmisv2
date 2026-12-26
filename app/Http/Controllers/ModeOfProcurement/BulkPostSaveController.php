<?php

namespace App\Http\Controllers\ModeOfProcurement;

use App\Actions\ModeOfProcurement\BulkEditLotPosts;
use App\Http\Controllers\Controller;
use App\Models\PostProcurement;
use App\Models\Supplier;
use App\Rules\ActiveOrSaved;
use App\Rules\ReasonableDate;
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
        foreach (['resolution_award_date', 'notice_of_award', 'philgeps_posting_of_award', 'date_receipt_of_supplier_noa'] as $field) {
            $rules[$field] = ['nullable', new ReasonableDate];
        }
        $rules['supplier_id'] = ['nullable', new ActiveOrSaved(Supplier::class, PostProcurement::query()
            ->whereIn('ref_id', $request->array('items'))->pluck('supplier_id')->all())];
        $data = $request->validate($rules, [], ['supplier_id' => 'Supplier']);

        /** @var list<string> $items */
        $items = array_values($data['items']);
        Alert::show($posts->handle($items, $data));

        return back();
    }
}
