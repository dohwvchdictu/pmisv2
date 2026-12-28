<?php

namespace App\Support;

use App\Models\Audit;
use App\Models\BACApprovedPR;
use App\Models\BidSchedule;
use App\Models\Category;
use App\Models\ClusterCommittee;
use App\Models\Division;
use App\Models\EndUser;
use App\Models\FundSource;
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
use App\Models\PrLotRemark;
use App\Models\Procurement;
use App\Models\ProcurementStage;
use App\Models\ProvinceHuc;
use App\Models\PrSvp;
use App\Models\Remarks;
use App\Models\Supplier;
use App\Models\User;
use App\Models\VenueSpecific;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Query\Builder;
use Illuminate\Database\Query\Expression;
use Illuminate\Pagination\LengthAwarePaginator as Paginator;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Administrator > Activity Log: the audit rows of every PR in plain words, one
 * entry per save and PR. Only what is listed here is shown: no IP address,
 * browser, record ID, link or field name leaves the server.
 */
final class ActivityLog
{
    public const string PERMISSION = 'view_activity_log';

    /** The "type of change" filter. */
    public const array TYPES = [
        'details' => 'PR details',
        'items' => 'Items',
        'mode' => 'Mode & schedules',
        'award' => 'Award',
        'stages' => 'Stages & remarks',
        'pmu' => 'PMU & PO',
        'documents' => 'Documents',
    ];

    /**
     * Where each audited model's rows belong: its type above, its table, and the
     * column naming the PR (or the PR item) it is about.
     *
     * @var array<class-string, array{0: string, 1: string|null, 2: string|null}>
     */
    private const array SOURCES = [
        Procurement::class => ['details', null, null],
        PrItem::class => ['items', null, null],
        MopLot::class => ['mode', 'mop_lot', 'procID'],
        MopItem::class => ['mode', 'mop_item', 'prItemID'],
        BidSchedule::class => ['mode', 'bid_schedules', 'ref_id'],
        PrSvp::class => ['mode', 'pr_svps', 'ref_id'],
        PostProcurement::class => ['award', 'post_procurements', 'ref_id'],
        PrLotPrstage::class => ['stages', 'pr_lot_prstage', 'procID'],
        PrItemPrstage::class => ['stages', 'pr_item_prstage', 'prItemID'],
        PrLotRemark::class => ['stages', 'pr_lot_remark', 'procID'],
        PrItemRemark::class => ['stages', 'pr_item_remark', 'prItemID'],
        Pmu::class => ['pmu', null, null],
        PmuPo::class => ['pmu', 'pmu_po', 'ref_id'],
        BACApprovedPR::class => ['documents', 'bac_approved_prs', 'procID'],
    ];

    /** What a row of these models is called when it is removed. */
    private const array SECTIONS = [
        BidSchedule::class => 'Bidding schedule',
        PrSvp::class => 'Canvass',
        PostProcurement::class => 'Award',
        Pmu::class => 'PMU',
        PmuPo::class => 'PO / Contract',
    ];

    /** Field => the words shown. A field not listed here is not shown. */
    private const array FIELDS = [
        'pr_number' => 'PR Number',
        'procurement_type' => 'Procurement Type',
        'procurement_program_project' => 'Procurement Project',
        'date_receipt' => 'Date Receipt',
        'dtrack_no' => 'DTRACK No.',
        'unicode' => 'UniCode',
        'divisions_id' => 'Division',
        'cluster_committees_id' => 'Cluster Committee',
        'category_id' => 'Category',
        'venue_specific_id' => 'Specific Venue',
        'venue_province_huc_id' => 'Province / HUC',
        'approved_ppmp' => 'Approved PPMP',
        'app_updated' => 'APP Updated',
        'immediate_date_needed' => 'Immediate Date Needed',
        'date_needed' => 'Date Needed',
        'end_users_id' => 'PMO/End-User',
        'early_procurement' => 'Early Procurement',
        'fund_source_id' => 'Fund Source',
        'expense_class' => 'Expense Class',
        'abc' => 'ABC',
        // Schedules, canvass and award.
        'ib_number' => 'IB Number',
        'bidding_number' => 'Bidding Number',
        'bidding_result' => 'Bidding Result',
        'philgeps_posting_ref_no' => 'PhilGEPS Posting Ref. No.',
        'pre_proc_conference' => 'Pre-Procurement Conference',
        'ads_post_ib' => 'Advertisement / Posting',
        'list_invited_observers' => 'Invited Observers',
        'obsrvr_prebid_conf' => 'Observers: Pre-Bid Conference',
        'obsrvr_eligibility' => 'Observers: Eligibility Check',
        'obsrvr_sub_open_of_bid' => 'Observers: Submission and Opening of Bids',
        'obsrvr_bid' => 'Observers: Bid Evaluation',
        'obsrvr_post_qual' => 'Observers: Post-Qualification',
        'pre_bid_conf' => 'Pre-Bid Conference',
        'eligibility_check' => 'Eligibility Check',
        'sub_open_bids' => 'Submission and Opening of Bids',
        'bid_evaluation_date' => 'Bid Evaluation',
        'post_qualification_date' => 'Post-Qualification',
        'resolution_number_mop' => 'Mode Resolution Number',
        'rfq_no' => 'RFQ No.',
        'canvass_date' => 'Canvass Date',
        'date_returned_of_canvass' => 'Canvass Returned',
        'abstract_of_canvass_date' => 'Abstract of Canvass',
        'resolution_award_number' => 'Resolution of Award No.',
        'resolution_award_date' => 'Resolution of Award Date',
        'notice_of_award_number' => 'Notice of Award No.',
        'notice_of_award' => 'Notice of Award Date',
        'philgeps_notice_of_award_no' => 'PhilGEPS Notice of Award No.',
        'awarded_amount' => 'Awarded Amount',
        'philgeps_posting_of_award' => 'PhilGEPS Posting of Award',
        'supplier_id' => 'Supplier',
        'date_receipt_of_supplier_noa' => 'Supplier Received NOA',
        // PMU and PO.
        'date_forwarded' => 'Date Forwarded',
        'date_received' => 'Date Received',
        'received_remarks' => 'Receiving Remarks',
        'po_date_deadline' => 'PO Deadline',
        'po_date' => 'PO Date',
        'date_coa_stamped_received' => 'COA Stamped Received',
        'date_po_receipt_by_supplier' => 'Supplier Received PO',
        'contract_amount' => 'Contract Amount',
        'po_contract_number' => 'PO / Contract Number',
        'contract_signing_date' => 'Contract Signing',
        'notice_to_proceed_date' => 'Notice to Proceed',
        'remarks' => 'Remarks',
        'manual_status' => 'Status',
        'forwarded_to_supply_at' => 'Forwarded to Supply',
        // Modes, stages and remarks.
        'mode_of_procurement_id' => 'Mode of Procurement',
        'pr_stage_id' => 'Stage',
        'remarks_id' => 'Remark',
        'notes' => 'Remark Notes',
        'actual_date_forwarded' => 'Date Forwarded to PMU',
    ];

    /** Uploaded files: that they changed is shown, never their address. */
    private const array DOCUMENTS = [
        'filepath' => 'approved PR document',
        'po_contract_number_link' => 'PO / Contract document',
        'ntp_link' => 'Notice to Proceed document',
    ];

    /** Field holding an ID => the table that names it. */
    private const array LOOKUPS = [
        'divisions_id' => [Division::class, 'divisions'],
        'cluster_committees_id' => [ClusterCommittee::class, 'clustercommittee'],
        'category_id' => [Category::class, 'category'],
        'venue_specific_id' => [VenueSpecific::class, 'name'],
        'venue_province_huc_id' => [ProvinceHuc::class, 'province_huc'],
        'end_users_id' => [EndUser::class, 'endusers'],
        'fund_source_id' => [FundSource::class, 'fundsources'],
        'supplier_id' => [Supplier::class, 'name'],
        'mode_of_procurement_id' => [ModeOfProcurement::class, 'modeofprocurements'],
        'pr_stage_id' => [ProcurementStage::class, 'procurementstage'],
        'remarks_id' => [Remarks::class, 'remarks'],
    ];

    private const array YES_NO = ['approved_ppmp', 'app_updated', 'early_procurement'];

    private const array MONEY = ['abc', 'amount', 'awarded_amount', 'contract_amount'];

    /** @var array<string, array<int|string, mixed>> */
    private array $names = [];

    /** @var array<string, array<string, mixed>> item ID => its number and description */
    private array $items = [];

    /**
     * Newest first.
     *
     * @param  array{search?: string, user?: string, type?: string, division?: string, from?: string, until?: string}  $filters
     * @return LengthAwarePaginator<int, mixed>
     */
    public static function paginate(array $filters, int $perPage, int $page): LengthAwarePaginator
    {
        return (new self)->page($filters, $perPage, $page);
    }

    /**
     * The users who have changed a PR, for the filter.
     *
     * @return list<array{value: string, label: string}>
     */
    public static function users(): array
    {
        return array_values(User::query()
            ->whereIn('id', Audit::query()->whereIn('auditable_type', array_keys(self::SOURCES))->whereNotNull('user_id')->distinct()->select('user_id'))
            ->orderBy('name')
            ->get(['id', 'name'])
            ->map(fn (User $user): array => ['value' => (string) $user->id, 'label' => (string) $user->name])
            ->all());
    }

    /**
     * @param  array{search?: string, user?: string, type?: string, division?: string, from?: string, until?: string}  $filters
     * @return LengthAwarePaginator<int, mixed>
     */
    private function page(array $filters, int $perPage, int $page): LengthAwarePaginator
    {
        // A save's row IDs are gathered in one string; the default cuts it at 1 KB.
        DB::statement('SET SESSION group_concat_max_len = 1000000');

        // Counted in the same pass: grouping every row twice took twice as long.
        /** @var list<\stdClass> $saves */
        $saves = $this->saves($filters)->selectRaw('COUNT(*) OVER() as total')->forPage($page, $perPage)->get()->all();
        // A page past the end has no row to carry the total.
        $total = $saves === [] ? ($page > 1 ? $this->saves($filters)->getCountForPagination() : 0) : (int) $saves[0]->total;
        $groups = new Paginator([], $total, $perPage, $page, ['path' => Paginator::resolveCurrentPath()]);
        $groups->withQueryString();
        // "auditID:reference,..." per save.
        $refs = [];
        foreach ($saves as $i => $save) {
            foreach (explode(',', (string) $save->rows_refs) as $pair) {
                [$id, $ref] = explode(':', $pair, 2);
                $refs[$i][(int) $id] = $ref;
            }
        }

        $audits = Audit::query()
            ->whereIn('id', array_merge([], ...array_map(array_keys(...), $refs)))
            ->get()
            ->keyBy('id');
        $users = User::query()->whereIn('id', array_filter(array_column($saves, 'user_id')))->pluck('name', 'id');
        $projects = Procurement::withTrashed()->whereIn('procID', array_column($saves, 'proc'))
            ->get(['procID', 'pr_number', 'procurement_program_project'])
            ->keyBy('procID');

        $this->rememberItems(array_column($saves, 'proc'), $audits->all());

        $entries = [];

        foreach ($saves as $i => $save) {
            ksort($refs[$i]);
            $project = $projects->get($save->proc);
            $at = Date::parse((string) $save->at);

            $entries[] = [
                'id' => (int) $save->top,
                'date' => $at->format('M j, Y'),
                'time' => $at->format('g:i A'),
                'who' => (string) ($users[$save->user_id] ?? 'System'),
                'procID' => (string) $save->proc,
                'pr_number' => (string) $project?->pr_number,
                'project' => (string) $project?->procurement_program_project,
                'lines' => $this->entryLines($refs[$i], $audits->all()),
            ];
        }

        $groups->setCollection(collect($entries));

        return $groups;
    }

    /**
     * One row per user, PR and minute, matching the filters.
     *
     * @param  array{search?: string, user?: string, type?: string, division?: string, from?: string, until?: string}  $filters
     */
    private function saves(array $filters): Builder
    {
        $union = null;

        foreach (self::SOURCES as $model => [$type, $table, $column]) {
            if (($filters['type'] ?? '') !== '' && $filters['type'] !== $type) {
                continue;
            }

            $rows = $this->rowsOf($model, $table, $column, $filters);
            $union = $union?->unionAll($rows) ?? $rows;
        }

        // An unknown type filter matches nothing.
        $union ??= $this->rowsOf(Procurement::class, null, null, $filters)->whereRaw('1 = 0');

        // A reference is a PR's ID or one of its item's, "{procID}-{n}".
        $query = DB::query()->fromSub($union, 'r')
            ->leftJoin('procurements as whole', 'whole.procID', '=', 'r.ref')
            ->leftJoin('procurements as item', fn ($join) => $join
                ->whereNull('whole.procID')
                ->whereRaw("item.procID = LEFT(r.ref, CHAR_LENGTH(r.ref) - CHAR_LENGTH(SUBSTRING_INDEX(r.ref, '-', -1)) - 1)"))
            ->join('procurements as pr', fn ($join) => $join->whereRaw('pr.procID = COALESCE(whole.procID, item.procID)'))
            ->selectRaw("pr.procID as proc, r.user_id, MAX(r.created_at) as at, MAX(r.id) as top, GROUP_CONCAT(DISTINCT CONCAT(r.id, ':', r.ref)) as rows_refs")
            ->groupByRaw("pr.procID, r.user_id, r.src, DATE_FORMAT(r.created_at, '%Y-%m-%d %H:%i')")
            ->orderByDesc('at')
            ->orderByDesc('top');

        if (($filters['division'] ?? '') !== '') {
            $query->where('pr.divisions_id', (int) $filters['division']);
        }

        if (($filters['search'] ?? '') !== '') {
            $term = '%'.addcslashes($filters['search'], '\\%_').'%';
            $query->where(fn (Builder $q) => $q->where('pr.pr_number', 'like', $term)->orWhere('pr.procurement_program_project', 'like', $term));
        }

        return $query;
    }

    /**
     * The audit rows of one model, each with the reference (PR or item ID) it is
     * about: from the record, or from the row's own values once it is deleted.
     *
     * @param  array{user?: string, from?: string, until?: string}  $filters
     */
    private function rowsOf(string $model, ?string $table, ?string $column, array $filters): Builder
    {
        $query = DB::table('audits as a')->where('a.auditable_type', $model);

        if ($model === Pmu::class) {
            // One PMU record can cover several PRs: it appears under each of them.
            $query->join('pmu_po as t', 't.pmu_id', '=', DB::raw('CAST(a.auditable_id AS UNSIGNED)'));
            $ref = 't.ref_id';
        } elseif ($table === null || $column === null) {
            $ref = 'a.auditable_id';
        } else {
            $query->leftJoin("{$table} as t", 't.id', '=', DB::raw('CAST(a.auditable_id AS UNSIGNED)'));
            // Written out in full: nothing in the SQL is put together from values.
            $ref = match ($column) {
                'procID' => "COALESCE(t.procID, JSON_UNQUOTE(JSON_EXTRACT(a.new_values, '$.procID')), JSON_UNQUOTE(JSON_EXTRACT(a.old_values, '$.procID')))",
                'prItemID' => "COALESCE(t.prItemID, JSON_UNQUOTE(JSON_EXTRACT(a.new_values, '$.prItemID')), JSON_UNQUOTE(JSON_EXTRACT(a.old_values, '$.prItemID')))",
                default => "COALESCE(t.ref_id, JSON_UNQUOTE(JSON_EXTRACT(a.new_values, '$.ref_id')), JSON_UNQUOTE(JSON_EXTRACT(a.old_values, '$.ref_id')))",
            };
        }

        // The URL only tells saves apart: a short hash keeps the grouping in memory.
        $query->select(new Expression('a.id, a.user_id, CRC32(a.url) as src, a.created_at, CAST('.$ref.' AS CHAR(100)) COLLATE utf8mb4_unicode_ci as ref'));

        $this->withoutDefaults($query, $model);

        if (($filters['user'] ?? '') !== '') {
            $query->where('a.user_id', (int) $filters['user']);
        }

        if (($filters['from'] ?? '') !== '') {
            $query->where('a.created_at', '>=', $filters['from'].' 00:00:00');
        }

        if (($filters['until'] ?? '') !== '') {
            $query->where('a.created_at', '<=', $filters['until'].' 23:59:59');
        }

        return $query;
    }

    /**
     * Every new PR and item gets a Pending mode and the first stage from PMIS
     * itself (CreateProcurement). Nobody chose them, so they are not changes.
     */
    private function withoutDefaults(Builder $query, string $model): void
    {
        if ($model === MopLot::class || $model === MopItem::class) {
            $query->whereRaw("NOT (a.event = 'created' AND COALESCE(JSON_UNQUOTE(JSON_EXTRACT(a.new_values, '$.mode_of_procurement_id')), '') = '1' AND COALESCE(JSON_UNQUOTE(JSON_EXTRACT(a.new_values, '$.mode_order')), '') = '1')");
        }

        if ($model === PrLotPrstage::class || $model === PrItemPrstage::class) {
            $query->whereRaw("NOT (a.event = 'created' AND COALESCE(JSON_UNQUOTE(JSON_EXTRACT(a.new_values, '$.pr_stage_id')), '') = '1' AND COALESCE(JSON_UNQUOTE(JSON_EXTRACT(a.new_values, '$.stage_history')), '1') IN ('1', 'null'))");
        }
    }

    /**
     * What each item is called, so a change can name it: from the audit rows of
     * added and removed items, then the items as they are now.
     *
     * @param  list<string>  $procIDs
     * @param  array<int|string, Audit>  $audits
     */
    private function rememberItems(array $procIDs, array $audits): void
    {
        $this->items = [];
        $now = PrItem::query()->whereIn('procID', $procIDs)->get(['prItemID', 'item_no', 'description']);
        $gone = [];

        foreach ($audits as $audit) {
            $id = (string) $audit->getAttribute('auditable_id');

            if ($audit->getAttribute('auditable_type') === PrItem::class && $now->doesntContain('prItemID', $id)) {
                $gone[] = $id;
            }
        }

        // A removed item: its added and removed rows hold what it was.
        $history = $gone === [] ? [] : Audit::query()->where('auditable_type', PrItem::class)->whereIn('auditable_id', $gone)->orderBy('id')->get();

        foreach ($history as $audit) {
            $values = [...$this->values($audit, 'old_values'), ...$this->values($audit, 'new_values')];
            $id = (string) $audit->getAttribute('auditable_id');
            $this->items[$id] = [...$this->items[$id] ?? [], ...array_intersect_key($values, ['item_no' => 1, 'description' => 1])];
        }

        foreach ($now as $item) {
            $this->items[(string) $item->prItemID] = ['item_no' => $item->item_no, 'description' => $item->description];
        }
    }

    /**
     * @param  array<int, string>  $refs  audit ID => reference, oldest first
     * @param  array<int|string, Audit>  $audits
     * @return list<array{text: string, old: string|null, new: string|null}>
     */
    private function entryLines(array $refs, array $audits): array
    {
        $lines = [];

        foreach ($refs as $id => $ref) {
            $audit = $audits[$id] ?? null;

            if ($audit === null) {
                continue;
            }

            $lines = [...$lines, ...$this->lines($audit, $ref)];
        }

        return $lines === [] ? [$this->line('Saved with no visible change')] : $lines;
    }

    /**
     * @return array<string, mixed>
     */
    private function values(Audit $audit, string $attribute): array
    {
        /** @var array<string, mixed> $values */
        $values = (array) ($audit->getAttribute($attribute) ?? []);

        return V1Times::toManila($audit, $values);
    }

    /**
     * @return list<array{text: string, old: string|null, new: string|null}>
     */
    private function lines(Audit $audit, string $ref): array
    {
        $model = (string) $audit->getAttribute('auditable_type');
        $event = (string) $audit->getAttribute('event');
        $old = $this->values($audit, 'old_values');
        $new = $this->values($audit, 'new_values');

        if ($model === PrItem::class) {
            return $this->itemLines($ref, $event, $old, $new);
        }

        if ($event === 'mop_reset') {
            return [$this->line('Converted from Per Lot to Per Item; the mode of procurement data was cleared')];
        }

        if ($model === Procurement::class && $event === 'created') {
            return [
                $this->line('Created the PR: '.$this->show('procurement_program_project', $new['procurement_program_project'] ?? null)),
                $this->line('ABC: '.$this->show('abc', $new['abc'] ?? null)),
            ];
        }

        // "Item 2: " for a row about one item of the PR.
        $number = $this->text($this->items[$ref]['item_no'] ?? null);
        // A PMU record covers every row under its NOA, so it names no single item.
        $prefix = $number === '' || $model === Pmu::class ? '' : "Item {$number}: ";

        if ($event === 'deleted') {
            // A deleted PR stays one line: listing its fields would read as clearing them.
            $lines = $model === Procurement::class ? [] : $this->deletedLines($prefix, $old);

            return $lines !== [] ? $lines : [$this->line($prefix.'Removed a record of '.Str::lower(self::SECTIONS[$model] ?? self::TYPES[self::SOURCES[$model][0] ?? 'details']))];
        }

        $lines = [];

        foreach ($new as $field => $value) {
            if (isset(self::DOCUMENTS[$field])) {
                $had = $this->text($old[$field] ?? null) !== '';
                $has = $this->text($value) !== '';

                if ($has || $had) {
                    $verb = ! $has ? 'Removed' : ($had ? 'Replaced' : 'Uploaded');
                    $lines[] = $this->line("{$prefix}{$verb} the ".self::DOCUMENTS[$field]);
                }

                continue;
            }

            if (! isset(self::FIELDS[$field])) {
                continue;
            }

            $label = $prefix.self::FIELDS[$field];

            if ($event === 'created') {
                if ($this->text($value) !== '') {
                    $lines[] = $this->line("{$label}: ".$this->show($field, $value));
                }

                continue;
            }

            $from = $this->show($field, $old[$field] ?? null);
            $to = $this->show($field, $value);

            // "50000.00" saved again as 50000 is not a change.
            if ($from !== $to) {
                $lines[] = $this->line($label, $from, $to);
            }
        }

        return $lines;
    }

    /**
     * What a deleted record held, each value going to blank.
     *
     * @param  array<string, mixed>  $old
     * @return list<array{text: string, old: string|null, new: string|null}>
     */
    private function deletedLines(string $prefix, array $old): array
    {
        $lines = [];

        foreach ($old as $field => $value) {
            if ($this->text($value) === '') {
                continue;
            }

            if (isset(self::DOCUMENTS[$field])) {
                $lines[] = $this->line("{$prefix}Removed the ".self::DOCUMENTS[$field]);
            } elseif (isset(self::FIELDS[$field])) {
                $lines[] = $this->line($prefix.self::FIELDS[$field], $this->show($field, $value), 'blank');
            }
        }

        return $lines;
    }

    /**
     * @param  array<string, mixed>  $old
     * @param  array<string, mixed>  $new
     * @return list<array{text: string, old: string|null, new: string|null}>
     */
    private function itemLines(string $id, string $event, array $old, array $new): array
    {
        $values = $event === 'deleted' ? $old : $new;
        $number = $this->text($values['item_no'] ?? $this->items[$id]['item_no'] ?? null);
        $description = Str::limit($this->text($values['description'] ?? $this->items[$id]['description'] ?? null), 60);
        $item = trim("item {$number}");

        if ($event === 'created' || $event === 'deleted') {
            $verb = $event === 'created' ? 'Added' : 'Removed';

            return [$this->line("{$verb} {$item}: {$description}, ".$this->show('amount', $values['amount'] ?? null))];
        }

        $lines = [];

        foreach (['item_no' => 'number', 'description' => 'description', 'amount' => 'amount'] as $field => $label) {
            if (! array_key_exists($field, $new)) {
                continue;
            }

            $from = $this->show($field, $old[$field] ?? null);
            $to = $this->show($field, $new[$field]);

            if ($from !== $to) {
                // Named, as removing one item renumbers those after it.
                $name = $field === 'description' ? "Item {$number}" : "Item {$number} ({$description})";
                $lines[] = $this->line("{$name} {$label}", $from, $to);
            }
        }

        return $lines;
    }

    private function show(string $field, mixed $value): string
    {
        if (in_array($field, self::YES_NO, true)) {
            return $value ? 'Yes' : 'No';
        }

        $text = $this->text($value);

        if ($text === '') {
            return 'blank';
        }

        if (isset(self::LOOKUPS[$field])) {
            [$model, $column] = self::LOOKUPS[$field];
            $this->names[$field] ??= $model::query()->pluck($column, 'id')->all();

            return trim($this->text($this->names[$field][(int) $text] ?? '(no longer listed)'));
        }

        if (preg_match('/^\d{4}-\d{2}-\d{2}([ T]\d{2}:\d{2}.*)?$/', $text) === 1) {
            // A "Z" at the end is UTC; anything else is already Manila time.
            $at = Date::parse($text)->setTimezone((string) config('app.timezone'));

            return $at->format($at->format('H:i:s') === '00:00:00' ? 'M j, Y' : 'M j, Y g:i A');
        }

        return match (true) {
            in_array($field, self::MONEY, true) && is_numeric($text) => '₱'.number_format((float) $text, 2),
            $field === 'procurement_type' => $text === 'perItem' ? 'Per Item' : 'Per Lot',
            $field === 'manual_status' => Str::headline($text),
            default => $text,
        };
    }

    private function text(mixed $value): string
    {
        return is_scalar($value) ? trim((string) $value) : '';
    }

    /**
     * @return array{text: string, old: string|null, new: string|null}
     */
    private function line(string $text, ?string $old = null, ?string $new = null): array
    {
        return ['text' => $text, 'old' => $old, 'new' => $new];
    }
}
