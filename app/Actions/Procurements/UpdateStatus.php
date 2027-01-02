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
 *
 * Remark and notes share that row. In the bulk edits (many PRs, or items) a
 * blank one is copied from the current row, so it keeps its value. The Per Lot
 * form sends every field, so a blank there clears it.
 */
final class UpdateStatus
{
    /**
     * Per Lot.
     */
    public function lot(Procurement $procurement, int $stageId, ?int $remarksId, ?string $notes): void
    {
        DB::transaction(fn (): array => $this->writeLot($procurement->procID, $stageId, $remarksId, $notes));
    }

    /**
     * Bulk Update Status: the same stage / remark / notes for many Per Lot PRs.
     * Each value is optional (null = leave every PR as it is for that part);
     * Per Item PRs are skipped.
     *
     * @param  list<string>  $procIDs
     * @return array{stages: int, remarks: int, skipped: int} rows written, PRs skipped
     */
    public function lots(array $procIDs, ?int $stageId, ?int $remarksId, ?string $notes): array
    {
        return DB::transaction(function () use ($procIDs, $stageId, $remarksId, $notes): array {
            $written = ['stages' => 0, 'remarks' => 0, 'skipped' => 0];

            foreach (Procurement::query()->whereIn('procID', $procIDs)->get(['procID', 'procurement_type']) as $procurement) {
                if ($procurement->procurement_type !== 'perLot') {
                    $written['skipped']++;

                    continue;
                }

                $result = $this->writeLot($procurement->procID, $stageId, $remarksId, $notes, keepBlank: true);
                $written['stages'] += (int) $result['stage'];
                $written['remarks'] += (int) $result['remark'];
            }

            return $written;
        });
    }

    /**
     * @return array{stage: bool, remark: bool} what was written
     */
    private function writeLot(string $procID, ?int $stageId, ?int $remarksId, ?string $notes, bool $keepBlank = false): array
    {
        $stage = false;
        $remark = false;

        if ($stageId !== null) {
            $current = PrLotPrstage::query()
                ->where('procID', $procID)->latest()
                ->orderByDesc('id')
                ->value('pr_stage_id');

            if ($current === null || $stageId !== (int) $current) {
                PrLotPrstage::query()->create([
                    'procID' => $procID,
                    'pr_stage_id' => $stageId,
                    'stage_history' => $current !== null ? (string) $current : null,
                ]);
                $stage = true;
            }
        }

        if ($remarksId !== null || ($notes !== null && $notes !== '')) {
            if ($keepBlank) {
                $last = PrLotRemark::query()
                    ->where('procID', $procID)
                    ->latest('remark_history')
                    ->orderByDesc('id')
                    ->first();
                $remarksId ??= $last?->remarks_id;
                $notes = $notes === null || $notes === '' ? $last?->notes : $notes;
            }

            PrLotRemark::query()->create([
                'procID' => $procID,
                'remarks_id' => $remarksId,
                'notes' => $notes,
                'remark_history' => Date::now(),
            ]);
            $remark = true;
        }

        return ['stage' => $stage, 'remark' => $remark];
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
                $result = $this->writeItem($procurement->procID, $item->prItemID, $value['stage_id'], $value['remarks_id'], $value['notes']);
                $stages += (int) $result['stage'];
                $remarks += (int) $result['remark'];
            }

            return ['stages' => $stages, 'remarks' => $remarks];
        });
    }

    /**
     * @return array{stage: bool, remark: bool} what was written
     */
    private function writeItem(string $procID, string $prItemID, ?int $stageId, ?int $remarksId, ?string $notes): array
    {
        $stage = false;
        $remark = false;

        if ($stageId !== null) {
            $current = PrItemPrstage::query()
                ->where('procID', $procID)
                ->where('prItemID', $prItemID)->latest()
                ->orderByDesc('id')
                ->value('pr_stage_id');

            if ($current === null || $stageId !== (int) $current) {
                PrItemPrstage::query()->create([
                    'procID' => $procID,
                    'prItemID' => $prItemID,
                    'pr_stage_id' => $stageId,
                    'stage_history' => $current !== null ? (string) $current : null,
                ]);
                $stage = true;
            }
        }

        if ($remarksId !== null || ($notes !== null && $notes !== '')) {
            // Per Item saves only through Bulk Edit and the row's pencil.
            $last = PrItemRemark::query()
                ->where('prItemID', $prItemID)
                ->latest('remark_history')
                ->orderByDesc('id')
                ->first();
            $remarksId ??= $last?->remarks_id;
            $notes = $notes === null || $notes === '' ? $last?->notes : $notes;

            PrItemRemark::query()->create([
                'procID' => $procID,
                'prItemID' => $prItemID,
                'remarks_id' => $remarksId,
                'notes' => $notes,
                'remark_history' => Date::now(),
            ]);
            $remark = true;
        }

        return ['stage' => $stage, 'remark' => $remark];
    }
}
