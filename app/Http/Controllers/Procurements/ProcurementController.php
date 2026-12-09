<?php

namespace App\Http\Controllers\Procurements;

use App\Actions\Procurements\CreateProcurement;
use App\Actions\Procurements\UpdateProcurement;
use App\Http\Controllers\Controller;
use App\Http\Requests\Procurements\ProcurementRequest;
use App\Models\Category;
use App\Models\ClusterCommittee;
use App\Models\Division;
use App\Models\EndUser;
use App\Models\FundSource;
use App\Models\PrItem;
use App\Models\Procurement;
use App\Models\ProvinceHuc;
use App\Models\VenueSpecific;
use App\Queries\ProcurementIndexQuery;
use App\Support\Alert;
use App\Support\DataTable;
use App\Support\ProcurementViewData;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Date;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Procurements (v1 App\Livewire\Procurements\*), at v1's URLs.
 */
class ProcurementController extends Controller
{
    /**
     * v1 ProcurementIndexPage: the PR list with expandable Per Item rows.
     */
    public function index(Request $request): Response|RedirectResponse
    {
        // Old v1 links (?divisionFilter=3&search=...) land on the same view.
        $legacy = array_intersect_key($request->query(), ProcurementIndexQuery::LEGACY_FILTERS);
        if ($legacy !== [] && ! $request->has('filter')) {
            $filter = [];
            foreach ($legacy as $key => $value) {
                if (is_string($value) && $value !== '') {
                    $filter[ProcurementIndexQuery::LEGACY_FILTERS[$key]] = $value;
                }
            }

            return to_route('procurements.index', array_filter([
                'filter' => $filter,
                'page' => $request->query('page'),
                'per_page' => $request->query('perPage'),
            ]));
        }

        $perPage = DataTable::perPage($request, ProcurementIndexQuery::PER_PAGE_OPTIONS, ProcurementIndexQuery::DEFAULT_PER_PAGE);

        return Inertia::render('procurements/index', [
            // Lazy, so an "expanded" partial reload doesn't re-run the list query.
            'procurements' => fn () => JsonResource::collection(
                ProcurementIndexQuery::make($request)
                    ->paginate($perPage, ['*'], 'page', max(1, $request->integer('page', 1)))
                    ->withQueryString()
                    ->through(fn (Procurement $procurement): array => $this->row($procurement)),
            ),
            'expanded' => Inertia::optional(fn (): array => $this->expandedItems($request->string('expand')->toString())),
            'table' => DataTable::state(
                $request,
                ProcurementIndexQuery::DEFAULT_SORT,
                ProcurementIndexQuery::PER_PAGE_OPTIONS,
                ProcurementIndexQuery::DEFAULT_PER_PAGE,
            ),
            // Options ignore the search box, so paging, sorting and typing reuse
            // one short-lived result per filter combination.
            'options' => function () use ($request): array {
                $filters = ProcurementIndexQuery::filters($request);
                unset($filters['search']);
                ksort($filters);

                return Cache::remember(
                    'procurements.filter-options.'.hash('sha256', json_encode($filters)),
                    now()->addSeconds(60),
                    fn (): array => ProcurementIndexQuery::options($filters),
                );
            },
        ]);
    }

    /**
     * v1 ProcurementCreatePage. ?early=1 starts with Early Procurement on.
     */
    public function create(Request $request): Response
    {
        return Inertia::render('procurements/form', [
            'mode' => 'create',
            'procurement' => [
                ...self::BLANK,
                'early_procurement' => $request->boolean('early'),
            ],
            'options' => $this->formOptions(),
            'canConvertType' => true,
            'backQuery' => '',
        ]);
    }

    /**
     * v1 confirmSave(); with review=1 it only validates (v1's "Save", which
     * opens the review modal before "Confirm & Save").
     */
    public function store(ProcurementRequest $request, CreateProcurement $create): RedirectResponse
    {
        if ($request->boolean('review')) {
            return back();
        }

        $create->handle($request->validated());
        // v1's wording.
        Alert::success('Saved!', 'Your Mode of Procurement has been created successfully.');

        return to_route('procurements.index');
    }

    /**
     * v1 ProcurementViewPage (read-only). ?history=lot or ?history={prItemID}
     * loads a stage history (v1's modal).
     */
    public function show(Request $request, Procurement $procurement): Response
    {
        return Inertia::render('procurements/view', [
            'procurement' => ProcurementViewData::for($procurement),
            'stageHistory' => Inertia::optional(function () use ($request, $procurement): array {
                $history = $request->string('history')->toString();

                return ProcurementViewData::stageHistory($procurement, $history === '' || $history === 'lot' ? null : $history);
            }),
        ]);
    }

    /**
     * v1 ProcurementEditPage. The list's query string is kept for "back".
     */
    public function edit(Request $request, Procurement $procurement): Response
    {
        $procurement->load('pr_items');
        $perItem = $procurement->procurement_type === 'perItem';

        $items = $perItem
            ? $procurement->pr_items
                ->sortBy('item_no')
                ->map(fn (PrItem $item): array => [
                    'uid' => $item->prItemID,
                    'prItemID' => $item->prItemID,
                    'item_no' => $item->item_no,
                    'description' => $item->description,
                    'amount' => number_format((float) $item->amount, 2, '.', ''),
                ])->values()->all()
            : [];

        if ($perItem && $items === []) {
            $items[] = ['uid' => 'new-1', 'prItemID' => null, 'item_no' => 1, 'description' => '', 'amount' => '0.00'];
        }

        return Inertia::render('procurements/form', [
            'mode' => 'edit',
            'procID' => $procurement->procID,
            'procurement' => [
                'pr_number' => $procurement->pr_number,
                'procurement_program_project' => $procurement->procurement_program_project,
                'procurement_type' => $procurement->procurement_type === 'perItem' ? 'perItem' : 'perLot',
                'date_receipt' => $procurement->getRawOriginal('date_receipt'),
                'dtrack_no' => $procurement->dtrack_no,
                'unicode' => $procurement->unicode,
                'divisions_id' => $procurement->divisions_id,
                'cluster_committees_id' => $procurement->cluster_committees_id,
                'category_id' => $procurement->category_id,
                'venue_specific_id' => $procurement->venue_specific_id,
                'venue_province_huc_id' => $procurement->venue_province_huc_id,
                'approved_ppmp' => (bool) $procurement->approved_ppmp,
                'app_updated' => (bool) $procurement->app_updated,
                'immediate_date_needed' => $procurement->immediate_date_needed,
                'date_needed' => $procurement->date_needed,
                'end_users_id' => $procurement->end_users_id,
                'early_procurement' => (bool) $procurement->early_procurement,
                'fund_source_id' => $procurement->fund_source_id,
                'expense_class' => $procurement->expense_class,
                'abc' => (float) $procurement->abc,
                'items' => $items,
            ],
            'options' => $this->formOptions(),
            'canConvertType' => $procurement->canConvertToPerItem(),
            'backQuery' => http_build_query($request->query()),
        ]);
    }

    public function update(ProcurementRequest $request, Procurement $procurement, UpdateProcurement $update): RedirectResponse
    {
        if ($request->boolean('review')) {
            return back();
        }

        $update->handle($procurement, $request->validated());
        Alert::success('Saved!', 'Your Procurement has been updated successfully.');

        return to_route('procurements.index', $request->query());
    }

    /** v1 defaultForm(). */
    private const array BLANK = [
        'pr_number' => '',
        'procurement_program_project' => '',
        'procurement_type' => 'perLot',
        'date_receipt' => null,
        'dtrack_no' => '',
        'unicode' => '',
        'divisions_id' => null,
        'cluster_committees_id' => null,
        'category_id' => null,
        'venue_specific_id' => null,
        'venue_province_huc_id' => null,
        'approved_ppmp' => false,
        'app_updated' => false,
        'immediate_date_needed' => '',
        'date_needed' => '',
        'end_users_id' => null,
        'early_procurement' => false,
        'fund_source_id' => null,
        'expense_class' => '',
        'abc' => 0,
        'items' => [],
    ];

    /**
     * The form's dropdowns, in v1's order.
     *
     * @return array<string, list<array<string, mixed>>>
     */
    private function formOptions(): array
    {
        $pairs = fn (iterable $rows, string $label): array => array_values(collect($rows)
            ->map(fn ($row): array => ['value' => (int) $row->getKey(), 'label' => (string) $row->getAttribute($label)])
            ->all());

        return [
            'divisions' => $pairs(Division::query()->orderBy('divisions')->get(['id', 'divisions']), 'divisions'),
            'categories' => array_values(Category::query()->with(['categoryType:id,category_type', 'bacType:id,abbreviation'])->orderBy('category')->get()
                ->map(fn (Category $category): array => [
                    'value' => (int) $category->getKey(),
                    'label' => (string) $category->category,
                    'category_type' => $category->categoryType?->category_type,
                    'bac' => $category->bacType?->abbreviation,
                ])->all()),
            'clusters' => $pairs(ClusterCommittee::query()->get(['id', 'clustercommittee']), 'clustercommittee'),
            'venue_specifics' => $pairs(VenueSpecific::query()->orderBy('name')->get(['id', 'name']), 'name'),
            'venue_provinces' => $pairs(ProvinceHuc::query()->orderBy('province_huc')->get(['id', 'province_huc']), 'province_huc'),
            'end_users' => $pairs(EndUser::query()->get(['id', 'endusers']), 'endusers'),
            'fund_sources' => $pairs(FundSource::query()->orderBy('fundsources')->get(['id', 'fundsources']), 'fundsources'),
        ];
    }

    /**
     * One list row, with v1's display rules.
     *
     * @return array<string, mixed>
     */
    private function row(Procurement $procurement): array
    {
        $perItem = $procurement->procurement_type === 'perItem';
        $lastUpdated = (string) $procurement->getAttribute('last_updated_at');

        return [
            'procID' => $procurement->procID,
            'pr_number' => $procurement->pr_number,
            'procurement_program_project' => $procurement->procurement_program_project,
            'procurement_type' => $procurement->procurement_type,
            'stage' => $perItem ? null : $procurement->currentPrStage?->procurementStage?->procurementstage,
            'remark' => $perItem ? null : $procurement->currentLotRemark?->remark?->remarks,
            'date_receipt' => $procurement->getRawOriginal('date_receipt'),
            'bac_category' => $procurement->category?->bacType->abbreviation ?? 'N/A',
            'division' => $procurement->division?->abbreviation,
            'cluster' => $procurement->clusterCommittee?->clustercommittee,
            'category' => $procurement->category?->category,
            'early_procurement' => (bool) $procurement->early_procurement,
            'fund_source' => $procurement->fundSource->fundsources ?? 'N/A',
            'abc' => (float) ($procurement->abc ?? 0),
            'last_updated' => $lastUpdated !== '' && $lastUpdated !== '1970-01-01 00:00:00'
                ? Date::parse($lastUpdated)->format('M j, Y')
                : null,
            'items_count' => $perItem ? $procurement->pr_items->count() : 0,
            // [{remark, count}] — remark is null for items without one.
            'remark_summary' => $perItem
                ? $procurement->pr_items
                    ->countBy(fn (PrItem $item): string => $item->currentItemRemark?->remark?->remarks ?? '')
                    ->map(fn (int $count, string $remark): array => [
                        'remark' => $remark === '' ? null : $remark,
                        'count' => $count,
                    ])->values()->all()
                : [],
        ];
    }

    /**
     * The items of one expanded Per Item PR (loaded on demand by the list).
     *
     * @return array{procID: string, items: list<array<string, mixed>>}
     */
    private function expandedItems(string $procID): array
    {
        $items = PrItem::query()
            ->where('procID', $procID)
            ->with(['prstage.stage', 'currentItemRemark.remark'])
            ->get()
            ->map(fn (PrItem $item): array => [
                'prItemID' => $item->prItemID,
                'item_no' => $item->item_no,
                'description' => $item->description,
                'stage' => $item->prstage?->stage?->procurementstage,
                'remark' => $item->currentItemRemark?->remark?->remarks,
                'amount' => number_format((float) $item->amount, 2),
            ])->values()->all();

        return ['procID' => $procID, 'items' => $items];
    }
}
