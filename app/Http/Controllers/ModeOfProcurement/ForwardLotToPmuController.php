<?php

namespace App\Http\Controllers\ModeOfProcurement;

use App\Actions\ModeOfProcurement\ForwardLotToPmu;
use App\Http\Controllers\Controller;
use App\Models\PostProcurement;
use App\Models\PrLotPrstage;
use App\Models\Procurement;
use App\Support\Alert;
use App\Support\Mop\LotData;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Date;
use Illuminate\Validation\ValidationException;

/**
 * Update per Lot, tab 2: v1 forwardToPmu(). The date is entered in Manila
 * time and stored in UTC.
 */
class ForwardLotToPmuController extends Controller
{
    public function __invoke(Request $request, Procurement $procurement, ForwardLotToPmu $forward): RedirectResponse
    {
        $data = $request->validate(['actual_date_forwarded' => ['required', 'date']], [
            'actual_date_forwarded.required' => 'Please enter the actual date and time forwarded.',
            'actual_date_forwarded.date' => 'Please enter a valid date and time.',
        ]);

        // v1 only offers Forward once the award details are complete.
        $post = PostProcurement::query()->where('ref_id', $procurement->procID)->first();
        if (! LotData::canForward($post)) {
            throw ValidationException::withMessages(['actual_date_forwarded' => 'Complete all required award fields before forwarding to PMU.']);
        }

        // Changing the date of a forwarded PR is for edit_mode::of::procurement (v1 shows the pencil to them only).
        $forwarded = PrLotPrstage::query()->where('procID', $procurement->procID)->where('pr_stage_id', ForwardLotToPmu::STAGE)->whereNotNull('actual_date_forwarded')->exists();
        abort_if($forwarded && ! $request->user()?->can('edit_mode::of::procurement'), 403);

        $at = Date::parse($data['actual_date_forwarded'], LotController::TIMEZONE)->utc();
        $result = $forward->handle($procurement, $at);
        Alert::success($result['title'], $result['text']);

        return back();
    }
}
