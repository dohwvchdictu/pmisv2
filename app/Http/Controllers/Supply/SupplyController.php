<?php

namespace App\Http\Controllers\Supply;

use App\Http\Controllers\Controller;
use App\Models\Supply;
use App\Models\SupplyPo;
use App\Queries\SupplyIndexQuery;
use Carbon\CarbonInterface;
use Illuminate\Http\Request;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Date;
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
    public const string TIMEZONE = 'Asia/Manila';

    private const array PER_PAGE = [10, 25, 50];

    public function index(Request $request): Response
    {
        $search = trim($request->string('search')->toString());
        $perPage = fn (string $key): int => in_array($request->integer($key), self::PER_PAGE, true) ? $request->integer($key) : 10;

        $pending = SupplyIndexQuery::make($search, received: false)
            ->paginate($perPage('pending_per_page'), ['*'], 'pending_page', max(1, $request->integer('pending_page', 1)));
        $received = SupplyIndexQuery::make($search, received: true)
            ->paginate($perPage('received_per_page'), ['*'], 'received_page', max(1, $request->integer('received_page', 1)));

        return Inertia::render('supply/index', [
            'pending' => $this->page($pending),
            'received' => $this->page($received),
            'filters' => [
                'search' => $search,
                'pending_per_page' => $perPage('pending_per_page'),
                'received_per_page' => $perPage('received_per_page'),
            ],
            // v1's expanded PO rows, on demand.
            'expanded' => Inertia::optional(fn (): array => $this->expanded($request->string('po')->toString())),
        ]);
    }

    /**
     * v1 SupplyEditPage (/supply/{id}/edit): the record header and its
     * PRs / items, whose supply details are edited in bulk.
     */
    public function edit(int $id): Response
    {
        $supply = Supply::query()->findOrFail($id);
        $details = $this->details($supply);

        return Inertia::render('supply/edit', [
            'supply' => [
                'id' => $supply->id,
                'po_contract_number' => $supply->po_contract_number,
                // The list's timestamp, as a Manila date; v1 showed supplies.date_forwarded,
                // the UTC date, which can be a day earlier than the list.
                'date_forwarded' => $this->manilaDate(SupplyIndexQuery::forwardedAt($supply->po_contract_number))
                    ?? $this->castDate($supply->date_forwarded)?->format('M d, Y'),
                'date_received' => $this->castDate($supply->date_received)?->format('M d, Y'),
                'remarks' => $supply->remarks,
            ],
            'rows' => array_values(SupplyIndexQuery::rows($supply->po_contract_number)
                ->map(function (\stdClass $r) use ($details): array {
                    $spo = $details->get((string) $r->rowKey);

                    return [
                        ...$this->row($r, $spo),
                        'key' => (string) $r->rowKey,
                        // Raw values for the bulk edit form (v1 compares them across the selection).
                        'spo' => [
                            'description' => (string) ($spo->description ?? ''),
                            'deadline' => $this->castDate($spo?->deadline)?->format('Y-m-d') ?? '',
                            'date_of_delivery' => $this->castDate($spo?->date_of_delivery)?->format('Y-m-d') ?? '',
                            'date_of_acceptance' => $this->castDate($spo?->date_of_acceptance)?->format('Y-m-d') ?? '',
                            'delivery_completion' => $this->castDate($spo?->delivery_completion)?->format('Y-m-d') ?? '',
                            'date_received_from_end_user' => $this->castDate($spo?->date_received_from_end_user)?->format('Y-m-d\TH:i') ?? '',
                        ],
                    ];
                })->all()),
        ]);
    }

    /**
     * @param  LengthAwarePaginator<int, Supply>  $page
     * @return array<string, mixed>
     */
    private function page(LengthAwarePaginator $page): array
    {
        return [
            'data' => array_values(array_map(fn (Supply $s): array => [
                'id' => $s->id,
                'po_contract_number' => $s->po_contract_number,
                'forwarded_at' => $this->manila($s->getAttribute('forwarded_to_supply_at')),
                'date_received' => $this->castDate($s->date_received)?->format('M d, Y'),
                'remarks' => $s->remarks,
            ], $page->items())),
            'current_page' => $page->currentPage(),
            'last_page' => $page->lastPage(),
            'from' => $page->firstItem(),
            'to' => $page->lastItem(),
            'total' => $page->total(),
        ];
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
        $details = $supply instanceof Supply ? $this->details($supply) : new Collection;

        return array_values(SupplyIndexQuery::rows($poNumber)
            ->map(fn (\stdClass $r): array => $this->row($r, $details->get((string) $r->rowKey)))
            ->all());
    }

    /**
     * @return Collection<string, SupplyPo>
     */
    private function details(Supply $supply): Collection
    {
        return SupplyPo::query()->where('supply_id', $supply->getKey())->get()
            ->keyBy(fn (SupplyPo $spo): string => (string) $spo->ref_id);
    }

    /**
     * @return array<string, mixed>
     */
    private function row(\stdClass $r, ?SupplyPo $spo): array
    {
        return [
            'procID' => (string) $r->procID,
            'pr_number' => $r->pr_number,
            'description' => $r->description,
            'supplier' => $r->supplier_name,
            'items' => $spo?->description,
            'contract_amount' => $r->contract_amount ? '₱ '.number_format((float) $r->contract_amount, 2) : null,
            'end_user' => $r->end_user_name,
            'date_po_receipt_by_supplier' => $this->date($r->date_po_receipt_by_supplier),
            'date_of_acceptance' => $this->castDate($spo?->date_of_acceptance)?->format('M d, Y'),
            'date_coa_stamped_received' => $this->date($r->date_coa_stamped_received),
        ];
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

    private function manilaDate(?string $value): ?string
    {
        return $value !== null ? Date::parse($value, 'UTC')->setTimezone(self::TIMEZONE)->format('M d, Y') : null;
    }

    private function date(mixed $value): ?string
    {
        return is_string($value) && $value !== '' ? Date::parse($value)->format('M d, Y') : null;
    }
}
