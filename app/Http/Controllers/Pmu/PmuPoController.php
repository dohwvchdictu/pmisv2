<?php

namespace App\Http\Controllers\Pmu;

use App\Actions\Pmu\SavePmuPo;
use App\Http\Controllers\Controller;
use App\Models\Pmu;
use App\Queries\PmuIndexQuery;
use App\Support\Alert;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * PMU edit page: v1's bulk "Edit" of PO / contract details (PmuEditPage::update()).
 */
class PmuPoController extends Controller
{
    public function update(Request $request, string $id, SavePmuPo $save): RedirectResponse
    {
        $pmu = Pmu::query()->where('notice_of_award_number', $id)->firstOrFail();

        $data = $request->validate([
            'rows' => ['required', 'array', 'min:1'],
            'rows.*' => ['string'],
            'po_date' => ['nullable', 'date'],
            'date_coa_stamped_received' => ['nullable', 'date'],
            'date_po_receipt_by_supplier' => ['nullable', 'date'],
            'contract_amount' => ['nullable', 'numeric', 'min:0'],
            'po_contract_number' => ['required', 'string', 'max:255'],
            'po_contract_number_link' => ['nullable', 'url', 'max:2048'],
            'ntp_link' => ['nullable', 'url', 'max:2048'],
            'contract_signing_date' => ['nullable', 'date'],
            'notice_to_proceed_date' => ['nullable', 'date'],
            'remarks' => ['nullable', 'string'],
            'manual_status' => ['nullable', Rule::in(['', 'auto', 'return_to_bac', 'for_end_user_compliance'])],
        ], [
            'rows.required' => 'Please select at least one item.',
            'po_date.date' => 'PO Date must be a valid date.',
            'date_coa_stamped_received.date' => 'Stamped received of COA must be a valid date.',
            'date_po_receipt_by_supplier.date' => 'Date of PO Receipt by Supplier must be a valid date.',
            'contract_amount.numeric' => 'Contract amount must be a valid number.',
            'contract_amount.min' => 'Contract amount must be 0 or greater.',
            'po_contract_number.required' => 'PO / Contract number is required.',
            'contract_signing_date.date' => 'Contract signing date must be a valid date.',
            'notice_to_proceed_date.date' => 'Notice to proceed date must be a valid date.',
        ]);

        /** @var list<string> $rowKeys */
        $rowKeys = array_values(array_map(strval(...), $data['rows']));

        // v1: the contract amount must equal each selected row's awarded amount.
        if (($data['contract_amount'] ?? null) !== null && $data['contract_amount'] !== '') {
            $amount = (float) $data['contract_amount'];
            foreach (PmuIndexQuery::rows($id)->whereIn('row_key', $rowKeys) as $row) {
                if ($row->awarded_amount !== null && $amount !== (float) $row->awarded_amount) {
                    Alert::warning('Contract Amount Mismatch', 'Contract amount (₱'.number_format($amount, 2).') must equal the awarded amount (₱'.number_format((float) $row->awarded_amount, 2).') for PR '.$row->pr_number.'.');

                    return back();
                }
            }
        }

        $count = $save->handle($pmu, $rowKeys, $data);
        Alert::success('Saved!', "PO / Contract details saved for {$count} item(s).");

        return back();
    }
}
