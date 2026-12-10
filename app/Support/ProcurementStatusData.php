<?php

namespace App\Support;

use App\Models\PrItem;
use App\Models\Procurement;
use App\Models\ProcurementStage;
use App\Models\Remarks;

/**
 * The Update Status modal's data (v1 PRUpdateStatus): the PR, its current lot
 * or item stage / remark / notes (v1 pre-selects them), and the active stages
 * and remarks by name.
 */
final class ProcurementStatusData
{
    /**
     * @return array{procurement: array<string, mixed>, stages: list<array{value: int, label: string}>, remarks: list<array{value: int, label: string}>}
     */
    public static function for(Procurement $procurement): array
    {
        $procurement->load([
            'pr_items.prstage',
            'pr_items.currentItemRemark',
            'currentPrStage',
            'currentLotRemark',
        ]);

        $option = fn (iterable $rows, string $label): array => array_values(collect($rows)
            ->map(fn ($row): array => ['value' => (int) $row->getKey(), 'label' => (string) $row->getAttribute($label)])
            ->all());

        return [
            'procurement' => [
                'procID' => $procurement->procID,
                'pr_number' => $procurement->pr_number,
                'procurement_program_project' => $procurement->procurement_program_project,
                'procurement_type' => $procurement->procurement_type,
                'stage_id' => $procurement->currentPrStage?->pr_stage_id,
                'remarks_id' => $procurement->currentLotRemark?->remarks_id,
                'notes' => $procurement->currentLotRemark?->notes,
                'items' => $procurement->procurement_type === 'perItem'
                    ? array_values($procurement->pr_items->map(fn (PrItem $item): array => [
                        'prItemID' => $item->prItemID,
                        'item_no' => $item->item_no,
                        'description' => $item->description,
                        'amount' => number_format((float) $item->amount, 2),
                        'stage_id' => $item->prstage?->pr_stage_id,
                        'remarks_id' => $item->currentItemRemark?->remarks_id,
                        'notes' => $item->currentItemRemark->notes ?? '',
                    ])->all())
                    : [],
            ],
            'stages' => $option(ProcurementStage::query()->where('is_active', true)->orderBy('procurementstage')->get(['id', 'procurementstage']), 'procurementstage'),
            'remarks' => $option(Remarks::query()->where('is_active', true)->orderBy('remarks')->get(['id', 'remarks']), 'remarks'),
        ];
    }
}
