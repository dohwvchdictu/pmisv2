<?php

namespace App\Support;

use App\Models\Audit;
use App\Models\BidSchedule;
use App\Models\ModeOfProcurement;
use App\Models\MopItem;
use App\Models\MopLot;
use App\Models\Pmu;
use App\Models\PmuPo;
use App\Models\PostProcurement;
use App\Models\PrItem;
use App\Models\PrItemPrstage;
use App\Models\PrItemRemark;
use App\Models\PrLotPrstage;
use App\Models\Procurement;
use App\Models\PrSvp;
use App\Models\Supplier;
use App\Models\User;
use Carbon\CarbonInterface;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\OptionalProp;

/**
 * v1 ProcurementViewPage (read-only): the PR and what happened to it in the
 * Mode of Procurement, Post Procurement, PMU and Supply steps, built the way
 * v1's mount() and load*() methods built them.
 */
final class ProcurementViewData
{
    /** v1's Small Value Procurement modes (7-24); 1 is the default "not set". */
    public const array SVP_MODES = [7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24];

    /** Schedule fields shown per mode. */
    private const array BID_FIELDS = [
        'ib_number', 'philgeps_posting_ref_no', 'pre_proc_conference', 'ads_post_ib', 'list_invited_observers',
        'obsrvr_prebid_conf', 'obsrvr_eligibility', 'obsrvr_sub_open_of_bid', 'obsrvr_bid', 'obsrvr_post_qual',
        'pre_bid_conf', 'eligibility_check', 'sub_open_bids', 'bid_evaluation_date', 'post_qualification_date',
        'bidding_number', 'bidding_date', 'bidding_result', 'resolution_number_mop',
    ];

    private const array SVP_FIELDS = [
        'philgeps_posting_ref_no', 'ads_post_ib', 'resolution_number_mop', 'rfq_no', 'canvass_date',
        'date_returned_of_canvass', 'abstract_of_canvass_date',
    ];

    /** Date fields, shown as "M j, Y". */
    private const array DATE_FIELDS = [
        'pre_proc_conference', 'ads_post_ib', 'pre_bid_conf', 'eligibility_check', 'sub_open_bids',
        'bid_evaluation_date', 'post_qualification_date', 'bidding_date', 'canvass_date',
        'obsrvr_prebid_conf', 'obsrvr_eligibility', 'obsrvr_sub_open_of_bid', 'obsrvr_bid', 'obsrvr_post_qual',
        'date_returned_of_canvass', 'abstract_of_canvass_date',
    ];

    /**
     * The props a list page needs to show the View Details modal over itself
     * (docs/modal-pattern.md): `details` while the URL has ?{$param}=procID,
     * and its stage history on demand (?history=lot|prItemID). Procurements
     * uses ?view=; other lists (BAC Approved PR) pick a param of their own.
     *
     * @return array{details: \Closure(): (array<string, mixed>|null), stageHistory: OptionalProp}
     */
    public static function modalProps(Request $request, string $param = 'view'): array
    {
        return [
            'details' => fn (): ?array => ($procurement = self::opened($request, $param)) instanceof Procurement
                ? self::for($procurement)
                : null,
            'stageHistory' => Inertia::optional(fn (): array => ($procurement = self::opened($request, $param)) instanceof Procurement
                ? self::historyFor($request, $procurement)
                : []),
        ];
    }

    /**
     * The PR open in a View modal (?{$param}=procID), or null when closed.
     * Same permission as v1's view page (view_procurement); unknown PR: 404.
     */
    public static function opened(Request $request, string $param = 'view'): ?Procurement
    {
        $procID = $request->query($param);
        if (! is_string($procID) || $procID === '') {
            return null;
        }

        abort_unless(Gate::allows('view_procurement'), 403);

        return Procurement::query()->findOrFail($procID);
    }

    /**
     * v1's stage history modal for ?history=lot or ?history={prItemID}.
     *
     * @return list<array{stage: string, user: string, date: string}>
     */
    public static function historyFor(Request $request, Procurement $procurement): array
    {
        $history = $request->string('history')->toString();

        return self::stageHistory($procurement, $history === '' || $history === 'lot' ? null : $history);
    }

    /**
     * @return array<string, mixed>
     */
    public static function for(Procurement $procurement): array
    {
        $procurement->load([
            'pr_items' => fn ($q) => $q->with(['prstage.stage', 'currentItemRemark.remark']),
            'category.categoryType',
            'category.bacType',
            'division',
            'clusterCommittee',
            'venueSpecific',
            'venueProvincesHUC',
            'endUser',
            'fundSource',
            'bacApprovedPr',
            'currentPrStage.procurementStage',
            'currentLotRemark.remark',
        ]);

        $perItem = $procurement->procurement_type === 'perItem';
        $modes = ModeOfProcurement::query()->pluck('modeofprocurements', 'id');
        $items = $perItem ? self::itemRows($procurement, $modes) : [];
        $mopLots = $perItem ? [] : self::lotModes($procurement, $modes);
        [$post, $postItems, $pmu, $pmuItems] = self::postAndPmu($procurement, $items);

        $everReached = fn (int $stage): bool => $perItem
            ? PrItemPrstage::query()->where('procID', $procurement->procID)->where('pr_stage_id', $stage)->exists()
            : PrLotPrstage::query()->where('procID', $procurement->procID)->where('pr_stage_id', $stage)->exists();

        $hasMop = $perItem
            ? collect($items)->contains(fn (array $row): bool => ! empty($row['mode_of_procurement_id']) && (int) $row['mode_of_procurement_id'] !== 1)
            : $mopLots !== [];
        $hasPost = $perItem ? $postItems !== [] : $post !== null;
        // v1: PMU once the PR (or any item) ever reached stage 7; Supply at 14.
        $hasPmu = $hasPost && $everReached(7);
        $hasSupply = $everReached(14);

        $suppliers = Supplier::query()
            ->whereIn('id', array_filter([$post['supplier_id'] ?? null, ...array_column($postItems, 'supplier_id')]))
            ->pluck('name', 'id');

        return [
            'procID' => $procurement->procID,
            'pr_number' => $procurement->pr_number,
            'procurement_type' => $perItem ? 'perItem' : 'perLot',
            'project' => $procurement->procurement_program_project,
            'stage' => $perItem ? null : $procurement->currentPrStage?->procurementStage?->procurementstage,
            'remark' => $perItem ? null : $procurement->currentLotRemark?->remark?->remarks,
            'last_updated' => self::lastUpdated($procurement),
            'pr_file' => $procurement->bacApprovedPr?->filepath ?: null,
            'details' => self::details($procurement),
            'items' => $items,
            'mop_lots' => $mopLots,
            'post' => $post,
            'post_items' => $postItems,
            'pmu' => $pmu === null ? null : [...$pmu, 'supplier' => isset($post['supplier_id']) ? ($suppliers[$post['supplier_id']] ?? null) : null],
            'pmu_items' => $pmuItems,
            'supplier_names' => $suppliers->mapWithKeys(fn ($name, $id): array => [(string) $id => (string) $name])->all(),
            'steps' => ['mop' => $hasMop, 'post' => $hasPost, 'pmu' => $hasPmu, 'supply' => $hasSupply],
        ];
    }

    /**
     * v1 viewStageHistory(): stage rows newest first, with who made each change
     * (from the "created" audit).
     *
     * @return list<array{stage: string, user: string, date: string}>
     */
    public static function stageHistory(Procurement $procurement, ?string $prItemID): array
    {
        $rows = $prItemID !== null
            ? PrItemPrstage::query()->with('stage')->where('procID', $procurement->procID)->where('prItemID', $prItemID)->latest()->get()
            : PrLotPrstage::query()->with('procurementStage')->where('procID', $procurement->procID)->latest()->get();
        $type = $prItemID !== null ? PrItemPrstage::class : PrLotPrstage::class;

        $history = [];
        foreach ($rows as $row) {
            $audit = Audit::query()
                ->where('auditable_type', $type)
                ->where('auditable_id', $row->getKey())
                ->where('event', 'created')
                ->with('user')
                ->latest()
                ->first();

            $date = $audit->created_at ?? $row->created_at;
            $user = $audit?->user;

            $stage = $row instanceof PrItemPrstage
                ? $row->stage?->procurementstage
                : $row->procurementStage?->procurementstage;

            $history[] = [
                'stage' => $stage ?? 'N/A',
                'user' => $user instanceof User ? (($user->name ?: $user->email) ?? 'System') : 'System',
                'date' => $date?->format('M j, Y g:i A') ?? 'N/A',
                'timestamp' => $date?->getTimestamp() ?? 0,
            ];
        }

        usort($history, fn (array $a, array $b): int => $b['timestamp'] <=> $a['timestamp']);

        // Last, so it sits under the item's first stage, which is saved in the same second.
        $conversion = $prItemID !== null ? self::conversion($procurement) : null;
        if ($conversion !== null) {
            $history[] = $conversion;
        }

        return array_map(fn (array $h): array => ['stage' => $h['stage'], 'user' => $h['user'], 'date' => $h['date']], $history);
    }

    /**
     * The "Change to per item" entry of a PR that was Per Lot, from the audit of
     * its type change.
     *
     * @return array{stage: string, user: string, date: string, timestamp: int}|null
     */
    private static function conversion(Procurement $procurement): ?array
    {
        $audit = Audit::query()
            ->where('auditable_type', Procurement::class)
            ->where('auditable_id', $procurement->procID)
            ->where('event', 'updated')
            ->where('new_values', 'like', '%"procurement_type"%')
            ->with('user')
            ->orderBy('id')
            ->get()
            ->first(fn (Audit $audit): bool => (self::auditValues($audit, 'old_values')['procurement_type'] ?? null) === 'perLot'
                && (self::auditValues($audit, 'new_values')['procurement_type'] ?? null) === 'perItem');

        if (! $audit instanceof Audit) {
            return null;
        }

        $user = $audit->user;

        return [
            'stage' => 'Change to per item',
            'user' => $user instanceof User ? (($user->name ?: $user->email) ?? 'System') : 'System',
            'date' => $audit->created_at?->format('M j, Y g:i A') ?? 'N/A',
            'timestamp' => $audit->created_at?->getTimestamp() ?? 0,
        ];
    }

    /**
     * @return array<array-key, mixed>
     */
    private static function auditValues(Audit $audit, string $attribute): array
    {
        $values = $audit->getAttribute($attribute);
        $values = is_string($values) ? json_decode($values, true) : $values;

        return is_array($values) ? $values : [];
    }

    /**
     * The Details tab (v1 shows a field only when it has a value).
     *
     * @return array<string, mixed>
     */
    private static function details(Procurement $procurement): array
    {
        return [
            'date_receipt' => self::formatDate($procurement->getRawOriginal('date_receipt')),
            'category' => $procurement->category?->category,
            'category_type' => $procurement->category?->categoryType?->category_type,
            'rbac_sbac' => $procurement->category?->bacType?->abbreviation,
            'dtrack_no' => $procurement->dtrack_no ?: null,
            'unicode' => $procurement->unicode ?: null,
            'division' => $procurement->division?->divisions,
            'cluster' => $procurement->clusterCommittee?->clustercommittee,
            'venue_specific' => $procurement->venueSpecific?->name,
            'venue_province' => $procurement->venueProvincesHUC?->province_huc,
            'category_venue' => $procurement->category_venue ?: null,
            'approved_ppmp' => (bool) $procurement->approved_ppmp,
            'app_updated' => (bool) $procurement->app_updated,
            // v1 ran these free-text fields through the date formatter too.
            'immediate_date_needed' => self::formatDate($procurement->immediate_date_needed),
            'date_needed' => self::formatDate($procurement->date_needed),
            'end_user' => $procurement->endUser?->endusers,
            'early_procurement' => (bool) $procurement->early_procurement,
            'fund_source' => $procurement->fundSource?->fundsources,
            'expense_class' => $procurement->expense_class ?: null,
            // v1 shows the ABC whenever it is set (the "0.00" string is truthy).
            'abc' => $procurement->getRawOriginal('abc') !== null ? number_format((float) $procurement->abc, 2) : null,
            'abc_50k' => $procurement->abc_50k ?? 'N/A',
        ];
    }

    /**
     * v1 loadPerLotMopData(): the lot's modes with their schedules, newest
     * mode first, without the default "MOP-1-1".
     *
     * @param  Collection<int, string>  $modes
     * @return list<array<string, mixed>>
     */
    private static function lotModes(Procurement $procurement, Collection $modes): array
    {
        $lots = MopLot::query()->where('procID', $procurement->procID)->orderBy('mode_order')->get();
        $uids = $lots->pluck('uid')->filter()->all();

        if ($uids === []) {
            return [];
        }

        $bids = BidSchedule::query()->whereIn('mop_uid', $uids)->where('ref_id', $procurement->procID)->get()->keyBy('mop_uid');
        $svps = PrSvp::query()->whereIn('mop_uid', $uids)->where('ref_id', $procurement->procID)->get()->keyBy('mop_uid');

        $rows = [];
        foreach ($lots as $lot) {
            if ($lot->uid === 'MOP-1-1' && (int) $lot->mode_of_procurement_id === 1) {
                continue;
            }

            $rows[] = [
                'uid' => $lot->uid,
                'mode_of_procurement_id' => (int) $lot->mode_of_procurement_id,
                'mode' => $modes[$lot->mode_of_procurement_id] ?? 'N/A',
                'mode_order' => $lot->mode_order,
                ...self::schedule($bids->get($lot->uid), $svps->get($lot->uid)),
            ];
        }

        return array_reverse($rows);
    }

    /**
     * v1 loadPerItemMopData(): one row per item and mode (newest mode first,
     * "MOP-1-1" left out), or the bare item when it has no other mode. Items
     * are in item-number order.
     *
     * @param  Collection<int, string>  $modes
     * @return list<array<string, mixed>>
     */
    private static function itemRows(Procurement $procurement, Collection $modes): array
    {
        $prItems = $procurement->pr_items;
        $ids = array_values($prItems->pluck('prItemID')->filter()->map(fn (mixed $id): string => (string) $id)->all());

        if ($ids === []) {
            return [];
        }

        $mops = MopItem::query()->where('procID', $procurement->procID)->orderByDesc('mode_order')->get()->groupBy('prItemID');
        $bids = BidSchedule::query()->whereIn('ref_id', $ids)->get()->groupBy('ref_id')->map(fn ($g) => $g->keyBy('mop_uid'));
        $svps = PrSvp::query()->whereIn('ref_id', $ids)->get()->groupBy('ref_id')->map(fn ($g) => $g->keyBy('mop_uid'));
        $lastUpdated = self::itemsLastUpdated($ids);

        $rows = [];
        foreach ($prItems->sortBy('item_no') as $item) {
            /** @var PrItem $item */
            $base = [
                'prItemID' => $item->prItemID,
                'item_no' => $item->item_no,
                'description' => $item->description,
                'amount' => number_format((float) $item->amount, 2),
                'stage' => $item->prstage?->stage?->procurementstage,
                'remark' => $item->currentItemRemark?->remark?->remarks,
                'last_updated' => $lastUpdated[$item->prItemID] ?? null,
            ];

            $added = false;
            foreach ($mops->get($item->prItemID, collect()) as $mop) {
                /** @var MopItem $mop */
                if ($mop->uid === 'MOP-1-1' && (int) $mop->mode_of_procurement_id === 1) {
                    continue;
                }

                $added = true;
                $rows[] = [
                    ...$base,
                    'uid' => $mop->uid,
                    'mode_of_procurement_id' => (int) $mop->mode_of_procurement_id,
                    'mode' => $modes[$mop->mode_of_procurement_id] ?? 'N/A',
                    'mode_order' => $mop->mode_order,
                    ...self::schedule($bids->get($item->prItemID)?->get($mop->uid), $svps->get($item->prItemID)?->get($mop->uid)),
                ];
            }

            if (! $added) {
                $rows[] = [...$base, 'uid' => null, 'mode_of_procurement_id' => null, 'mode' => null, 'mode_order' => null, ...self::schedule(null, null)];
            }
        }

        return $rows;
    }

    /**
     * v1 buildScheduleMap(): bidding fields from bid_schedules, then the SVP
     * fields from pr_svp (which win where both exist).
     *
     * @return array<string, mixed>
     */
    private static function schedule(?BidSchedule $bid, ?PrSvp $svp): array
    {
        $out = array_fill_keys([...self::BID_FIELDS, ...self::SVP_FIELDS], null);

        foreach ([[$bid, self::BID_FIELDS], [$svp, self::SVP_FIELDS]] as [$row, $fields]) {
            if ($row === null) {
                continue;
            }
            foreach ($fields as $field) {
                $value = $row->getAttribute($field);
                $out[$field] = in_array($field, self::DATE_FIELDS, true) ? self::formatDate($value) : $value;
            }
        }

        return $out;
    }

    /**
     * v1 loadPostProcurementData(): the award (lot, or per item) and the PMU
     * PO found through the Notice of Award number.
     *
     * @param  list<array<string, mixed>>  $items
     * @return array{0: array<string, mixed>|null, 1: array<string, array<string, mixed>>, 2: array<string, mixed>|null, 3: array<string, array<string, mixed>>}
     */
    private static function postAndPmu(Procurement $procurement, array $items): array
    {
        $refs = $procurement->procurement_type === 'perItem'
            ? array_values(array_unique(array_filter(array_column($items, 'prItemID'))))
            : [$procurement->procID];

        $posts = PostProcurement::query()->whereIn('ref_id', $refs)->get()->keyBy('ref_id');

        $awards = [];
        $pmus = [];
        foreach ($refs as $ref) {
            $post = $posts->get($ref);
            if (! $post instanceof PostProcurement) {
                continue;
            }

            $awards[$ref] = [
                'ref_id' => $ref,
                'resolution_award_number' => $post->resolution_award_number,
                'resolution_award_date' => self::formatDate($post->resolution_award_date),
                'notice_of_award_number' => $post->notice_of_award_number,
                'notice_of_award' => self::formatDate($post->notice_of_award),
                'awarded_amount' => (float) $post->awarded_amount > 0 ? number_format((float) $post->awarded_amount, 2) : null,
                'philgeps_notice_of_award_no' => $post->philgeps_notice_of_award_no,
                'philgeps_posting_of_award' => self::formatDate($post->philgeps_posting_of_award),
                'supplier_id' => $post->supplier_id,
            ];

            if (! $post->notice_of_award_number) {
                continue;
            }

            $pmu = Pmu::query()->where('notice_of_award_number', $post->notice_of_award_number)->first();
            $po = $pmu instanceof Pmu
                ? PmuPo::query()->where('pmu_id', $pmu->getKey())->where('ref_id', $ref)->first()
                : null;

            if ($po instanceof PmuPo) {
                $pmus[$ref] = [
                    'po_date' => self::poDate($po->po_date),
                    'po_contract_number' => $po->po_contract_number,
                    'po_contract_number_link' => $po->po_contract_number_link ?: null,
                    'ntp_link' => $po->ntp_link ?: null,
                    // v1 tests the decimal string, so "0.00" still shows as "₱ 0.00".
                    'contract_amount' => $po->contract_amount !== null
                        ? '₱ '.number_format((float) $po->contract_amount, 2)
                        : null,
                    'contract_signing_date' => self::poDate($po->contract_signing_date),
                    'notice_to_proceed_date' => self::poDate($po->notice_to_proceed_date),
                ];
            }
        }

        if ($procurement->procurement_type === 'perItem') {
            return [null, $awards, null, $pmus];
        }

        return [$awards[$procurement->procID] ?? null, [], $pmus[$procurement->procID] ?? null, []];
    }

    /** "M j, Y", or the text unchanged when it isn't a date. */
    public static function formatDate(mixed $value): ?string
    {
        if ($value instanceof CarbonInterface) {
            return $value->format('M j, Y');
        }

        if (! is_string($value) || $value === '') {
            return null;
        }

        try {
            return Date::parse($value)->format('M j, Y');
        } catch (\Throwable) {
            return $value;
        }
    }

    /** PMU dates: "M j, Y". */
    private static function poDate(mixed $date): ?string
    {
        if ($date instanceof CarbonInterface) {
            return $date->format('M j, Y');
        }

        return is_string($date) && $date !== '' ? Date::parse($date)->format('M j, Y') : null;
    }

    /** v1 computeLastUpdatedAt(). */
    private static function lastUpdated(Procurement $procurement): ?string
    {
        $dates = array_filter([
            $procurement->updated_at?->toDateTimeString(),
            $procurement->prLotPrstages()->max('created_at'),
            $procurement->prItemPrstages()->max('created_at'),
            $procurement->prLotRemarks()->max('updated_at'),
            PrItemRemark::query()->where('procID', $procurement->procID)->max('updated_at'),
            PostProcurement::query()->where('ref_id', $procurement->procID)->max('updated_at'),
        ], fn (mixed $date): bool => is_string($date) && $date !== '');

        return $dates === [] ? null : Date::parse(max($dates))->format('M j, Y');
    }

    /**
     * v1 computeItemLastUpdatedAt().
     *
     * @param  list<string>  $ids
     * @return array<string, string>
     */
    private static function itemsLastUpdated(array $ids): array
    {
        $latest = fn ($query, string $key, string $column): array => $query
            ->whereIn($key, $ids)
            ->selectRaw("{$key} as ref, MAX({$column}) as max_date")
            ->groupBy($key)
            ->pluck('max_date', 'ref')
            ->all();

        $stages = $latest(PrItemPrstage::query(), 'prItemID', 'created_at');
        $remarks = $latest(PrItemRemark::query(), 'prItemID', 'updated_at');
        $posts = $latest(PostProcurement::query(), 'ref_id', 'updated_at');

        $out = [];
        foreach ($ids as $id) {
            $dates = array_filter([$stages[$id] ?? null, $remarks[$id] ?? null, $posts[$id] ?? null]);
            if ($dates !== []) {
                $out[$id] = Date::parse(max($dates))->format('M j, Y');
            }
        }

        return $out;
    }
}
