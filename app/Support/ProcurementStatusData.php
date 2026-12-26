<?php

namespace App\Support;

use App\Models\PrItem;
use App\Models\Procurement;
use App\Models\ProcurementStage;
use App\Models\Remarks;
use Illuminate\Database\Eloquent\Model;

/**
 * The Update Status modal's data (v1 PRUpdateStatus): the PR, its current lot
 * or item stage / remark / notes (v1 pre-selects them), and every stage
 * and remark by name (inactive ones are flagged; the pickers hide them).
 */
final class ProcurementStatusData
{
    /**
     * @return array{procurement: array<string, mixed>, stages: list<array{value: int, label: string, active: bool}>, remarks: list<array{value: int, label: string, active: bool}>}
     */
    public static function for(Procurement $procurement): array
    {
        $procurement->load([
            'pr_items.prstage',
            'pr_items.currentItemRemark',
            'currentPrStage',
            'currentLotRemark',
        ]);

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
            ...self::options(),
        ];
    }

    /**
     * The bulk Update Status modal's data: the Per Lot PRs among the picked
     * ones (in the picked order) and the stages and remarks.
     *
     * @param  list<string>  $ids
     * @return array{procurements: list<array<string, mixed>>, stages: list<array{value: int, label: string, active: bool}>, remarks: list<array{value: int, label: string, active: bool}>}
     */
    public static function forMany(array $ids): array
    {
        $rows = Procurement::query()
            ->whereIn('procID', $ids)
            ->where('procurement_type', 'perLot')
            ->with('currentPrStage.procurementStage')
            ->get()
            ->keyBy('procID');

        return [
            'procurements' => array_values(collect($ids)
                ->map(fn (string $id): ?Procurement => $rows->get($id))
                ->filter()
                ->map(fn (Procurement $row): array => [
                    'procID' => $row->procID,
                    'pr_number' => $row->pr_number,
                    'procurement_program_project' => $row->procurement_program_project,
                    'stage' => $row->currentPrStage?->procurementStage?->procurementstage,
                ])
                ->all()),
            ...self::options(),
        ];
    }

    /**
     * @return array{stages: list<array{value: int, label: string, active: bool}>, remarks: list<array{value: int, label: string, active: bool}>}
     */
    private static function options(): array
    {
        return [
            'stages' => self::option(ProcurementStage::query()->orderBy('procurementstage')->get(['id', 'procurementstage', 'is_active']), 'procurementstage'),
            'remarks' => self::option(Remarks::query()->orderBy('remarks')->get(['id', 'remarks', 'is_active']), 'remarks'),
        ];
    }

    /**
     * @param  iterable<Model>  $rows
     * @return list<array{value: int, label: string, active: bool}>
     */
    private static function option(iterable $rows, string $label): array
    {
        return array_values(collect($rows)
            ->map(fn ($row): array => ['value' => (int) $row->getKey(), 'label' => (string) $row->getAttribute($label), 'active' => (bool) $row->getAttribute('is_active')])
            ->all());
    }
}
