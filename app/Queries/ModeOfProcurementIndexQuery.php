<?php

namespace App\Queries;

use App\Models\BACType;
use App\Models\BidSchedule;
use App\Models\Category;
use App\Models\ModeOfProcurement;
use App\Models\Procurement;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Query\Builder as QueryBuilder;
use Illuminate\Http\Request;

/**
 * The Mode of Procurement list (v1 ModeOfProcurementIndexPage), newest PR
 * first. A PR's (or item's) current mode is the one with the highest
 * mode_order.
 *
 *   ?filter[search]=    PR number, program/project, or the IB number of the
 *                       current mode (Per Lot PR or any item)
 *   ?filter[bac]=       the category's BAC type
 *   ?filter[category]=  category_id
 *   ?filter[ib]=        IB number of the current mode (exact)
 *   ?filter[mode]=      current mode of procurement
 *   ?filter[pr_type]=   perLot | perItem
 */
final class ModeOfProcurementIndexQuery
{
    public const array PER_PAGE_OPTIONS = [5, 10, 25, 50, 100];

    public const int DEFAULT_PER_PAGE = 10;

    /** Sortable columns (v1 was newest first); last_updated_at is the PR's newest activity. */
    public const array SORTS = ['pr_number', 'date_receipt', 'abc', 'last_updated_at'];

    /** v1's query-string names, still accepted from old links. */
    public const array LEGACY_FILTERS = [
        'search' => 'search',
        'bacCategoryFilter' => 'bac',
        'categoryFilter' => 'category',
        'ibNumberFilter' => 'ib',
        'currentModeFilter' => 'mode',
    ];

    /**
     * @return array<string, string>
     */
    public static function filters(Request $request): array
    {
        $filters = [];
        foreach (['search', 'bac', 'category', 'ib', 'mode', 'pr_type'] as $key) {
            $value = trim($request->string("filter.{$key}")->toString());
            if ($value !== '') {
                $filters[$key] = $value;
            }
        }

        if (isset($filters['pr_type']) && ! in_array($filters['pr_type'], ['perLot', 'perItem'], true)) {
            unset($filters['pr_type']);
        }

        return $filters;
    }

    /**
     * @return Builder<Procurement>
     */
    public static function make(Request $request): Builder
    {
        $filters = self::filters($request);

        $sort = $request->string('sort')->toString();
        $column = ltrim($sort, '-');

        return Procurement::query()
            ->select('procurements.*')
            ->selectRaw(ProcurementIndexQuery::LAST_UPDATED_SQL.' as last_updated_at')
            ->with([
                'mopLots.modeOfProcurement',
                'division:id,abbreviation',
                'category.bacType',
                'clusterCommittee',
                'fundSource',
            ])
            // A Per Item PR's items load when its row is expanded.
            ->withCount('pr_items')
            ->when(isset($filters['search']), function (Builder $q) use ($filters): void {
                $term = '%'.$filters['search'].'%';
                $q->where(fn (Builder $q2) => $q2
                    ->where('pr_number', 'like', $term)
                    ->orWhere('procurement_program_project', 'like', $term)
                    ->orWhere(fn (Builder $q3) => self::currentIb($q3, fn (QueryBuilder $b) => $b->where('bid_schedules.ib_number', 'like', $term))));
            })
            ->when(isset($filters['bac']), fn (Builder $q) => $q->whereHas('category', fn (Builder $c) => $c->where('bac_type_id', $filters['bac'])))
            ->when(isset($filters['category']), fn (Builder $q) => $q->where('category_id', $filters['category']))
            ->when(isset($filters['pr_type']), fn (Builder $q) => $q->where('procurement_type', $filters['pr_type']))
            ->when(isset($filters['mode']), fn (Builder $q) => $q->where(fn (Builder $q2) => $q2
                ->where(fn (Builder $lot) => $lot->where('procurement_type', 'perLot')
                    ->whereExists(fn (QueryBuilder $e) => self::currentLotMop($e)->where('mop_lot.mode_of_procurement_id', $filters['mode'])))
                ->orWhere(fn (Builder $items) => $items->where('procurement_type', 'perItem')
                    ->whereExists(fn (QueryBuilder $e) => $e->selectRaw('1')->from('pr_items')
                        ->whereColumn('pr_items.procID', 'procurements.procID')
                        ->whereExists(fn (QueryBuilder $m) => self::currentItemMop($m)->where('mop_item.mode_of_procurement_id', $filters['mode']))))))
            ->when(isset($filters['ib']), fn (Builder $q) => $q->where(fn (Builder $q2) => self::currentIb($q2, fn (QueryBuilder $b) => $b->where('bid_schedules.ib_number', $filters['ib']))))
            ->when(
                in_array($column, self::SORTS, true),
                fn (Builder $q) => $q->orderBy($column, str_starts_with($sort, '-') ? 'desc' : 'asc'),
                // v1 latest(): newest created first.
                fn (Builder $q) => $q->latest(),
            )
            ->orderByDesc('procID');
    }

    /**
     * PRs whose current mode (Per Lot) or an item's current mode (Per Item)
     * has a bid schedule matching $match.
     *
     * @param  Builder<Procurement>  $q
     * @param  callable(QueryBuilder): mixed  $match
     */
    private static function currentIb(Builder $q, callable $match): void
    {
        $q->where(fn (Builder $lot) => $lot->where('procurement_type', 'perLot')
            ->whereExists(fn (QueryBuilder $e) => self::currentLotMop($e)
                ->whereExists(function (QueryBuilder $b) use ($match): void {
                    $b->selectRaw('1')->from('bid_schedules')
                        ->whereColumn('bid_schedules.ref_id', 'mop_lot.procID')
                        ->whereColumn('bid_schedules.mop_uid', 'mop_lot.uid');
                    $match($b);
                })))
            ->orWhere(fn (Builder $items) => $items->where('procurement_type', 'perItem')
                ->whereExists(fn (QueryBuilder $e) => $e->selectRaw('1')->from('pr_items')
                    ->whereColumn('pr_items.procID', 'procurements.procID')
                    ->whereExists(fn (QueryBuilder $m) => self::currentItemMop($m)
                        ->whereExists(function (QueryBuilder $b) use ($match): void {
                            $b->selectRaw('1')->from('bid_schedules')
                                ->whereColumn('bid_schedules.ref_id', 'mop_item.prItemID')
                                ->whereColumn('bid_schedules.mop_uid', 'mop_item.uid');
                            $match($b);
                        }))));
    }

    /** The PR's mop_lot rows with no later mode_order. */
    private static function currentLotMop(QueryBuilder $q): QueryBuilder
    {
        return $q->selectRaw('1')->from('mop_lot')
            ->whereColumn('mop_lot.procID', 'procurements.procID')
            ->whereNotExists(fn (QueryBuilder $n) => $n->selectRaw('1')->from('mop_lot as ml2')
                ->whereColumn('ml2.procID', 'mop_lot.procID')
                ->whereColumn('ml2.mode_order', '>', 'mop_lot.mode_order'));
    }

    /** The item's mop_item rows with no later mode_order. */
    private static function currentItemMop(QueryBuilder $q): QueryBuilder
    {
        return $q->selectRaw('1')->from('mop_item')
            ->whereColumn('mop_item.prItemID', 'pr_items.prItemID')
            ->whereNotExists(fn (QueryBuilder $n) => $n->selectRaw('1')->from('mop_item as mi2')
                ->whereColumn('mi2.prItemID', 'mop_item.prItemID')
                ->whereColumn('mi2.mode_order', '>', 'mop_item.mode_order'));
    }

    /**
     * The filters' choices. Categories follow the BAC category filter.
     *
     * @param  array<string, string>  $filters
     * @return array<string, list<array{value: string, label: string}>>
     */
    public static function options(array $filters): array
    {
        $opt = fn (mixed $value, mixed $label): array => ['value' => (string) $value, 'label' => (string) $label];

        return [
            'bac_types' => array_values(BACType::query()->orderBy('name')->get()->map(fn (BACType $b): array => $opt($b->id, $b->name))->all()),
            'categories' => array_values(Category::query()->orderBy('category')
                ->when(isset($filters['bac']), fn (Builder $q) => $q->where('bac_type_id', $filters['bac']))
                ->get()->map(fn (Category $c): array => $opt($c->id, $c->category))->all()),
            // v1 sorts IB numbers by their first number.
            'ib_numbers' => array_values(BidSchedule::query()->whereNotNull('ib_number')->where('ib_number', '!=', '')
                ->distinct()->pluck('ib_number')
                ->sortBy(fn (string $ib): int => preg_match('/\d+/', $ib, $m) === 1 ? (int) $m[0] : 0)
                ->values()->map(fn (string $ib): array => $opt($ib, $ib))->all()),
            'modes' => array_values(ModeOfProcurement::query()->orderBy('id')->get()
                ->map(fn (ModeOfProcurement $m): array => $opt($m->id, $m->modeofprocurements))->all()),
        ];
    }
}
