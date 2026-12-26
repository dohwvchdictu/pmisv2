<?php

namespace App\Http\Controllers\Administrator;

use App\Admin\Registry;
use App\Http\Controllers\Controller;
use App\Models\Audit;
use App\Models\User;
use App\Support\DataTable;
use Carbon\CarbonInterface;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Monitoring > Audit Trail: v1's Filament AuditResource (read-only).
 *
 *   tabs     All, Today, This Week, This Month, Created, Updated, Deleted (with counts)
 *   filters  Action, Model Type, User (multiple), From / Until date; search
 *   view     ?view=ID: Audit Information, Field Changes, Raw Data
 *
 * Timestamps are shown in Manila time. The values inside audit rows written by
 * v1 are UTC text; they are converted for display only, the data is unchanged.
 */
class AuditController extends Controller
{
    private const array EVENTS = ['created' => 'Created', 'updated' => 'Updated', 'deleted' => 'Deleted', 'restored' => 'Restored'];

    /** Fields v1 logged in UTC. Dates, and values saved as typed, are not listed. */
    private const array UTC_FIELDS = [
        'created_at', 'updated_at', 'deleted_at', 'email_verified_at',
        'date_forwarded', 'date_received', 'actual_date_forwarded', 'forwarded_to_supply_at',
    ];

    private const array TABS = ['all', 'today', 'this_week', 'this_month', 'created', 'updated', 'deleted'];

    public function index(Request $request, #[CurrentUser] User $user): Response
    {
        abort_unless(Registry::canViewAudits($user), 403);

        $tab = $request->string('filter.tab')->toString();
        $tab = in_array($tab, self::TABS, true) ? $tab : 'all';

        $query = Audit::query()->with('user:id,name');
        $this->applyTab($query, $tab);
        $this->applyFilters($query, $request);

        $sort = $request->string('sort')->toString() ?: '-created_at';
        $column = ltrim($sort, '-');
        $query->orderBy(
            in_array($column, ['id', 'event', 'auditable_type', 'auditable_id', 'created_at'], true) ? $column : 'created_at',
            str_starts_with($sort, '-') ? 'desc' : 'asc',
        )->orderByDesc('id');

        $audits = $query->paginate(DataTable::perPage($request), ['*'], 'page', max(1, $request->integer('page', 1)))
            ->withQueryString()
            ->through(fn (Audit $audit): array => [
                'id' => (int) $audit->getKey(),
                'user' => $this->userName($audit),
                'event' => (string) $audit->getAttribute('event'),
                'model' => $this->modelName((string) $audit->getAttribute('auditable_type')),
                'auditable_id' => (string) $audit->getAttribute('auditable_id'),
                'browser' => $this->browser($audit->getAttribute('user_agent')),
                'created_at' => $this->dateTime($audit->created_at, 'M j, Y g:i A'),
            ]);

        return Inertia::render('administrator/audits/index', [
            'audits' => JsonResource::collection($audits),
            'table' => DataTable::state($request, '-created_at'),
            'tab' => $tab,
            'tabs' => $this->tabCounts(...),
            'options' => $this->filterOptions(...),
            'dialog' => fn (): ?array => $this->dialog($request),
        ]);
    }

    /**
     * @param  Builder<Audit>  $query
     */
    private function applyTab(Builder $query, string $tab): void
    {
        match ($tab) {
            'today' => $query->whereDate('created_at', Date::today()),
            'this_week' => $query->whereBetween('created_at', [Date::now()->startOfWeek(), Date::now()->endOfWeek()]),
            // v1 used whereMonth() only, which also matched the same month of
            // earlier years; v2 limits it to the current month of this year.
            'this_month' => $query->whereBetween('created_at', [Date::now()->startOfMonth(), Date::now()->endOfMonth()]),
            'created', 'updated', 'deleted' => $query->where('event', $tab),
            default => null,
        };
    }

    /**
     * v1 filters: Action, Model Type and User (multiple), From / Until date;
     * search over ID, user name, model and record ID.
     *
     * @param  Builder<Audit>  $query
     */
    private function applyFilters(Builder $query, Request $request): void
    {
        $list = fn (string $key): array => array_values(array_filter(
            explode(',', $request->string("filter.{$key}")->toString()),
            fn (string $value): bool => $value !== '',
        ));

        if (($events = $list('event')) !== []) {
            $query->whereIn('event', $events);
        }
        if (($models = $list('model')) !== []) {
            $query->whereIn('auditable_type', $models);
        }
        if (($users = $list('user')) !== []) {
            $query->whereIn('user_id', array_map(intval(...), $users));
        }

        foreach (['from' => '>=', 'until' => '<='] as $key => $operator) {
            $date = $request->string("filter.{$key}")->toString();

            if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $date) === 1) {
                $query->whereDate('created_at', $operator, $date);
            }
        }

        $search = trim($request->string('filter.search')->toString());
        if ($search !== '') {
            $term = '%'.str_replace(['\\', '%', '_'], ['\\\\', '\%', '\_'], $search).'%';

            $query->where(fn (Builder $q) => $q
                ->where('id', ctype_digit($search) ? (int) $search : 0)
                ->orWhere('auditable_type', 'like', $term)
                ->orWhere('auditable_id', 'like', $term)
                ->orWhereHas('user', fn (Builder $u) => $u->where('name', 'like', $term)));
        }
    }

    /**
     * v1 tab badges.
     *
     * @return array<string, int>
     */
    private function tabCounts(): array
    {
        $counts = [];
        foreach (self::TABS as $tab) {
            $query = Audit::query();
            $this->applyTab($query, $tab);
            $counts[$tab] = $query->count();
        }

        return $counts;
    }

    /**
     * @return array{events: list<array{value: string, label: string}>, models: list<array{value: string, label: string}>, users: list<array{value: string, label: string}>}
     */
    private function filterOptions(): array
    {
        $events = [];
        foreach (self::EVENTS as $value => $label) {
            $events[] = ['value' => $value, 'label' => $label];
        }

        $models = Audit::query()->distinct()->orderBy('auditable_type')->pluck('auditable_type')
            ->map(fn (mixed $type): array => ['value' => (string) $type, 'label' => $this->modelName((string) $type)])
            ->values()->all();

        $users = User::query()
            ->whereIn('id', Audit::query()->whereNotNull('user_id')->distinct()->select('user_id'))
            ->orderBy('name')
            ->get(['id', 'name'])
            ->map(fn (User $user): array => ['value' => (string) $user->id, 'label' => $user->name])
            ->values()->all();

        return ['events' => $events, 'models' => array_values($models), 'users' => array_values($users)];
    }

    /**
     * The details modal (?view=ID): v1 ViewAudit.
     *
     * @return array<string, mixed>|null
     */
    private function dialog(Request $request): ?array
    {
        $key = $request->string('view')->toString();

        if ($key === '') {
            return null;
        }

        $audit = Audit::query()->with('user:id,name')->findOrFail($key);

        /** @var array<string, mixed> $old */
        $old = (array) ($audit->getAttribute('old_values') ?? []);
        /** @var array<string, mixed> $new */
        $new = (array) ($audit->getAttribute('new_values') ?? []);

        if ($audit->created_at !== null && $audit->created_at->lt(Date::parse((string) config('app.v1_audits_until')))) {
            $old = $this->fromUtc($old);
            $new = $this->fromUtc($new);
        }

        $changes = [];
        foreach (array_unique([...array_keys($old), ...array_keys($new)]) as $field) {
            $changes[] = [
                'field' => ucwords(str_replace('_', ' ', (string) $field)),
                'old' => array_key_exists($field, $old) && $old[$field] !== null ? $this->display($old[$field]) : null,
                'new' => array_key_exists($field, $new) && $new[$field] !== null ? $this->display($new[$field]) : null,
            ];
        }

        /** @var string|null $agent */
        $agent = $audit->getAttribute('user_agent');

        return [
            'id' => (int) $audit->getKey(),
            'user' => $this->userName($audit),
            'event' => (string) $audit->getAttribute('event'),
            'created_at' => $this->dateTime($audit->created_at, 'M j, Y g:i:s A'),
            'model' => $this->modelName((string) $audit->getAttribute('auditable_type')),
            'auditable_id' => (string) $audit->getAttribute('auditable_id'),
            'ip_address' => $audit->getAttribute('ip_address'),
            'browser' => $this->browserVersion($agent),
            'user_agent' => $agent,
            'url' => $audit->getAttribute('url'),
            'changes' => $changes,
            'old_json' => (string) json_encode($old, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE),
            'new_json' => (string) json_encode($new, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE),
        ];
    }

    /**
     * @param  array<string, mixed>  $values
     * @return array<string, mixed>
     */
    private function fromUtc(array $values): array
    {
        foreach (self::UTC_FIELDS as $field) {
            $value = $values[$field] ?? null;

            // A time of day only: a plain date has nothing to shift.
            if (is_string($value) && preg_match('/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/', $value) === 1) {
                $values[$field] = Date::parse($value, 'UTC')->setTimezone((string) config('app.timezone'))->format('Y-m-d H:i:s');
            }
        }

        return $values;
    }

    private function userName(Audit $audit): string
    {
        $user = $audit->user;

        return $user instanceof User ? $user->name : 'System';
    }

    private function dateTime(?CarbonInterface $date, string $format): ?string
    {
        return $date?->format($format);
    }

    /** v1: "App\Models\PmuPo" -> "PmuPo". */
    private function modelName(string $type): string
    {
        return Str::after($type, 'App\\Models\\');
    }

    /** v1 list column: the browser family only. */
    private function browser(mixed $agent): string
    {
        if (! is_string($agent) || $agent === '') {
            return 'N/A';
        }

        foreach (['Chrome', 'Firefox', 'Safari', 'Edge'] as $name) {
            if (str_contains($agent, $name)) {
                return $name;
            }
        }

        return 'Other';
    }

    /** v1 view page: browser and version, else the full user agent. */
    private function browserVersion(?string $agent): string
    {
        if ($agent === null || $agent === '') {
            return 'N/A';
        }

        foreach (['Chrome', 'Firefox'] as $name) {
            if (preg_match('/'.$name.'\/([0-9.]+)/', $agent, $matches) === 1) {
                return "{$name} {$matches[1]}";
            }
        }

        if (preg_match('/Safari\/([0-9.]+)/', $agent, $matches) === 1) {
            return "Safari {$matches[1]}";
        }

        return $agent;
    }

    private function display(mixed $value): string
    {
        if (is_array($value)) {
            return (string) json_encode($value, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
        }

        if (is_bool($value)) {
            return $value ? '1' : '0';
        }

        return is_scalar($value) ? (string) $value : '';
    }
}
