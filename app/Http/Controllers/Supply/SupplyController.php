<?php

namespace App\Http\Controllers\Supply;

use App\Http\Controllers\Controller;
use App\Models\Supply;
use App\Queries\SupplyIndexQuery;
use App\Support\DataTable;
use App\Support\ProcurementViewData;
use App\Support\SupplyEditData;
use Carbon\CarbonInterface;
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
 * Supply (v1 App\Livewire\Supply\SupplyIndexPage and SupplyEditPage): the
 * PO / Contract Nos. that PMU forwarded, first as Pending Receipt, then
 * Received, with the supply details of their PRs / items.
 */
class SupplyController extends Controller
{
    /** v1 shows the PMU forwarding time in Manila time; the database is UTC. */
    public const string TIMEZONE = SupplyIndexQuery::TIMEZONE;

    /**
     * Two lists in one table: `filter[tab]` picks Received (default; user,
     * 2026-12-14, v1 opened on Pending Receipt) or Pending Receipt
     * (`filter[tab]=pending`); the search box narrows both, so both tab counts follow it.
     * `filter[from]` / `filter[to]` filter only the open tab's own date (Date
     * Forwarded from PMU on Pending, Date Received on Received), so only its
     * count follows them.
     */
    public function index(Request $request): Response
    {
        $search = trim($request->string('filter.search')->toString());
        $received = $request->string('filter.tab')->toString() !== 'pending';
        $sort = $request->string('sort')->toString() ?: null;
        $dates = ['from' => $this->day($request, 'from'), 'to' => $this->day($request, 'to')];

        $count = fn (bool $tab): int => SupplyIndexQuery::make($search, $tab, null, ...($tab === $received ? $dates : []))
            ->toBase()
            ->getCountForPagination();

        // The echoed state: tab and search as sent, dates only when applied.
        $table = DataTable::state($request, $received ? '-date_received' : '-forwarded_at', SupplyIndexQuery::PER_PAGE_OPTIONS, SupplyIndexQuery::DEFAULT_PER_PAGE);
        $table['filter'] = array_filter(
            [...Arr::except($table['filter'], ['from', 'to']), ...$dates],
            fn (?string $value): bool => $value !== null, // keeps a search for "0"
        );

        $page = SupplyIndexQuery::make($search, $received, $sort, ...$dates)
            ->paginate(
                DataTable::perPage($request, SupplyIndexQuery::PER_PAGE_OPTIONS, SupplyIndexQuery::DEFAULT_PER_PAGE),
                ['*'],
                'page',
                max(1, $request->integer('page', 1)),
            )
            ->withQueryString();

        return Inertia::render('supply/index', [
            'supplies' => JsonResource::collection($page->through(fn (Supply $s): array => [
                'id' => $s->id,
                'po_contract_number' => $s->po_contract_number,
                'forwarded_at' => $this->manila($s->getAttribute('forwarded_to_supply_at')),
                'date_received' => $this->castDate($s->date_received)?->format('M d, Y'),
                'remarks' => $s->remarks,
            ])),
            'table' => $table,
            'tab' => $received ? 'received' : 'pending',
            'counts' => [
                'pending' => $count(false),
                'received' => $count(true),
            ],
            // v1's expanded PO rows, on demand.
            'expanded' => Inertia::optional(fn (): array => $this->expanded($request->string('po')->toString())),
            // A PR number opens the Procurements View Details modal over the
            // list (?pr=procID, view_procurement): `details` + `stageHistory`.
            ...ProcurementViewData::modalProps($request, 'pr'),
            // The row menu's Edit opens over this list (?edit=supplies.id).
            'edit' => fn (): ?array => $this->editDialog($request),
        ]);
    }

    /**
     * v1 SupplyEditPage's URL (/supply/{id}/edit): it now opens as a modal
     * over the list (?edit=id, docs/modal-pattern.md; user, 2026-12-10), on
     * the Received tab where the record is listed. The list's query is kept.
     */
    public function edit(Request $request, int $id): RedirectResponse
    {
        $query = $request->query();
        if (! isset($query['filter']['tab'])) {
            $query['filter'] = [...(array) ($query['filter'] ?? []), 'tab' => 'received'];
        }

        return to_route('supply.index', [...$query, 'edit' => $id]);
    }

    /**
     * The Edit modal's data for ?edit=supplies.id, or null when closed. Same
     * permission as v1's page (update_supply); an unknown id is a 404.
     *
     * @return array<string, mixed>|null
     */
    private function editDialog(Request $request): ?array
    {
        $id = $request->query('edit');
        if (! is_string($id) || $id === '') {
            return null;
        }

        abort_unless(Gate::allows('update_supply'), 403);
        abort_unless(ctype_digit($id), 404);

        return SupplyEditData::for(Supply::query()->findOrFail((int) $id));
    }

    /**
     * v1 partials/expanded-table: the PO's PRs / items with their supply details.
     *
     * @return list<array<string, mixed>>
     */
    private function expanded(string $poNumber): array
    {
        if ($poNumber === '') {
            return [];
        }

        $supply = Supply::query()->where('po_contract_number', $poNumber)->first();
        $details = $supply instanceof Supply ? SupplyEditData::details($supply) : new Collection;

        return array_values(SupplyIndexQuery::rows($poNumber)
            ->map(fn (\stdClass $r): array => SupplyEditData::row($r, $details->get((string) $r->rowKey)))
            ->all());
    }

    /** `filter[$key]` when it is a real Y-m-d date; anything else is ignored. */
    private function day(Request $request, string $key): ?string
    {
        $value = $request->query('filter')[$key] ?? null;

        return is_string($value)
            && preg_match('/^([1-9]\d{3})-(\d{2})-(\d{2})$/', $value, $m) === 1
            && checkdate((int) $m[2], (int) $m[3], (int) $m[1])
                ? $value
                : null;
    }

    private function castDate(mixed $value): ?CarbonInterface
    {
        if ($value instanceof CarbonInterface) {
            return $value->copy();
        }

        return is_string($value) && $value !== '' ? Date::parse($value) : null;
    }

    /**
     * pmu_po.forwarded_to_supply_at in Manila time, "M d, Y g:i A". v1
     * printed the stored UTC value as-is, 8 hours early.
     */
    private function manila(mixed $value): ?string
    {
        return is_string($value) && $value !== ''
            ? Date::parse($value, 'UTC')->setTimezone(self::TIMEZONE)->format('M d, Y g:i A')
            : null;
    }
}
