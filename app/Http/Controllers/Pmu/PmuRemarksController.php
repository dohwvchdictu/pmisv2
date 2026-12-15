<?php

namespace App\Http\Controllers\Pmu;

use App\Http\Controllers\Controller;
use App\Models\Pmu;
use App\Support\Alert;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

/**
 * PMU edit page: v1's "Edit NOA Remarks" (pmus.received_remarks).
 */
class PmuRemarksController extends Controller
{
    public function __invoke(Request $request, string $id): RedirectResponse
    {
        $pmu = Pmu::query()->where('notice_of_award_number', $id)->firstOrFail();

        $data = $request->validate(
            ['remarks' => ['nullable', 'string', 'max:1000']],
            ['remarks.max' => 'Remarks must not exceed 1000 characters.'],
        );

        $pmu->update(['received_remarks' => ($data['remarks'] ?? '') !== '' ? $data['remarks'] : null]);
        Alert::success('Remarks Saved!', 'NOA remarks have been updated.');

        return back();
    }
}
