<?php

namespace App\Http\Controllers\Reports;

use App\Exports\ProcurementStatusExport;
use App\Http\Controllers\Controller;
use App\Models\Category;
use App\Models\ClusterCommittee;
use App\Models\FundSource;
use App\Models\Procurement;
use App\Models\User;
use App\Queries\ProcurementStatusIndexQuery;
use App\Support\ProcurementViewData;
use App\Support\QueuedExports;
use App\Support\Reports\ProcurementStatus;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Pagination\LengthAwarePaginator;
use Inertia\Inertia;
use Inertia\Response;

/**
 * v1 App\Livewire\Reports\ProcurementStatusPage (/reports/bac/procurement-status)
 * and its Excel export.
 */
class ProcurementStatusController extends Controller
{
    private const array PER_PAGE = [5, 10, 25, 50, 100];

    public function index(Request $request): Response
    {
        $filters = $this->filters($request);
        $perPage = fn (string $key): int => in_array($request->integer($key), self::PER_PAGE, true) ? $request->integer($key) : 5;

        $completed = ProcurementStatusIndexQuery::make($filters, 'completed')
            ->paginate($perPage('per_page'), ['*'], 'page')->withQueryString();
        $ongoing = ProcurementStatusIndexQuery::make($filters, 'ongoing')
            ->paginate($perPage('ongoing_per_page'), ['*'], 'ongoing_page')->withQueryString();

        return Inertia::render('reports/procurement-status', [
            // A Code (PAP) opens the Procurements View Details modal (?pr=procID, view_procurement).
            ...ProcurementViewData::modalProps($request, 'pr'),
            'completed' => $this->section($completed, true),
            'ongoing' => $this->section($ongoing, false),
            // Over every matching record, so loaded after the page (v1 computeTotals()).
            'totals' => Inertia::defer(fn (): array => ProcurementStatus::totals($filters)),
            'filters' => [
                ...$filters,
                'per_page' => $perPage('per_page'),
                'ongoing_per_page' => $perPage('ongoing_per_page'),
            ],
            'quarterName' => ProcurementStatus::quarterName($filters['quarter']),
            'years' => range((int) now()->year + 1, 2020),
            // Named: every report calls its prop `options`, and a once prop is
            // remembered by name, so another report's lists would be reused.
            'options' => Inertia::once(fn (): array => [
                'end_users' => ClusterCommittee::query()->distinct()->pluck('clustercommittee')->filter()->sort()->values()->all(),
                'fund_sources' => FundSource::query()->distinct()->pluck('fundsources')->filter()->sort()->values()->all(),
                'categories' => Category::query()->orderBy('category')->pluck('category')->filter()->values()->all(),
            ])->as('procurement-status-options'),
        ]);
    }

    /**
     * v1 exportToExcel(), in the background: the file is listed on the
     * Exports page, which downloads it when it is ready.
     */
    public function store(Request $request, #[CurrentUser] User $user): JsonResponse
    {
        $filters = $this->filters($request);

        $export = QueuedExports::startWhole(
            user: $user,
            type: 'procurement-status',
            baseName: 'Procurement_Status_Report_'.$filters['year'].'_Q'.$filters['quarter'],
            query: $filters,
            rowCount: null,
            export: new ProcurementStatusExport($filters),
        );

        // The report page waits for its own file (a loading overlay, then the
        // download); there is no Exports page.
        return response()->json(['id' => $export->id]);
    }

    /**
     * @param  LengthAwarePaginator<int, Procurement>  $page
     * @return array<string, mixed>
     */
    private function section(LengthAwarePaginator $page, bool $completed): array
    {
        /** @var list<Procurement> $procurements */
        $procurements = $page->items();
        $context = ProcurementStatus::context($procurements, $completed);
        $rows = [];
        foreach ($procurements as $p) {
            array_push($rows, ...ProcurementStatus::rows($p, $context, $completed, export: false));
        }

        return [
            'data' => $rows,
            'current_page' => $page->currentPage(),
            'last_page' => $page->lastPage(),
            'from' => $page->firstItem(),
            'to' => $page->lastItem(),
            'total' => $page->total(),
        ];
    }

    /**
     * @return array{year: int, quarter: int, search: string, end_user: string, fund_source: string, category: string}
     */
    private function filters(Request $request): array
    {
        $year = $request->integer('year', (int) now()->year);
        $quarter = $request->integer('quarter', (int) ceil(now()->month / 3));

        return [
            'year' => $year >= 2000 && $year <= 2099 ? $year : (int) now()->year,
            'quarter' => $quarter >= 1 && $quarter <= 4 ? $quarter : (int) ceil(now()->month / 3),
            'search' => trim($request->string('search')->toString()),
            'end_user' => $request->string('end_user')->toString(),
            'fund_source' => $request->string('fund_source')->toString(),
            'category' => $request->string('category')->toString(),
        ];
    }
}
