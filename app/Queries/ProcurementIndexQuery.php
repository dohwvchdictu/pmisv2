<?php

namespace App\Queries;

use App\Models\BACType;
use App\Models\Category;
use App\Models\ClusterCommittee;
use App\Models\Division;
use App\Models\FundSource;
use App\Models\PrItem;
use App\Models\Procurement;
use App\Models\Remarks;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Query\Builder as QueryBuilder;
use Illuminate\Http\Request;

/**
 * The Procurements list (v1 ProcurementIndexPage): search, the six filters,
 * the cascading filter options and v1's "Last Updated" column, all in SQL.
 *
 *   ?filter[search]=      PR number, program/project, or the IB number of the
 *                         current mode (a PR's own or an item's) (LIKE)
 *   ?filter[division]=    divisions_id
 *   ?filter[cluster]=     cluster_committees_id
 *   ?filter[bac]=         bac_type_id of the PR's category (Category A / B)
 *   ?filter[fund_source]= fund_source_id
 *   ?filter[remark]=      remarks_id (lot remark for Per Lot, item remarks for Per Item)
 *   ?filter[early]=       1 | 0
 */
final class ProcurementIndexQuery
{
    public const string DEFAULT_SORT = '-pr_number';

    /** v1's per-page choices and default. */
    public const array PER_PAGE_OPTIONS = [5, 10, 25, 50, 100];

    /** Filter key => procurements column. */
    private const array COLUMNS = [
        'division' => 'divisions_id',
        'cluster' => 'cluster_committees_id',
        'fund_source' => 'fund_source_id',
    ];

    /** The filters this list offers. */
    private const array FILTERS = ['search', 'division', 'cluster', 'bac', 'fund_source', 'remark', 'early'];

    /** Sortable columns (v1 had a fixed pr_number DESC order). */
    public const array SORTS = ['pr_number', 'date_receipt', 'abc', 'last_updated_at'];

    /** v1's query-string names, still accepted from old links. */
    public const array LEGACY_FILTERS = [
        'search' => 'search',
        'divisionFilter' => 'division',
        'clusterCommitteeFilter' => 'cluster',
        'fundSourceFilter' => 'fund_source',
        'remarkFilter' => 'remark',
        'earlyProcurementFilter' => 'early',
    ];

    /**
     * @param  list<string>  $keys  the filters the calling list offers
     * @return array<string, string>
     */
    public static function filters(Request $request, array $keys = self::FILTERS): array
    {
        $filters = [];
        foreach ($keys as $key) {
            $value = trim($request->string("filter.{$key}")->toString());

            if ($value !== '') {
                $filters[$key] = $value;
            }
        }

        if (isset($filters['early']) && ! in_array($filters['early'], ['0', '1'], true)) {
            unset($filters['early']);
        }

        return $filters;
    }

    /**
     * @return Builder<Procurement>
     */
    public static function make(Request $request): Builder
    {
        $query = Procurement::query()
            ->select('procurements.*')
            ->selectRaw(self::LAST_UPDATED_SQL.' as last_updated_at')
            ->with([
                'currentPrStage.procurementStage',
                'division:id,abbreviation',
                'clusterCommittee:id,clustercommittee',
                'category:id,category,bac_type_id',
                'category.bacType:id,name',
                'fundSource:id,fundsources',
                'currentLotRemark.remark',
                // The current mode's IB number (Per Lot).
                'mopLots',
                // Only what the row's summary needs; the item list loads on expand.
                'pr_items' => fn ($items) => $items->select(['prItemID', 'procID'])->with('currentItemRemark.remark'),
            ]);

        self::apply($query, self::filters($request));

        $sort = $request->string('sort')->toString() ?: self::DEFAULT_SORT;
        $column = ltrim($sort, '-');
        $query->orderBy(
            in_array($column, self::SORTS, true) ? $column : 'pr_number',
            str_starts_with($sort, '-') || ! in_array($column, self::SORTS, true) ? 'desc' : 'asc',
        )->orderByDesc('procurements.procID');

        return $query;
    }

    /**
     * v1's last activity: the newest of the PR, its stages, remarks and
     * post-procurement rows ("1970-01-01" when there is none).
     */
    public const string LAST_UPDATED_SQL = "GREATEST(
        COALESCE(procurements.updated_at, '1970-01-01 00:00:00'),
        COALESCE((SELECT MAX(created_at) FROM pr_lot_prstage WHERE pr_lot_prstage.procID = procurements.procID), '1970-01-01 00:00:00'),
        COALESCE((SELECT MAX(created_at) FROM pr_item_prstage WHERE pr_item_prstage.procID = procurements.procID), '1970-01-01 00:00:00'),
        COALESCE((SELECT MAX(updated_at) FROM pr_lot_remark WHERE pr_lot_remark.procID = procurements.procID), '1970-01-01 00:00:00'),
        COALESCE((SELECT MAX(updated_at) FROM pr_item_remark WHERE pr_item_remark.procID = procurements.procID), '1970-01-01 00:00:00'),
        COALESCE((SELECT MAX(updated_at) FROM post_procurements WHERE post_procurements.ref_id = procurements.procID AND post_procurements.deleted_at IS NULL), '1970-01-01 00:00:00')
    )";

    /**
     * @param  Builder<Procurement>  $query
     * @param  array<string, string>  $filters
     */
    public static function apply(Builder $query, array $filters, ?string $except = null): void
    {
        if (isset($filters['search']) && $except !== 'search') {
            $term = '%'.str_replace(['\\', '%', '_'], ['\\\\', '\%', '\_'], $filters['search']).'%';
            $query->where(fn (Builder $q) => $q
                ->where('procurements.pr_number', 'like', $term)
                ->orWhere('procurements.procurement_program_project', 'like', $term)
                ->orWhere(fn (Builder $ib) => ModeOfProcurementIndexQuery::currentIb($ib, fn (QueryBuilder $b) => $b->where('bid_schedules.ib_number', 'like', $term))));
        }

        foreach (self::COLUMNS as $key => $column) {
            if (isset($filters[$key]) && $except !== $key) {
                $query->where("procurements.{$column}", $filters[$key]);
            }
        }

        // Through the category, which the row's CAT badge also reads.
        if (isset($filters['bac']) && $except !== 'bac') {
            $query->whereHas('category', fn (Builder $q) => $q->where('bac_type_id', $filters['bac']));
        }

        if (isset($filters['remark']) && $except !== 'remark') {
            $query->filterByRemark($filters['remark']);
        }

        if (isset($filters['early']) && $except !== 'early') {
            $query->where('procurements.early_procurement', (int) $filters['early']);
        }
    }

    /**
     * v1 loadFilterOptions(): with no filter set every option is offered;
     * otherwise each list only offers values found on PRs matching the
     * other filters (the search box doesn't narrow them, as in v1).
     *
     * @param  array<string, string>  $filters
     * @return array<string, list<array{value: string, label: string}>>
     */
    public static function options(array $filters): array
    {
        unset($filters['search']);
        $narrowed = $filters !== [];

        $ids = function (string $key) use ($filters, $narrowed): ?array {
            if (! $narrowed) {
                return null;
            }

            $query = Procurement::query();
            self::apply($query, $filters, $key);

            return $query->distinct()->pluck(self::COLUMNS[$key])->filter()->values()->all();
        };

        $list = function (Builder $query, string $label, ?array $ids): array {
            if ($ids !== null) {
                $query->whereIn('id', $ids);
            }

            return array_values($query->orderBy($label)->get(['id', $label])
                ->map(fn ($row): array => ['value' => (string) $row->getKey(), 'label' => (string) $row->getAttribute($label)])
                ->all());
        };

        return [
            'divisions' => $list(Division::query(), 'abbreviation', $ids('division')),
            'clusters' => $list(ClusterCommittee::query(), 'clustercommittee', $ids('cluster')),
            'bac_types' => $list(BACType::query(), 'name', $narrowed ? self::bacTypeIds($filters) : null),
            'fund_sources' => $list(FundSource::query(), 'fundsources', $ids('fund_source')),
            'remarks' => $list(Remarks::query(), 'remarks', $narrowed ? self::currentRemarkIds($filters) : null),
        ];
    }

    /**
     * The BAC types of the matching PRs' categories.
     *
     * @param  array<string, string>  $filters
     * @return list<int>
     */
    private static function bacTypeIds(array $filters): array
    {
        $base = Procurement::query();
        self::apply($base, $filters, 'bac');

        return array_values(Category::query()
            ->whereIn('id', $base->select('procurements.category_id'))
            ->distinct()
            ->pluck('bac_type_id')
            ->filter()
            ->map(intval(...))
            ->all());
    }

    /**
     * The remarks the matching PRs currently show: the lot remark of Per Lot
     * PRs and the item remarks of Per Item PRs (v1 used the latest row by
     * remark_history).
     *
     * @param  array<string, string>  $filters
     * @return list<int>
     */
    private static function currentRemarkIds(array $filters): array
    {
        $base = Procurement::query();
        self::apply($base, $filters, 'remark');

        $lot = (clone $base)->where('procurement_type', 'perLot')
            ->with('currentLotRemark:id,procID,remarks_id,remark_history')
            ->get(['procID'])
            ->pluck('currentLotRemark.remarks_id');

        $itemProcIds = (clone $base)->where('procurement_type', 'perItem')->pluck('procID');
        $item = PrItem::query()
            ->whereIn('procID', $itemProcIds)
            ->with('currentItemRemark:id,prItemID,remarks_id,remark_history')
            ->get(['prItemID'])
            ->pluck('currentItemRemark.remarks_id');

        return array_values($lot->merge($item)->filter()->map(intval(...))->unique()->all());
    }
}
