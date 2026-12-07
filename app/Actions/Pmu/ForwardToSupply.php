<?php

namespace App\Actions\Pmu;

use App\Models\Pmu;
use App\Models\PmuPo;
use App\Models\PrItem;
use App\Models\PrItemPrstage;
use App\Models\PrLotPrstage;
use App\Models\Supply;
use App\Support\PmuPoStatus;
use Carbon\CarbonInterface;
use Illuminate\Support\Facades\DB;

/**
 * v1 PmuEditPage::forwardToSupply(), for each selected PR / item whose PMU
 * PO is complete:
 *
 *   pmu_po    forwarded_to_supply_at = the date, manual_status = forwarded_to_supply
 *   stage 14  "Forwarded to Supply": a new pr_lot_prstage / pr_item_prstage
 *             row (stage_history = previous stage); when stage 14 is already
 *             the latest, that row's date and history are updated instead
 *   supplies  upserted by PO / Contract No. (date_forwarded = the date)
 */
final class ForwardToSupply
{
    public const int STAGE = 14;

    /**
     * @param  array<string, string>  $rowTypes  rowKey => 'lot' | 'item'
     */
    public function handle(Pmu $pmu, array $rowTypes, CarbonInterface $at): int
    {
        return DB::transaction(function () use ($pmu, $rowTypes, $at): int {
            $count = 0;

            foreach ($rowTypes as $rowKey => $type) {
                $po = PmuPo::query()->where('ref_id', $rowKey)->where('pmu_id', $pmu->getKey())->first();

                if (! $po instanceof PmuPo || ! PmuPoStatus::editComplete((object) $po->getAttributes())) {
                    continue;
                }

                $po->update(['forwarded_to_supply_at' => $at, 'manual_status' => 'forwarded_to_supply']);

                if ($type === 'item') {
                    $this->stageItem((string) $rowKey, $at);
                } else {
                    $this->stageLot((string) $rowKey, $at);
                }

                if (! empty($po->po_contract_number)) {
                    Supply::query()->updateOrCreate(
                        ['po_contract_number' => $po->po_contract_number],
                        ['date_forwarded' => $at],
                    );
                }

                $count++;
            }

            return $count;
        });
    }

    private function stageLot(string $procID, CarbonInterface $at): void
    {
        $latest = PrLotPrstage::query()->where('procID', $procID)->latest()->orderByDesc('id')->first();

        if ($latest instanceof PrLotPrstage && (int) $latest->pr_stage_id === self::STAGE) {
            $previous = PrLotPrstage::query()->where('procID', $procID)->where('id', '<', $latest->getKey())
                ->latest()->orderByDesc('id')->first();
            $latest->update([
                'stage_history' => $previous instanceof PrLotPrstage ? (string) $previous->pr_stage_id : null,
                'actual_date_forwarded' => $at,
            ]);

            return;
        }

        PrLotPrstage::query()->create([
            'procID' => $procID,
            'pr_stage_id' => self::STAGE,
            'stage_history' => $latest instanceof PrLotPrstage ? (string) $latest->pr_stage_id : null,
            'actual_date_forwarded' => $at,
        ]);
    }

    private function stageItem(string $prItemID, CarbonInterface $at): void
    {
        $latest = PrItemPrstage::query()->where('prItemID', $prItemID)->latest()->orderByDesc('id')->first();

        if ($latest instanceof PrItemPrstage && (int) $latest->pr_stage_id === self::STAGE) {
            $previous = PrItemPrstage::query()->where('prItemID', $prItemID)->where('id', '<', $latest->getKey())
                ->latest()->orderByDesc('id')->first();
            $latest->update([
                'stage_history' => $previous instanceof PrItemPrstage ? (string) $previous->pr_stage_id : null,
                'actual_date_forwarded' => $at,
            ]);

            return;
        }

        PrItemPrstage::query()->create([
            'procID' => PrItem::query()->where('prItemID', $prItemID)->value('procID'),
            'prItemID' => $prItemID,
            'pr_stage_id' => self::STAGE,
            'stage_history' => $latest instanceof PrItemPrstage ? (string) $latest->pr_stage_id : null,
            'actual_date_forwarded' => $at,
        ]);
    }
}
