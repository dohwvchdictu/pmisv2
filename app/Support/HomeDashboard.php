<?php

namespace App\Support;

use App\Models\Division;
use App\Models\Procurement;
use App\Queries\PmuIndexQuery;
use App\Queries\SupplyIndexQuery;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * PMIS v1's dashboard (app/Livewire/HomePage.php), same queries and output.
 *
 * Filters, as v1's query string: selectedYear (PR-number year prefix, default
 * the current year, "all" for every year), selectedQuarter (1-4 on
 * date_receipt within that year, "all"), selectedDivision (id or "all").
 * Soft-deleted PRs are excluded (Procurement uses SoftDeletes).
 *
 * v1 also computed stage/remark/venue/category-type counts but never displayed
 * them (and its recent-PRs getter was never called); only what the page shows
 * is computed here.
 */
final readonly class HomeDashboard
{
    /** [fresh seconds, stale-until seconds] for Cache::flexible(). */
    public const array TTL = [30, 90];

    public function __construct(
        public string $year,
        public string $quarter,
        public string $division,
    ) {}

    public static function fromRequest(Request $request): self
    {
        $year = $request->string('selectedYear')->toString() ?: (string) now()->year;
        $quarter = $request->string('selectedQuarter')->toString() ?: 'all';
        $division = $request->string('selectedDivision')->toString() ?: 'all';

        // v1: the quarter only applies within a specific year.
        if ($year === 'all') {
            $quarter = 'all';
        }

        return new self(
            $year === 'all' || ctype_digit($year) ? $year : (string) now()->year,
            in_array($quarter, ['1', '2', '3', '4'], true) ? $quarter : 'all',
            $division === 'all' || ctype_digit($division) ? $division : 'all',
        );
    }

    /**
     * @return array{selectedYear: string, selectedQuarter: string, selectedDivision: string}
     */
    public function filters(): array
    {
        return [
            'selectedYear' => $this->year,
            'selectedQuarter' => $this->quarter,
            'selectedDivision' => $this->division,
        ];
    }

    /**
     * Distinct PR-number years ("2026-0001" -> "2026"), newest first.
     *
     * @return list<string>
     */
    public static function availableYears(): array
    {
        return array_values(Procurement::query()
            ->whereNotNull('pr_number')
            ->where('pr_number', 'like', '%-%')
            ->selectRaw("SUBSTRING_INDEX(pr_number, '-', 1) as year")
            ->distinct()
            ->orderByDesc('year')
            ->pluck('year')
            ->map(fn (mixed $year): string => (string) $year)
            ->all());
    }

    /**
     * Active divisions for the filter, as v1 (Division::where('is_active', true)).
     *
     * @return list<array{id: int, label: string}>
     */
    public static function divisionOptions(): array
    {
        return array_values(Division::query()
            ->where('is_active', true)
            ->get(['id', 'abbreviation', 'divisions'])
            ->map(fn (Division $d): array => [
                'id' => (int) $d->id,
                'label' => (string) ($d->abbreviation ?? $d->divisions),
            ])
            ->all());
    }

    /**
     * Everything the page shows, cached per filter combination.
     *
     * @return array<string, mixed>
     */
    public function stats(): array
    {
        // Filter values are validated in fromRequest() (digits or "all").
        $key = "home-dashboard:{$this->year}:{$this->quarter}:{$this->division}";

        return Cache::flexible($key, self::TTL, function (): array {
            $monthly = $this->monthly();

            return [
                'summary' => $this->summary(),
                'divisionCounts' => $this->divisionCounts(),
                'categoryCounts' => $this->categoryCounts(),
                'fundSourceCounts' => $this->fundSourceCounts(),
                'monthly' => $monthly,
                'bacMonthly' => $this->bacMonthly(array_column($monthly, 'month')),
                'modes' => $this->modes(),
            ];
        });
    }

    /**
     * v1 getClusterCommitteeCountsProperty(): for one division, independent of
     * the division filter but within the year/quarter filters.
     *
     * @return array{division: string, clusters: list<array{name: string, count: int, totalAbc: string}>}
     */
    public function clusterBreakdown(int $divisionId): array
    {
        $query = Procurement::query()->where('procurements.divisions_id', $divisionId);
        $this->applyPeriod($query);

        $clusters = array_values($query
            ->join('cluster_committees', 'procurements.cluster_committees_id', '=', 'cluster_committees.id')
            ->select(
                'cluster_committees.clustercommittee as name',
                DB::raw('count(*) as count'),
                DB::raw('SUM(procurements.abc) as total_abc'),
            )
            ->groupBy('cluster_committees.id', 'cluster_committees.clustercommittee')
            ->orderByDesc('count')
            ->toBase()
            ->get()
            ->map(fn (object $row): array => [
                'name' => (string) $row->name,
                'count' => (int) $row->count,
                'totalAbc' => number_format((float) ($row->total_abc ?? 0), 2),
            ])
            ->all());

        return [
            'division' => (string) (Division::query()->find($divisionId)->divisions ?? ''),
            'clusters' => $clusters,
        ];
    }

    /**
     * v1 baseQuery(): division + PR-number year prefix + optional quarter.
     *
     * @return Builder<Procurement>
     */
    private function baseQuery(): Builder
    {
        $query = Procurement::query();

        if ($this->division !== 'all') {
            $query->where('procurements.divisions_id', $this->division);
        }

        $this->applyPeriod($query);

        return $query;
    }

    /**
     * @param  Builder<Procurement>  $query
     */
    private function applyPeriod(Builder $query): void
    {
        if ($this->year !== 'all') {
            $query->where('procurements.pr_number', 'like', $this->year.'-%');
        }

        if (($dates = $this->quarterDates()) !== null) {
            $query->whereBetween('procurements.date_receipt', $dates);
        }
    }

    /**
     * @return array{0: string, 1: string}|null
     */
    private function quarterDates(): ?array
    {
        if ($this->year === 'all' || $this->quarter === 'all') {
            return null;
        }

        $range = [
            '1' => ['01-01', '03-31'],
            '2' => ['04-01', '06-30'],
            '3' => ['07-01', '09-30'],
            '4' => ['10-01', '12-31'],
        ][$this->quarter];

        return [$this->year.'-'.$range[0], $this->year.'-'.$range[1]];
    }

    /**
     * v1 getSummaryStatsProperty(). Amounts are number_format()ed as in v1.
     *
     * @return array{total: int, totalAbc: string, bacCategories: list<array<string, mixed>>, divisionAbc: list<array<string, mixed>>}
     */
    private function summary(): array
    {
        $total = $this->baseQuery()->count();
        $totalAbc = (float) $this->baseQuery()->sum('abc');

        $bacCategories = array_values($this->baseQuery()
            ->join('bac_types', 'procurements.bac_type_id', '=', 'bac_types.id')
            ->select(
                'bac_types.abbreviation',
                'bac_types.name',
                DB::raw('count(*) as count'),
                DB::raw('SUM(procurements.abc) as total_abc'),
            )
            ->groupBy('bac_types.id', 'bac_types.abbreviation', 'bac_types.name')
            ->orderByDesc('count')
            ->toBase()
            ->get()
            ->map(fn (object $row): array => [
                'name' => (string) $row->abbreviation,
                'fullName' => (string) $row->name,
                'count' => (int) $row->count,
                'totalAbc' => number_format((float) ($row->total_abc ?? 0), 2),
            ])
            ->all());

        $divisionAbc = array_values($this->baseQuery()
            ->join('divisions', 'procurements.divisions_id', '=', 'divisions.id')
            ->select(
                'divisions.abbreviation',
                'divisions.divisions',
                DB::raw('SUM(procurements.abc) as total_abc'),
            )
            ->groupBy('divisions.id', 'divisions.abbreviation', 'divisions.divisions')
            ->orderByDesc('total_abc')
            ->toBase()
            ->get()
            ->map(fn (object $row): array => [
                'abbreviation' => (string) $row->abbreviation,
                'fullName' => (string) $row->divisions,
                'totalAbc' => number_format((float) ($row->total_abc ?? 0), 2),
            ])
            ->all());

        return [
            'total' => $total,
            'totalAbc' => number_format($totalAbc, 2),
            'bacCategories' => $bacCategories,
            'divisionAbc' => $divisionAbc,
        ];
    }

    /**
     * v1 getDivisionCountsProperty(): ordered by division id.
     *
     * @return list<array{id: int, division: string, name: string, count: int}>
     */
    private function divisionCounts(): array
    {
        return array_values($this->baseQuery()
            ->join('divisions', 'procurements.divisions_id', '=', 'divisions.id')
            ->select('divisions.id', 'divisions.abbreviation', 'divisions.divisions', DB::raw('count(*) as count'))
            ->groupBy('divisions.id', 'divisions.abbreviation', 'divisions.divisions')
            ->orderBy('divisions.id')
            ->toBase()
            ->get()
            ->map(fn (object $row): array => [
                'id' => (int) $row->id,
                'division' => (string) $row->abbreviation,
                'name' => (string) $row->divisions,
                'count' => (int) $row->count,
            ])
            ->all());
    }

    /**
     * @return list<array{name: string, count: int}>
     */
    private function categoryCounts(): array
    {
        return array_values($this->baseQuery()
            ->join('categories', 'procurements.category_id', '=', 'categories.id')
            ->select('categories.category as name', DB::raw('count(*) as count'))
            ->groupBy('categories.id', 'categories.category')
            ->orderByDesc('count')
            ->toBase()
            ->get()
            ->map(fn (object $row): array => ['name' => (string) $row->name, 'count' => (int) $row->count])
            ->all());
    }

    /**
     * @return list<array{name: string, count: int}>
     */
    private function fundSourceCounts(): array
    {
        return array_values($this->baseQuery()
            ->whereNotNull('procurements.fund_source_id')
            ->join('fund_sources', 'procurements.fund_source_id', '=', 'fund_sources.id')
            ->select('fund_sources.fundsources as name', DB::raw('count(*) as count'))
            ->groupBy('fund_sources.id', 'fund_sources.fundsources')
            ->orderByDesc('count')
            ->toBase()
            ->get()
            ->map(fn (object $row): array => ['name' => (string) $row->name, 'count' => (int) $row->count])
            ->all());
    }
    /**
     * PRs received per month (and their ABC). A specific year shows its 12
     * months by date_receipt; "all" the latest 24 months with data.
     *
     * @return list<array{month: string, count: int, abc: float}>
     */
    private function monthly(): array
    {
        $query = $this->baseQuery()->whereNotNull('procurements.date_receipt');

        if ($this->year !== 'all') {
            $query->whereYear('procurements.date_receipt', (int) $this->year);
        }

        $rows = $query
            ->selectRaw("DATE_FORMAT(procurements.date_receipt, '%Y-%m') as ym, COUNT(*) as count, COALESCE(SUM(procurements.abc), 0) as total_abc")
            ->groupBy('ym')
            ->orderBy('ym')
            ->toBase()
            ->get()
            ->map(fn (object $row): array => [
                'month' => (string) $row->ym,
                'count' => (int) $row->count,
                'abc' => (float) $row->total_abc,
            ]);

        return array_values($this->year === 'all' ? $rows->take(-24)->all() : $rows->all());
    }

    /**
     * PRs received per month for each BAC category, on the same months as
     * monthly() so the series line up (zero where a category had none).
     * Keyed by the category's full name, as the overview cards show it.
     *
     * @param  list<string>  $months  "YYYY-MM", ascending
     * @return array<string, list<int>>
     */
    private function bacMonthly(array $months): array
    {
        if ($months === []) {
            return [];
        }

        $query = $this->baseQuery()
            ->whereNotNull('procurements.date_receipt')
            ->join('bac_types', 'procurements.bac_type_id', '=', 'bac_types.id');

        if ($this->year !== 'all') {
            $query->whereYear('procurements.date_receipt', (int) $this->year);
        }

        $counts = [];
        $rows = $query
            ->selectRaw("bac_types.name as name, DATE_FORMAT(procurements.date_receipt, '%Y-%m') as ym, COUNT(*) as count")
            ->groupBy('bac_types.name', 'ym')
            ->toBase()
            ->get();

        foreach ($rows as $row) {
            $counts[(string) $row->name][(string) $row->ym] = (int) $row->count;
        }

        return array_map(
            fn (array $byMonth): array => array_map(
                fn (string $month): int => $byMonth[$month] ?? 0,
                $months,
            ),
            $counts,
        );
    }

    /**
     * Current mode of procurement (latest mop_lot per lot, mop_item per item).
     *
     * @return list<array{name: string, count: int}>
     */
    private function modes(): array
    {
        $lots = $this->baseQuery()
            ->join('mop_lot as ml', 'ml.procID', '=', 'procurements.procID')
            ->whereRaw('ml.id = (select max(m2.id) from mop_lot m2 where m2.procID = procurements.procID)')
            ->join('mode_of_procurements as m', 'm.id', '=', 'ml.mode_of_procurement_id')
            ->select('m.modeofprocurements as name', DB::raw('count(*) as count'))
            ->groupBy('m.modeofprocurements')
            ->toBase()
            ->get();

        $items = $this->baseQuery()
            ->join('mop_item as mi', 'mi.procID', '=', 'procurements.procID')
            ->whereRaw('mi.id = (select max(m2.id) from mop_item m2 where m2.prItemID = mi.prItemID)')
            ->join('mode_of_procurements as m', 'm.id', '=', 'mi.mode_of_procurement_id')
            ->select('m.modeofprocurements as name', DB::raw('count(*) as count'))
            ->groupBy('m.modeofprocurements')
            ->toBase()
            ->get();

        $merged = [];
        foreach ($lots->concat($items) as $row) {
            $merged[$row->name] = ($merged[$row->name] ?? 0) + (int) $row->count;
        }
        arsort($merged);

        return array_values(array_map(
            fn (string $name, int $count): array => ['name' => $name, 'count' => $count],
            array_keys($merged),
            $merged,
        ));
    }
}
