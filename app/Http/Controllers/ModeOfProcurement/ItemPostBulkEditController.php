<?php

namespace App\Http\Controllers\ModeOfProcurement;

use App\Actions\ModeOfProcurement\SaveItemPosts;
use App\Http\Controllers\Controller;
use App\Models\Procurement;
use App\Support\Alert;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

/**
 * Update per Item, tab 2: v1's Post Procurement Bulk Edit modal
 * (applyPostBulkEdit()). v2 checks the values' types, which v1 did not.
 */
class ItemPostBulkEditController extends Controller
{
    public function __invoke(Request $request, Procurement $procurement, SaveItemPosts $save): RedirectResponse
    {
        $data = $request->validate([
            'items' => ['required', 'array', 'min:1'],
            'items.*' => ['string'],
            'resolution_award_number' => ['nullable', 'string', 'max:255'],
            'resolution_award_date' => ['nullable', 'date'],
            'notice_of_award_number' => ['nullable', 'string', 'max:255'],
            'notice_of_award' => ['nullable', 'date'],
            'awarded_amount' => ['nullable', 'regex:/^[0-9,]+\.?[0-9]{0,2}$/'],
            'philgeps_notice_of_award_no' => ['nullable', 'string', 'max:255'],
            'philgeps_posting_of_award' => ['nullable', 'date'],
            'supplier_id' => ['nullable', 'integer', 'exists:suppliers,id'],
            'date_receipt_of_supplier_noa' => ['nullable', 'date'],
        ], [
            'awarded_amount.regex' => 'Awarded Amount must be a valid number with up to 2 decimal places.',
        ]);

        /** @var list<string> $items */
        $items = array_values($data['items']);
        Alert::show($save->bulk($procurement, $items, $data));

        return back();
    }
}
