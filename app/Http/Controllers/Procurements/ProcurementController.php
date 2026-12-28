<?php

namespace App\Http\Controllers\Procurements;

use App\Actions\Procurements\SaveProcurementWithDocument;
use App\Actions\Procurements\UpdateProcurement;
use App\Http\Controllers\Controller;
use App\Http\Requests\Procurements\ProcurementRequest;
use App\Models\BidSchedule;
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
use App\Support\Mop\CurrentBids;
use App\Support\ProcurementStatusData;
use App\Support\ProcurementViewData;
use App\Support\Reports\Pmr;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Arr;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\Gate;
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

        $perPage = DataTable::perPage($request, ProcurementIndexQuery::PER_PAGE_OPTIONS);

        // A remark filter also narrows the items shown under a Per Item PR.
        $remark = ProcurementIndexQuery::filters($request)['remark'] ?? null;

        return Inertia::render('procurements/index', [
            // Lazy, so an "expanded" partial reload doesn't re-run the list query.
            'procurements' => function () use ($request, $perPage, $remark): AnonymousResourceCollection {
                $page = ProcurementIndexQuery::make($request)
                    ->paginate($perPage, ['*'], 'page', max(1, $request->integer('page', 1)))
                    ->withQueryString();
                /** @var list<Procurement> $procurements */
                $procurements = $page->items();
                $bids = CurrentBids::for($procurements);

                return JsonResource::collection($page->through(fn (Procurement $procurement): array => $this->row($procurement, $bids, $remark)));
            },
            'expanded' => Inertia::optional(fn (): array => $this->expandedItems($request->string('expand')->toString(), $remark)),
            // The Update Status modal, open while the URL has ?status=procID.
            'status' => fn (): ?array => $this->statusDialog($request),
            // Bulk Update Status for the picked Per Lot PRs (?bulkStatus[]=procID).
            'bulkStatus' => fn (): ?array => $this->bulkStatusDialog($request),
            // The New / Edit modal, open while the URL has ?create=1 or ?edit=procID.
            'form' => fn (): ?array => $this->formDialog($request),
            // The View modal, open while the URL has ?view=procID; its
            // stage history loads on demand (?history=lot|prItemID).
            ...ProcurementViewData::modalProps($request),
            'table' => DataTable::state(
                $request,
                ProcurementIndexQuery::DEFAULT_SORT,
                ProcurementIndexQuery::PER_PAGE_OPTIONS,
            ),
            // Options ignore the search box, so paging, sorting and typing reuse
            // one short-lived result per filter combination.
            'options' => function () use ($request): array {
                $filters = ProcurementIndexQuery::filters($request);
                unset($filters['search']);
                ksort($filters);

                return Cache::remember(
                    'procurements.filter-options.'.hash('sha256', json_encode($filters, JSON_THROW_ON_ERROR)),
                    now()->addSeconds(60),
                    fn (): array => ProcurementIndexQuery::options($filters),
                );
            },
        ]);
    }

    /**
     * v1 ProcurementCreatePage: now the list with the New Procurement modal
     * open (?create=1; ?early=1 starts with Early Procurement on).
     */
    public function create(Request $request): RedirectResponse
    {
        return to_route('procurements.index', [...$request->query(), 'create' => 1]);
    }

    /**
     * v1 confirmSave(); with review=1 it only validates (v1's "Save", before
     * "Confirm & Save") and the modal stays open. Saved: back to the list's
     * page, modal closed.
     */
    public function store(ProcurementRequest $request, SaveProcurementWithDocument $save): RedirectResponse
    {
        if ($request->boolean('review')) {
            return back();
        }

        $uploadError = $save->create($request->validated(), $request->file('document'));
        // v1 said "Your Mode of Procurement has been created" (a copy-paste slip).
        $this->saved('Your Procurement has been created successfully.', $uploadError);

        return to_route('procurements.index', Arr::except($request->query(), ['create', 'early']));
    }

    /**
     * v1 ProcurementViewPage (read-only): the list's View modal (?view=procID),
     * keeping the list's query. A user who may view a PR but not the list
     * (view_procurement without view_any_procurement, e.g. following a link
     * from PMU) gets the full page instead.
     */
    public function show(Request $request, Procurement $procurement): Response|RedirectResponse
    {
        if (Gate::allows('view_any_procurement')) {
            return to_route('procurements.index', [...$request->query(), 'view' => $procurement->procID]);
        }

        return Inertia::render('procurements/view', [
            'procurement' => ProcurementViewData::for($procurement),
            'stageHistory' => Inertia::optional(fn (): array => ProcurementViewData::historyFor($request, $procurement)),
        ]);
    }

    /**
     * v1 ProcurementEditPage: now the list with the Edit modal open
     * (?edit=procID), keeping the list's query.
     */
    public function edit(Request $request, Procurement $procurement): RedirectResponse
    {
        return to_route('procurements.index', [...$request->query(), 'edit' => $procurement->procID]);
    }

    /**
     * The form modal's data, or null when closed: New Procurement for
     * ?create=1 (create_procurement), Edit for ?edit=procID
     * (update_procurement), the same permissions as v1's pages.
     *
     * @return array<string, mixed>|null
     */
    private function formDialog(Request $request): ?array
    {
        if ($request->boolean('create')) {
            abort_unless(Gate::allows('create_procurement'), 403);

            return [
                'mode' => 'create',
                'procurement' => [
                    ...self::BLANK,
                    'early_procurement' => $request->boolean('early'),
                ],
                'options' => $this->formOptions(),
                'canConvertType' => true,
                'approvedPrUrl' => null,
                'maxUploadMb' => round(config('dmas.max_upload_kb') / 1024, 1),
            ];
        }

        $procID = $request->query('edit');
        if (! is_string($procID) || $procID === '') {
            return null;
        }

        abort_unless(Gate::allows('update_procurement'), 403);

        return $this->editForm(Procurement::query()->findOrFail($procID));
    }

    /**
     * v1 ProcurementEditPage's form: the PR's values, items and dropdowns.
     *
     * @return array<string, mixed>
     */
    private function editForm(Procurement $procurement): array
    {
        $procurement->load('pr_items');
        $perItem = $procurement->procurement_type === 'perItem';
        $convertible = $procurement->canConvertWithReset();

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
            $items[] = ['uid' => 'new-1', 'prItemID' => null, 'item_no' => 1, 'description' => '', 'amount' => ''];
        }

        return [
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
                // Sent back on save: refused if someone else saved in between.
                'version' => UpdateProcurement::version($procurement),
            ],
            'options' => $this->formOptions(),
            // Per Lot -> Per Item: whether it is allowed, what it deletes, and what to warn about.
            'canConvertType' => $convertible,
            'conversionNeedsConfirm' => $procurement->conversionNeedsConfirm(),
            'conversionVersion' => $convertible ? $procurement->conversionVersion() : null,
            'lotSchedules' => $convertible ? $procurement->lotSchedules() : [],
            'lotMopSummary' => $procurement->conversionNeedsConfirm() ? $procurement->lotMopSummary() : [],
            'approvedPrUrl' => $procurement->bacApprovedPr?->filepath ?: null,
            'maxUploadMb' => round(config('dmas.max_upload_kb') / 1024, 1),
        ];
    }

    /**
     * With review=1 it only validates (v1's "Save", before "Confirm & Save"),
     * and the modal stays open. Saved: back to the list's page, modal closed.
     */
    public function update(ProcurementRequest $request, Procurement $procurement, SaveProcurementWithDocument $save): RedirectResponse
    {
        if ($request->boolean('review')) {
            return back();
        }

        $uploadError = $save->update($procurement, $request->validated(), $request->file('document'));
        $this->saved('Your Procurement has been updated successfully.', $uploadError);

        return to_route('procurements.index', Arr::except($request->query(), ['edit']));
    }

    /**
     * The PR is saved either way; a failed upload must not read as a failed
     * save, or the user would create the PR twice.
     */
    private function saved(string $message, ?string $uploadError): void
    {
        if ($uploadError === null) {
            Alert::success('Saved!', $message);

            return;
        }

        Alert::warning('Saved without the PDF', "{$message} The PDF was not uploaded: {$uploadError} Open the PR with Edit and upload it again.", toast: false);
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
        'abc' => null,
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
            ->map(fn ($row): array => ['value' => (int) $row->getKey(), 'label' => (string) $row->getAttribute($label), 'active' => (bool) $row->getAttribute('is_active')])
            ->all());

        return [
            'divisions' => $pairs(Division::query()->orderBy('divisions')->get(['id', 'divisions', 'is_active']), 'divisions'),
            'categories' => array_values(Category::query()->with(['categoryType:id,category_type', 'bacType:id,abbreviation'])->orderBy('category')->get()
                ->map(fn (Category $category): array => [
                    'value' => (int) $category->getKey(),
                    'label' => (string) $category->category,
                    'category_type' => $category->categoryType?->category_type,
                    'bac' => $category->bacType?->abbreviation,
                    'active' => (bool) $category->getAttribute('is_active'),
                ])->all()),
            'clusters' => $pairs(ClusterCommittee::query()->get(['id', 'clustercommittee', 'is_active']), 'clustercommittee'),
            'venue_specifics' => $pairs(VenueSpecific::query()->orderBy('name')->get(['id', 'name', 'is_active']), 'name'),
            'venue_provinces' => $pairs(ProvinceHuc::query()->orderBy('province_huc')->get(['id', 'province_huc', 'is_active']), 'province_huc'),
            'end_users' => $pairs(EndUser::query()->get(['id', 'endusers', 'is_active']), 'endusers'),
            'fund_sources' => $pairs(FundSource::query()->orderBy('fundsources')->get(['id', 'fundsources', 'is_active']), 'fundsources'),
        ];
    }

    /**
     * One list row, with v1's display rules.
     *
     * @param  Collection<string, BidSchedule>  $bids
     * @return array<string, mixed>
     */
    private function row(Procurement $procurement, Collection $bids, ?string $remark): array
    {
        $perItem = $procurement->procurement_type === 'perItem';
        $items = $perItem ? $this->itemsWithRemark($procurement, $remark) : collect();
        $lastUpdated = (string) $procurement->getAttribute('last_updated_at');

        return [
            'procID' => $procurement->procID,
            'pr_number' => $procurement->pr_number,
            // A Per Item PR's IB numbers are on its items.
            'ib_number' => $perItem
                ? null
                : (CurrentBids::of((string) $procurement->procID, Pmr::latest($procurement->mopLots), $bids)?->ib_number ?: null),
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
            'items_count' => $items->count(),
            // [{remark, count}] — remark is null for items without one.
            'remark_summary' => $perItem
                ? $items
                    // ?? also covers a missing remark row (isset semantics on the whole chain).
                    ->countBy(fn (PrItem $item): string => $item->currentItemRemark?->remark->remarks ?? '')
                    ->map(fn (int $count, string $remark): array => [
                        'remark' => $remark === '' ? null : $remark,
                        'count' => $count,
                    ])->values()->all()
                : [],
        ];
    }

    /**
     * A Per Item PR's items, only those currently at the filtered remark when
     * the list is filtered by one.
     *
     * @return Collection<int, PrItem>
     */
    private function itemsWithRemark(Procurement $procurement, ?string $remark): Collection
    {
        return $remark === null
            ? $procurement->pr_items->toBase()
            : $procurement->pr_items->toBase()
                ->filter(fn (PrItem $item): bool => (string) $item->currentItemRemark?->remarks_id === $remark)
                ->values();
    }

    /**
     * The items of one expanded Per Item PR (loaded on demand by the list).
     *
     * @return array{procID: string, items: list<array<string, mixed>>}
     */
    private function expandedItems(string $procID, ?string $remark): array
    {
        $procurement = $procID === ''
            ? null
            : Procurement::query()->with(['pr_items.prstage.stage', 'pr_items.currentItemRemark.remark', 'pr_items.mopItems'])->find($procID);

        if (! $procurement instanceof Procurement) {
            return ['procID' => $procID, 'items' => []];
        }

        $bids = CurrentBids::for([$procurement]);

        $items = array_values($this->itemsWithRemark($procurement, $remark)
            ->map(fn (PrItem $item): array => [
                'prItemID' => $item->prItemID,
                'item_no' => $item->item_no,
                'description' => $item->description,
                'ib_number' => CurrentBids::of((string) $item->prItemID, Pmr::latest($item->mopItems), $bids)?->ib_number ?: null,
                'stage' => $item->prstage?->stage?->procurementstage,
                'remark' => $item->currentItemRemark?->remark?->remarks,
                'amount' => number_format((float) $item->amount, 2),
            ])->all());

        return ['procID' => $procID, 'items' => $items];
    }

    /**
     * The Update Status modal's data for ?status=procID, or null when closed.
     * Same permission as v1's page (update_procurement).
     *
     * @return array<string, mixed>|null
     */
    private function statusDialog(Request $request): ?array
    {
        $procID = $request->query('status');
        if (! is_string($procID) || $procID === '') {
            return null;
        }

        abort_unless(Gate::allows('update_procurement'), 403);

        return ProcurementStatusData::for(Procurement::query()->findOrFail($procID));
    }

    /**
     * The bulk Update Status modal's data for ?bulkStatus[]=procID…, or null when closed.
     *
     * @return array<string, mixed>|null
     */
    private function bulkStatusDialog(Request $request): ?array
    {
        /** @var list<string> $ids */
        $ids = array_values(array_filter(Arr::wrap($request->query('bulkStatus', [])), is_string(...)));
        if ($ids === []) {
            return null;
        }

        abort_unless(Gate::allows('update_procurement'), 403);

        return ProcurementStatusData::forMany($ids);
    }
}
