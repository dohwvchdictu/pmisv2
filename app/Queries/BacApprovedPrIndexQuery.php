<?php

namespace App\Queries;

use App\Models\BACApprovedPR;
use App\Models\ClusterCommittee;
use App\Models\Division;
use App\Models\EndUser;
use App\Models\FundSource;
use App\Models\Procurement;
use App\Models\Remarks;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;

/**
 * The BAC Approved PR list (v1 BacApprovedPrIndexPage): search and six
 * filters (v1's, with End User), applied to the PR of each approved PR.
 *
 * Differences from the Procurements list, as in v1: every filter option is
 * limited to PRs that have an approved PR. The Remarks filter matches the
 * current remark only, as on Procurements (v1 also matched past ones).
 */
final class BacApprovedPrIndexQuery
{
    public const array PER_PAGE_OPTIONS = [5, 10, 25, 50, 100];

    /** Sortable columns (v1 had a fixed newest-first order); all four live on the PR (last_updated_at is v1's newest-activity time). */
    public const array SORTS = ['pr_number', 'date_receipt', 'abc', 'last_updated_at'];

    private const array COLUMNS = [
        'division' => 'divisions_id',
        'cluster' => 'cluster_committees_id',
        'end_user' => 'end_users_id',
        'fund_source' => 'fund_source_id',
    ];

    /**
     * @return array<string, string>
     */
    public static function filters(Request $request): array
    {
        return ProcurementIndexQuery::filters($request, ['search', 'division', 'cluster', 'end_user', 'fund_source', 'remark', 'early']);
    }

    /**
     * @return Builder<BACApprovedPR>
     */
    public static function make(Request $request): Builder
    {
        $filters = self::filters($request);

        $query = BACApprovedPR::query()
            ->select((new BACApprovedPR)->qualifyColumn('*'))
            ->addSelect(['last_updated_at' => Procurement::query()
                ->selectRaw(ProcurementIndexQuery::LAST_UPDATED_SQL)
                ->whereColumn('procurements.procID', (new BACApprovedPR)->qualifyColumn('procID'))])
            ->with([
                'procurement:procID,pr_number,procurement_program_project,cluster_committees_id,divisions_id,category_id,abc,date_receipt',
                'procurement.clusterCommittee:id,clustercommittee',
                'procurement.division:id,abbreviation',
                'procurement.category:id,category,bac_type_id',
                'procurement.category.bacType:id,abbreviation',
            ])
            ->whereHas('procurement', fn (Builder $q) => self::apply($q, $filters));

        $sort = $request->string('sort')->toString();
        $column = ltrim($sort, '-');

        if (in_array($column, self::SORTS, true)) {
            $direction = str_starts_with($sort, '-') ? 'desc' : 'asc';

            // The alias is already selected; the PR's other columns come from a subquery, without joining.
            $query->orderBy(
                $column === 'last_updated_at'
                    ? $column
                    : Procurement::query()->select($column)->whereColumn('procurements.procID', (new BACApprovedPR)->qualifyColumn('procID')),
                $direction,
            );
        } else {
            // v1: newest first.
            $query->latest();
        }

        return $query->orderByDesc('id');
    }

    /**
     * @param  Builder<Procurement>  $query
     * @param  array<string, string>  $filters
     */
    public static function apply(Builder $query, array $filters, ?string $except = null): void
    {
        if (isset($filters['search']) && $except !== 'search') {
            $term = '%'.str_replace(['\\', '%', '_'], ['\\\\', '\%', '\_'], $filters['search']).'%';
            $query->where(fn (Builder $q) => $q
                ->where('pr_number', 'like', $term)
                ->orWhere('procurement_program_project', 'like', $term));
        }

        foreach (self::COLUMNS as $key => $column) {
            if (isset($filters[$key]) && $except !== $key) {
                $query->where($column, $filters[$key]);
            }
        }

        if (isset($filters['remark']) && $except !== 'remark') {
            $query->filterByRemark($filters['remark']);
        }

        if (isset($filters['early']) && $except !== 'early') {
            $query->where('early_procurement', (int) $filters['early']);
        }
    }

    /**
     * v1 loadFilterOptions(): each list offers the values found on approved
     * PRs that match the other filters.
     *
     * @param  array<string, string>  $filters
     * @return array<string, list<array{value: string, label: string}>>
     */
    public static function options(array $filters): array
    {
        unset($filters['search']);

        $base = function (string $except) use ($filters): Builder {
            $query = Procurement::query()->whereHas('bacApprovedPr');
            self::apply($query, $filters, $except);

            return $query;
        };

        $list = fn (Builder $query, string $label, array $ids): array => array_values($query
            ->whereIn('id', $ids)
            ->orderBy($label)
            ->get(['id', $label])
            ->map(fn ($row): array => ['value' => (string) $row->getKey(), 'label' => (string) $row->getAttribute($label)])
            ->all());

        $ids = fn (string $key): array => $base($key)->distinct()->pluck(self::COLUMNS[$key])->filter()->values()->all();

        $remarkBase = $base('remark');
        $lot = (clone $remarkBase)->where('procurement_type', 'perLot')->with('currentLotRemark:id,procID,remarks_id,remark_history')->get(['procID'])
            ->pluck('currentLotRemark.remarks_id');
        $item = (clone $remarkBase)->where('procurement_type', 'perItem')->with('pr_items.currentItemRemark:id,prItemID,remarks_id,remark_history')->get(['procID'])
            ->flatMap(fn (Procurement $p) => $p->pr_items->pluck('currentItemRemark.remarks_id'));

        return [
            'divisions' => $list(Division::query(), 'abbreviation', $ids('division')),
            'clusters' => $list(ClusterCommittee::query(), 'clustercommittee', $ids('cluster')),
            'end_users' => $list(EndUser::query(), 'endusers', $ids('end_user')),
            'fund_sources' => $list(FundSource::query(), 'fundsources', $ids('fund_source')),
            'remarks' => $list(Remarks::query(), 'remarks', $lot->merge($item)->filter()->unique()->values()->all()),
        ];
    }
}
