<?php

namespace App\Actions\ModeOfProcurement;

use App\Models\PrLotPrstage;
use App\Models\PrLotRemark;
use App\Support\Mop\MopRules;
use Illuminate\Support\Facades\DB;

/**
 * v1 ModeOfProcurementPerLotPage's automatic stage updates after a save
 * (recordAutoStage() and the three autoUpdateStageFor*() methods).
 *
 *   mode picked     Mode 2 → 3 (For Pre-Procurement), Modes 3–6 → 31 (For
 *                   Bidding Schedule), Modes 7–24 → 32 (For Other Mode);
 *                   these placeholders never replace a data-derived stage
 *   SVP data        15 resolution (MOP), 29 canvass, 16 abstract, 8 award
 *                   resolution, 17 NOA + supplier (highest wins; may go down)
 *   bidding data    4 pre-bid conference (never moves a PR down)
 *
 * Stages 7 (Forwarded to PMU) and 14 (Forwarded to Supply) are never
 * replaced. Each new stage also adds an
 * "Ongoing" remark.
 */
final class UpdateLotStage
{
    /** Stages set from the mode alone. */
    private const array PLACEHOLDERS = [1, 3, 31, 32];

    /** v1 remarks id 3 = Ongoing. */
    private const int ONGOING = 3;

    /**
     * After the modes tab is saved (v1 saveTab1()).
     *
     * @param  list<array<string, mixed>>  $rows  oldest first
     * @param  array<string, mixed>|null  $post  the saved post_procurements row
     */
    public function afterModes(string $procID, array $rows, ?array $post): void
    {
        $this->fromMode($procID, $rows);
        $this->fromSvp($procID, $rows, $post);
        $this->fromBidding($procID, $rows);
    }

    /**
     * After the post tab is saved (v1 savePost()).
     *
     * @param  list<array<string, mixed>>  $rows
     * @param  array<string, mixed>|null  $post
     */
    public function afterPost(string $procID, array $rows, ?array $post): void
    {
        $this->fromSvp($procID, $rows, $post);
        $this->fromBidding($procID, $rows);
    }

    /**
     * @param  list<array<string, mixed>>  $rows
     */
    private function fromMode(string $procID, array $rows): void
    {
        if ($rows === []) {
            return;
        }

        // The current row: the highest mode_order.
        usort($rows, fn (array $a, array $b): int => ($b['mode_order'] ?? 0) <=> ($a['mode_order'] ?? 0));
        $modeId = MopRules::modeId($rows[0]) ?? 0;

        $target = match (true) {
            $modeId === 2 => 3,
            MopRules::isBidding($modeId) => 31,
            MopRules::isSvp($modeId) => 32,
            default => null,
        };

        if ($target !== null) {
            $this->record($procID, $target, placeholder: true);
        }
    }

    /**
     * @param  list<array<string, mixed>>  $rows
     * @param  array<string, mixed>|null  $post
     */
    private function fromSvp(string $procID, array $rows, ?array $post): void
    {
        $current = null;
        foreach ($rows as $row) {
            if (MopRules::isSvp(MopRules::modeId($row))) {
                $current = $row;
            }
        }
        if ($current === null) {
            return;
        }

        $target = null;
        if (MopRules::hasValue($current['resolution_number_mop'] ?? null)) {
            $target = 15;
        }
        if (MopRules::hasValue($current['canvass_date'] ?? null)) {
            $target = 29;
        }
        if (MopRules::hasValue($current['abstract_of_canvass_date'] ?? null)) {
            $target = 16;
        }
        if (MopRules::hasValue($post['resolution_award_number'] ?? null) && MopRules::hasValue($post['resolution_award_date'] ?? null)) {
            $target = 8;
        }
        if (MopRules::hasValue($post['notice_of_award'] ?? null) && ! empty($post['supplier_id'])) {
            $target = 17;
        }

        if ($target !== null) {
            $this->record($procID, $target, placeholder: false);
        }
    }

    /**
     * @param  list<array<string, mixed>>  $rows
     */
    private function fromBidding(string $procID, array $rows): void
    {
        $current = null;
        foreach ($rows as $row) {
            if (MopRules::isBidding(MopRules::modeId($row))) {
                $current = $row;
            }
        }

        if ($current !== null && MopRules::hasValue($current['pre_bid_conf'] ?? null)) {
            $this->record($procID, 4, placeholder: false, allowDowngrade: false);
        }
    }

    /**
     * v1 recordAutoStage().
     */
    private function record(string $procID, int $target, bool $placeholder, bool $allowDowngrade = true): void
    {
        $latest = PrLotPrstage::query()->where('procID', $procID)->latest()->orderByDesc('id')->first();
        $current = $latest instanceof PrLotPrstage ? (int) $latest->pr_stage_id : null;

        // v2: nor is 14 (Forwarded to Supply); v1 only protected 7.
        if (in_array($current, [7, 14, $target], true)) {
            return;
        }
        if ($placeholder && $current !== null && ! in_array($current, self::PLACEHOLDERS, true)) {
            return;
        }
        if (! $allowDowngrade && $current !== null && $current > $target) {
            return;
        }

        DB::transaction(function () use ($procID, $target, $current): void {
            PrLotPrstage::query()->create([
                'procID' => $procID,
                'pr_stage_id' => $target,
                'stage_history' => $current !== null ? (string) $current : null,
            ]);
            PrLotRemark::query()->create([
                'procID' => $procID,
                'remarks_id' => self::ONGOING,
                'notes' => null,
                'remark_history' => now(),
            ]);
        });
    }
}
