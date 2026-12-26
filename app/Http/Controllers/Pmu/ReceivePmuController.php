<?php

namespace App\Http\Controllers\Pmu;

use App\Http\Controllers\Controller;
use App\Models\Pmu;
use App\Rules\ReasonableDate;
use App\Support\Alert;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Date;

/**
 * PMU list: v1's bulk "Mark as Received".
 */
class ReceivePmuController extends Controller
{
    /**
     * v1 confirmBulkReceive(): the date (Manila time) and remarks go on every
     * selected NOA, one update each so each is audited.
     */
    public function __invoke(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'noas' => ['required', 'array', 'min:1'],
            'noas.*' => ['string'],
            'date_received' => ['required', 'date', new ReasonableDate],
            'remarks' => ['nullable', 'string', 'max:1000'],
        ], [
            'date_received.required' => 'Received date is required.',
            'date_received.date' => 'Please enter a valid date.',
        ]);

        $at = Date::parse($data['date_received']);

        // A stale Pending tab must not overwrite an earlier receipt.
        $pending = Pmu::query()->whereIn('notice_of_award_number', $data['noas'])->whereNull('date_received')->get();
        foreach ($pending as $pmu) {
            $pmu->update([
                'date_received' => $at,
                'received_remarks' => ($data['remarks'] ?? '') !== '' ? $data['remarks'] : null,
            ]);
        }

        $skipped = count(array_unique($data['noas'])) - $pending->count();
        Alert::success('Bulk Receive Successful!', "{$pending->count()} NOA(s) have been marked as received.".($skipped > 0 ? " {$skipped} already received and left as it was." : ''));

        return back();
    }
}
