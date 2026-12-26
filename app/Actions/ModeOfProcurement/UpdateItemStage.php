<?php

namespace App\Actions\ModeOfProcurement;

use App\Models\PostProcurement;
use App\Models\PrItemPrstage;
use App\Models\PrItemRemark;
use App\Support\Mop\MopRules;
use Illuminate\Support\Facades\DB;

/**
 * v1 ModeOfProcurementPerItemPage's automatic stage updates, per PR item
 * (recordAutoStageForPrItem() and the three autoUpdateStageFor*PerItem()
 * methods). Each item is judged by its current mode (highest mode_order)
 * only:
 *
 *   mode picked     Mode 2 → 3, Modes 3–6 → 31, Modes 7–24 → 32; these
 *                   placeholders never replace a data-derived stage
 *   current is SVP  15 resolution (MOP), 29 canvass, 16 abstract, 8 award
 *                   resolution, 17 NOA + supplier (highest wins; may go down)
 *   current is bid  4 pre-bid conference (never moves an item down)
 *
 * Award details count only for an item whose current mode opens the Post
 * tab (v1 kept them only for those). Stage 7 is never replaced; each new
 * stage adds an "Ongoing" remark.
 */
final class UpdateItemStage
{
    private const array PLACEHOLDERS = [1, 3, 31, 32];

    /** v1 remarks id 3 = Ongoing. */
    private const int ONGOING = 3;

    /**
     * After the modes are saved (v1 saveTab1()).
     *
     * @param  array<string, array<string, mixed>>  $current  each item's current row, by prItemID
     */
    public function afterModes(string $procID, array $current): void
    {
        foreach ($current as $prItemID => $row) {
            $modeId = MopRules::modeId($row) ?? 0;
            $target = match (true) {
                $modeId === 2 => 3,
                MopRules::isBidding($modeId) => 31,
                MopRules::isSvp($modeId) => 32,
                default => null,
            };
            if ($target !== null) {
                $this->record($procID, (string) $prItemID, $target, placeholder: true);
            }
        }

        $this->afterPost($procID, $current);
    }

    /**
     * After the award details are saved (v1 savePost()): the SVP and the
     * bidding updates.
     *
     * @param  array<string, array<string, mixed>>  $current
     */
    public function afterPost(string $procID, array $current): void
    {
        $eligible = array_keys(array_filter($current, MopRules::itemPostEligible(...)));
        $posts = $eligible === [] ? collect() : PostProcurement::query()->whereIn('ref_id', $eligible)->get()->keyBy('ref_id');

        foreach ($current as $prItemID => $row) {
            $post = $posts->get((string) $prItemID);
            $this->fromSvp($procID, (string) $prItemID, $row, $post instanceof PostProcurement ? $post : null);
        }

        foreach ($current as $prItemID => $row) {
            if (MopRules::isBidding(MopRules::modeId($row)) && MopRules::hasValue($row['pre_bid_conf'] ?? null)) {
                $this->record($procID, (string) $prItemID, 4, placeholder: false, allowDowngrade: false);
            }
        }
    }

    /**
     * @param  array<string, mixed>  $row
     */
    private function fromSvp(string $procID, string $prItemID, array $row, ?PostProcurement $post): void
    {
        if (! MopRules::isSvp(MopRules::modeId($row))) {
            return;
        }

        $target = null;
        if (MopRules::hasValue($row['resolution_number_mop'] ?? null)) {
            $target = 15;
        }
        if (MopRules::hasValue($row['canvass_date'] ?? null)) {
            $target = 29;
        }
        if (MopRules::hasValue($row['abstract_of_canvass_date'] ?? null)) {
            $target = 16;
        }
        if ($post instanceof PostProcurement && MopRules::hasValue($post->resolution_award_number) && MopRules::hasValue($post->resolution_award_date)) {
            $target = 8;
        }
        if ($post instanceof PostProcurement && MopRules::hasValue($post->notice_of_award) && ! empty($post->supplier_id)) {
            $target = 17;
        }

        if ($target !== null) {
            $this->record($procID, $prItemID, $target, placeholder: false);
        }
    }

    /**
     * v1 recordAutoStageForPrItem().
     */
    private function record(string $procID, string $prItemID, int $target, bool $placeholder, bool $allowDowngrade = true): void
    {
        $latest = PrItemPrstage::query()->where('procID', $procID)->where('prItemID', $prItemID)
            ->latest()->orderByDesc('id')->first();
        $current = $latest instanceof PrItemPrstage ? (int) $latest->pr_stage_id : null;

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

        DB::transaction(function () use ($procID, $prItemID, $target, $current): void {
            PrItemPrstage::query()->create([
                'procID' => $procID,
                'prItemID' => $prItemID,
                'pr_stage_id' => $target,
                'stage_history' => $current !== null ? (string) $current : null,
            ]);
            PrItemRemark::query()->create([
                'procID' => $procID,
                'prItemID' => $prItemID,
                'remarks_id' => self::ONGOING,
                'notes' => null,
                'remark_history' => now(),
            ]);
        });
    }
}
