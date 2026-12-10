<?php

namespace App\Http\Controllers\ModeOfProcurement;

use App\Http\Controllers\Controller;
use App\Models\BidSchedule;
use App\Models\MopItem;
use App\Models\MopLot;
use App\Models\PrItem;
use App\Models\Procurement;
use App\Queries\ModeOfProcurementIndexQuery;
use App\Support\DataTable;
use App\Support\Mop\BulkLotData;
use App\Support\Mop\ItemData;
use App\Support\Mop\LotData;
use App\Support\ProcurementViewData;
use App\Support\Reports\Pmr;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Arr;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Mode of Procurement (v1 App\Livewire\ModeOfProcurement\*).
 */
class ModeOfProcurementController extends Controller
{
    /** Bidding modes (v1 ids 2–6). */
    private const array BIDDING = [2, 3, 4, 5, 6];

    /**
     * v1 ModeOfProcurementIndexPage: each PR's current mode, IB number and
     * status; a Per Item PR lists its items' when expanded.
     */
    public function index(Request $request): Response|RedirectResponse
    {
        // Old v1 links (?bacCategoryFilter=1&search=...) land on the same view.
        $legacy = array_intersect_key($request->query(), ModeOfProcurementIndexQuery::LEGACY_FILTERS);
        if ($legacy !== [] && ! $request->has('filter')) {
            $filter = [];
            foreach ($legacy as $key => $value) {
                if (is_string($value) && $value !== '') {
                    $filter[ModeOfProcurementIndexQuery::LEGACY_FILTERS[$key]] = $value;
                }
            }

            return to_route('mode-of-procurement.index', array_filter([
                'filter' => $filter,
                'page' => $request->query('page'),
                'per_page' => $request->query('perPage'),
                // A modal opened from an old link stays open.
                ...$request->only(['update', 'bulk', 'pr']),
            ]));
        }

        $perPage = DataTable::perPage($request, ModeOfProcurementIndexQuery::PER_PAGE_OPTIONS, ModeOfProcurementIndexQuery::DEFAULT_PER_PAGE);
        $page = ModeOfProcurementIndexQuery::make($request)
            ->paginate($perPage, ['*'], 'page', max(1, $request->integer('page', 1)))
            ->withQueryString();

        /** @var list<Procurement> $procurements */
        $procurements = $page->items();
        $bids = $this->bids($procurements);

        return Inertia::render('mode-of-procurement/index', [
            'procurements' => JsonResource::collection($page->through(fn (Procurement $p): array => $this->row($p, $bids))),
            // Lazy, so an "expanded" partial reload doesn't re-run the list query.
            'expanded' => Inertia::optional(fn (): array => $this->expandedItems($request->string('expand')->toString())),
            'table' => DataTable::state($request, '', ModeOfProcurementIndexQuery::PER_PAGE_OPTIONS, ModeOfProcurementIndexQuery::DEFAULT_PER_PAGE),
            'options' => fn (): array => ModeOfProcurementIndexQuery::options(ModeOfProcurementIndexQuery::filters($request)),
            // The PR number opens the Procurements View Details modal over this
            // list (?pr=procID, docs/modal-pattern.md 2c; user, 2026-12-10).
            ...ProcurementViewData::modalProps($request, 'pr'),
            // The row menu's Update opens over this list (?update=procID).
            'update' => fn (): ?array => $this->updateDialog($request),
            // "Edit (N)": Bulk Edit per Lot for the picked PRs (?bulk[]=procID).
            'bulk' => fn (): ?array => $this->bulkDialog($request),
        ]);
    }

    /**
     * The Bulk Edit modal's data for ?bulk[]=procID…, or null when closed.
     * Same permission as v1's page (update_mode::of::procurement).
     *
     * @return array<string, mixed>|null
     */
    private function bulkDialog(Request $request): ?array
    {
        /** @var list<string> $ids */
        $ids = array_values(array_filter(Arr::wrap($request->query('bulk', [])), is_string(...)));
        if ($ids === []) {
            return null;
        }

        abort_unless(Gate::allows('update_mode::of::procurement'), 403);

        return BulkLotData::page($ids);
    }

    /**
     * The Update modal's data for ?update=procID, or null when closed. Same
     * permission as v1's page (update_mode::of::procurement). The PR's type
     * decides which modal: Update per Lot or Update per Item.
     *
     * @return array<string, mixed>|null
     */
    private function updateDialog(Request $request): ?array
    {
        $procID = $request->query('update');
        if (! is_string($procID) || $procID === '') {
            return null;
        }

        abort_unless(Gate::allows('update_mode::of::procurement'), 403);
        $procurement = Procurement::query()->where('procID', $procID)->firstOrFail();

        return $procurement->procurement_type === 'perItem'
            ? ['type' => 'perItem', ...ItemData::page($procurement)]
            : ['type' => 'perLot', ...LotData::page($procurement)];
    }

    /**
     * The first bid schedule of each PR's and item's current mode, keyed
     * "ref_uid" (v1 took ->first() of each).
     *
     * @param  list<Procurement>  $procurements
     * @return Collection<string, BidSchedule>
     */
    private function bids(array $procurements): Collection
    {
        $refs = [];
        $uids = [];
        foreach ($procurements as $p) {
            $mop = Pmr::latest($p->mopLots);
            if ($p->procurement_type === 'perLot' && $mop instanceof MopLot) {
                $refs[] = (string) $p->procID;
                $uids[] = (string) $mop->uid;
            }
            // Items are only loaded for an expanded PR (see expandedItems()).
            foreach ($p->procurement_type === 'perItem' && $p->relationLoaded('pr_items') ? $p->pr_items : [] as $item) {
                $itemMop = Pmr::latest($item->mopItems);
                if ($itemMop instanceof MopItem) {
                    $refs[] = (string) $item->prItemID;
                    $uids[] = (string) $itemMop->uid;
                }
            }
        }

        if ($refs === []) {
            return new Collection;
        }

        // Newest first, so keyBy() (last one wins) keeps the first of each.
        return BidSchedule::query()->whereIn('ref_id', $refs)->whereIn('mop_uid', $uids)->orderByDesc('id')->get()
            ->keyBy(fn (BidSchedule $b): string => $b->ref_id.'_'.$b->mop_uid);
    }

    /**
     * @param  Collection<string, BidSchedule>  $bids
     * @return array<string, mixed>
     */
    private function row(Procurement $p, Collection $bids): array
    {
        $perLot = $p->procurement_type === 'perLot';
        $lastUpdated = (string) $p->getAttribute('last_updated_at');
        $current = $perLot ? $this->current((string) $p->procID, Pmr::latest($p->mopLots), $bids) : ['ib' => null, 'mode' => null, 'status' => null];

        return [
            'procID' => (string) $p->procID,
            'pr_number' => $p->pr_number,
            'procurement_program_project' => $p->procurement_program_project,
            'procurement_type' => $perLot ? 'perLot' : 'perItem',
            'bac_category' => $p->category?->bacType->abbreviation ?? 'N/A',
            'ib_number' => $current['ib'],
            'mode' => $current['mode'],
            'status' => $current['status'],
            'cluster' => $p->clusterCommittee?->clustercommittee,
            'division' => $p->division?->abbreviation,
            'category' => $p->category?->category,
            'date_receipt' => $p->getRawOriginal('date_receipt'),
            'last_updated' => $lastUpdated !== '' && $lastUpdated !== '1970-01-01 00:00:00'
                ? Date::parse($lastUpdated)->format('M j, Y')
                : null,
            'early_procurement' => (bool) $p->early_procurement,
            'fund_source' => $p->fundSource->fundsources ?? 'N/A',
            'abc' => (float) ($p->abc ?? 0),
            'items_count' => $perLot ? 0 : (int) $p->getAttribute('pr_items_count'),
        ];
    }

    /**
     * A Per Item PR's items with their current mode, IB number and status,
     * loaded when its row is expanded (?expand=procID).
     *
     * @return array{procID: string, items: list<array<string, mixed>>}
     */
    private function expandedItems(string $procID): array
    {
        $procurement = $procID === ''
            ? null
            : Procurement::query()->with('pr_items.mopItems.modeOfProcurement')->find($procID);

        if (! $procurement instanceof Procurement || $procurement->procurement_type === 'perLot') {
            return ['procID' => $procID, 'items' => []];
        }

        $bids = $this->bids([$procurement]);

        return [
            'procID' => $procID,
            'items' => array_values($procurement->pr_items->map(function (PrItem $item) use ($bids): array {
                $current = $this->current((string) $item->prItemID, Pmr::latest($item->mopItems), $bids);

                return [
                    'prItemID' => (string) $item->prItemID,
                    'item_no' => $item->item_no,
                    'description' => $item->description,
                    'ib_number' => $current['ib'],
                    'mode' => $current['mode'],
                    'status' => $current['status'],
                    'amount' => number_format((float) ($item->amount ?? 0), 2),
                ];
            })->all()),
        ];
    }

    /**
     * v1 getCurrentModeAndStatus(): the current mode, its IB number and, for
     * bidding modes, the bidding result. v1's SVP status read a column that
     * doesn't exist (pr_svps.resolution_number), so SVP rows stay "Pending".
     *
     * @param  Collection<string, BidSchedule>  $bids
     * @return array{ib: string|null, mode: string|null, status: string|null}
     */
    private function current(string $ref, MopLot|MopItem|null $mop, Collection $bids): array
    {
        if ($mop === null) {
            return ['ib' => null, 'mode' => null, 'status' => null];
        }

        $bid = $bids->get($ref.'_'.$mop->uid);
        $result = in_array((int) $mop->mode_of_procurement_id, self::BIDDING, true) ? $bid?->bidding_result : null;

        return [
            'ib' => $bid?->ib_number ?: null,
            'mode' => $mop->modeOfProcurement?->modeofprocurements,
            'status' => is_string($result) && $result !== '' ? $result : null,
        ];
    }
}
