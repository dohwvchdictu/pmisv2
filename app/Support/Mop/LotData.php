<?php

namespace App\Support\Mop;

use App\Actions\Pmu\CorrectNoaNumber;
use App\Models\BidSchedule;
use App\Models\ModeOfProcurement;
use App\Models\MopLot;
use App\Models\PostProcurement;
use App\Models\PrLotPrstage;
use App\Models\Procurement;
use App\Models\PrSvp;
use App\Models\Supplier;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Date;

/**
 * A Per Lot PR's mode rows and award details as the Update per Lot page
 * shows them (v1 loadPerLotData() and loadPostProcurementData()).
 */
final class LotData
{
    /**
     * The Update per Lot modal's data for one Per Lot PR (v1
     * ModeOfProcurementPerLotPage mount()): the modes, the award details and
     * the Forward to PMU state.
     *
     * @return array<string, mixed>
     */
    public static function page(Procurement $procurement): array
    {
        $procID = (string) $procurement->procID;
        $post = PostProcurement::query()->where('ref_id', $procID)->first();
        $stage7 = PrLotPrstage::query()->where('procID', $procID)->where('pr_stage_id', 7);

        return [
            'procurement' => [
                'procID' => $procID,
                'pr_number' => $procurement->pr_number,
                'procurement_program_project' => $procurement->procurement_program_project,
                'abc' => $procurement->abc === null ? null : (float) $procurement->abc,
            ],
            'rows' => self::rows($procID),
            'post' => self::post($post),
            'hasPost' => $post instanceof PostProcurement,
            'canForward' => self::canForward($post),
            'noaLocked' => CorrectNoaNumber::lockedFor([$procID]) !== [],
            'forwarded' => (clone $stage7)->whereNotNull('actual_date_forwarded')->exists(),
            'forwardedAt' => self::dateTime((clone $stage7)->latest()->value('actual_date_forwarded'), 'M j, Y g:i A'),
            'forwardDefault' => self::dateTime((clone $stage7)->value('actual_date_forwarded'), 'Y-m-d\TH:i')
                ?? now()->format('Y-m-d\TH:i'),
            'modes' => ModeOfProcurement::query()->orderBy('id')->get(['id', 'modeofprocurements', 'is_active'])
                ->map(fn (ModeOfProcurement $m): array => ['id' => $m->id, 'name' => (string) $m->modeofprocurements, 'active' => (bool) $m->getAttribute('is_active')])->all(),
            'suppliers' => Supplier::query()->get(['id', 'name', 'is_active'])
                ->map(fn (Supplier $s): array => ['id' => $s->id, 'name' => (string) $s->name, 'active' => (bool) $s->getAttribute('is_active')])->all(),
        ];
    }

    private static function dateTime(mixed $value, string $format): ?string
    {
        return is_string($value) && $value !== '' ? Date::parse($value)->format($format) : null;
    }

    /**
     * The PR's modes, oldest first, each with its schedule fields.
     *
     * @return list<array<string, mixed>>
     */
    public static function rows(string $procID): array
    {
        return self::rowsFor([$procID])[$procID] ?? [];
    }

    /**
     * rows() for several PRs at once (the Bulk Edit page): three queries in
     * all, not three per PR. A PR without a mode is left out.
     *
     * @param  list<string>  $procIDs
     * @param  bool  $philgepsFallback  Update per Lot (v1 per-lot buildScheduleMap()) lets an
     *                                  SVP row's PhilGEPS / Ads fall back to the bid schedule;
     *                                  Bulk Edit per Lot's own map does not (user, 2026-12-10: follow v1)
     * @return array<string, list<array<string, mixed>>>
     */
    public static function rowsFor(array $procIDs, bool $philgepsFallback = true): array
    {
        if ($procIDs === []) {
            return [];
        }

        $byProc = MopLot::query()->whereIn('procID', $procIDs)->orderBy('mode_order')->get()->groupBy('procID');
        $uids = $byProc->flatten()->pluck('uid')->filter()->unique()->all();

        // v1 keys both by mop_uid; with several, the last one wins.
        $key = fn (Model $schedule): string => $schedule->getAttribute('ref_id').'|'.$schedule->getAttribute('mop_uid');
        $bids = $uids === [] ? collect() : BidSchedule::query()->whereIn('ref_id', $procIDs)->whereIn('mop_uid', $uids)->get()->keyBy($key);
        $svps = $uids === [] ? collect() : PrSvp::query()->whereIn('ref_id', $procIDs)->whereIn('mop_uid', $uids)->get()->keyBy($key);

        $result = [];
        foreach ($byProc as $procID => $mops) {
            $result[(string) $procID] = array_values($mops->map(function (MopLot $mop, int $index) use ($bids, $svps, $procID, $philgepsFallback): array {
                $bid = $bids->get($procID.'|'.$mop->uid);
                $svp = $svps->get($procID.'|'.$mop->uid);
                $row = [
                    'id' => $mop->id,
                    'uid' => (string) $mop->uid,
                    'mode_of_procurement_id' => (int) $mop->mode_of_procurement_id,
                    'mode_order' => (int) ($mop->mode_order ?? $index + 1),
                ];

                foreach (MopRules::SCHEDULE_FIELDS as $field) {
                    // v1 buildScheduleMap(): when the mode has a pr_svps row, its SVP
                    // fields replace the bid schedule's; only PhilGEPS / Ads fall back
                    // to the bid schedule when empty (user, 2026-12-10: follow v1).
                    $value = match (true) {
                        ! $svp instanceof PrSvp || ! in_array($field, MopRules::SVP_FIELDS, true) => $bid?->getAttribute($field),
                        $philgepsFallback && in_array($field, ['philgeps_posting_ref_no', 'ads_post_ib'], true) => $svp->getAttribute($field) ?? $bid?->getAttribute($field),
                        default => $svp->getAttribute($field),
                    };
                    $row[$field] = self::cell($field, $value);
                }

                return $row;
            })->all());
        }

        return $result;
    }

    /**
     * The award fields for the Post tab; the amount with thousands commas.
     *
     * @return array<string, string|int|null>
     */
    public static function post(?PostProcurement $post): array
    {
        $date = fn (mixed $v): ?string => is_string($v) && $v !== '' ? substr($v, 0, 10) : null;

        return [
            'resolution_award_number' => $post?->resolution_award_number,
            'resolution_award_date' => $date($post?->resolution_award_date),
            'notice_of_award_number' => $post?->notice_of_award_number,
            'notice_of_award' => $date($post?->notice_of_award),
            'awarded_amount' => MopRules::hasValue($post?->awarded_amount) ? number_format((float) $post?->awarded_amount, 2, '.', ',') : null,
            'philgeps_notice_of_award_no' => $post?->philgeps_notice_of_award_no,
            'philgeps_posting_of_award' => $date($post?->philgeps_posting_of_award),
            'supplier_id' => $post?->supplier_id === null ? null : (int) $post->supplier_id,
            'date_receipt_of_supplier_noa' => $date($post?->date_receipt_of_supplier_noa),
        ];
    }

    /** v1 canForwardToPmu: the seven saved award fields are all filled. */
    public static function canForward(?PostProcurement $post): bool
    {
        if (! $post instanceof PostProcurement) {
            return false;
        }

        return array_all(
            ['resolution_award_number', 'resolution_award_date', 'notice_of_award_number', 'notice_of_award', 'awarded_amount', 'supplier_id', 'date_receipt_of_supplier_noa'],
            fn (string $field): bool => MopRules::hasValue($post->getAttribute($field)),
        );
    }

    /** A schedule value as the page shows it (dates as Y-m-d). */
    public static function cell(string $field, mixed $value): ?string
    {
        if ($value === null) {
            return null;
        }
        $value = $value instanceof \DateTimeInterface ? $value->format('Y-m-d') : (is_scalar($value) ? (string) $value : null);

        return $value !== null && in_array($field, MopRules::DATE_FIELDS, true) ? substr($value, 0, 10) : $value;
    }
}
