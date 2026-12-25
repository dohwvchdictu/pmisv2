<?php

namespace App\Http\Controllers\Pmu;

use App\Actions\Pmu\ForwardToSupply;
use App\Http\Controllers\Controller;
use App\Models\Pmu;
use App\Queries\PmuIndexQuery;
use App\Rules\ReasonableDate;
use App\Support\Alert;
use App\Support\PmuPoStatus;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Date;

/**
 * PMU edit page: v1's "Forward to Supply" (PmuEditPage::forwardToSupply()).
 * The date is entered and stored in Manila time.
 */
class ForwardToSupplyController extends Controller
{
    public function __invoke(Request $request, string $id, ForwardToSupply $forward): RedirectResponse
    {
        $pmu = Pmu::query()->where('notice_of_award_number', $id)->firstOrFail();

        $data = $request->validate([
            'rows' => ['required', 'array', 'min:1'],
            'rows.*' => ['string'],
            'actual_date_forwarded' => ['required', 'date', new ReasonableDate],
        ], [
            'rows.required' => 'Please select at least one item.',
            'actual_date_forwarded.required' => 'Please enter the actual date and time forwarded.',
            'actual_date_forwarded.date' => 'Please enter a valid date and time.',
        ]);

        $rows = PmuIndexQuery::rows($id)->whereIn('row_key', $data['rows']);

        // v1 refuses when any selected row is incomplete.
        if ($rows->count() !== count($data['rows']) || $rows->contains(fn (\stdClass $row): bool => ! PmuPoStatus::editComplete($row))) {
            Alert::warning('Incomplete Data', 'Some selected items have incomplete data. Please fill all required fields before forwarding to supply.');

            return back();
        }

        $at = Date::parse($data['actual_date_forwarded']);
        $types = $rows->mapWithKeys(fn (\stdClass $row): array => [(string) $row->row_key => (string) $row->row_type])->all();

        $count = $forward->handle($pmu, $types, $at);
        Alert::success('Forwarded to Supply!', "{$count} item(s) forwarded to supply successfully.");

        return back();
    }
}
