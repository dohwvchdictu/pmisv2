<?php

namespace App\Support\Reports;

use App\Models\BidSchedule;
use App\Models\PmuPo;
use App\Models\PrItem;
use App\Models\Procurement;
use App\Models\PrSvp;
use App\Models\Supply;
use App\Queries\ProcurementStatusIndexQuery;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Date;

/**
 * v1's Procurement Status Report (ProcurementStatusPage::buildRow(),
 * computeTotals() and ProcurementStatusExport): 23 columns per row, the
 * section totals and the summary.
 */
final class ProcurementStatus
{
    public const array BIDDING = [2, 3, 4, 5, 6];

    /** Categories whose items of PHP 50,000 or more count as Capital Outlay. */
    private const array CO_CATEGORIES = ['IT Peripherals/Equipment', 'Medical Equipment', 'Medical Devices'];

    /** The activity date columns, in order. */
    public const array DATES = [
        'pre_proc_conf', 'ads_post_ib', 'pre_bid_conf', 'eligibility', 'sub_open', 'bid_eval', 'post_qual',
        'notice_of_award', 'contract_signing', 'notice_to_proceed', 'delivery_completion', 'inspection_acceptance',
    ];

    public static function quarterName(int $quarter): string
    {
        return ['1st', '2nd', '3rd', '4th'][$quarter - 1] ?? (string) $quarter;
    }

    /**
     * The bid schedules and SVP rows of each PR's (or item's) latest mode,
     * and the Supply records of their PMU POs.
     *
     * @param  iterable<Procurement>  $procurements
     */
    public static function context(iterable $procurements, bool $completed): StatusContext
    {
        $uids = [];
        $poNos = [];
        foreach ($procurements as $p) {
            if ($p->procurement_type === 'perLot') {
                $uid = Pmr::latest($p->mopLots)?->uid;
                if ($uid) {
                    $uids[] = $uid;
                }
                foreach ($p->postProcurement?->pmu->pmuPos ?? [] as $po) {
                    $poNos[] = $po->po_contract_number;
                }

                continue;
            }

            foreach ($p->pr_items as $item) {
                $uid = Pmr::latest($item->mopItems)?->uid;
                if ($uid) {
                    $uids[] = $uid;
                }
                // v1 reads item POs' Supply in the completed section only.
                if ($completed && (int) ($item->prstage->pr_stage_id ?? 0) === 7) {
                    foreach ($item->postProcurement?->pmu->pmuPos ?? [] as $po) {
                        $poNos[] = $po->po_contract_number;
                    }
                }
            }
        }

        // v1 matches schedules by mode uid, keyed "ref_mopUid"; with several, the last one wins.
        $bids = $uids === [] ? new Collection
            : BidSchedule::query()->whereIn('mop_uid', $uids)->get()->keyBy(fn (BidSchedule $b): string => $b->ref_id.'_'.$b->mop_uid);
        $svps = $uids === [] ? new Collection
            : PrSvp::query()->whereIn('mop_uid', $uids)->get()->keyBy(fn (PrSvp $s): string => $s->ref_id.'_'.$s->mop_uid);
        $poNos = array_values(array_filter($poNos, fn (mixed $n): bool => is_string($n) && $n !== ''));
        $supplies = $poNos === [] ? new Collection
            : Supply::query()->whereIn('po_contract_number', $poNos)->with('supplyPos')->get()
                ->keyBy(fn (Supply $s): string => (string) $s->po_contract_number);

        return new StatusContext($bids, $svps, $supplies);
    }

    /**
     * A PR's rows in a section: a Per Lot PR is one row; a Per Item PR lists
     * all its items when completed, its items without stage 7 when on-going.
     *
     * @return list<array<string, mixed>>
     */
    public static function rows(Procurement $p, StatusContext $ctx, bool $completed, bool $export): array
    {
        if ($p->procurement_type === 'perLot') {
            return [self::row($p, null, $ctx, $export)];
        }

        $items = $completed
            ? $p->pr_items
            : $p->pr_items->filter(fn (PrItem $i): bool => (int) ($i->prstage->pr_stage_id ?? 0) !== 7);

        return array_values($items->map(fn (PrItem $item): array => self::row($p, $item, $ctx, $export))->all());
    }

    /**
     * v1 buildRow(). Dates are "M j, Y" on the page and "27-NOV-26" in the export.
     *
     * @return array<string, mixed>
     */
    private static function row(Procurement $p, ?PrItem $item, StatusContext $ctx, bool $export): array
    {
        $fmt = fn (mixed $d): ?string => $d === null || $d === ''
            ? null
            : ($export ? strtoupper(Date::parse(self::str($d))->format('d-M-y')) : Date::parse(self::str($d))->format('M j, Y'));

        $mop = $item instanceof PrItem ? Pmr::latest($item->mopItems) : Pmr::latest($p->mopLots);
        $modeId = (int) ($mop->mode_of_procurement_id ?? 0);
        $key = ($item instanceof PrItem ? $item->prItemID : $p->procID).'_'.($mop->uid ?? '');
        $bid = in_array($modeId, self::BIDDING, true) ? $ctx->bids->get($key) : null;
        $svp = $modeId >= 7 && $modeId <= 24 ? $ctx->svps->get($key) : null;

        $post = $item instanceof PrItem ? $item->postProcurement : $p->postProcurement;
        $po = $post?->pmu?->pmuPos->first();
        $supplyPo = $po instanceof PmuPo && $po->po_contract_number
            ? $ctx->supplies->get((string) $po->po_contract_number)?->supplyPos->first()
            : null;

        $abc = $item instanceof PrItem ? $item->amount : $p->abc;
        $abc = $abc === null ? null : (float) $abc;
        $contract = $post?->awarded_amount;
        $contract = $contract === null ? null : (float) $contract;

        // Capital Outlay: an equipment / device category and at least PHP 50,000.
        $category = (string) ($p->category->category ?? '');
        $co = $abc !== null && $abc >= 50000
            && collect(self::CO_CATEGORIES)->contains(fn (string $kw): bool => stripos($category, $kw) !== false);

        return [
            'proc_id' => (string) $p->procID,
            'code_pap' => $p->pr_number,
            'project' => $item instanceof PrItem ? ($item->description ?? '') : ($p->procurement_program_project ?? ''),
            'end_user' => $p->clusterCommittee->clustercommittee ?? '',
            'mode' => $mop?->modeOfProcurement->modeofprocurements ?? '',
            'pre_proc_conf' => $fmt($bid?->pre_proc_conference),
            'ads_post_ib' => $bid !== null ? $fmt($bid->ads_post_ib) : $fmt($svp?->ads_post_ib),
            'pre_bid_conf' => $fmt($bid?->pre_bid_conf),
            'eligibility' => $fmt($bid?->eligibility_check),
            'sub_open' => $fmt($bid?->sub_open_bids),
            'bid_eval' => $fmt($bid?->bid_evaluation_date),
            'post_qual' => $fmt($bid?->post_qualification_date),
            'notice_of_award' => $fmt($post?->notice_of_award),
            'contract_signing' => $fmt($po?->contract_signing_date),
            'notice_to_proceed' => $fmt($po?->notice_to_proceed_date),
            'delivery_completion' => $fmt($supplyPo?->delivery_completion),
            'inspection_acceptance' => $fmt($supplyPo?->date_of_acceptance),
            'fund_source' => $p->fundSource->fundsources ?? '',
            'abc_total' => $abc,
            'abc_mooe' => $abc === null ? null : ($co ? 0.0 : $abc),
            'abc_co' => $abc === null ? null : ($co ? $abc : 0.0),
            'contract_total' => $contract,
            'contract_mooe' => $contract === null ? null : ($co ? 0.0 : $contract),
            'contract_co' => $contract === null ? null : ($co ? $contract : 0.0),
        ];
    }

    /**
     * v1 computeTotals(), over every matching record (not one page). A Per
     * Item PR's item counts as completed only when its latest stage is 7;
     * its other items go to the on-going budget.
     *
     * @param  array{year: int, quarter: int, search?: string, end_user?: string, fund_source?: string, category?: string}  $filters
     * @return array{completed_abc: float, completed_contract: float, savings: float, ongoing_abc: float, completed_rows: int, ongoing_rows: int, total_abc: float, pct_completed: float, pct_ongoing: float}
     */
    public static function totals(array $filters): array
    {
        $completedAbc = 0.0;
        $completedContract = 0.0;
        $ongoingAbc = 0.0;
        $completedRows = 0;
        $ongoingRows = 0;

        $completed = ProcurementStatusIndexQuery::make($filters, 'completed')
            ->setEagerLoads([])->with(['pr_items.prstage', 'pr_items.postProcurement', 'postProcurement']);
        foreach ($completed->reorder()->lazyById(500, 'procurements.procID', 'procID') as $p) {
            if ($p->procurement_type === 'perLot') {
                $completedAbc += (float) ($p->abc ?? 0);
                $completedContract += (float) ($p->postProcurement->awarded_amount ?? 0);
                $completedRows++;

                continue;
            }
            foreach ($p->pr_items as $item) {
                if ((int) ($item->prstage->pr_stage_id ?? 0) === 7) {
                    $completedAbc += (float) ($item->amount ?? 0);
                    $completedContract += (float) ($item->postProcurement->awarded_amount ?? 0);
                    $completedRows++;
                } else {
                    $ongoingAbc += (float) ($item->amount ?? 0);
                    $ongoingRows++;
                }
            }
        }

        foreach (ProcurementStatusIndexQuery::make($filters, 'ongoing_all')->reorder()->lazyById(500, 'procurements.procID', 'procID') as $p) {
            if ($p->procurement_type === 'perLot') {
                $ongoingAbc += (float) ($p->abc ?? 0);
                $ongoingRows++;

                continue;
            }
            foreach ($p->pr_items as $item) {
                $ongoingAbc += (float) ($item->amount ?? 0);
                $ongoingRows++;
            }
        }

        // In cents: v1's float sums carried noise (e.g. 40372587.399999976).
        $completedAbc = round($completedAbc, 2);
        $completedContract = round($completedContract, 2);
        $ongoingAbc = round($ongoingAbc, 2);
        $total = round($completedAbc + $ongoingAbc, 2);

        return [
            'completed_abc' => $completedAbc,
            'completed_contract' => $completedContract,
            'savings' => round($completedAbc - $completedContract, 2),
            'ongoing_abc' => $ongoingAbc,
            'completed_rows' => $completedRows,
            'ongoing_rows' => $ongoingRows,
            'total_abc' => $total,
            'pct_completed' => $total > 0 ? $completedAbc / $total * 100 : 0.0,
            'pct_ongoing' => $total > 0 ? $ongoingAbc / $total * 100 : 0.0,
        ];
    }

    private static function str(mixed $value): string
    {
        return $value instanceof \DateTimeInterface ? $value->format('Y-m-d H:i:s') : (is_scalar($value) ? (string) $value : '');
    }
}
