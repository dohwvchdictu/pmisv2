<?php

namespace App\Actions\ModeOfProcurement;

use App\Actions\Pmu\ForwardToSupply;
use App\Models\Pmu;
use App\Models\PmuPo;
use App\Models\PostProcurement;
use App\Models\PrLotPrstage;
use App\Models\PrLotRemark;
use App\Models\Procurement;
use App\Support\Mop\MopRules;
use App\Support\Mop\SaveFailure;
use Carbon\CarbonInterface;
use Illuminate\Support\Facades\DB;

/**
 * v1 ModeOfProcurementPerLotPage::forwardToPmu(): stage 7 (Forwarded to
 * PMU) for a Per Lot PR, the PMU record of its Notice of Award and the PMU
 * PO's deadline.
 *
 *   latest stage is 7   its date (and previous-stage history) is updated
 *   otherwise           a stage 7 row is added, with an "Awarded" remark
 *   either way          pmus (by NOA number) gets the date; pmu_po gets the
 *                       PO date deadline (10 days after the supplier got the
 *                       NOA, weekends moved back to Friday)
 */
final class ForwardLotToPmu
{
    public const int STAGE = 7;

    /** v1 remarks id 1 = Awarded. */
    private const int AWARDED = 1;

    /**
     * @return array{title: string, text: string, updated: bool} updated: the PR was already at stage 7 and only its date changed
     */
    public function handle(Procurement $procurement, CarbonInterface $at): array
    {
        $procID = (string) $procurement->procID;

        return SaveFailure::guard(
            fn (): array => $this->forward($procID, $at),
            SaveFailure::FORWARD,
            'Failed to forward to PMU. Please try again.',
            'Forward to PMU failed',
            ['procID' => $procID],
        );
    }

    /**
     * @return array{title: string, text: string, updated: bool}
     */
    private function forward(string $procID, CarbonInterface $at): array
    {
        return DB::transaction(function () use ($procID, $at): array {
            $latest = PrLotPrstage::query()->where('procID', $procID)->latest()->orderByDesc('id')->first();

            if ($latest instanceof PrLotPrstage && (int) $latest->pr_stage_id === self::STAGE) {
                $previous = PrLotPrstage::query()->where('procID', $procID)->where('id', '<', $latest->getKey())
                    ->latest()->orderByDesc('id')->first();
                $latest->update([
                    'stage_history' => $previous instanceof PrLotPrstage ? (string) $previous->pr_stage_id : null,
                    'actual_date_forwarded' => $at,
                ]);
                $this->pmu($procID, $at);

                return ['title' => 'Date Updated!', 'text' => 'Actual date forwarded has been updated for this PMU record.', 'updated' => true];
            }

            // v2: a PR already Forwarded to Supply stays there; only the PMU date
            // and its stage 7 row change (v1 added a new stage 7 row on top).
            if ($latest instanceof PrLotPrstage && (int) $latest->pr_stage_id === ForwardToSupply::STAGE) {
                PrLotPrstage::query()->where('procID', $procID)->where('pr_stage_id', self::STAGE)
                    ->latest()->orderByDesc('id')->first()?->update(['actual_date_forwarded' => $at]);
                $this->pmu($procID, $at);

                return ['title' => 'Date Updated!', 'text' => 'Actual date forwarded has been updated for this PMU record.', 'updated' => true];
            }

            PrLotPrstage::query()->create([
                'procID' => $procID,
                'pr_stage_id' => self::STAGE,
                'stage_history' => $latest instanceof PrLotPrstage ? (string) $latest->pr_stage_id : null,
                'actual_date_forwarded' => $at,
            ]);
            PrLotRemark::query()->create([
                'procID' => $procID,
                'remarks_id' => self::AWARDED,
                'notes' => null,
                'remark_history' => now(),
            ]);
            $this->pmu($procID, $at);

            return ['title' => 'Forwarded to PMU!', 'text' => 'Procurement has been successfully forwarded to PMU.', 'updated' => false];
        });
    }

    private function pmu(string $procID, CarbonInterface $at): void
    {
        $post = PostProcurement::query()->where('ref_id', $procID)->first();
        if (! $post instanceof PostProcurement || ! MopRules::hasValue($post->notice_of_award_number)) {
            return;
        }

        $pmu = Pmu::query()->updateOrCreate(
            ['notice_of_award_number' => $post->notice_of_award_number],
            ['date_forwarded' => $at],
        );

        $deadline = MopRules::poDateDeadline($post->date_receipt_of_supplier_noa);
        if ($deadline !== null) {
            PmuPo::query()->updateOrCreate(
                ['pmu_id' => $pmu->getKey(), 'ref_id' => $procID],
                ['po_date_deadline' => $deadline],
            );
        }
    }
}
