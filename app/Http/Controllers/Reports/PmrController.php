<?php

namespace App\Http\Controllers\Reports;

use App\Exports\PmrExport;
use App\Http\Controllers\Controller;
use App\Models\ClusterCommittee;
use App\Models\FundSource;
use App\Models\ModeOfProcurement;
use App\Models\Procurement;
use App\Models\User;
use App\Queries\PmrIndexQuery;
use App\Support\DataTable;
use App\Support\ProcurementViewData;
use App\Support\QueuedExports;
use App\Support\Reports\Pmr;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/**
 * v1 App\Livewire\Reports\PmrCatAPage and PmrCatBPage (/reports/pmr-cat-a,
 * /reports/pmr-cat-b): the Procurement Monitoring Reports and their Excel
 * exports. The route sets the category.
 */
class PmrController extends Controller
{
    private const array PER_PAGE = [10, 25, 50, 100];

    public function index(Request $request): Response
    {
        $filters = $this->filters($request);
        $perPage = DataTable::perPage($request, self::PER_PAGE, 10);

        // v1 pages by PR; a CAT B Per Item PR shows a row per item.
        $page = PmrIndexQuery::make($filters)
            ->paginate($perPage, ['*'], 'page', max(1, $request->integer('page', 1)))
            ->withQueryString();
        /** @var list<Procurement> $procurements */
        $procurements = $page->items();
        $context = Pmr::context($procurements, $filters['category']);
        $rows = [];
        foreach ($procurements as $p) {
            foreach (Pmr::rows($p, $context, $filters['category'], page: true) as $i => $row) {
                // The PR behind the row (its link) and a key unique per row (a Per Item PR has several).
                $rows[] = [...$row, 'proc_id' => (string) $p->procID, 'row_key' => $p->procID.'#'.$i];
            }
        }

        // The list pages' table state (docs/modal-pattern.md): the filters in
        // the URL as filter[...], echoed back for the toolbar. No sort: v1's
        // report has none (PR number order).
        $table = DataTable::state($request, '', self::PER_PAGE, 10);
        $table['sort'] = null;
        $table['filter'] = $this->activeFilters($request, $filters);

        return Inertia::render('reports/pmr', [
            'category' => $filters['category'],
            'columns' => Pmr::columns(),
            // The shape DataTable reads (as a resource collection of a
            // paginator); counted by PR, not by row (CAT B shows a row per item).
            'rows' => [
                'data' => $rows,
                'links' => ['first' => null, 'last' => null, 'prev' => null, 'next' => null],
                'meta' => [
                    'current_page' => $page->currentPage(),
                    'from' => $page->firstItem(),
                    'last_page' => $page->lastPage(),
                    'path' => $request->url(),
                    'per_page' => $perPage,
                    'to' => $page->lastItem(),
                    'total' => $page->total(),
                ],
            ],
            'table' => $table,
            // A PR number opens the Procurements View Details modal over the
            // report (?pr=procID, view_procurement): `details` + `stageHistory`.
            ...ProcurementViewData::modalProps($request, 'pr'),
            'filters' => [...$filters, 'per_page' => $perPage],
            // Named: every report calls its prop `options`, and a once prop is
            // remembered by name, so another report's lists would be reused.
            'options' => Inertia::once(fn (): array => [
                'clusters' => ClusterCommittee::query()->orderBy('clustercommittee')->get()
                    ->map(fn (ClusterCommittee $c): array => ['value' => (string) $c->id, 'label' => (string) $c->clustercommittee])->all(),
                'modes' => ModeOfProcurement::query()->orderBy('id')->get()
                    ->map(fn (ModeOfProcurement $m): array => ['value' => (string) $m->id, 'label' => (string) $m->modeofprocurements])->all(),
                'fund_sources' => FundSource::query()->orderBy('fundsources')->get()
                    ->map(fn (FundSource $f): array => ['value' => (string) $f->id, 'label' => (string) $f->fundsources])->all(),
            ])->as('pmr-options'),
        ]);
    }

    /**
     * v1 exportToExcel(), in the background: the file is listed on the
     * Exports page, which downloads it when it is ready.
     */
    public function store(Request $request, #[CurrentUser] User $user): JsonResponse
    {
        $filters = $this->filters($request);

        $export = QueuedExports::start(
            user: $user,
            type: 'pmr-cat-'.strtolower($filters['category']),
            baseName: 'PMR_CAT_'.$filters['category'].'_'.$filters['year'],
            query: $filters,
            rowCount: PmrIndexQuery::make($filters)->count(),
            makeExport: fn (int $exportId): PmrExport => new PmrExport($exportId, $filters),
        );

        // The report page waits for its own file (a loading overlay, then the
        // download); there is no Exports page.
        return response()->json(['id' => $export->id]);
    }

    /**
     * @return array{category: 'A'|'B', search: string, year: int, cluster: int|null, fund_source: int|null, mode: int|null}
     */
    private function filters(Request $request): array
    {
        // The page sends filter[year]=..; the export (and v1's links) send them flat.
        $input = fn (string $key): mixed => $request->input('filter.'.$key, $request->input($key));
        $number = fn (string $key): int => is_numeric($input($key)) ? (int) $input($key) : 0;
        $year = $number('year') ?: (int) now()->year;
        $search = $input('search');

        return [
            'category' => $request->route('category') === 'B' ? 'B' : 'A',
            'search' => is_string($search) ? trim($search) : '',
            'year' => $year >= 2000 && $year <= 2099 ? $year : (int) now()->year,
            'cluster' => $number('cluster') > 0 ? $number('cluster') : null,
            'fund_source' => $number('fund_source') > 0 ? $number('fund_source') : null,
            'mode' => $number('mode') > 0 ? $number('mode') : null,
        ];
    }

    /**
     * The filters in effect, as the toolbar shows them (filter[...] strings).
     * The year is listed only when the URL gave one, so the default year
     * isn't counted as an applied filter.
     *
     * @param  array{category: 'A'|'B', search: string, year: int, cluster: int|null, fund_source: int|null, mode: int|null}  $filters
     * @return array<string, string>
     */
    private function activeFilters(Request $request, array $filters): array
    {
        $given = $request->has('filter.year') || $request->has('year');

        return array_map(strval(...), array_filter([
            'search' => $filters['search'],
            'year' => $given ? $filters['year'] : null,
            'cluster' => $filters['cluster'],
            'fund_source' => $filters['fund_source'],
            'mode' => $filters['mode'],
        ], fn (string|int|null $value): bool => $value !== null && $value !== ''));
    }
}
