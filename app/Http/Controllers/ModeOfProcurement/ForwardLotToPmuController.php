<?php

namespace App\Http\Controllers\ModeOfProcurement;

use App\Actions\ModeOfProcurement\ForwardLotToPmu;
use App\Http\Controllers\Controller;
use App\Models\PostProcurement;
use App\Models\PrLotPrstage;
use App\Models\Procurement;
use App\Rules\ReasonableDate;
use App\Support\Alert;
use App\Support\Mop\LotData;
use App\Support\Mop\PerLotOnly;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Date;
use Illuminate\Validation\ValidationException;

/**
 * Update per Lot, tab 2: v1 forwardToPmu(). The date is entered in Manila
 * time.
 */
class ForwardLotToPmuController extends Controller
{
    public function __invoke(Request $request, Procurement $procurement, ForwardLotToPmu $forward): RedirectResponse
    {
        PerLotOnly::check($procurement);

        $data = $request->validate(['actual_date_forwarded' => ['required', 'date', new ReasonableDate]], [
            'actual_date_forwarded.required' => 'Please enter the actual date and time forwarded.',
            'actual_date_forwarded.date' => 'Please enter a valid date and time.',
        ]);

        // v1 only offers Forward once the award details are complete. Once
        // forwarded, v1's pencil changes the date whatever the award details
        // are now (user, 2026-12-10: follow v1).
        $forwarded = PrLotPrstage::query()->where('procID', $procurement->procID)
            ->where('pr_stage_id', ForwardLotToPmu::STAGE)->whereNotNull('actual_date_forwarded')->exists();
        $post = PostProcurement::query()->where('ref_id', $procurement->procID)->first();
        if (! $forwarded && ! LotData::canForward($post)) {
            throw ValidationException::withMessages(['actual_date_forwarded' => 'Complete all required award fields before forwarding to PMU.']);
        }

        // v1 shows the re-forward pencil only to edit_mode::of::procurement but
        // does not check it on the server; kept, as for Per Item (user, 2026-12-07).
        $at = Date::parse($data['actual_date_forwarded']);
        $result = $forward->handle($procurement, $at);
        Alert::success($result['title'], $result['text']);

        return back();
    }
}
