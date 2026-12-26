<?php

namespace App\Http\Controllers\Pmu;

use App\Actions\Pmu\CorrectPoNumber;
use App\Actions\Pmu\SavePmuPo;
use App\Exceptions\DmasException;
use App\Http\Controllers\Controller;
use App\Models\Pmu;
use App\Models\PmuPo;
use App\Queries\PmuIndexQuery;
use App\Rules\ReasonableDate;
use App\Services\Dmas\DmasClient;
use App\Services\Dmas\UploadsToDmas;
use App\Support\Alert;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * PMU edit page: v1's bulk "Edit" of PO / contract details (PmuEditPage::update()).
 */
class PmuPoController extends Controller
{
    use UploadsToDmas;

    public function update(Request $request, string $id, SavePmuPo $save, CorrectPoNumber $numbers, DmasClient $dmas): RedirectResponse
    {
        $pmu = Pmu::query()->where('notice_of_award_number', $id)->firstOrFail();

        $data = $request->validate([
            'rows' => ['required', 'array', 'min:1'],
            'rows.*' => ['string'],
            'po_date' => ['nullable', 'date', new ReasonableDate],
            'date_coa_stamped_received' => ['nullable', 'date', new ReasonableDate],
            'date_po_receipt_by_supplier' => ['nullable', 'date', new ReasonableDate],
            'contract_amount' => ['nullable', 'numeric', 'min:0'],
            'po_contract_number' => ['required', 'string', 'max:255'],
            'po_contract_number_link' => ['nullable', 'url', 'max:2048'],
            'ntp_link' => ['nullable', 'url', 'max:2048'],
            // A chosen PDF is uploaded to DMAS and replaces the link above (which carries the current one).
            'po_contract_number_file' => ['nullable', 'file', 'mimes:pdf', 'max:'.config('dmas.max_upload_kb')],
            'ntp_file' => ['nullable', 'file', 'mimes:pdf', 'max:'.config('dmas.max_upload_kb')],
            // A link can be dropped (the PDF stays in DMAS); a chosen file wins. The PO / Contract
            // document is locked (replace only) once an item is forwarded to Supply.
            'remove_po_contract_number_file' => ['boolean'],
            'remove_ntp_file' => ['boolean'],
            'contract_signing_date' => ['nullable', 'date', new ReasonableDate],
            'notice_to_proceed_date' => ['nullable', 'date', new ReasonableDate],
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
            'po_contract_number_file.mimes' => 'The PO / Contract document must be a PDF.',
            'po_contract_number_file.max' => 'The PO / Contract document may not be greater than :max kilobytes.',
            'ntp_file.mimes' => 'The NTP document must be a PDF.',
            'ntp_file.max' => 'The NTP document may not be greater than :max kilobytes.',
            'contract_signing_date.date' => 'Contract signing date must be a valid date.',
            'notice_to_proceed_date.date' => 'Notice to proceed date must be a valid date.',
        ]);

        // Only this Notice of Award's own PRs / items.
        $own = PmuIndexQuery::rows($id)->pluck('row_key')->map(fn (mixed $key): string => (string) $key)->all();
        /** @var list<string> $rowKeys */
        $rowKeys = array_values(array_intersect(array_unique(array_map(strval(...), $data['rows'])), $own));

        if ($rowKeys === []) {
            return back()->withErrors(['rows' => 'Please select at least one item.']);
        }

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

        // Before any upload: a locked PO / Contract No. must not leave a PDF in DMAS.
        $numbers->check($pmu, $rowKeys, $data['po_contract_number']);

        // One upload per picked PDF, shared by every selected row (as the pasted links were).
        $poNumber = (string) $data['po_contract_number'];
        $poDate = $data['po_date'] ?? null;
        if ($request->hasFile('po_contract_number_file')) {
            $data['po_contract_number_link'] = $this->uploadToDmas($dmas, $request->file('po_contract_number_file'), 'po_contract_number_file', fn (): string => $dmas->pmuPoPath($poNumber, $poDate, $this->supplierOf($id, $rowKeys), $data['contract_amount'] ?? null));
        } elseif ($request->boolean('remove_po_contract_number_file') && ! $this->anyForwardedToSupply($pmu, $rowKeys)) {
            $data['po_contract_number_link'] = null;
        }

        if ($request->hasFile('ntp_file')) {
            try {
                $data['ntp_link'] = $this->uploadToDmas($dmas, $request->file('ntp_file'), 'ntp_file', fn (): string => $dmas->pmuNtpPath($poNumber, $data['notice_to_proceed_date'] ?? null, $this->supplierOf($id, $rowKeys), $poDate));
            } catch (ValidationException $e) {
                // The PO PDF is already in DMAS: save it, then report the NTP one.
                if ($request->hasFile('po_contract_number_file')) {
                    $save->handle($pmu, $rowKeys, $data, documentUploaded: true);
                    Alert::warning('NTP not uploaded', 'The PO / Contract details and PDF were saved. '.implode(' ', $e->errors()['ntp_file'] ?? []), toast: false);
                }

                throw $e;
            }
        } elseif ($request->boolean('remove_ntp_file')) {
            $data['ntp_link'] = null;
        }

        $count = $save->handle($pmu, $rowKeys, $data, $request->hasFile('po_contract_number_file'));
        Alert::success('Saved!', "PO / Contract details saved for {$count} item(s).");

        return back();
    }

    /**
     * The one supplier of the selected items, for the uploaded file's name; several are refused,
     * as one PDF can be named after only one.
     *
     * @param  list<string>  $rowKeys
     */
    private function supplierOf(string $noa, array $rowKeys): ?string
    {
        $suppliers = PmuIndexQuery::rows($noa)
            ->whereIn('row_key', $rowKeys)
            ->pluck('supplier_name')
            ->filter()
            ->unique()
            ->values();

        if ($suppliers->count() > 1) {
            throw new DmasException('The selected items have different suppliers ('.$suppliers->implode(', ').'). Select the items of one supplier before uploading the document.');
        }

        return $suppliers->first();
    }

    /**
     * Any of the selected items already Forwarded to Supply (the PO document is then
     * locked: replace only). Same test as the edit dialog's `forwarded` flag.
     *
     * @param  list<string>  $rowKeys
     */
    private function anyForwardedToSupply(Pmu $pmu, array $rowKeys): bool
    {
        return PmuPo::query()
            ->where('pmu_id', $pmu->getKey())
            ->whereIn('ref_id', $rowKeys)
            ->where('manual_status', 'forwarded_to_supply')
            ->exists();
    }
}
