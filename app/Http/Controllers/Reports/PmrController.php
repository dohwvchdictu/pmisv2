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
use App\Support\QueuedExports;
use App\Support\Reports\Pmr;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\RedirectResponse;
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
        $perPage = in_array($request->integer('per_page'), self::PER_PAGE, true) ? $request->integer('per_page') : 10;

        // v1 pages by PR; a CAT B Per Item PR shows a row per item.
        $page = PmrIndexQuery::make($filters)->paginate($perPage)->withQueryString();
        /** @var list<Procurement> $procurements */
        $procurements = $page->items();
        $context = Pmr::context($procurements, $filters['category']);
        $rows = [];
        foreach ($procurements as $p) {
            array_push($rows, ...Pmr::rows($p, $context, $filters['category'], page: true));
        }

        return Inertia::render('reports/pmr', [
            'category' => $filters['category'],
            'columns' => Pmr::columns(),
            'rows' => [
                'data' => $rows,
                'current_page' => $page->currentPage(),
                'last_page' => $page->lastPage(),
                'from' => $page->firstItem(),
                'to' => $page->lastItem(),
                'total' => $page->total(),
            ],
            'filters' => [...$filters, 'per_page' => $perPage],
            'options' => Inertia::once(fn (): array => [
                'clusters' => ClusterCommittee::query()->orderBy('clustercommittee')->get()
                    ->map(fn (ClusterCommittee $c): array => ['value' => $c->id, 'label' => (string) $c->clustercommittee])->all(),
                'modes' => ModeOfProcurement::query()->orderBy('id')->get()
                    ->map(fn (ModeOfProcurement $m): array => ['value' => $m->id, 'label' => (string) $m->modeofprocurements])->all(),
                'fund_sources' => FundSource::query()->orderBy('fundsources')->get()
                    ->map(fn (FundSource $f): array => ['value' => $f->id, 'label' => (string) $f->fundsources])->all(),
            ]),
        ]);
    }

    /**
     * v1 exportToExcel(), in the background: the file is listed on the
     * Exports page, which downloads it when it is ready.
     */
    public function store(Request $request, #[CurrentUser] User $user): RedirectResponse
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

        return to_route('exports.index', ['new' => $export->id]);
    }

    /**
     * @return array{category: 'A'|'B', search: string, year: int, cluster: int|null, fund_source: int|null, mode: int|null}
     */
    private function filters(Request $request): array
    {
        $year = $request->integer('year', (int) now()->year);
        $id = fn (string $key): ?int => $request->integer($key) > 0 ? $request->integer($key) : null;

        return [
            'category' => $request->route('category') === 'B' ? 'B' : 'A',
            'search' => trim($request->string('search')->toString()),
            'year' => $year >= 2000 && $year <= 2099 ? $year : (int) now()->year,
            'cluster' => $id('cluster'),
            'fund_source' => $id('fund_source'),
            'mode' => $id('mode'),
        ];
    }
}
