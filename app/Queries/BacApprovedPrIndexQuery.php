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
 * The BAC Approved PR list (v1 BacApprovedPrIndexPage): the same search and
 * six filters as Procurements, applied to the PR of each approved PR.
 *
 * Differences from the Procurements list, as in v1: every filter option is
 * limited to PRs that have an approved PR, and the Remarks filter matches a
 * lot remark or an item remark whatever the PR type.
 */
final class BacApprovedPrIndexQuery
{
    public const array PER_PAGE_OPTIONS = [5, 10, 25, 50, 100];

    public const int DEFAULT_PER_PAGE = 10;

    private const array COLUMNS = [
        'division' => 'divisions_id',
        'cluster' => 'cluster_committees_id',
        'end_user' => 'end_users_id',
        'fund_source' => 'fund_source_id',
    ];

    /**
     * @return Builder<BACApprovedPR>
     */
    public static function make(Request $request): Builder
    {
        $filters = ProcurementIndexQuery::filters($request);

        return BACApprovedPR::query()
            ->with(['procurement:procID,pr_number,procurement_program_project,cluster_committees_id,abc', 'procurement.clusterCommittee:id,clustercommittee'])
            ->whereHas('procurement', fn (Builder $q) => self::apply($q, $filters))
            // v1: newest first.
            ->latest()
            ->orderByDesc('id');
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
            $remark = $filters['remark'];
            $query->where(fn (Builder $q) => $q
                ->whereHas('currentLotRemark', fn (Builder $s) => $s->where('remarks_id', $remark))
                ->orWhereHas('pr_items.currentItemRemark', fn (Builder $s) => $s->where('remarks_id', $remark)));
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
        $lot = (clone $remarkBase)->with('currentLotRemark:id,procID,remarks_id,remark_history')->get(['procID'])
            ->pluck('currentLotRemark.remarks_id');
        $item = (clone $remarkBase)->with('pr_items.currentItemRemark:id,prItemID,remarks_id,remark_history')->get(['procID'])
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
