<?php

namespace App\Http\Controllers\Reports;

use App\Exports\BacPrsReceivedExport;
use App\Http\Controllers\Controller;
use App\Models\ClusterCommittee;
use App\Models\FundSource;
use App\Models\FundSourceGroup;
use App\Models\ModeOfProcurement;
use App\Models\Procurement;
use App\Models\ProcurementStage;
use App\Models\Remarks;
use App\Models\User;
use App\Queries\BacPrsReceivedIndexQuery;
use App\Support\DataTable;
use App\Support\ProcurementViewData;
use App\Support\QueuedExports;
use App\Support\Reports\BacPrsReceived;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/**
 * v1 App\Livewire\Reports\BacPrsReceivedPage and BacPrsReceivedBPage
 * (/reports/bac/prs-received, /reports/bac/prs-received-b) and their Excel
 * exports. The route sets the category.
 */
class BacPrsReceivedController extends Controller
{
    private const array PER_PAGE = [10, 25, 50, 100];

    public function index(Request $request): Response
    {
        $filters = $this->filters($request);
        $category = $filters['category'];
        $perPage = DataTable::perPage($request, self::PER_PAGE, 10);

        $query = BacPrsReceivedIndexQuery::make($filters);
        $page = $query->clone()->paginate($perPage)->withQueryString();
        /** @var list<Procurement> $procurements */
        $procurements = $page->items();
        $context = BacPrsReceived::context($procurements);
        $rows = [];
        foreach ($procurements as $p) {
            foreach (BacPrsReceived::pageRows($p, $context, $category) as $i => $row) {
                // The PR behind the row (its link) and a key unique per row (CAT B: a row per item).
                $rows[] = [...$row, 'proc_id' => (string) $p->procID, 'row_key' => $p->procID.'#'.$i];
            }
        }

        // CAT B pages by PR but counts rows (a Per Item PR is a row per item), in SQL.
        $counts = null;
        if ($category === 'B') {
            $before = BacPrsReceivedIndexQuery::rowCount($query, ($page->currentPage() - 1) * $perPage);
            $counts = [
                'from' => $rows === [] ? null : $before + 1,
                'to' => $before + count($rows),
                'total' => BacPrsReceivedIndexQuery::rowCount($query),
            ];
        }

        return Inertia::render('reports/bac-prs-received', [
            'category' => $category,
            'columns' => BacPrsReceived::columns(),
            // The shape DataTable reads (docs/modal-pattern.md); CAT B counts rows.
            'rows' => [
                'data' => $rows,
                'links' => ['first' => null, 'last' => null, 'prev' => null, 'next' => null],
                'meta' => [
                    'current_page' => $page->currentPage(),
                    'from' => $counts['from'] ?? $page->firstItem(),
                    'last_page' => $page->lastPage(),
                    'path' => $request->url(),
                    'per_page' => $perPage,
                    'to' => $counts['to'] ?? $page->lastItem(),
                    'total' => $counts['total'] ?? $page->total(),
                ],
            ],
            'table' => $this->table($request, $filters),
            // A PR number opens the Procurements View Details modal (?pr=procID, view_procurement).
            ...ProcurementViewData::modalProps($request, 'pr'),
            'filters' => [...$filters, 'per_page' => $perPage],
            // Named: every report calls its prop `options`, and a once prop is
            // remembered by name, so another report's lists would be reused.
            'options' => Inertia::once(fn (): array => [
                'clusters' => ClusterCommittee::query()->orderBy('clustercommittee')->get()
                    ->map(fn (ClusterCommittee $c): array => ['value' => (string) $c->id, 'label' => (string) $c->clustercommittee])->all(),
                'stages' => ProcurementStage::query()->orderBy('procurementstage')->get()
                    ->map(fn (ProcurementStage $s): array => ['value' => (string) $s->id, 'label' => (string) $s->procurementstage])->all(),
                'fund_sources' => FundSource::query()->orderBy('fundsources')->get()
                    ->map(fn (FundSource $f): array => ['value' => (string) $f->id, 'label' => (string) $f->fundsources])->all(),
                'fund_source_groups' => FundSourceGroup::query()->orderBy('name')->get()
                    ->map(fn (FundSourceGroup $g): array => ['value' => (string) $g->id, 'label' => (string) $g->name])->all(),
                'modes' => ModeOfProcurement::query()->orderBy('id')->get()
                    ->map(fn (ModeOfProcurement $m): array => ['value' => (string) $m->id, 'label' => (string) $m->modeofprocurements])->all(),
                'remarks' => Remarks::query()->orderBy('remarks')->get()
                    ->map(fn (Remarks $r): array => ['value' => (string) $r->id, 'label' => (string) $r->remarks])->all(),
            ])->as('prs-received-options'),
        ]);
    }

    /**
     * v1 exportToExcel(), in the background: the file is listed on the
     * Exports page, which downloads it when it is ready.
     */
    public function store(Request $request, #[CurrentUser] User $user): JsonResponse
    {
        $filters = $this->filters($request);
        $from = $filters['from'];
        $to = $filters['to'];
        $range = match (true) {
            $from !== null && $to !== null => "_{$from}_to_{$to}",
            $from !== null => "_from_{$from}",
            $to !== null => "_to_{$to}",
            default => '',
        };

        $export = QueuedExports::start(
            user: $user,
            type: 'prs-received-'.strtolower($filters['category']),
            baseName: 'BAC_PRs_Received_Category_'.$filters['category'].$range,
            query: $filters,
            rowCount: BacPrsReceivedIndexQuery::rowCount(BacPrsReceivedIndexQuery::make($filters, export: true)),
            makeExport: fn (int $exportId): BacPrsReceivedExport => new BacPrsReceivedExport($exportId, $filters),
        );

        // The report page waits for its own file (a loading overlay, then the
        // download); there is no Exports page.
        return response()->json(['id' => $export->id]);
    }

    /**
     * The table state the toolbar reads: the filters in effect as filter[...] strings (no sort: v1 had none).
     *
     * @param  array<string, mixed>  $filters
     * @return array{filter: array<string, string>, sort: null, per_page: int, per_page_options: list<int>}
     */
    private function table(Request $request, array $filters): array
    {
        $state = DataTable::state($request, '', self::PER_PAGE, 10);
        unset($filters['category']);

        return [
            'filter' => array_map(strval(...), array_filter($filters, fn (mixed $v): bool => $v !== null && $v !== '')),
            'sort' => null,
            'per_page' => $state['per_page'],
            'per_page_options' => $state['per_page_options'],
        ];
    }

    /**
     * @return array{category: 'A'|'B', search: string, from: string|null, to: string|null, mode: int|null, cluster: int|null, stage: int|null, fund_source: int|null, fund_source_group: int|null, remark: int|null}
     */
    private function filters(Request $request): array
    {
        // The page sends filter[...]; the export (and v1's links) send them flat.
        $input = fn (string $key): mixed => $request->input('filter.'.$key, $request->input($key));
        $id = fn (string $key): ?int => is_numeric($input($key)) && (int) $input($key) > 0 ? (int) $input($key) : null;
        $date = function (string $key) use ($input): ?string {
            $value = is_string($input($key)) ? $input($key) : '';

            return preg_match('/^\d{4}-\d{2}-\d{2}$/', $value) === 1 ? $value : null;
        };

        return [
            'category' => $request->route('category') === 'B' ? 'B' : 'A',
            'search' => is_string($input('search')) ? trim($input('search')) : '',
            'from' => $date('from'),
            'to' => $date('to'),
            'mode' => $id('mode'),
            'cluster' => $id('cluster'),
            'stage' => $id('stage'),
            'fund_source' => $id('fund_source'),
            'fund_source_group' => $id('fund_source_group'),
            'remark' => $id('remark'),
        ];
    }
}
