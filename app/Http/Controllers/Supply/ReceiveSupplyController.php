<?php

namespace App\Http\Controllers\Supply;

use App\Http\Controllers\Controller;
use App\Models\Supply;
use App\Rules\ReasonableDate;
use App\Support\Alert;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

/**
 * Supply list: v1's bulk "Mark as Received" (SupplyIndexPage::confirmBulkReceive()).
 */
class ReceiveSupplyController extends Controller
{
    /**
     * The date (a plain date, as v1) and remarks go on every selected
     * record, one update each so each is audited.
     */
    public function __invoke(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'ids' => ['required', 'array', 'min:1'],
            'ids.*' => ['integer'],
            'date_received' => ['required', 'date', new ReasonableDate],
            'remarks' => ['nullable', 'string', 'max:1000'],
        ], [
            'ids.required' => 'Please select at least one record.',
            'date_received.required' => 'Received date is required.',
            'date_received.date' => 'Please enter a valid date.',
        ]);

        // A stale Pending tab must not overwrite an earlier receipt.
        $supplies = Supply::query()->whereIn('id', $data['ids'])->whereNull('date_received')->get();
        foreach ($supplies as $supply) {
            $supply->update([
                'date_received' => $data['date_received'],
                'remarks' => ($data['remarks'] ?? '') !== '' ? $data['remarks'] : null,
            ]);
        }

        $skipped = count(array_unique($data['ids'])) - $supplies->count();
        Alert::success('Bulk Receive Successful!', "{$supplies->count()} record(s) have been marked as received.".($skipped > 0 ? " {$skipped} already received and left as it was." : ''));

        return back();
    }
}
