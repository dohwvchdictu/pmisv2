<?php

namespace App\Actions\Procurements;

use App\Models\PrItem;
use App\Models\PrItemPrstage;
use App\Models\PrItemRemark;
use App\Models\PrLotPrstage;
use App\Models\PrLotRemark;
use App\Models\Procurement;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\DB;

/**
 * v1 PRUpdateStatus::save().
 *
 *   Stage   a new pr_lot_prstage / pr_item_prstage row only when the stage
 *           changes; stage_history holds the previous stage id (null if none).
 *   Remark  a new pr_lot_remark / pr_item_remark row whenever a remark or
 *           notes are given (also when unchanged), remark_history = now.
 */
final class UpdateStatus
{
    /**
     * Per Lot.
     */
    public function lot(Procurement $procurement, int $stageId, ?int $remarksId, ?string $notes): void
    {
        DB::transaction(function () use ($procurement, $stageId, $remarksId, $notes): void {
            $current = PrLotPrstage::query()
                ->where('procID', $procurement->procID)->latest()
                ->orderByDesc('id')
                ->value('pr_stage_id');

            if ($current === null || $stageId !== (int) $current) {
                PrLotPrstage::query()->create([
                    'procID' => $procurement->procID,
                    'pr_stage_id' => $stageId,
                    'stage_history' => $current !== null ? (string) $current : null,
                ]);
            }

            if ($remarksId !== null || ($notes !== null && $notes !== '')) {
                PrLotRemark::query()->create([
                    'procID' => $procurement->procID,
                    'remarks_id' => $remarksId,
                    'notes' => $notes,
                    'remark_history' => Date::now(),
                ]);
            }
        });
    }

    /**
     * Per Item: every item of the PR, with the values sent for it.
     *
     * @param  array<string, array{stage_id: int|null, remarks_id: int|null, notes: string|null}>  $values  keyed by prItemID
     * @return array{stages: int, remarks: int} rows written
     */
    public function items(Procurement $procurement, array $values): array
    {
        return DB::transaction(function () use ($procurement, $values): array {
            $stages = 0;
            $remarks = 0;

            foreach ($procurement->pr_items()->get() as $item) {
                /** @var PrItem $item */
                $value = $values[$item->prItemID] ?? ['stage_id' => null, 'remarks_id' => null, 'notes' => null];

                if ($value['stage_id'] !== null) {
                    $current = PrItemPrstage::query()
                        ->where('procID', $procurement->procID)
                        ->where('prItemID', $item->prItemID)->latest()
                        ->orderByDesc('id')
                        ->value('pr_stage_id');

                    if ($current === null || $value['stage_id'] !== (int) $current) {
                        PrItemPrstage::query()->create([
                            'procID' => $procurement->procID,
                            'prItemID' => $item->prItemID,
                            'pr_stage_id' => $value['stage_id'],
                            'stage_history' => $current !== null ? (string) $current : null,
                        ]);
                        $stages++;
                    }
                }

                if ($value['remarks_id'] !== null || ($value['notes'] !== null && $value['notes'] !== '')) {
                    PrItemRemark::query()->create([
                        'procID' => $procurement->procID,
                        'prItemID' => $item->prItemID,
                        'remarks_id' => $value['remarks_id'],
                        'notes' => $value['notes'],
                        'remark_history' => Date::now(),
                    ]);
                    $remarks++;
                }
            }

            return ['stages' => $stages, 'remarks' => $remarks];
        });
    }
}
