<?php

namespace App\Support\Reports;

use App\Models\BidSchedule;
use App\Models\MopItem;
use App\Models\MopLot;
use App\Models\PmuPo;
use App\Models\PostProcurement;
use App\Models\PrItem;
use App\Models\Procurement;
use App\Models\PrSvp;
use App\Models\Supply;
use App\Models\SupplyPo;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Date;

/**
 * The 71 columns of v1's PMR (CAT A and CAT B), built the same way for the
 * pages (pmr-cat-a/b-page.blade.php) and the Excel files (PmrCatA/BExport).
 *
 * CAT A has one row per PR. Its page reads the mode of Per Lot PRs only (a
 * Per Item PR shows "Multiple" and no bidding / SVP dates); its export reads
 * every PR's lot modes. CAT B has one row per Per Lot PR and one row per item
 * of a Per Item PR, the same on the page and in the export.
 */
final class Pmr
{
    /** Bidding modes (v1 ids 2–6); SVP and the other modes are 7–24. */
    public const array BIDDING = [2, 3, 4, 5, 6];

    /**
     * key => [page heading, export heading, kind]. Kinds tell the page how to
     * draw a cell: text, wrap, pr, money, yes, epa, stage, remark, blank.
     */
    public const array COLUMNS = [
        'pr_number' => ['PR Number', 'PR Number', 'pr'],
        'ib_number' => ['IB Number', 'IB Number', 'text'],
        'np_no' => ['NP No.', 'NP No.', 'blank'],
        'project' => ['Procurement Program / Project', 'Procurement Program / Project', 'wrap'],
        'date_receipt' => ['Date Receipt', 'Date Receipt', 'text'],
        'bac' => ['RBAC/SBAC', 'RBAC/SBAC', 'text'],
        'dtrack' => ['DTRACK #', 'DTRACK #', 'text'],
        'unicode' => ['UniCode', 'UniCode', 'text'],
        'division' => ['Division', 'Division', 'wrap'],
        'cluster' => ['Cluster / Committee', 'Cluster / Committee', 'wrap'],
        'category' => ['Category', 'Category', 'wrap'],
        'venue_specific' => ['Venue (Specific)', 'Venue (Specific)', 'wrap'],
        'venue_province' => ['Venue (Province/HUC)', 'Venue (Province/HUC)', 'wrap'],
        'category_venue' => ['Category / Venue', 'Category / Venue', 'wrap'],
        'approved_ppmp' => ['w/ Approved PPMP', 'w/ Approved PPMP', 'yes'],
        'app_updated' => ['APP (Updated)', 'APP (Updated)', 'yes'],
        'immediate_date_needed' => ['Immediate Date Needed', 'Immediate Date Needed', 'text'],
        'date_needed' => ['Date Needed', 'Date Needed', 'text'],
        'end_user' => ['PMO / End-User', 'PMO / End-User', 'wrap'],
        'epa' => ['EPA', 'EPA', 'epa'],
        'fund_source' => ['Source of Funds', 'Source of Funds', 'wrap'],
        'expense_class' => ['Expense Class', 'Expense Class', 'text'],
        'abc' => ['ABC', 'ABC', 'money'],
        'mode' => ['Mode of Procurement', 'Mode of Procurement', 'wrap'],
        'abc_50k' => ['ABC <=> 50k', 'ABC <=> 50k', 'text'],
        'pre_proc_conference' => ['Pre-Proc Conference', 'Pre-Proc Conference', 'text'],
        'ads_post_ib' => ['Ads/Post of IB', 'Ads/Post of IB', 'text'],
        'pre_bid_conf' => ['Pre-bid Conf', 'Pre-bid Conf', 'text'],
        'eligibility_check' => ['Eligibility Check', 'Eligibility Check', 'text'],
        'sub_open_bids' => ['Sub/Open of Bids', 'Sub/Open of Bids', 'text'],
        'bidding1_date' => ['1st Bidding Date', '1st Bidding Date', 'text'],
        'bidding1_result' => ['1st Bidding Result', '1st Bidding Result', 'text'],
        'bidding2_date' => ['2nd Bidding Date', '2nd Bidding Date', 'text'],
        'bidding2_result' => ['2nd Bidding Result', '2nd Bidding Result', 'text'],
        'bid_evaluation_date' => ['Bid Evaluation Date', 'Bid Evaluation Date', 'text'],
        'post_qualification_date' => ['Post Qual Date', 'Post Qual Date', 'text'],
        'resolution_mop' => ['Resolution No. (Recom. Mode)', 'Resolution No. (Recom. Mode)', 'text'],
        'ntf_no' => ['NTF No.', 'NTF No.', 'blank'],
        'ntf_date' => ['NTF Bidding Date', 'NTF Bidding Date', 'blank'],
        'ntf_result' => ['NTF Bidding Result', 'NTF Bidding Result', 'blank'],
        'rfq_no' => ['RFQ No.', 'RFQ No.', 'text'],
        'canvass_date' => ['Canvass Date', 'Canvass Date', 'text'],
        'date_returned_of_canvass' => ['Date Returned of Canvass', 'Date Returned of Canvass', 'text'],
        'abstract_of_canvass_date' => ['Abstract of Canvass Date', 'Abstract of Canvass Date', 'text'],
        'resolution_award_date' => ['Date of BAC Resolution (Award)', 'Date of BAC Resolution (Award)', 'text'],
        'notice_of_award' => ['Notice of Award Date', 'Notice of Award Date', 'text'],
        'date_receipt_of_supplier_noa' => ['Date Receipt of Supplier (NOA)', 'Date Receipt of Supplier (NOA)', 'text'],
        'awarded_amount' => ['Awarded Amount', 'Awarded Amount', 'money'],
        'notice_of_award_number' => ['Award Notice Number', 'Award Notice Number', 'text'],
        'philgeps_posting_of_award' => ['Date of Posting of Award (PhilGEPS)', 'Date of Posting of Award (PhilGEPS)', 'text'],
        'supplier' => ['Supplier', 'Supplier', 'wrap'],
        'stage' => ['Procurement Stage', 'Procurement Stage', 'stage'],
        'remark' => ['Remarks (Status)', 'Remarks (Status)', 'remark'],
        'remark_notes' => ['Remarks (Notes)', 'Remarks (Notes)', 'wrap'],
        'reschedule_letter' => ['Reschedule / Cancellation Letter', 'Reschedule / Cancellation Letter', 'blank'],
        'date_forwarded_to_pmu' => ['Date Forwarded to PMU', 'Date Forwarded to PMU', 'text'],
        'philgeps_posting_ref_no' => ['PhilGEPS Posting Ref No.', 'PhilGEPS Posting Ref No.', 'text'],
        'contract_amount' => ['Contract Amount', 'Contract Amount', 'money'],
        'po_contract_number' => ['PO / Contract Number', 'PO / Contract Number', 'text'],
        'contract_signing_date' => ['Contract Signing / PO', 'Contract Signing / PO', 'text'],
        'notice_to_proceed_date' => ['Notice to Proceed', 'Notice to Proceed', 'text'],
        'delivery_completion' => ['Delivery / Completion', 'Delivery / Completion', 'text'],
        'date_of_acceptance' => ['Inspection & Acceptance', 'Inspection & Acceptance', 'text'],
        'list_invited_observers' => ['List of Invited Observers', 'List of Invited Observers', 'wrap'],
        'obsrvr_prebid_conf' => ['Observers (Pre-bid Conf)', 'Observers (Pre-bid Conf)', 'wrap'],
        'obsrvr_eligibility' => ['Observers (Eligibility)', 'Observers (Eligibility)', 'wrap'],
        'obsrvr_sub_open_of_bid' => ['Observers (Sub/Open)', 'Observers (Sub/Open)', 'wrap'],
        'obsrvr_bid' => ['Observers (Bid Eval)', 'Observers (Bid Eval)', 'wrap'],
        'obsrvr_post_qual' => ['Observers (Post Qual)', 'Observers (Post Qual)', 'wrap'],
        'delivery_acceptance' => ['Delivery/Completion/Acceptance (if applicable)', 'Delivery/Completion/Acceptance', 'blank'],
        'changes_from_app' => ['Remarks (Changes from APP)', 'Remarks (Changes from APP)', 'blank'],
    ];

    /**
     * The page's column list.
     *
     * @return list<array{key: string, label: string, kind: string}>
     */
    public static function columns(): array
    {
        $columns = [];
        foreach (self::COLUMNS as $key => [$label, , $kind]) {
            $columns[] = ['key' => $key, 'label' => $label, 'kind' => $kind];
        }

        return $columns;
    }

    /**
     * @return list<string>
     */
    public static function headings(): array
    {
        return array_values(array_map(fn (array $c): string => $c[1], self::COLUMNS));
    }

    /**
     * v1's lookups for a page (or chunk) of PRs: the bid schedules and SVP
     * rows of each PR's (CAT B Per Item: each item's) latest mode, its PMU PO
     * and the PO's Supply record.
     *
     * @param  iterable<Procurement>  $procurements
     */
    public static function context(iterable $procurements, string $category): PmrContext
    {
        $lotIds = [];
        $lotUids = [];
        $itemIds = [];
        $itemUids = [];

        foreach ($procurements as $p) {
            // CAT A reads every PR's lot modes; CAT B splits Per Lot and Per Item.
            if ($category === 'A' || $p->procurement_type === 'perLot') {
                $lotIds[] = (string) $p->procID;
                $uid = self::latest($p->mopLots)?->uid;
                if ($uid) {
                    $lotUids[] = $uid;
                }

                continue;
            }

            foreach ($p->pr_items as $item) {
                $itemIds[] = (string) $item->prItemID;
                $uid = self::latest($item->mopItems)?->uid;
                if ($uid) {
                    $itemUids[] = $uid;
                }
            }
        }

        $bids = self::bids($lotIds, $lotUids)->union(self::bids($itemIds, $itemUids));
        $svps = self::svps($lotIds, $lotUids)->union(self::svps($itemIds, $itemUids));
        $pos = self::pos($lotIds)->union(self::pos($itemIds));

        $poNos = $pos->pluck('po_contract_number')->filter()->unique()->values()->all();
        $supplies = $poNos === [] ? new Collection
            : Supply::query()->whereIn('po_contract_number', $poNos)->with('supplyPos')->get()
                ->keyBy(fn (Supply $s): string => (string) $s->po_contract_number);

        return new PmrContext($bids, $svps, $pos, $supplies);
    }

    /**
     * A PR's rows: one, or (CAT B Per Item) one per item.
     *
     * @return list<array<string, mixed>>
     */
    public static function rows(Procurement $p, PmrContext $ctx, string $category, bool $page): array
    {
        if ($category === 'B' && $p->procurement_type !== 'perLot') {
            return array_values($p->pr_items->map(fn (PrItem $item): array => self::itemRow($p, $item, $ctx))->all());
        }

        // CAT A's page: a Per Item PR has no lot mode ("Multiple").
        $multiple = $category === 'A' && $page && $p->procurement_type !== 'perLot';
        $mop = $multiple ? null : self::latest($p->mopLots);
        $remark = $p->currentLotRemark;

        $row = self::common($p, (string) $p->procID, $mop, $ctx, $p->postProcurement);

        return [[
            ...$row,
            'project' => $p->procurement_program_project,
            'venue_specific' => $p->venueSpecific?->name,
            'venue_province' => $p->venueProvincesHUC?->province_huc,
            'abc' => self::amount($p->abc),
            'mode' => $mop?->modeOfProcurement->modeofprocurements ?? ($multiple ? 'Multiple' : null),
            'stage' => $p->currentPrStage?->procurementStage?->procurementstage,
            'remark' => $remark?->remark?->remarks,
            'remark_notes' => self::text($remark?->notes),
        ]];
    }

    /**
     * CAT B: an item of a Per Item PR. Its description, amount, mode, stage,
     * remark, award and PO are the item's own; the venue columns are empty.
     *
     * @return array<string, mixed>
     */
    private static function itemRow(Procurement $p, PrItem $item, PmrContext $ctx): array
    {
        $mop = self::latest($item->mopItems);
        $remark = $item->currentItemRemark;

        return [
            ...self::common($p, (string) $item->prItemID, $mop, $ctx, $item->postProcurement),
            'project' => $item->description ?? $p->procurement_program_project,
            'venue_specific' => null,
            'venue_province' => null,
            'abc' => self::amount($item->amount),
            'mode' => $mop?->modeOfProcurement?->modeofprocurements,
            'stage' => $item->prstage?->stage?->procurementstage,
            'remark' => $remark?->remark?->remarks,
            'remark_notes' => self::text($remark?->notes),
        ];
    }

    /**
     * The columns a PR row and an item row fill the same way, from the PR,
     * the chosen mode's schedules ($ref = procID or prItemID), the award and
     * the PMU PO.
     *
     * @return array<string, mixed>
     */
    private static function common(Procurement $p, string $ref, MopLot|MopItem|null $mop, PmrContext $ctx, ?PostProcurement $post): array
    {
        $modeId = (int) ($mop->mode_of_procurement_id ?? 0);
        $bidding = in_array($modeId, self::BIDDING, true);
        $svp = $modeId >= 7 && $modeId <= 24;

        $key = $ref.'_'.($mop->uid ?? '');
        $group = $ctx->bids->get($key);
        $bid1 = $group?->get(1);
        $bid2 = $group?->get(2);
        $main = $bid1 ?? $group?->first();
        $prSvp = $ctx->svps->get($key);
        $po = $ctx->pos->get($ref);
        $supply = $po?->po_contract_number ? $ctx->supplies->get((string) $po->po_contract_number) : null;
        $supplyPo = $supply?->supplyPos->first();
        $pmu = $post?->pmu;

        $b = fn (string $field): ?string => $bidding ? self::text($main?->getAttribute($field)) : null;
        $bd = fn (string $field): ?string => $bidding ? self::date($main?->getAttribute($field)) : null;
        $s = fn (string $field): ?string => $svp ? self::text($prSvp?->getAttribute($field)) : null;
        $sd = fn (string $field): ?string => $svp ? self::date($prSvp?->getAttribute($field)) : null;

        return [
            'pr_number' => $p->pr_number,
            'ib_number' => $b('ib_number'),
            'np_no' => null,
            'project' => null,
            'date_receipt' => self::date($p->date_receipt),
            'bac' => $p->category?->bacType?->abbreviation,
            'dtrack' => self::text($p->dtrack_no),
            'unicode' => self::text($p->unicode),
            'division' => $p->division?->divisions,
            'cluster' => $p->clusterCommittee?->clustercommittee,
            'category' => $p->category?->category,
            'venue_specific' => null,
            'venue_province' => null,
            'category_venue' => self::text($p->category_venue),
            'approved_ppmp' => (bool) $p->approved_ppmp,
            'app_updated' => (bool) $p->app_updated,
            'immediate_date_needed' => self::date($p->immediate_date_needed),
            'date_needed' => self::date($p->date_needed),
            'end_user' => $p->endUser?->endusers,
            'epa' => (bool) $p->early_procurement,
            'fund_source' => $p->fundSource?->fundsources,
            'expense_class' => self::text($p->expense_class),
            'abc' => null,
            'mode' => null,
            'abc_50k' => self::text($p->abc_50k),
            'pre_proc_conference' => $bd('pre_proc_conference'),
            'ads_post_ib' => $bidding ? self::date($main?->ads_post_ib) : $sd('ads_post_ib'),
            'pre_bid_conf' => $bd('pre_bid_conf'),
            'eligibility_check' => $bd('eligibility_check'),
            'sub_open_bids' => $bd('sub_open_bids'),
            'bidding1_date' => $bidding ? self::date($bid1?->sub_open_bids) : null,
            'bidding1_result' => $bidding ? self::text($bid1?->bidding_result) : null,
            'bidding2_date' => $bidding ? self::date($bid2?->sub_open_bids) : null,
            'bidding2_result' => $bidding ? self::text($bid2?->bidding_result) : null,
            'bid_evaluation_date' => $bd('bid_evaluation_date'),
            'post_qualification_date' => $bd('post_qualification_date'),
            'resolution_mop' => $bidding ? self::text($main?->resolution_number_mop) : $s('resolution_number_mop'),
            'ntf_no' => null,
            'ntf_date' => null,
            'ntf_result' => null,
            'rfq_no' => $s('rfq_no'),
            'canvass_date' => $sd('canvass_date'),
            'date_returned_of_canvass' => $sd('date_returned_of_canvass'),
            'abstract_of_canvass_date' => $sd('abstract_of_canvass_date'),
            'resolution_award_date' => self::date($post?->resolution_award_date),
            'notice_of_award' => self::date($post?->notice_of_award),
            'date_receipt_of_supplier_noa' => self::date($post?->date_receipt_of_supplier_noa),
            'awarded_amount' => self::amount($post?->awarded_amount),
            'notice_of_award_number' => self::text($post?->notice_of_award_number),
            'philgeps_posting_of_award' => self::date($post?->philgeps_posting_of_award),
            'supplier' => $post?->supplier?->name,
            'stage' => null,
            'remark' => null,
            'remark_notes' => null,
            'reschedule_letter' => null,
            'date_forwarded_to_pmu' => self::date($pmu?->date_forwarded),
            'philgeps_posting_ref_no' => $bidding ? self::text($main?->philgeps_posting_ref_no) : $s('philgeps_posting_ref_no'),
            'contract_amount' => self::amount($po?->contract_amount),
            'po_contract_number' => self::text($po?->po_contract_number),
            'contract_signing_date' => self::date($po?->contract_signing_date),
            'notice_to_proceed_date' => self::date($po?->notice_to_proceed_date),
            'delivery_completion' => self::date($supplyPo instanceof SupplyPo ? $supplyPo->delivery_completion : null),
            'date_of_acceptance' => self::date($supplyPo instanceof SupplyPo ? $supplyPo->date_of_acceptance : null),
            'list_invited_observers' => $b('list_invited_observers'),
            'obsrvr_prebid_conf' => $b('obsrvr_prebid_conf'),
            'obsrvr_eligibility' => $b('obsrvr_eligibility'),
            'obsrvr_sub_open_of_bid' => $b('obsrvr_sub_open_of_bid'),
            'obsrvr_bid' => $b('obsrvr_bid'),
            'obsrvr_post_qual' => $b('obsrvr_post_qual'),
            'delivery_acceptance' => null,
            'changes_from_app' => null,
        ];
    }

    /**
     * v1: the mode with the highest mode_order.
     *
     * @template T of MopLot|MopItem
     *
     * @param  Collection<int, T>  $mops
     * @return T|null
     */
    public static function latest(Collection $mops): MopLot|MopItem|null
    {
        $mop = $mops->sortByDesc('mode_order')->first();

        return $mop instanceof MopLot || $mop instanceof MopItem ? $mop : null;
    }

    /**
     * Bid schedules by "ref_mopUid", then by bidding_number.
     *
     * @param  list<string>  $refs
     * @param  list<string>  $uids
     * @return Collection<array-key, \Illuminate\Database\Eloquent\Collection<array-key, BidSchedule>>
     */
    private static function bids(array $refs, array $uids): Collection
    {
        if ($refs === [] || $uids === []) {
            return new Collection;
        }

        return BidSchedule::query()->whereIn('ref_id', $refs)->whereIn('mop_uid', $uids)->get()
            ->groupBy(fn (BidSchedule $b): string => $b->ref_id.'_'.$b->mop_uid)
            ->map(fn (Collection $group): Collection => $group->keyBy('bidding_number'));
    }

    /**
     * @param  list<string>  $refs
     * @param  list<string>  $uids
     * @return Collection<string, PrSvp>
     */
    private static function svps(array $refs, array $uids): Collection
    {
        if ($refs === [] || $uids === []) {
            return new Collection;
        }

        return PrSvp::query()->whereIn('ref_id', $refs)->whereIn('mop_uid', $uids)->get()
            ->keyBy(fn (PrSvp $s): string => $s->ref_id.'_'.$s->mop_uid);
    }

    /**
     * @param  list<string>  $refs
     * @return Collection<string, PmuPo>
     */
    private static function pos(array $refs): Collection
    {
        return $refs === [] ? new Collection
            : PmuPo::query()->whereIn('ref_id', $refs)->get()->keyBy(fn (PmuPo $po): string => (string) $po->ref_id);
    }

    /** v1's $fmt, as "M j, Y": or the value itself when it isn't a date. */
    public static function date(mixed $value): ?string
    {
        if (in_array($value, [null, '', false], true)) {
            return null;
        }
        if ($value instanceof \DateTimeInterface) {
            return $value->format('M j, Y');
        }

        try {
            return Date::parse((string) $value)->format('M j, Y');
        } catch (\Throwable) {
            return is_scalar($value) ? (string) $value : null;
        }
    }

    private static function text(mixed $value): ?string
    {
        return $value === null || $value === '' || ! is_scalar($value) ? null : (string) $value;
    }

    private static function amount(mixed $value): ?float
    {
        return $value === null || $value === '' || ! is_numeric($value) ? null : (float) $value;
    }
}
