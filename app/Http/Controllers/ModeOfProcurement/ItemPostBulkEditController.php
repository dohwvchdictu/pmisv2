<?php

namespace App\Http\Controllers\ModeOfProcurement;

use App\Actions\ModeOfProcurement\SaveItemPosts;
use App\Http\Controllers\Controller;
use App\Models\PostProcurement;
use App\Models\Procurement;
use App\Models\Supplier;
use App\Rules\ActiveOrSaved;
use App\Rules\ReasonableDate;
use App\Support\Alert;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

/**
 * Update per Item, tab 2: v1's Post Procurement Bulk Edit modal
 * (applyPostBulkEdit()). Like v1, the values themselves are not validated.
 */
class ItemPostBulkEditController extends Controller
{
    public function __invoke(Request $request, Procurement $procurement, SaveItemPosts $save): RedirectResponse
    {
        $rules = ['items' => ['required', 'array', 'min:1'], 'items.*' => ['string']];
        foreach (SaveItemPosts::FIELDS as $field) {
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
        Alert::show($save->bulk($procurement, $items, $data));

        return back();
    }
}
