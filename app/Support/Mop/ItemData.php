<?php

namespace App\Support\Mop;

use App\Actions\Pmu\CorrectNoaNumber;
use App\Models\BidSchedule;
use App\Models\ModeOfProcurement;
use App\Models\MopItem;
use App\Models\PostProcurement;
use App\Models\PrItem;
use App\Models\PrItemPrstage;
use App\Models\Procurement;
use App\Models\PrSvp;
use App\Models\Supplier;
use Illuminate\Support\Facades\Date;

/**
 * A Per Item PR's items, their modes and award details as the Update per
 * Item page shows them (v1 ModeOfProcurementPerItemPage loadPerItemData()
 * and loadPostProcurementData()).
 *
 * An item is one entry with its modes oldest first; the last mode is the
 * item's current one. v1 kept one flat list, newest first per item.
 */
final class ItemData
{
    /**
     * The Update per Item modal's data for one Per Item PR (v1
     * ModeOfProcurementPerItemPage mount()): the items with their modes, the
     * award details and the Forward to PMU state.
     *
     * @return array<string, mixed>
     */
    public static function page(Procurement $procurement): array
    {
        $procID = (string) $procurement->procID;
        $items = self::items($procID);
        $ids = array_column($items, 'prItemID');
        $posts = $ids === [] ? collect() : PostProcurement::query()->whereIn('ref_id', $ids)->get()->keyBy('ref_id');

        return [
            'procurement' => [
                'procID' => $procID,
                'pr_number' => $procurement->pr_number,
                'procurement_program_project' => $procurement->procurement_program_project,
                'abc' => $procurement->abc === null ? null : (float) $procurement->abc,
            ],
            'items' => $items,
            'posts' => self::posts($ids),
            'withPost' => $posts->keys()->map(fn (mixed $id): string => (string) $id)->values()->all(),
            'canForward' => $posts->filter(fn (PostProcurement $p): bool => self::canForward($p))->keys()->map(fn (mixed $id): string => (string) $id)->values()->all(),
            'forwarded' => self::forwarded($procID, $ids),
            'noaLocked' => CorrectNoaNumber::lockedFor($ids),
            'now' => now()->format('Y-m-d\TH:i'),
            'modes' => ModeOfProcurement::query()->orderBy('id')->get(['id', 'modeofprocurements', 'is_active'])
                ->map(fn (ModeOfProcurement $m): array => ['id' => $m->id, 'name' => (string) $m->modeofprocurements, 'active' => (bool) $m->getAttribute('is_active')])->all(),
            'suppliers' => Supplier::query()->get(['id', 'name', 'is_active'])
                ->map(fn (Supplier $s): array => ['id' => $s->id, 'name' => (string) $s->name, 'active' => (bool) $s->getAttribute('is_active')])->all(),
        ];
    }

    /**
     * The PR's items in item-number order, each with its modes oldest first.
     * An item without a mode gets one unsaved, empty row (v1 mapItemToRow()).
     *
     * @return list<array{prItemID: string, item_no: string|null, description: string|null, amount: float, modes: list<array<string, mixed>>}>
     */
    public static function items(string $procID): array
    {
        $prItems = PrItem::query()->where('procID', $procID)->orderBy('prItemID')->get()
            // v1: by the first number in item_no ("Item 10" after "Item 9").
            ->sortBy(fn (PrItem $item): int => preg_match('/\d+/', (string) $item->item_no, $m) === 1 ? (int) $m[0] : 0)
            ->values();
        $ids = array_values($prItems->map(fn (PrItem $item): string => (string) $item->prItemID)->all());

        $mops = MopItem::query()->where('procID', $procID)->orderBy('mode_order')->orderBy('id')->get()->groupBy('prItemID');
        $schedules = self::schedules($ids);

        return array_values($prItems->map(function (PrItem $item) use ($mops, $schedules): array {
            $id = (string) $item->prItemID;
            $modes = [];
            foreach ($mops->get($id, collect()) as $index => $mop) {
                /** @var MopItem $mop */
                $schedule = $schedules[$id][(string) $mop->uid] ?? [];
                $row = [
                    'id' => $mop->id,
                    'uid' => (string) $mop->uid,
                    'mode_of_procurement_id' => (int) $mop->mode_of_procurement_id,
                    'mode_order' => (int) ($mop->mode_order ?? $index + 1),
                ];
                foreach (MopRules::SCHEDULE_FIELDS as $field) {
                    $row[$field] = LotData::cell($field, $schedule[$field] ?? null);
                }
                $modes[] = $row;
            }

            if ($modes === []) {
                $modes[] = self::blankRow('new_'.$id, 1);
            }

            return [
                'prItemID' => $id,
                'item_no' => $item->item_no,
                'description' => $item->description,
                'amount' => (float) $item->amount,
                'modes' => $modes,
            ];
        })->all());
    }

    /**
     * items(), by prItemID.
     *
     * @return array<string, array{prItemID: string, item_no: string|null, description: string|null, amount: float, modes: list<array<string, mixed>>}>
     */
    public static function keyed(string $procID): array
    {
        $out = [];
        foreach (self::items($procID) as $item) {
            $out[$item['prItemID']] = $item;
        }

        return $out;
    }

    /**
     * @return array<string, mixed>
     */
    public static function blankRow(string $uid, int $order): array
    {
        $row = ['id' => null, 'uid' => $uid, 'mode_of_procurement_id' => null, 'mode_order' => $order];
        foreach (MopRules::SCHEDULE_FIELDS as $field) {
            $row[$field] = null;
        }

        return $row;
    }

    /**
     * Award details per item, as LotData::post() shapes them.
     *
     * @param  list<string>  $prItemIDs
     * @return array<string, array<string, string|int|null>>
     */
    public static function posts(array $prItemIDs): array
    {
        $posts = $prItemIDs === [] ? collect() : PostProcurement::query()->whereIn('ref_id', $prItemIDs)->get()->keyBy('ref_id');
        $out = [];
        foreach ($prItemIDs as $id) {
            $post = $posts->get($id);
            $out[$id] = LotData::post($post instanceof PostProcurement ? $post : null);
        }

        return $out;
    }

    /**
     * When each forwarded item was forwarded to PMU
     * (display and datetime-local input).
     *
     * @param  list<string>  $prItemIDs
     * @return array<string, array{at: string, input: string}>
     */
    public static function forwarded(string $procID, array $prItemIDs): array
    {
        $out = [];
        $stages = PrItemPrstage::query()->where('procID', $procID)->whereIn('prItemID', $prItemIDs)
            ->where('pr_stage_id', 7)->whereNotNull('actual_date_forwarded')->orderBy('id')->get();
        foreach ($stages as $stage) {
            $at = Date::parse((string) $stage->getRawOriginal('actual_date_forwarded'));
            // The latest stage 7 wins (v1 orders by id desc).
            $out[(string) $stage->prItemID] = ['at' => $at->format('M j, Y g:i A'), 'input' => $at->format('Y-m-d\TH:i')];
        }

        return $out;
    }

    /**
     * v1 canForwardToPmu: the seven award fields are filled.
     */
    public static function canForward(?PostProcurement $post): bool
    {
        return LotData::canForward($post);
    }

    /**
     * v1 openForwardModal()'s check: six award fields (the supplier's NOA
     * receipt date is not needed to forward).
     */
    public static function forwardable(?PostProcurement $post): bool
    {
        return $post instanceof PostProcurement && array_all(
            ['resolution_award_number', 'resolution_award_date', 'notice_of_award_number', 'notice_of_award', 'awarded_amount', 'supplier_id'],
            fn (string $field): bool => MopRules::hasValue($post->getAttribute($field)),
        );
    }

    /**
     * v1 buildScheduleMap(): bid schedules and SVP rows by item and mode uid.
     * An SVP row's PhilGEPS / Ads fall back to the bid schedule; its other
     * fields (resolution number included) replace the bid schedule's.
     *
     * @param  list<string>  $prItemIDs
     * @return array<string, array<string, array<string, mixed>>>
     */
    private static function schedules(array $prItemIDs): array
    {
        if ($prItemIDs === []) {
            return [];
        }

        $map = [];
        foreach (BidSchedule::query()->whereIn('ref_id', $prItemIDs)->orderBy('id')->get() as $bid) {
            $values = [];
            foreach (MopRules::BID_FIELDS as $field) {
                $values[$field] = $bid->getAttribute($field);
            }
            $map[(string) $bid->ref_id][(string) $bid->mop_uid] = $values;
        }

        foreach (PrSvp::query()->whereIn('ref_id', $prItemIDs)->orderBy('id')->get() as $svp) {
            $existing = $map[(string) $svp->ref_id][(string) $svp->mop_uid] ?? [];
            $map[(string) $svp->ref_id][(string) $svp->mop_uid] = [
                ...$existing,
                'philgeps_posting_ref_no' => $svp->philgeps_posting_ref_no ?? ($existing['philgeps_posting_ref_no'] ?? null),
                'ads_post_ib' => $svp->ads_post_ib ?? ($existing['ads_post_ib'] ?? null),
                'resolution_number_mop' => $svp->resolution_number_mop,
                'rfq_no' => $svp->rfq_no,
                'canvass_date' => $svp->canvass_date,
                'date_returned_of_canvass' => $svp->date_returned_of_canvass,
                'abstract_of_canvass_date' => $svp->abstract_of_canvass_date,
            ];
        }

        return $map;
    }
}
