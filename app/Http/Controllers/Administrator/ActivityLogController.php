<?php

namespace App\Http\Controllers\Administrator;

use App\Http\Controllers\Controller;
use App\Models\Division;
use App\Support\ActivityLog;
use App\Support\DataTable;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

/** Monitoring > Activity Log: every PR's changes in plain words, all divisions. */
class ActivityLogController extends Controller
{
    public function index(Request $request): Response
    {
        abort_unless(Gate::allows(ActivityLog::PERMISSION), 403);

        $filters = [];
        foreach (['search', 'user', 'type', 'division', 'from', 'until'] as $key) {
            $value = trim($request->string("filter.{$key}")->toString());

            // Anything but a date in a date filter is ignored.
            if ($value !== '' && (! in_array($key, ['from', 'until'], true) || preg_match('/^\d{4}-\d{2}-\d{2}$/', $value) === 1)) {
                $filters[$key] = $value;
            }
        }

        return Inertia::render('administrator/activity-log', [
            'activity' => fn () => JsonResource::collection(
                ActivityLog::paginate($filters, DataTable::perPage($request), max(1, $request->integer('page', 1))),
            ),
            'table' => DataTable::state($request, '-date'),
            'options' => fn (): array => [
                'users' => ActivityLog::users(),
                'types' => collect(ActivityLog::TYPES)->map(fn (string $label, string $value): array => ['value' => $value, 'label' => $label])->values()->all(),
                'divisions' => Division::query()->orderBy('abbreviation')->get(['id', 'abbreviation'])
                    ->map(fn (Division $d): array => ['value' => (string) $d->id, 'label' => (string) $d->abbreviation])->values()->all(),
            ],
        ]);
    }
}
