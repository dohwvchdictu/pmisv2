<?php

namespace App\Http\Controllers\Schedules;

use App\Actions\Schedules\SaveSchedule;
use App\Http\Controllers\Controller;
use App\Models\BiddingStatus;
use App\Models\PrItem;
use App\Models\Procurement;
use App\Models\ScheduleForProcurement;
use App\Models\ScheduleForProcurementItems;
use App\Support\Alert;
use App\Support\DataTable;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Date;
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

        $schedules = ScheduleForProcurement::query()
            ->with('biddingStatus:id,name')
            ->when($search !== '', function (Builder $query) use ($search): void {
                $term = '%'.str_replace(['\\', '%', '_'], ['\\\\', '\%', '\_'], $search).'%';
                $query->where(fn (Builder $q) => $q->where('ib_number', 'like', $term)->orWhere('project_name', 'like', $term));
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
                'opening_of_bids' => $this->date($s->opening_of_bids, 'M d, Y'),
                'project_name' => $s->project_name,
                'is_framework' => (bool) $s->is_framework,
                'status' => $s->biddingStatus->name ?? '',
                'abc' => (float) $s->getAttribute('ABC'),
                'two_percent' => (float) $s->two_percent,
                'five_percent' => (float) $s->five_percent,
                'thirty_percent' => (float) $s->thirty_percent,
                'action_taken' => $s->action_taken,
                'next_bidding_schedule' => $this->date($s->next_bidding_schedule, 'M d, Y'),
                'google_drive_link' => $s->google_drive_link,
                'last_updated' => $this->date($s->updated_at, 'M j, Y'),
            ]);

        return Inertia::render('schedule-for-pr/index', [
            'schedules' => JsonResource::collection($schedules),
            'table' => DataTable::state($request, '-created_at', self::PER_PAGE_OPTIONS, 10),
        ]);
    }

    /**
     * v1 ScheduleForPrCreatePage (?type=perLot|perItem, chosen on the list).
     */
    public function create(Request $request): Response
    {
        $type = $request->query('type') === 'perItem' ? 'perItem' : 'perLot';

        return $this->form($request, $type, null, [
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

    public function store(Request $request, SaveSchedule $save): RedirectResponse
    {
        $type = $request->input('type') === 'perItem' ? 'perItem' : 'perLot';
        $data = $this->validated($request, null);

        $save->handle(null, $data, $type, $this->ids($request));
        Alert::success('Saved!', 'Your schedule has been created successfully.');

        return to_route('schedule-for-procurement.index');
    }

    /**
     * v1 ScheduleForPrEditPage: the type comes from the first linked row.
     */
    public function edit(Request $request, int $id): Response
    {
        $schedule = ScheduleForProcurement::query()->findOrFail($id);
        $links = $schedule->items()->orderBy('id')->get();
        $first = $links->first();
        $type = $first instanceof ScheduleForProcurementItems && $first->itemable_type === 'perItem' ? 'perItem' : 'perLot';

        $uids = $links->pluck('itemable_UID')->all();
        $selected = $type === 'perItem'
            ? PrItem::query()->with('procurement:procID,pr_number')->whereIn('prItemID', $uids)->get()
                ->sortBy(fn (PrItem $item): int => (int) array_search($item->prItemID, $uids, true))
                ->map(fn (PrItem $item): array => $this->itemRow($item))
            : Procurement::query()->whereIn('procID', $uids)->get()
                ->sortBy(fn (Procurement $p): int => (int) array_search($p->procID, $uids, true))
                ->map(fn (Procurement $p): array => $this->lotRow($p));

        return $this->form($request, $type, $schedule, [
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

        return to_route('schedule-for-procurement.index', $request->query());
    }

    /**
     * @param  array<string, mixed>  $values
     * @param  list<array<string, mixed>>  $selected
     */
    private function form(Request $request, string $type, ?ScheduleForProcurement $schedule, array $values, array $selected): Response
    {
        return Inertia::render('schedule-for-pr/form', [
            'mode' => $schedule instanceof ScheduleForProcurement ? 'edit' : 'create',
            'scheduleId' => $schedule?->getKey(),
            'type' => $type,
            'schedule' => $values,
            'selected' => $selected,
            'statuses' => array_values(BiddingStatus::query()->get(['id', 'name'])
                ->map(fn (BiddingStatus $s): array => ['value' => (int) $s->getKey(), 'label' => (string) $s->getAttribute('name')])
                ->all()),
            'actions' => array_map(fn (string $a): array => ['value' => $a, 'label' => $a], self::ACTIONS),
            'backQuery' => $schedule instanceof ScheduleForProcurement ? http_build_query($request->query()) : '',
            // v1 SelectModal: loaded when the picker opens or searches.
            'picker' => Inertia::optional(fn (): array => $this->picker($request, $type)),
        ]);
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
            'opening_of_bids' => ['required', 'date'],
            'project_name' => ['required', 'string', 'max:1000'],
            'is_framework' => ['required', 'boolean'],
            'status_id' => ['nullable', 'integer', 'exists:bidding_status,id'],
            'action_taken' => ['nullable', 'string', 'max:50'],
            'next_bidding_schedule' => ['nullable', 'date'],
            'filepath' => ['required', 'url'],
        ], [], self::ATTRIBUTES);
    }
}
