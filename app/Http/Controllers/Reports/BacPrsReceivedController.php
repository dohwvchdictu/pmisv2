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
use App\Support\QueuedExports;
use App\Support\Reports\BacPrsReceived;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\RedirectResponse;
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
        $perPage = in_array($request->integer('per_page'), self::PER_PAGE, true) ? $request->integer('per_page') : 10;

        $query = BacPrsReceivedIndexQuery::make($filters);
        $page = $query->clone()->paginate($perPage)->withQueryString();
        /** @var list<Procurement> $procurements */
        $procurements = $page->items();
        $context = BacPrsReceived::context($procurements);
        $rows = [];
        foreach ($procurements as $p) {
            array_push($rows, ...BacPrsReceived::pageRows($p, $context, $category));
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
            'rows' => [
                'data' => $rows,
                'current_page' => $page->currentPage(),
                'last_page' => $page->lastPage(),
                'from' => $counts['from'] ?? $page->firstItem(),
                'to' => $counts['to'] ?? $page->lastItem(),
                'total' => $counts['total'] ?? $page->total(),
            ],
            'filters' => [...$filters, 'per_page' => $perPage],
            'options' => Inertia::once(fn (): array => [
                'clusters' => ClusterCommittee::query()->orderBy('clustercommittee')->get()
                    ->map(fn (ClusterCommittee $c): array => ['value' => $c->id, 'label' => (string) $c->clustercommittee])->all(),
                'stages' => ProcurementStage::query()->where('is_active', true)->orderBy('procurementstage')->get()
                    ->map(fn (ProcurementStage $s): array => ['value' => $s->id, 'label' => (string) $s->procurementstage])->all(),
                'fund_sources' => FundSource::query()->orderBy('fundsources')->get()
                    ->map(fn (FundSource $f): array => ['value' => $f->id, 'label' => (string) $f->fundsources])->all(),
                'fund_source_groups' => FundSourceGroup::query()->where('is_active', true)->orderBy('name')->get()
                    ->map(fn (FundSourceGroup $g): array => ['value' => $g->id, 'label' => (string) $g->name])->all(),
                'modes' => ModeOfProcurement::query()->orderBy('id')->get()
                    ->map(fn (ModeOfProcurement $m): array => ['value' => $m->id, 'label' => (string) $m->modeofprocurements])->all(),
                'remarks' => Remarks::query()->where('is_active', true)->orderBy('remarks')->get()
                    ->map(fn (Remarks $r): array => ['value' => $r->id, 'label' => (string) $r->remarks])->all(),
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

        return to_route('exports.index', ['new' => $export->id]);
    }

    /**
     * @return array{category: 'A'|'B', search: string, from: string|null, to: string|null, mode: int|null, cluster: int|null, stage: int|null, fund_source: int|null, fund_source_group: int|null, remark: int|null}
     */
    private function filters(Request $request): array
    {
        $id = fn (string $key): ?int => $request->integer($key) > 0 ? $request->integer($key) : null;
        $date = function (string $key) use ($request): ?string {
            $value = $request->string($key)->toString();

            return preg_match('/^\d{4}-\d{2}-\d{2}$/', $value) === 1 ? $value : null;
        };

        return [
            'category' => $request->route('category') === 'B' ? 'B' : 'A',
            'search' => trim($request->string('search')->toString()),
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
