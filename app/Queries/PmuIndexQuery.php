<?php

namespace App\Queries;

use Illuminate\Database\Query\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\DB;

/**
 * The PMU list (v1 PmuIndexPage): Notices of Award forwarded to PMU, one row
 * per NOA. A NOA is listed when a Per Lot PR (or a Per Item item) awarded
 * under it has reached stage 7 "Forwarded to PMU" and its pmus row exists.
 *
 *   pending   pmus.date_received IS NULL
 *   received  pmus.date_received IS NOT NULL, with v1's PO Status and PO
 *             Issuance filters, sorted by date received or NOA number
 */
final class PmuIndexQuery
{
    public const int FORWARDED_TO_PMU = 7;

    public const array PO_STATUSES = ['not_started', 'pending_entry', 'po_prep', 'usec', 'return_to_bac', 'for_end_user_compliance', 'forwarded_to_supply'];

    public const array PER_PAGE_OPTIONS = [5, 10, 25, 50];

    public const int DEFAULT_PER_PAGE = 10;

    /** Sortable columns (both tabs). */
    public const array SORTS = ['notice_of_award_number', 'date_forwarded', 'date_received', 'notice_of_award'];

    public const array PO_ISSUANCE = ['on_track', 'due_soon', 'overdue', 'exceeded'];

    /** pmu_po fields that make a PO "complete" (v1's Ready to Forward). */
    private const string COMPLETE = 'pmu_po.po_date IS NOT NULL AND pmu_po.po_contract_number IS NOT NULL AND pmu_po.contract_amount IS NOT NULL AND pmu_po.contract_signing_date IS NOT NULL AND pmu_po.notice_to_proceed_date IS NOT NULL AND pmu_po.po_contract_number_link IS NOT NULL AND pmu_po.date_po_receipt_by_supplier IS NOT NULL AND pmu_po.date_coa_stamped_received IS NOT NULL';

    /**
     * One row per NOA (v1 buildUnionQuery's outer query).
     */
    public static function make(string $search = ''): Builder
    {
        $union = self::lots($search)->unionAll(self::items($search));

        return DB::query()
            ->fromSub($union, 'combined')
            ->select(
                'notice_of_award_number',
                DB::raw('MAX(date_forwarded) as date_forwarded'),
                DB::raw('MAX(notice_of_award) as notice_of_award'),
                DB::raw('MAX(date_received) as date_received'),
                DB::raw('MAX(received_remarks) as received_remarks'),
                DB::raw('COUNT(*) as procurement_count'),
            )
            ->groupBy('notice_of_award_number')
            ->orderByDesc('notice_of_award_number');
    }

    /**
     * @param  array{po_status?: string, po_issuance?: string, sort?: string, dir?: string}  $filters
     */
    public static function received(string $search, array $filters): Builder
    {
        $query = self::make($search)->whereNotNull('date_received');

        $status = $filters['po_status'] ?? '';
        if (in_array($status, self::PO_STATUSES, true)) {
            $query->whereIn('notice_of_award_number', self::noasWithStatus($status));
        }

        $issuance = $filters['po_issuance'] ?? '';
        if (in_array($issuance, self::PO_ISSUANCE, true)) {
            $query->whereIn('notice_of_award_number', self::noasWithIssuance($issuance));
        }

        return self::sorted($query, $filters['sort'] ?? '', 'date_received');
    }

    /**
     * Order by a whitelisted column ("-" prefix = descending); anything else
     * falls back to $default, newest first. Ties (NOAs received in one batch
     * share a date) go by NOA number, so polling and paging keep their order.
     */
    public static function sorted(Builder $query, string $sort, string $default): Builder
    {
        $column = ltrim($sort, '-');
        $direction = str_starts_with($sort, '-') ? 'desc' : 'asc';
        if (! in_array($column, self::SORTS, true)) {
            [$column, $direction] = [$default, 'desc'];
        }

        $query->reorder($column, $direction);

        return $column === 'notice_of_award_number' ? $query : $query->orderByDesc('notice_of_award_number');
    }

    /** How many NOAs a (grouped) list query returns. */
    public static function count(Builder $query): int
    {
        return DB::query()->fromSub($query->reorder(), 'noas')->count();
    }

    private static function lots(string $search): Builder
    {
        $query = DB::table('procurements')
            ->join('post_procurements', 'procurements.procID', '=', 'post_procurements.ref_id')
            ->join('pmus', 'post_procurements.notice_of_award_number', '=', 'pmus.notice_of_award_number')
            ->whereExists(fn (Builder $q) => $q->select(DB::raw(1))->from('pr_lot_prstage')
                ->whereColumn('pr_lot_prstage.procID', 'procurements.procID')
                ->where('pr_lot_prstage.pr_stage_id', self::FORWARDED_TO_PMU))
            ->whereNotNull('post_procurements.notice_of_award_number')
            ->whereNull('pmus.deleted_at');

        if ($search !== '') {
            $like = '%'.$search.'%';
            $query->where(fn (Builder $q) => $q
                ->where('procurements.pr_number', 'like', $like)
                ->orWhere('post_procurements.notice_of_award_number', 'like', $like)
                ->orWhere('procurements.procurement_program_project', 'like', $like)
                ->orWhereExists(fn (Builder $sub) => $sub->select(DB::raw(1))->from('pmu_po')
                    ->whereColumn('pmu_po.ref_id', 'procurements.procID')
                    ->whereColumn('pmu_po.pmu_id', 'pmus.id')
                    ->whereNull('pmu_po.deleted_at')
                    ->where('pmu_po.po_contract_number', 'like', $like)));
        }

        return $query->select(self::NOA_COLUMNS);
    }

    private static function items(string $search): Builder
    {
        $query = DB::table('procurements')
            ->join('pr_items', 'pr_items.procID', '=', 'procurements.procID')
            ->join('post_procurements', 'post_procurements.ref_id', '=', 'pr_items.prItemID')
            ->join('pmus', 'post_procurements.notice_of_award_number', '=', 'pmus.notice_of_award_number')
            ->whereExists(fn (Builder $q) => $q->select(DB::raw(1))->from('pr_item_prstage')
                ->whereColumn('pr_item_prstage.prItemID', 'pr_items.prItemID')
                ->where('pr_item_prstage.pr_stage_id', self::FORWARDED_TO_PMU))
            ->whereNotNull('post_procurements.notice_of_award_number')
            ->whereNull('pmus.deleted_at');

        if ($search !== '') {
            $like = '%'.$search.'%';
            $query->where(fn (Builder $q) => $q
                ->where('procurements.pr_number', 'like', $like)
                ->orWhere('post_procurements.notice_of_award_number', 'like', $like)
                ->orWhere('pr_items.description', 'like', $like)
                ->orWhereExists(fn (Builder $sub) => $sub->select(DB::raw(1))->from('pmu_po')
                    ->whereColumn('pmu_po.ref_id', 'pr_items.prItemID')
                    ->whereColumn('pmu_po.pmu_id', 'pmus.id')
                    ->whereNull('pmu_po.deleted_at')
                    ->where('pmu_po.po_contract_number', 'like', $like)));
        }

        return $query->select(self::NOA_COLUMNS);
    }

    private const array NOA_COLUMNS = [
        'post_procurements.notice_of_award_number',
        'pmus.date_forwarded',
        'post_procurements.notice_of_award',
        'pmus.date_received',
        'pmus.received_remarks',
    ];

    /**
     * v1 buildWarningCounts(): per NOA, POs past their deadline (exceeded:
     * issued late; overdue: not issued, deadline passed) or due within 3 days.
     * v1 doesn't leave out deleted POs here; kept.
     *
     * @return Collection<string, \stdClass>
     */
    public static function warningCounts(): Collection
    {
        $today = Date::today()->toDateString();
        $soon = Date::today()->addDays(3)->toDateString();

        return DB::table('pmus')
            ->join('pmu_po', 'pmu_po.pmu_id', '=', 'pmus.id')
            ->whereNotNull('pmu_po.po_date_deadline')
            ->whereNull('pmus.deleted_at')
            ->select(
                'pmus.notice_of_award_number',
                DB::raw('SUM(CASE WHEN pmu_po.po_date IS NOT NULL AND pmu_po.po_date > pmu_po.po_date_deadline THEN 1 ELSE 0 END) as exceeded_count'),
                DB::raw('SUM(CASE WHEN pmu_po.po_date IS NULL AND pmu_po.po_date_deadline < ? THEN 1 ELSE 0 END) as overdue_count'),
                DB::raw('SUM(CASE WHEN pmu_po.po_date IS NULL AND pmu_po.po_date_deadline >= ? AND pmu_po.po_date_deadline <= ? THEN 1 ELSE 0 END) as soon_count'),
            )
            ->addBinding([$today, $today, $soon], 'select')
            ->groupBy('pmus.notice_of_award_number')
            ->get()
            ->keyBy('notice_of_award_number');
    }

    /**
     * v1 buildPoIssuanceCounts(): per NOA, how many of its POs are in each
     * PO status (the manual statuses win; otherwise PO Preparation, For
     * Approval of HOPE or Ready to Forward from the filled fields).
     *
     * @return Collection<string, \stdClass>
     */
    public static function statusCounts(): Collection
    {
        $complete = self::COMPLETE;

        return DB::table('pmus')
            ->join('pmu_po', 'pmu_po.pmu_id', '=', 'pmus.id')
            ->whereNull('pmus.deleted_at')
            ->whereNull('pmu_po.deleted_at')
            ->select(
                'pmus.notice_of_award_number',
                DB::raw('COUNT(*) as total_count'),
                DB::raw("SUM(CASE WHEN pmu_po.manual_status IS NULL AND {$complete} THEN 1 ELSE 0 END) as ready_to_forward_count"),
                DB::raw('SUM(CASE WHEN pmu_po.manual_status IS NULL AND pmu_po.po_date IS NOT NULL AND pmu_po.po_contract_number IS NOT NULL AND pmu_po.contract_amount IS NULL THEN 1 ELSE 0 END) as po_prep_count'),
                DB::raw('SUM(CASE WHEN pmu_po.manual_status IS NULL AND pmu_po.contract_amount IS NOT NULL AND NOT (pmu_po.po_date IS NOT NULL AND pmu_po.po_contract_number IS NOT NULL AND pmu_po.contract_signing_date IS NOT NULL AND pmu_po.notice_to_proceed_date IS NOT NULL AND pmu_po.po_contract_number_link IS NOT NULL AND pmu_po.date_po_receipt_by_supplier IS NOT NULL AND pmu_po.date_coa_stamped_received IS NOT NULL) THEN 1 ELSE 0 END) as usec_count'),
                DB::raw("SUM(CASE WHEN pmu_po.manual_status = 'return_to_bac' AND NOT ({$complete}) THEN 1 ELSE 0 END) as return_to_bac_count"),
                DB::raw("SUM(CASE WHEN pmu_po.manual_status = 'for_end_user_compliance' AND NOT ({$complete}) THEN 1 ELSE 0 END) as end_user_count"),
                DB::raw("SUM(CASE WHEN pmu_po.manual_status = 'forwarded_to_supply' THEN 1 ELSE 0 END) as forwarded_to_supply_count"),
            )
            ->groupBy('pmus.notice_of_award_number')
            ->get()
            ->keyBy('notice_of_award_number');
    }

    /**
     * @return list<string>
     */
    private static function receivedNoas(): array
    {
        return array_values(DB::table('pmus')->whereNotNull('date_received')->whereNull('deleted_at')
            ->pluck('notice_of_award_number')->map(fn (mixed $noa): string => (string) $noa)->all());
    }

    /**
     * @return list<string>
     */
    private static function noasWithStatus(string $status): array
    {
        $counts = self::statusCounts();
        $n = fn (\stdClass $c, string $key): int => (int) ($c->{$key} ?? 0);

        if ($status === 'not_started') {
            return array_values(array_filter(self::receivedNoas(), fn (string $noa): bool => ! $counts->has($noa)));
        }

        $match = match ($status) {
            'pending_entry' => fn (\stdClass $c): bool => $n($c, 'total_count') > 0
                && $n($c, 'ready_to_forward_count') === 0 && $n($c, 'po_prep_count') === 0 && $n($c, 'usec_count') === 0
                && $n($c, 'return_to_bac_count') === 0 && $n($c, 'end_user_count') === 0 && $n($c, 'forwarded_to_supply_count') === 0,
            'forwarded_to_supply' => fn (\stdClass $c): bool => $n($c, 'forwarded_to_supply_count') > 0,
            'return_to_bac' => fn (\stdClass $c): bool => $n($c, 'return_to_bac_count') > 0,
            'for_end_user_compliance' => fn (\stdClass $c): bool => $n($c, 'end_user_count') > 0,
            'usec' => fn (\stdClass $c): bool => $n($c, 'usec_count') > 0,
            default => fn (\stdClass $c): bool => $n($c, 'po_prep_count') > 0,
        };

        return array_values(array_map(strval(...), $counts->filter($match)->keys()->all()));
    }

    /**
     * @return list<string>
     */
    private static function noasWithIssuance(string $issuance): array
    {
        $counts = self::warningCounts();
        $n = fn (?\stdClass $c, string $key): int => (int) ($c->{$key} ?? 0);

        if ($issuance === 'on_track') {
            return array_values(array_filter(self::receivedNoas(), function (string $noa) use ($counts, $n): bool {
                $c = $counts->get($noa);

                return $n($c, 'exceeded_count') === 0 && $n($c, 'overdue_count') === 0 && $n($c, 'soon_count') === 0;
            }));
        }

        $key = ['due_soon' => 'soon_count', 'overdue' => 'overdue_count', 'exceeded' => 'exceeded_count'][$issuance];

        return array_values(array_map(strval(...), $counts->filter(fn (\stdClass $c): bool => $n($c, $key) > 0)->keys()->all()));
    }

    /**
     * v1 buildExpandedPaginator() / openViewModal(): the PRs and items
     * awarded under a NOA, with their PMU PO.
     *
     * @return Collection<int, \stdClass>
     */
    public static function rows(string $noa): Collection
    {
        $pmuId = DB::table('pmus')->where('notice_of_award_number', $noa)->whereNull('deleted_at')->value('id');

        $po = [
            'suppliers.name as supplier_name',
            'post_procurements.resolution_award_number',
            'post_procurements.resolution_award_date',
            'post_procurements.awarded_amount',
            'post_procurements.date_receipt_of_supplier_noa',
            'pmu_po.po_date_deadline',
            'pmu_po.po_date',
            'pmu_po.po_contract_number',
            'pmu_po.po_contract_number_link',
            'pmu_po.ntp_link',
            'pmu_po.contract_amount',
            'pmu_po.contract_signing_date',
            'pmu_po.notice_to_proceed_date',
            'pmu_po.date_po_receipt_by_supplier',
            'pmu_po.date_coa_stamped_received',
            'pmu_po.remarks',
            'pmu_po.manual_status',
            'pmu_po.id as pmu_po_id',
            'pmu_po.forwarded_to_supply_at',
        ];

        $lots = DB::table('procurements')
            ->join('post_procurements', 'procurements.procID', '=', 'post_procurements.ref_id')
            ->join('pmus', 'post_procurements.notice_of_award_number', '=', 'pmus.notice_of_award_number')
            ->leftJoin('suppliers', 'suppliers.id', '=', 'post_procurements.supplier_id')
            ->leftJoin('pmu_po', fn ($join) => $join->on('pmu_po.ref_id', '=', 'procurements.procID')
                ->where('pmu_po.pmu_id', '=', $pmuId)->whereNull('pmu_po.deleted_at'))
            ->where('post_procurements.notice_of_award_number', $noa)
            ->whereNull('pmus.deleted_at')
            ->whereExists(fn (Builder $q) => $q->select(DB::raw(1))->from('pr_lot_prstage')
                ->whereColumn('pr_lot_prstage.procID', 'procurements.procID')
                ->where('pr_lot_prstage.pr_stage_id', self::FORWARDED_TO_PMU))
            ->select(['procurements.procID', 'procurements.procID as row_key', DB::raw("'lot' as row_type"), 'procurements.pr_number', 'procurements.procurement_program_project as description', 'procurements.abc', ...$po])
            ->get();

        $items = DB::table('pr_items')
            ->join('procurements', 'procurements.procID', '=', 'pr_items.procID')
            ->join('post_procurements', 'post_procurements.ref_id', '=', 'pr_items.prItemID')
            ->join('pmus', 'post_procurements.notice_of_award_number', '=', 'pmus.notice_of_award_number')
            ->leftJoin('suppliers', 'suppliers.id', '=', 'post_procurements.supplier_id')
            ->leftJoin('pmu_po', fn ($join) => $join->on('pmu_po.ref_id', '=', 'pr_items.prItemID')
                ->where('pmu_po.pmu_id', '=', $pmuId)->whereNull('pmu_po.deleted_at'))
            ->whereExists(fn (Builder $q) => $q->select(DB::raw(1))->from('pr_item_prstage')
                ->whereColumn('pr_item_prstage.prItemID', 'pr_items.prItemID')
                ->where('pr_item_prstage.pr_stage_id', self::FORWARDED_TO_PMU))
            ->where('post_procurements.notice_of_award_number', $noa)
            ->whereNull('pmus.deleted_at')
            ->select(['procurements.procID', 'pr_items.prItemID as row_key', DB::raw("'item' as row_type"), 'procurements.pr_number', 'pr_items.description', 'pr_items.amount as abc', ...$po])
            ->orderBy('procurements.pr_number')
            ->orderBy('pr_items.item_no')
            ->get();

        return $lots->merge($items)->values();
    }
}
