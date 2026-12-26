<?php

namespace App\Actions\ModeOfProcurement;

use App\Actions\Pmu\ForwardToSupply;
use App\Models\Pmu;
use App\Models\PmuPo;
use App\Models\PostProcurement;
use App\Models\PrItemPrstage;
use App\Models\PrItemRemark;
use App\Support\Mop\ItemData;
use App\Support\Mop\MopRules;
use App\Support\Mop\SaveFailure;
use Carbon\CarbonInterface;
use Illuminate\Support\Facades\DB;

/**
 * v1 ModeOfProcurementPerItemPage::forwardToPmu(): stage 7 (Forwarded to
 * PMU) for each selected item, the PMU record of its Notice of Award and
 * its PMU PO.
 *
 *   latest stage is 7   its date (and previous-stage history) is updated
 *   otherwise           a stage 7 row is added, with an "Awarded" remark
 *   then                pmus (by NOA number) gets the date; pmu_po gets the
 *                       date ten days after the supplier got the NOA.
 *
 * That date is the deadline (po_date_deadline), as Update per Lot writes it. v1
 * wrote it to po_date here, over any PO date already entered in PMU.
 */
final class ForwardItemsToPmu
{
    public const int STAGE = 7;

    /** v1 remarks id 1 = Awarded. */
    private const int AWARDED = 1;

    /**
     * @param  list<string>  $prItemIDs
     * @return array{title: string, text: string, icon: string}
     */
    public function handle(string $procID, array $prItemIDs, CarbonInterface $at): array
    {
        $forwarded = 0;
        $updated = 0;
        $skipped = 0;

        // v1 wraps the forward in a try/catch: logged, "Forward Failed" toast
        // (user, 2026-12-10: follow v1, module-wide).
        SaveFailure::guard(
            function () use ($procID, $prItemIDs, $at, &$forwarded, &$updated, &$skipped): void {
                $this->forward($procID, $prItemIDs, $at, $forwarded, $updated, $skipped);
            },
            SaveFailure::FORWARD,
            'Failed to forward to PMU. Please try again.',
            'Forward to PMU (per item) failed',
            ['procID' => $procID],
        );

        $message = match (true) {
            $forwarded > 0 && $updated > 0 => "{$forwarded} procurement(s) forwarded and {$updated} updated.",
            $forwarded > 0 => "{$forwarded} procurement(s) successfully forwarded to PMU.",
            $updated > 0 => "Forwarded date updated for {$updated} procurement(s).",
            default => '',
        };
        if ($skipped > 0) {
            $message .= " {$skipped} item(s) skipped (incomplete post-procurement data).";
        }

        return $forwarded + $updated > 0
            ? ['title' => 'Forwarded to PMU!', 'text' => $message, 'icon' => 'success']
            : ['title' => 'No Items Forwarded', 'text' => $message !== '' ? $message : 'All selected items were skipped due to incomplete post-procurement data.', 'icon' => 'warning'];
    }

    /**
     * @param  list<string>  $prItemIDs
     */
    private function forward(string $procID, array $prItemIDs, CarbonInterface $at, int &$forwarded, int &$updated, int &$skipped): void
    {
        DB::transaction(function () use ($procID, $prItemIDs, $at, &$forwarded, &$updated, &$skipped): void {
            foreach ($prItemIDs as $id) {
                $latest = PrItemPrstage::query()->where('procID', $procID)->where('prItemID', $id)->latest()->orderByDesc('id')->first();

                if ($latest instanceof PrItemPrstage && (int) $latest->pr_stage_id === self::STAGE) {
                    $previous = PrItemPrstage::query()->where('procID', $procID)->where('prItemID', $id)
                        ->where('id', '<', $latest->getKey())->latest()->orderByDesc('id')->first();
                    $latest->update([
                        'stage_history' => $previous instanceof PrItemPrstage ? (string) $previous->pr_stage_id : null,
                        'actual_date_forwarded' => $at,
                    ]);
                    $updated++;

                    continue;
                }

                // v2: an item already Forwarded to Supply stays there (see ForwardLotToPmu).
                if ($latest instanceof PrItemPrstage && (int) $latest->pr_stage_id === ForwardToSupply::STAGE) {
                    PrItemPrstage::query()->where('procID', $procID)->where('prItemID', $id)->where('pr_stage_id', self::STAGE)
                        ->latest()->orderByDesc('id')->first()?->update(['actual_date_forwarded' => $at]);
                    $updated++;

                    continue;
                }

                PrItemPrstage::query()->create([
                    'procID' => $procID,
                    'prItemID' => $id,
                    'pr_stage_id' => self::STAGE,
                    'stage_history' => $latest instanceof PrItemPrstage ? (string) $latest->pr_stage_id : null,
                    'actual_date_forwarded' => $at,
                ]);
                PrItemRemark::query()->create([
                    'procID' => $procID,
                    'prItemID' => $id,
                    'remarks_id' => self::AWARDED,
                    'notes' => null,
                    'remark_history' => now(),
                ]);
                $forwarded++;
            }

            foreach ($prItemIDs as $id) {
                $post = PostProcurement::query()->where('ref_id', $id)->first();
                if (! ItemData::forwardable($post instanceof PostProcurement ? $post : null)) {
                    $skipped++;

                    continue;
                }
                /** @var PostProcurement $post */
                $pmu = Pmu::query()->updateOrCreate(
                    ['notice_of_award_number' => $post->notice_of_award_number],
                    ['date_forwarded' => $at],
                );
                $date = MopRules::poDateDeadline($post->date_receipt_of_supplier_noa);
                if ($date !== null) {
                    PmuPo::query()->updateOrCreate(['pmu_id' => $pmu->getKey(), 'ref_id' => $id], ['po_date_deadline' => $date]);
                }
            }
        });
    }
}
