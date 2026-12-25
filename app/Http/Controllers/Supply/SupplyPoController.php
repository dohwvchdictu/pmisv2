<?php

namespace App\Http\Controllers\Supply;

use App\Actions\Supply\SaveSupplyPo;
use App\Http\Controllers\Controller;
use App\Models\Supply;
use App\Queries\SupplyIndexQuery;
use App\Rules\ReasonableDate;
use App\Support\Alert;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

/**
 * Supply edit page: v1's bulk "Edit — Supply Details" (SupplyEditPage::saveBulkEdit()).
 */
class SupplyPoController extends Controller
{
    public function update(Request $request, int $id, SaveSupplyPo $save): RedirectResponse
    {
        $supply = Supply::query()->findOrFail($id);

        $data = $request->validate([
            'rows' => ['required', 'array', 'min:1'],
            'rows.*' => ['string'],
            'description' => ['nullable', 'string', 'max:1000'],
            'deadline' => ['nullable', 'date', new ReasonableDate],
            'date_of_delivery' => ['nullable', 'date', new ReasonableDate],
            'date_of_acceptance' => ['nullable', 'date', new ReasonableDate],
            'delivery_completion' => ['nullable', 'date', new ReasonableDate],
            'date_received_from_end_user' => ['nullable', 'date', new ReasonableDate],
        ], [
            'rows.required' => 'Please select at least one item.',
            'deadline.date' => 'Deadline must be a valid date.',
            'date_of_delivery.date' => 'Date of Delivery must be a valid date.',
            'date_of_acceptance.date' => 'Date of Acceptance must be a valid date.',
            'delivery_completion.date' => 'Delivery Completion must be a valid date.',
            'date_received_from_end_user.date' => 'Date Received from End User must be a valid date.',
        ]);

        // Only this PO's own PRs / items.
        $keys = SupplyIndexQuery::rows($supply->po_contract_number)->pluck('rowKey')->map(fn (mixed $k): string => (string) $k);
        $rows = array_values(array_intersect(array_unique($data['rows']), $keys->all()));

        if ($rows === []) {
            return back()->withErrors(['rows' => 'Please select at least one item.']);
        }

        $count = $save->handle($supply, $rows, $data);
        Alert::success('Saved!', "{$count} item(s) updated successfully.");

        return back();
    }
}
