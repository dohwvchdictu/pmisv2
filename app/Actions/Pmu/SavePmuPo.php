<?php

namespace App\Actions\Pmu;

use App\Models\Pmu;
use App\Models\PmuPo;
use Illuminate\Support\Facades\DB;

/**
 * v1 PmuEditPage::update(): the bulk "Edit" of PO / contract details. The
 * same values go on the PMU PO of every selected PR (Per Lot) or item (Per
 * Item); a missing pmu_po row is created.
 *
 *   po_date        kept only when a PO / Contract No. is given
 *   manual_status  '' leaves each row's status alone; 'auto' clears it (but
 *                  never clears Forwarded to Supply); otherwise it is set
 *
 * The PO / Contract No. of a forwarded row is locked (CorrectPoNumber).
 *
 * A forwarded row keeps its PO / Contract document unless a new PDF was
 * uploaded (v2; v1 had no upload).
 */
final readonly class SavePmuPo
{
    public function __construct(private CorrectPoNumber $correct) {}

    /**
     * @param  list<string>  $rowKeys  procID (Per Lot) or prItemID (Per Item)
     * @param  array<string, mixed>  $form
     */
    public function handle(Pmu $pmu, array $rowKeys, array $form, bool $documentUploaded = false): int
    {
        $blank = fn (string $key): mixed => ($form[$key] ?? '') === '' ? null : $form[$key];

        $data = [
            'po_date' => ($blank('po_contract_number') !== null && $blank('po_date') !== null) ? $form['po_date'] : null,
            'date_coa_stamped_received' => $blank('date_coa_stamped_received'),
            'date_po_receipt_by_supplier' => $blank('date_po_receipt_by_supplier'),
            'contract_amount' => $blank('contract_amount'),
            'po_contract_number' => $blank('po_contract_number'),
            'po_contract_number_link' => $blank('po_contract_number_link'),
            'ntp_link' => $blank('ntp_link'),
            'contract_signing_date' => $blank('contract_signing_date'),
            'notice_to_proceed_date' => $blank('notice_to_proceed_date'),
            'remarks' => $blank('remarks'),
        ];

        $status = (string) ($form['manual_status'] ?? '');
        if ($status !== '') {
            $data['manual_status'] = $status === 'auto' ? null : $status;
        }

        DB::transaction(function () use ($pmu, $rowKeys, $data, $documentUploaded): void {
            // Before the rows change: the old numbers are still on them.
            $this->correct->handle($pmu, $rowKeys, $data['po_contract_number']);

            foreach ($rowKeys as $rowKey) {
                $po = PmuPo::query()->where('ref_id', $rowKey)->where('pmu_id', $pmu->getKey())->first();

                if ($po instanceof PmuPo) {
                    $rowData = $data;
                    if (array_key_exists('manual_status', $rowData) && $rowData['manual_status'] === null
                        && $po->manual_status === 'forwarded_to_supply') {
                        unset($rowData['manual_status']);
                    }
                    if (! $documentUploaded && $po->manual_status === 'forwarded_to_supply'
                        && filled($po->po_contract_number_link)) {
                        unset($rowData['po_contract_number_link']);
                    }
                    $po->update($rowData);
                } else {
                    PmuPo::query()->create(['ref_id' => $rowKey, 'pmu_id' => $pmu->getKey(), ...$data]);
                }
            }
        });

        return count($rowKeys);
    }
}
