<?php

namespace App\Http\Controllers\ModeOfProcurement;

use App\Actions\ModeOfProcurement\SaveLotPost;
use App\Http\Controllers\Controller;
use App\Models\PostProcurement;
use App\Models\Procurement;
use App\Models\Supplier;
use App\Rules\ActiveOrSaved;
use App\Rules\ReasonableDate;
use App\Support\Alert;
use App\Support\Mop\LotData;
use App\Support\Mop\MopRules;
use App\Support\Mop\PerLotOnly;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

/**
 * Update per Lot, tab 2: v1 savePost() (the award details).
 */
class LotPostController extends Controller
{
    public function __invoke(Request $request, Procurement $procurement, SaveLotPost $save): RedirectResponse
    {
        PerLotOnly::check($procurement);

        $rows = LotData::rows((string) $procurement->procID);
        if (! MopRules::postAvailable($rows, $procurement->abc === null ? null : (float) $procurement->abc)) {
            throw ValidationException::withMessages(['post' => 'Cannot save post-procurement data. Prerequisites not met.']);
        }

        $fields = ['resolution_award_number', 'resolution_award_date', 'notice_of_award_number', 'notice_of_award', 'awarded_amount',
            'philgeps_notice_of_award_no', 'philgeps_posting_of_award', 'supplier_id', 'date_receipt_of_supplier_noa'];
        $any = collect($fields)->contains(fn (string $f): bool => MopRules::hasValue($request->input($f)));

        // v1: once any award field is entered, the award resolution number and date are required.
        $data = $request->validate([
            'resolution_award_number' => [$any ? 'required' : 'nullable', 'string', 'max:255'],
            'resolution_award_date' => [$any ? 'required' : 'nullable', 'date', new ReasonableDate],
            'notice_of_award_number' => ['nullable', 'string', 'max:255'],
            'notice_of_award' => ['nullable', 'date', new ReasonableDate],
            'awarded_amount' => ['nullable', 'regex:/^[0-9,]+\.?[0-9]{0,2}$/'],
            'philgeps_notice_of_award_no' => ['nullable', 'string', 'max:255'],
            'philgeps_posting_of_award' => ['nullable', 'date', new ReasonableDate],
            'supplier_id' => ['nullable', 'integer', new ActiveOrSaved(Supplier::class, [
                PostProcurement::query()->where('ref_id', $procurement->procID)->value('supplier_id'),
            ])],
            'date_receipt_of_supplier_noa' => ['nullable', 'date', new ReasonableDate],
        ], [
            'resolution_award_number.required' => 'Resolution Award Number is required when entering post-procurement data.',
            'resolution_award_date.required' => 'Resolution Award Date is required when entering post-procurement data.',
            'awarded_amount.regex' => 'Awarded Amount must be a valid number with up to 2 decimal places.',
        ], [
            'resolution_award_number' => 'Resolution Award Number',
            'resolution_award_date' => 'Resolution Award Date',
            'notice_of_award_number' => 'Notice of Award Number',
            'notice_of_award' => 'Notice of Award Date',
            'awarded_amount' => 'Awarded Amount',
            'philgeps_notice_of_award_no' => 'PhilGEPS Notice of Award Number',
            'philgeps_posting_of_award' => 'PhilGEPS Posting of Award',
            'supplier_id' => 'Supplier',
            'date_receipt_of_supplier_noa' => 'Date Receipt of Supplier (NOA)',
        ]);

        $alert = $save->handle($procurement, $data, $rows);
        $alert['icon'] === 'success' ? Alert::success($alert['title'], $alert['text']) : Alert::info($alert['title'], $alert['text']);

        return back();
    }
}
