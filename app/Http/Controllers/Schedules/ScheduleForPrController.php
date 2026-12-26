<?php

namespace App\Http\Controllers\Schedules;

use App\Actions\Schedules\SaveSchedule;
use App\Http\Controllers\Controller;
use App\Models\BiddingStatus;
use App\Models\PrItem;
use App\Models\Procurement;
use App\Models\ScheduleForProcurement;
use App\Models\ScheduleForProcurementItems;
use App\Rules\ActiveOrSaved;
use App\Rules\ReasonableDate;
use App\Support\Alert;
use App\Support\DataTable;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Schedule for PR (v1 App\Livewire\ScheduleForPr\*): bidding schedules
 * covering one or more PRs (Per Lot) or PR items (Per Item).
 */
class ScheduleForPrController extends Controller
{
    private const array PER_PAGE_OPTIONS = [5, 10, 25, 50, 100];

    /** Sortable list columns (v1 was newest first): query-string name => table column. */
    private const array SORTS = [
        'ib_number' => 'ib_number',
        'opening_of_bids' => 'opening_of_bids',
        'abc' => 'ABC',
        'next_bidding_schedule' => 'next_bidding_schedule',
        'last_updated_at' => 'updated_at',
    ];

    /** v1's Action Taken choices. */
    private const array ACTIONS = ['Done', 'Rebid', 'Cancelled'];

    /** URL params of the form modal and its picker (dropped when a save closes it). */
    private const array DIALOG_PARAMS = ['edit', 'create', 'type', 'picker_search', 'picker_page'];

    private const array ATTRIBUTES = [
        'ib_number' => 'IB Number',
        'opening_of_bids' => 'Opening of Bids',
        'project_name' => 'Project Name',
        'status_id' => 'Bidding Status',
        'next_bidding_schedule' => 'Next Bidding Schedule',
        'filepath' => 'Google Drive Link',
    ];

    public function index(Request $request): Response
    {
        $search = trim($request->string('filter.search')->toString());
        $perPage = DataTable::perPage($request, self::PER_PAGE_OPTIONS, 10);
        $filters = $this->filters($request);
        $table = DataTable::state($request, '-created_at', self::PER_PAGE_OPTIONS, 10);
        // The echoed state (chips, count) holds only the filters applied.
        $table['filter'] = array_filter(['search' => $search, ...$filters], fn (string $v): bool => $v !== '');

        $schedules = ScheduleForProcurement::query()
            ->with('biddingStatus:id,name')
            ->when($search !== '', function (Builder $query) use ($search): void {
                $term = '%'.str_replace(['\\', '%', '_'], ['\\\\', '\%', '\_'], $search).'%';
                $query->where(fn (Builder $q) => $q->where('ib_number', 'like', $term)->orWhere('project_name', 'like', $term));
            })
            ->where(function (Builder $query) use ($filters): void {
                if (isset($filters['status'])) {
                    $query->where('status_id', (int) $filters['status']);
                }
                if (isset($filters['framework'])) {
                    $query->where('is_framework', (int) $filters['framework']);
                }
            })
            ->when(
                isset(self::SORTS[ltrim($request->string('sort')->toString(), '-')]),
                fn (Builder $query) => $query->orderBy(
                    self::SORTS[ltrim($request->string('sort')->toString(), '-')],
                    str_starts_with($request->string('sort')->toString(), '-') ? 'desc' : 'asc',
                ),
                fn (Builder $query) => $query->latest(),
            )
            ->orderByDesc('id')
            ->paginate($perPage, ['*'], 'page', max(1, $request->integer('page', 1)))
            ->withQueryString()
            ->through(fn (ScheduleForProcurement $s): array => [
                'id' => (int) $s->getKey(),
                'ib_number' => $s->ib_number,
                'opening_of_bids' => $this->date($s->opening_of_bids, 'M j, Y'),
                'project_name' => $s->project_name,
                'is_framework' => (bool) $s->is_framework,
                'status' => $s->biddingStatus->name ?? '',
                'abc' => (float) $s->getAttribute('ABC'),
                'two_percent' => (float) $s->two_percent,
                'five_percent' => (float) $s->five_percent,
                'thirty_percent' => (float) $s->thirty_percent,
                'action_taken' => $s->action_taken,
                'next_bidding_schedule' => $this->date($s->next_bidding_schedule, 'M j, Y'),
                'google_drive_link' => $s->google_drive_link,
                'last_updated' => $this->date($s->updated_at, 'M j, Y'),
            ]);

        return Inertia::render('schedule-for-pr/index', [
            'schedules' => JsonResource::collection($schedules),
            'table' => $table,
            'options' => fn (): array => ['statuses' => array_map(
                fn (array $s): array => ['value' => (string) $s['value'], 'label' => $s['label']],
                $this->statuses(),
            )],
            // The form modal, open while the URL has ?create=1&type=… or ?edit=id.
            'form' => fn (): ?array => $this->formDialog($request),
            // v1 SelectModal results for the open form's type: loaded when its
            // picker opens, searches or pages.
            'picker' => Inertia::optional(fn (): array => $this->picker($request, $this->dialogType($request))),
        ]);
    }

    /**
     * The list filters in the URL; anything else is ignored:
     * filter[status] = a bidding status id, filter[framework] = 1 | 0.
     *
     * @return array{status?: string, framework?: string}
     */
    private function filters(Request $request): array
    {
        $filters = [];
        $status = $request->query('filter')['status'] ?? null;
        $framework = $request->query('filter')['framework'] ?? null;

        if (is_string($status) && ctype_digit($status)) {
            $filters['status'] = $status;
        }
        if ($framework === '1' || $framework === '0') {
            $filters['framework'] = $framework;
        }

        return $filters;
    }

    /** @return list<array{value: int, label: string, active: bool}> */
    private function statuses(): array
    {
        return array_values(BiddingStatus::query()->orderBy('name')->get(['id', 'name', 'is_active'])
            ->map(fn (BiddingStatus $s): array => ['value' => (int) $s->getKey(), 'label' => (string) $s->getAttribute('name'), 'active' => (bool) $s->getAttribute('is_active')])
            ->all());
    }

    /**
     * The form modal's data, or null when closed: New for ?create=1&type=…
     * (the type chosen on the list), Edit for ?edit=id, with the same
     * permissions as v1's pages.
     *
     * @return array<string, mixed>|null
     */
    private function formDialog(Request $request): ?array
    {
        if ($request->boolean('create')) {
            abort_unless(Gate::allows('create_schedule::for::procurement'), 403);

            return $this->formData($this->dialogType($request), null, [
                'ib_number' => '',
                'opening_of_bids' => null,
                'project_name' => '',
                'is_framework' => false,
                'status_id' => null,
                'action_taken' => null,
                'next_bidding_schedule' => null,
                'filepath' => '',
            ], []);
        }

        $schedule = $this->editing($request);
        if (! $schedule instanceof ScheduleForProcurement) {
            return null;
        }

        abort_unless(Gate::allows('edit_schedule::for::procurement'), 403);

        return $this->editForm($schedule);
    }

    /** The schedule in the Edit modal (?edit=id); unknown or non-numeric id: 404. */
    private function editing(Request $request): ?ScheduleForProcurement
    {
        $id = $request->query('edit');
        if (! is_string($id) || $id === '') {
            return null;
        }

        abort_unless(ctype_digit($id), 404);

        return ScheduleForProcurement::query()->findOrFail((int) $id);
    }

    /** The open form's procurement type (for its picker). */
    private function dialogType(Request $request): string
    {
        $schedule = $this->editing($request);

        return $schedule instanceof ScheduleForProcurement
            ? $this->scheduleType($schedule)
            : ($request->query('type') === 'perItem' ? 'perItem' : 'perLot');
    }

    /** v1: a schedule's type comes from its first linked row. */
    private function scheduleType(ScheduleForProcurement $schedule): string
    {
        $first = $schedule->items()->orderBy('id')->first();

        return $first instanceof ScheduleForProcurementItems && $first->itemable_type === 'perItem' ? 'perItem' : 'perLot';
    }

    /**
     * v1 ScheduleForPrCreatePage (?type=perLot|perItem, chosen on the list):
     * now the list with the New modal open (?create=1&type=…).
     */
    public function create(Request $request): RedirectResponse
    {
        $type = $request->query('type') === 'perItem' ? 'perItem' : 'perLot';

        return to_route('schedule-for-procurement.index', [...$request->query(), 'create' => 1, 'type' => $type]);
    }

    public function store(Request $request, SaveSchedule $save): RedirectResponse
    {
        $type = $request->input('type') === 'perItem' ? 'perItem' : 'perLot';
        $data = $this->validated($request, null);

        $save->handle(null, $data, $type, $this->ids($request));
        Alert::success('Saved!', 'Your schedule has been created successfully.');

        // Back to the list's page, modal (and picker search) closed.
        return to_route('schedule-for-procurement.index', Arr::except($request->query(), self::DIALOG_PARAMS));
    }

    /**
     * v1 ScheduleForPrEditPage: now the list with the Edit modal open
     * (?edit=id), keeping the list's query.
     */
    public function edit(Request $request, int $id): RedirectResponse
    {
        ScheduleForProcurement::query()->findOrFail($id);

        return to_route('schedule-for-procurement.index', [...$request->query(), 'edit' => $id]);
    }

    /**
     * v1 ScheduleForPrEditPage's form: the schedule and the PRs / items it
     * covers, in link order.
     *
     * @return array<string, mixed>
     */
    private function editForm(ScheduleForProcurement $schedule): array
    {
        $type = $this->scheduleType($schedule);
        $uids = $schedule->items()->orderBy('id')->pluck('itemable_UID')->all();
        $selected = $type === 'perItem'
            ? PrItem::query()->with('procurement:procID,pr_number')->whereIn('prItemID', $uids)->get()
                ->sortBy(fn (PrItem $item): int => (int) array_search($item->prItemID, $uids, true))
                ->map(fn (PrItem $item): array => $this->itemRow($item))
            : Procurement::query()->whereIn('procID', $uids)->get()
                ->sortBy(fn (Procurement $p): int => (int) array_search($p->procID, $uids, true))
                ->map(fn (Procurement $p): array => $this->lotRow($p));

        return $this->formData($type, $schedule, [
            'ib_number' => $schedule->ib_number,
            'opening_of_bids' => $this->date($schedule->opening_of_bids, 'Y-m-d'),
            'project_name' => $schedule->project_name,
            'is_framework' => (bool) $schedule->is_framework,
            'status_id' => $schedule->status_id,
            'action_taken' => $schedule->action_taken,
            'next_bidding_schedule' => $this->date($schedule->next_bidding_schedule, 'Y-m-d'),
            'filepath' => $schedule->google_drive_link,
        ], array_values($selected->all()));
    }

    public function update(Request $request, int $id, SaveSchedule $save): RedirectResponse
    {
        $schedule = ScheduleForProcurement::query()->findOrFail($id);
        $type = $request->input('type') === 'perItem' ? 'perItem' : 'perLot';
        $data = $this->validated($request, $schedule);

        $save->handle($schedule, $data, $type, $this->ids($request));
        Alert::success('Updated!', 'The schedule has been updated successfully.');

        // Back to the list's page, modal closed (and the picker's search gone).
        return to_route('schedule-for-procurement.index', Arr::except($request->query(), self::DIALOG_PARAMS));
    }

    /**
     * The form modal's data.
     *
     * @param  array<string, mixed>  $values
     * @param  list<array<string, mixed>>  $selected
     * @return array<string, mixed>
     */
    private function formData(string $type, ?ScheduleForProcurement $schedule, array $values, array $selected): array
    {
        return [
            'mode' => $schedule instanceof ScheduleForProcurement ? 'edit' : 'create',
            'scheduleId' => $schedule?->getKey(),
            'type' => $type,
            'schedule' => $values,
            'selected' => $selected,
            'statuses' => $this->statuses(),
            'actions' => array_map(fn (string $a): array => ['value' => $a, 'label' => $a], self::ACTIONS),
        ];
    }

    /**
     * v1 SelectModal results: Per Lot PRs or Per Item items, newest first,
     * 10 per page. (v1's search ORs onto the type condition without grouping,
     * so a project search also finds PRs of the other type; kept.)
     *
     * @return array<string, mixed>
     */
    private function picker(Request $request, string $type): array
    {
        // The picker feeds the New / Edit form only.
        abort_unless(Gate::allows('create_schedule::for::procurement') || Gate::allows('edit_schedule::for::procurement'), 403);

        $search = trim($request->string('picker_search')->toString());
        $page = max(1, $request->integer('picker_page', 1));
        $like = '%'.$search.'%';

        if ($type === 'perItem') {
            $results = PrItem::query()
                ->with('procurement:procID,pr_number')
                ->whereHas('procurement', fn (Builder $q) => $q->where('procurement_type', 'perItem'))
                ->when($search !== '', fn (Builder $q) => $q
                    ->where('description', 'like', $like)
                    ->orWhereHas('procurement', fn (Builder $s) => $s->where('pr_number', 'like', $like)))
                ->latest()
                ->paginate(10, ['*'], 'picker_page', $page);
            $rows = $results->getCollection()->map(fn (PrItem $item): array => $this->itemRow($item));
        } else {
            $results = Procurement::query()
                ->where('procurement_type', 'perLot')
                ->when($search !== '', fn (Builder $q) => $q
                    ->where('pr_number', 'like', $like)
                    ->orWhere('procurement_program_project', 'like', $like))
                ->latest()
                ->paginate(10, ['*'], 'picker_page', $page);
            $rows = $results->getCollection()->map(fn (Procurement $p): array => $this->lotRow($p));
        }

        return [
            'rows' => array_values($rows->all()),
            'page' => $results->currentPage(),
            'last_page' => $results->lastPage(),
            'total' => $results->total(),
            'from' => $results->firstItem(),
            'to' => $results->lastItem(),
        ];
    }

    /**
     * @return array{id: int, pr_number: string|null, description: string|null, amount: float}
     */
    private function lotRow(Procurement $p): array
    {
        return ['id' => (int) $p->getAttribute('id'), 'pr_number' => $p->pr_number, 'description' => $p->procurement_program_project, 'amount' => (float) $p->abc];
    }

    /**
     * @return array{id: int, pr_number: string|null, description: string|null, amount: float}
     */
    private function itemRow(PrItem $item): array
    {
        return ['id' => (int) $item->getAttribute('id'), 'pr_number' => $item->procurement?->pr_number, 'description' => $item->description, 'amount' => (float) $item->amount];
    }

    /** The schedule's date columns (cast to dates by the model). */
    private function date(mixed $value, string $format): ?string
    {
        if ($value instanceof CarbonInterface) {
            return $value->format($format);
        }

        return is_string($value) && $value !== '' ? Date::parse($value)->format($format) : null;
    }

    /**
     * @return list<int>
     */
    private function ids(Request $request): array
    {
        $ids = $request->validate(['ids' => ['array'], 'ids.*' => ['integer']])['ids'] ?? [];

        return array_values(array_map(intval(...), $ids));
    }

    /**
     * v1's rules (an empty selection is allowed: v1 had that check commented out).
     *
     * @return array<string, mixed>
     */
    private function validated(Request $request, ?ScheduleForProcurement $schedule): array
    {
        $request->merge(['is_framework' => $request->boolean('is_framework')]);

        return $request->validate([
            'ib_number' => ['required', 'string', 'max:255', $schedule instanceof ScheduleForProcurement
                ? Rule::unique('schedule_for_pr', 'ib_number')->ignore($schedule->getKey(), 'id')
                : Rule::unique('schedule_for_pr', 'ib_number')],
            'opening_of_bids' => ['required', 'date', new ReasonableDate],
            'project_name' => ['required', 'string', 'max:1000'],
            'is_framework' => ['required', 'boolean'],
            'status_id' => ['nullable', 'integer', new ActiveOrSaved(BiddingStatus::class, [$schedule?->status_id])],
            'action_taken' => ['nullable', 'string', 'max:50'],
            'next_bidding_schedule' => ['nullable', 'date', new ReasonableDate],
            'filepath' => ['required', 'url'],
        ], [], self::ATTRIBUTES);
    }
}
