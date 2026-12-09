<?php

namespace App\Http\Controllers\Pmu;

use App\Http\Controllers\Controller;
use App\Models\Pmu;
use App\Models\PostProcurement;
use App\Queries\PmuIndexQuery;
use App\Support\DataTable;
use App\Support\PmuPoStatus;
use Carbon\CarbonInterface;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Date;
use Inertia\Inertia;
use Inertia\Response;

/**
 * PMU (v1 App\Livewire\PMU\PmuIndexPage): Notices of Award forwarded from
 * BAC, first as Pending Receipt, then Received with their PO progress.
 */
class PmuController extends Controller
{
    /** v1 shows and takes these dates in Manila time; the database is UTC. */
    public const string TIMEZONE = 'Asia/Manila';

    /**
     * Two lists in one table: `filter[tab]` picks Pending Receipt (default) or
     * Received (with the PO Status / PO Issuance filters). The search box
     * narrows both, so both tab counts follow it.
     */
    public function index(Request $request): Response
    {
        $search = trim($request->string('filter.search')->toString());
        $received = $request->string('filter.tab')->toString() === 'received';
        $filters = [
            'po_status' => $request->string('filter.po_status')->toString(),
            'po_issuance' => $request->string('filter.po_issuance')->toString(),
            'sort' => $request->string('sort')->toString(),
        ];
        $perPage = DataTable::perPage($request, PmuIndexQuery::PER_PAGE_OPTIONS, PmuIndexQuery::DEFAULT_PER_PAGE);
        $pageNumber = max(1, $request->integer('page', 1));

        if ($received) {
            $statuses = PmuIndexQuery::statusCounts();
            $warnings = PmuIndexQuery::warningCounts();

            $page = PmuIndexQuery::received($search, $filters)
                ->paginate($perPage, ['*'], 'page', $pageNumber)
                ->withQueryString();
            $rows = $page->through(function (\stdClass $g) use ($statuses, $warnings): array {
                $s = $statuses->get($g->notice_of_award_number);
                $w = $warnings->get($g->notice_of_award_number);

                return [
                    ...$this->noa($g),
                    'count' => (int) ($s->total_count ?? $g->procurement_count),
                    'date_received' => $this->manila($g->date_received),
                    'remarks' => $g->received_remarks,
                    'po_status' => $this->statusBadges($s),
                    'po_issuance' => $this->issuanceBadges($w),
                ];
            });
        } else {
            $page = PmuIndexQuery::sorted(PmuIndexQuery::make($search)->whereNull('date_received'), $filters['sort'], 'notice_of_award_number')
                ->paginate($perPage, ['*'], 'page', $pageNumber)
                ->withQueryString();
            $rows = $page->through(fn (\stdClass $g): array => [
                ...$this->noa($g),
                'count' => (int) $g->procurement_count,
            ]);
        }

        // The active tab's total is already known; the other one is counted by search alone.
        $other = fn (bool $isReceived): int => PmuIndexQuery::count(
            $isReceived ? PmuIndexQuery::make($search)->whereNotNull('date_received') : PmuIndexQuery::make($search)->whereNull('date_received'),
        );

        return Inertia::render('pmu/index', [
            'noas' => JsonResource::collection($rows),
            'table' => DataTable::state($request, $received ? '-date_received' : '-notice_of_award_number', PmuIndexQuery::PER_PAGE_OPTIONS, PmuIndexQuery::DEFAULT_PER_PAGE),
            'tab' => $received ? 'received' : 'pending',
            'counts' => [
                'pending' => $received ? $other(false) : $page->total(),
                'received' => $received ? $page->total() : $other(true),
            ],
            // v1's expanded NOA rows and View Details modal, on demand.
            'expanded' => Inertia::optional(fn (): array => $this->rows($request->string('noa')->toString())),
            'details' => Inertia::optional(fn (): ?array => $this->details($request->string('view')->toString())),
        ]);
    }

    /**
     * v1 PmuEditPage (/pmu/{NOA number}/edit): the NOA's PRs / items and
     * their PMU POs, edited in bulk and forwarded to Supply.
     */
    public function edit(string $id): Response
    {
        $pmu = Pmu::query()->where('notice_of_award_number', $id)->firstOrFail();
        $noticeOfAward = PostProcurement::query()->where('notice_of_award_number', $id)->value('notice_of_award');

        $rows = PmuIndexQuery::rows($id)->map(function (\stdClass $r): array {
            $raw = fn (mixed $v): ?string => is_string($v) && $v !== '' ? substr($v, 0, 10) : null;

            return [
                'key' => (string) $r->row_key,
                'type' => (string) $r->row_type,
                'procID' => $r->procID,
                'pr_number' => $r->pr_number,
                'description' => $r->description,
                'abc' => '₱ '.number_format((float) $r->abc, 2),
                'awarded_amount' => $r->awarded_amount ? '₱ '.number_format((float) $r->awarded_amount, 2) : null,
                'supplier' => $r->supplier_name,
                'date_receipt_of_supplier_noa' => $this->date($r->date_receipt_of_supplier_noa),
                'po_date_deadline' => $this->date($r->po_date_deadline),
                'issuance' => PmuPoStatus::issuance($r),
                'status' => PmuPoStatus::label($r, editPage: true),
                'complete' => PmuPoStatus::editComplete($r),
                'forwarded' => $r->manual_status === 'forwarded_to_supply',
                'forwarded_at' => is_string($r->forwarded_to_supply_at) && $r->forwarded_to_supply_at !== ''
                    ? Date::parse($r->forwarded_to_supply_at, 'UTC')->setTimezone(self::TIMEZONE)->format('F d, Y g:i A')
                    : null,
                // Raw values for the bulk edit form (v1 compares them across the selection).
                'po' => [
                    'po_date_deadline' => $raw($r->po_date_deadline),
                    'po_date' => $raw($r->po_date),
                    'date_coa_stamped_received' => $raw($r->date_coa_stamped_received),
                    'date_po_receipt_by_supplier' => $raw($r->date_po_receipt_by_supplier),
                    'contract_amount' => $r->contract_amount === null ? '' : (string) $r->contract_amount,
                    'po_contract_number' => (string) ($r->po_contract_number ?? ''),
                    'po_contract_number_link' => (string) ($r->po_contract_number_link ?? ''),
                    'ntp_link' => (string) ($r->ntp_link ?? ''),
                    'contract_signing_date' => $raw($r->contract_signing_date),
                    'notice_to_proceed_date' => $raw($r->notice_to_proceed_date),
                    'remarks' => (string) ($r->remarks ?? ''),
                    'manual_status' => $r->manual_status,
                    'exists' => $r->pmu_po_id !== null,
                ],
            ];
        });

        return Inertia::render('pmu/edit', [
            'noa' => $id,
            'noticeOfAward' => $this->date($noticeOfAward),
            // v1 reads it through the model's date cast (no time).
            'dateForwarded' => $this->castDate($pmu->date_forwarded)?->format('M d, Y'),
            'remarks' => $pmu->received_remarks,
            'rows' => array_values($rows->all()),
        ]);
    }

    /** v1's create page was an unfinished stub that saved nothing. */
    public function create(): RedirectResponse
    {
        return to_route('pmu.index');
    }

    /** v1's view page was empty; its URL opens the View Details modal. */
    public function show(string $id): RedirectResponse
    {
        return to_route('pmu.index', ['view' => $id]);
    }

    /**
     * @return array<string, mixed>
     */
    private function noa(\stdClass $g): array
    {
        return [
            'noa' => (string) $g->notice_of_award_number,
            'date_forwarded' => $this->manila($g->date_forwarded),
            'notice_of_award' => $this->date($g->notice_of_award),
        ];
    }

    /**
     * pmus.date_forwarded as v1 read it: the model casts it to a date, so
     * the time of day is dropped (midnight UTC, 08:00 AM in Manila).
     */
    private function castDate(mixed $value): ?CarbonInterface
    {
        if ($value instanceof CarbonInterface) {
            return $value->copy();
        }

        return is_string($value) && $value !== '' ? Date::parse($value, 'UTC')->startOfDay() : null;
    }

    /** v1: "M d, Y h:i A" in Manila time. */
    private function manila(mixed $value): ?string
    {
        return is_string($value) && $value !== ''
            ? Date::parse($value, 'UTC')->setTimezone(self::TIMEZONE)->format('M d, Y h:i A')
            : null;
    }

    private function date(mixed $value): ?string
    {
        return is_string($value) && $value !== '' ? Date::parse($value)->format('M d, Y') : null;
    }

    /**
     * v1's PO Status badges for a NOA.
     *
     * @return list<array{label: string, tone: string}>
     */
    private function statusBadges(?\stdClass $c): array
    {
        $n = fn (string $key): int => (int) ($c->{$key} ?? 0);
        $total = $n('total_count');

        if ($total === 0) {
            return [['label' => 'Not Started', 'tone' => 'gray']];
        }

        $badges = [];
        foreach ([
            ['forwarded_to_supply_count', 'Forwarded to Supply', 'teal'],
            ['ready_to_forward_count', 'Ready to Forward', 'emerald'],
            ['return_to_bac_count', 'Return to BAC', 'red'],
            ['end_user_count', 'For End-User Compliance', 'orange'],
            ['usec_count', 'For Approval of HOPE', 'blue'],
            ['po_prep_count', 'PO Preparation', 'amber'],
        ] as [$key, $label, $tone]) {
            if ($n($key) > 0) {
                $badges[] = ['label' => "{$n($key)}/{$total} {$label}", 'tone' => $tone];
            }
        }

        $none = $n('ready_to_forward_count') + $n('usec_count') + $n('po_prep_count') + $n('return_to_bac_count') + $n('end_user_count') + $n('forwarded_to_supply_count') === 0;

        return $none ? [...$badges, ['label' => 'Pending Entry', 'tone' => 'slate']] : $badges;
    }

    /**
     * v1's PO Issuance badges for a NOA.
     *
     * @return list<array{label: string, tone: string}>
     */
    private function issuanceBadges(?\stdClass $c): array
    {
        $n = fn (string $key): int => (int) ($c->{$key} ?? 0);
        $badges = [];
        foreach ([['exceeded_count', 'Exceeded', 'red'], ['overdue_count', 'Overdue', 'orange'], ['soon_count', 'Due Soon', 'amber']] as [$key, $label, $tone]) {
            if ($n($key) > 0) {
                $badges[] = ['label' => "{$n($key)} {$label}", 'tone' => $tone];
            }
        }

        return $badges === [] ? [['label' => 'On Track', 'tone' => 'emerald']] : $badges;
    }

    /**
     * @return list<array<string, mixed>>
     */
    private function rows(string $noa): array
    {
        if ($noa === '') {
            return [];
        }

        return $this->formatRows(PmuIndexQuery::rows($noa));
    }

    /**
     * @param  Collection<int, \stdClass>  $rows
     * @return list<array<string, mixed>>
     */
    private function formatRows(Collection $rows): array
    {
        $money = fn (mixed $v): ?string => $v ? '₱ '.number_format((float) $v, 2) : null;

        return array_values($rows->map(fn (\stdClass $r): array => [
            'procID' => $r->procID,
            'pr_number' => $r->pr_number,
            'description' => $r->description,
            'abc' => '₱ '.number_format((float) $r->abc, 2),
            'awarded_amount' => $money($r->awarded_amount),
            'supplier' => $r->supplier_name,
            'date_receipt_of_supplier_noa' => $this->date($r->date_receipt_of_supplier_noa),
            'po_date_deadline' => $this->date($r->po_date_deadline),
            'po_date' => $this->date($r->po_date),
            'po_contract_number' => $r->po_contract_number,
            'po_contract_number_link' => $r->po_contract_number_link ?: null,
            'status' => PmuPoStatus::label($r),
            'issuance' => PmuPoStatus::issuance($r),
            'contract_amount' => $money($r->contract_amount),
            'contract_signing_date' => $this->date($r->contract_signing_date),
            'notice_to_proceed_date' => $this->date($r->notice_to_proceed_date),
            'ntp_link' => $r->ntp_link ?: null,
            'remarks' => $r->remarks,
        ])->all());
    }

    /**
     * v1 openViewModal(): the NOA header and its PRs / items.
     *
     * @return array<string, mixed>|null
     */
    private function details(string $noa): ?array
    {
        if ($noa === '') {
            return null;
        }

        $pmu = Pmu::query()->where('notice_of_award_number', $noa)->first();
        $post = PostProcurement::query()->where('notice_of_award_number', $noa)->first();

        return [
            'noa' => $noa,
            'date_forwarded' => $this->castDate($pmu?->date_forwarded)?->setTimezone(self::TIMEZONE)->format('M d, Y h:i A'),
            'notice_of_award' => $this->date($post?->notice_of_award),
            'rows' => $this->rows($noa),
        ];
    }
}
