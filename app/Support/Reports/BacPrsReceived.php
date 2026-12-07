<?php

namespace App\Support\Reports;

use App\Models\BidSchedule;
use App\Models\MopItem;
use App\Models\PmuPo;
use App\Models\PostProcurement;
use App\Models\PrItem;
use App\Models\Procurement;
use Illuminate\Support\Collection;

/**
 * v1's PR's Received (Category A / B) report: 27 columns, on the page
 * (bac-prs-received(-b)-page.blade.php) and in the Excel files
 * (BacPrsReceived(B)Export).
 *
 * Rows: Category A's page lists PRs; Category B's page and both exports
 * list a Per Item PR's items instead of the PR. v1's small differences
 * between the four are kept: the export column order (CAT A puts Current
 * Mode before Remarks), how Immediate Date Needed is written, and what a
 * CAT A export item row takes from its PR (remark, award, PO).
 */
final class BacPrsReceived
{
    public const array BIDDING = [2, 3, 4, 5, 6];

    /**
     * Page columns: key => [heading, kind, empty text].
     */
    private const array PAGE = [
        'pr_number' => ['PR Number', 'pr', null],
        'ib_no' => ['IB No', 'ib', 'N/A'],
        'project' => ['Procurement Program / Project', 'project', null],
        'date_received' => ['Date Received', 'text', 'N/A'],
        'dtrack' => ['DTrack No', 'dtrack', 'N/A'],
        'division' => ['Division', 'wrap', 'N/A'],
        'cluster' => ['Unit / Cluster', 'wrap', 'N/A'],
        'category' => ['Category', 'wrap', 'N/A'],
        'end_user' => ['End-User', 'wrap', 'N/A'],
        'category_venue' => ['Category / Venue', 'wrap', 'N/A'],
        'immediate_date_needed' => ['Immediate Date Needed', 'wrap', 'N/A'],
        'date_needed' => ['Date Needed', 'wrap', 'N/A'],
        'fund_source' => ['Fund Source', 'wrap', 'N/A'],
        'fund_source_group' => ['Fund Source Group', 'wrap', 'N/A'],
        'abc' => ['ABC Amount', 'money', null],
        'approved_ppmp' => ['Approved PPMP', 'ppmp', 'N/A'],
        'epa' => ['EPA', 'epa', null],
        'stage' => ['Procurement Stage', 'stage', 'No Stage'],
        'remark' => ['Remarks', 'remark', 'N/A'],
        'mode' => ['Current Mode', 'mode', 'No Mode'],
        'awarded_amount' => ['Awarded Amount', 'money', 'N/A'],
        'supplier' => ['Supplier', 'wrap', 'N/A'],
        'date_forwarded_to_pmu' => ['Date Forwarded to PMU', 'text', 'N/A'],
        'po_date' => ['PO Date', 'text', 'N/A'],
        'contract_signing' => ['Contract Signing', 'text', 'N/A'],
        'ntp' => ['NTP', 'text', 'N/A'],
        'date_forwarded_to_supply' => ['Date Forwarded to Supply', 'text', 'N/A'],
    ];

    /**
     * The page's column list.
     *
     * @return list<array{key: string, label: string, kind: string, empty: string|null}>
     */
    public static function columns(): array
    {
        $columns = [];
        foreach (self::PAGE as $key => [$label, $kind, $empty]) {
            $columns[] = ['key' => $key, 'label' => $label, 'kind' => $kind, 'empty' => $empty];
        }

        return $columns;
    }

    /**
     * The export's column keys in v1's order.
     *
     * @return list<string>
     */
    public static function exportKeys(string $category): array
    {
        $keys = array_keys(self::PAGE);
        if ($category === 'A') {
            // v1 CAT A export: Procurement Stage, Current Mode, Remarks.
            $keys = [...array_slice($keys, 0, 18), 'mode', 'remark', ...array_slice($keys, 20)];
        }

        return $keys;
    }

    /**
     * @return list<string>
     */
    public static function headings(string $category): array
    {
        return array_map(fn (string $key): string => match (true) {
            $key === 'project' && $category === 'B' => 'Description',
            default => self::PAGE[$key][0],
        }, self::exportKeys($category));
    }

    /**
     * The IB numbers' bid schedules and the PMU POs of a page (or chunk) of PRs.
     *
     * @param  iterable<Procurement>  $procurements
     */
    public static function context(iterable $procurements): PrsReceivedContext
    {
        $procIds = [];
        $lotIds = [];
        $lotUids = [];
        $itemIds = [];
        foreach ($procurements as $p) {
            $procIds[] = (string) $p->procID;
            if ($p->procurement_type === 'perLot') {
                $lotIds[] = (string) $p->procID;
                $uid = Pmr::latest($p->mopLots)?->uid;
                if ($uid) {
                    $lotUids[] = $uid;
                }
            } else {
                foreach ($p->pr_items as $item) {
                    $itemIds[] = (string) $item->prItemID;
                }
            }
        }

        // v1 keys schedules by "ref_mopUid"; with several, the last one wins.
        $key = fn (BidSchedule $b): string => $b->ref_id.'_'.$b->mop_uid;
        $lotBids = $lotIds === [] || $lotUids === [] ? new Collection
            : BidSchedule::query()->whereIn('mop_uid', $lotUids)->whereIn('ref_id', $lotIds)->get()->keyBy($key);
        $itemBids = $itemIds === [] ? new Collection
            : BidSchedule::query()->whereIn('ref_id', $itemIds)->get()->keyBy($key);

        // The PR's own PO (CAT A item rows read it too) and each item's PO.
        $allIds = [...$procIds, ...$itemIds];
        $pos = $allIds === [] ? new Collection
            : PmuPo::query()->whereIn('ref_id', $allIds)->get()->keyBy(fn (PmuPo $po): string => (string) $po->ref_id);

        return new PrsReceivedContext($lotBids->union($itemBids), $pos);
    }

    /**
     * The page's rows of a PR: CAT A one per PR, CAT B one per item of a Per Item PR.
     *
     * @return list<array<string, mixed>>
     */
    public static function pageRows(Procurement $p, PrsReceivedContext $ctx, string $category): array
    {
        if ($category === 'B' && $p->procurement_type !== 'perLot') {
            return array_values($p->pr_items->map(fn (PrItem $item): array => [
                ...self::itemValues($p, $item, $ctx, own: true),
                'immediate_date_needed' => self::dateOrText($p->immediate_date_needed),
            ])->all());
        }

        return [[
            ...self::prValues($p, $ctx),
            'immediate_date_needed' => self::dateOrText($p->immediate_date_needed),
        ]];
    }

    /**
     * The export's rows of a PR (a Per Item PR: one per item), in v1's
     * column order, with v1's "N/A" / "No Stage" for empty cells.
     *
     * @return list<list<mixed>>
     */
    public static function exportRows(Procurement $p, PrsReceivedContext $ctx, string $category): array
    {
        // CAT A writes Immediate Date Needed as entered; CAT B as a date.
        $immediate = $category === 'B' ? self::dateOrText($p->immediate_date_needed) : self::text($p->immediate_date_needed);

        $rows = $p->procurement_type === 'perLot'
            ? [self::prValues($p, $ctx)]
            : array_values($p->pr_items->map(fn (PrItem $item): array => self::itemValues($p, $item, $ctx, own: $category === 'B'))->all());

        return array_map(function (array $row) use ($category, $immediate): array {
            $row['immediate_date_needed'] = $immediate;

            return array_map(
                fn (string $key): mixed => $row[$key] ?? ($key === 'stage' ? 'No Stage' : 'N/A'),
                self::exportKeys($category),
            );
        }, $rows);
    }

    /**
     * A PR's own row.
     *
     * @return array<string, mixed>
     */
    private static function prValues(Procurement $p, PrsReceivedContext $ctx): array
    {
        $mop = $p->procurement_type === 'perLot' ? Pmr::latest($p->mopLots) : null;
        $ib = null;
        if ($mop !== null && in_array((int) $mop->mode_of_procurement_id, self::BIDDING, true)) {
            $ib = self::text($ctx->bids->get($p->procID.'_'.$mop->uid)?->ib_number);
        }

        return [
            ...self::common($p, $ctx->pos->get((string) $p->procID), $p->postProcurement),
            'ib_no' => $ib,
            'project' => $p->procurement_program_project,
            'abc' => (float) ($p->abc ?? 0),
            'stage' => $p->currentPrStage?->procurementStage?->procurementstage,
            'remark' => $p->currentLotRemark?->remark?->remarks,
            'mode' => $mop?->modeOfProcurement?->modeofprocurements,
        ];
    }

    /**
     * An item's row. With $own (CAT B) the item's own IB No, remark, award
     * and PO; without (v1's CAT A export) the PR's, and no IB No.
     *
     * @return array<string, mixed>
     */
    private static function itemValues(Procurement $p, PrItem $item, PrsReceivedContext $ctx, bool $own): array
    {
        $mops = $item->mopItems;
        // v1 CAT B skips the placeholder mode uid "MOP-1-1".
        if ($own) {
            $mops = $mops->filter(fn (MopItem $m): bool => $m->uid !== 'MOP-1-1')->values();
        }
        $mop = Pmr::latest($mops);
        $ib = null;
        if ($own && $mop !== null && in_array((int) $mop->mode_of_procurement_id, self::BIDDING, true)) {
            $ib = self::text($ctx->bids->get($item->prItemID.'_'.$mop->uid)?->ib_number);
        }

        $post = $own ? $item->postProcurement : $p->postProcurement;
        $po = $ctx->pos->get((string) ($own ? $item->prItemID : $p->procID));

        return [
            ...self::common($p, $po, $post),
            'ib_no' => $ib,
            'project' => $item->description,
            'abc' => (float) ($item->amount ?? 0),
            'stage' => $item->prstage?->stage?->procurementstage,
            'remark' => $own ? $item->currentItemRemark?->remark?->remarks : $p->currentLotRemark?->remark?->remarks,
            'mode' => $mop?->modeOfProcurement?->modeofprocurements,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private static function common(Procurement $p, ?PmuPo $po, ?PostProcurement $post): array
    {
        $ppmp = $p->approved_ppmp;

        return [
            'pr_number' => $p->pr_number,
            'date_received' => Pmr::date($p->date_receipt),
            'dtrack' => self::text($p->dtrack_no),
            'division' => $p->division?->divisions,
            'cluster' => $p->clusterCommittee?->clustercommittee,
            'category' => $p->category?->category,
            'end_user' => $p->endUser?->endusers,
            'category_venue' => self::text($p->category_venue),
            'date_needed' => self::text($p->date_needed),
            'fund_source' => $p->fundSource?->fundsources,
            'fund_source_group' => $p->fundSource?->fundSourceGroup?->name,
            // v1: "Yes" for 1, otherwise the stored value: the page shows "0", the
            // export's cell stays empty (Laravel Excel skips zeros).
            'approved_ppmp' => $ppmp === null ? null : ((int) $ppmp === 1 ? 'Yes' : $ppmp),
            'epa' => $p->early_procurement ? 'Yes' : 'No',
            'awarded_amount' => $post?->awarded_amount ? (float) $post->awarded_amount : null,
            'supplier' => $post?->supplier?->name,
            'date_forwarded_to_pmu' => Pmr::date($post?->pmu?->date_forwarded),
            'po_date' => Pmr::date($po?->po_date),
            'contract_signing' => Pmr::date($po?->contract_signing_date),
            'ntp' => Pmr::date($po?->notice_to_proceed_date),
            'date_forwarded_to_supply' => Pmr::date($po?->forwarded_to_supply_at),
        ];
    }

    /** v1: "M d, Y" when it reads as a date, otherwise the text as entered. */
    private static function dateOrText(mixed $value): ?string
    {
        return $value === null || $value === '' ? null : Pmr::date($value);
    }

    private static function text(mixed $value): ?string
    {
        return $value === null || $value === '' || ! is_scalar($value) ? null : (string) $value;
    }
}
