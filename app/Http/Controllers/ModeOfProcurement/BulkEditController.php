<?php

namespace App\Http\Controllers\ModeOfProcurement;

use App\Http\Controllers\Controller;
use App\Models\ModeOfProcurement;
use App\Models\Supplier;
use App\Support\Alert;
use App\Support\Mop\BulkLotData;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Inertia\Inertia;
use Inertia\Response;

/**
 * v1 ModeOfProcurementBulkEditPerLotPage (/mode-of-procurement/bulk-edit?items[]=):
 * the PRs picked on the Mode of Procurement list, to edit their modes (tab 1)
 * and award details (tab 2) together.
 */
class BulkEditController extends Controller
{
    public function index(Request $request): Response|RedirectResponse
    {
        /** @var list<string> $ids */
        $ids = array_values(array_filter(Arr::wrap($request->query('items', [])), is_string(...)));

        if ($ids === []) {
            Alert::warning('No Items Selected', 'Please select procurement items to edit.');

            return to_route('mode-of-procurement.index');
        }

        $groups = BulkLotData::groups($ids);
        $procIDs = array_column($groups, 'procID');
        $posts = BulkLotData::posts($procIDs);

        return Inertia::render('mode-of-procurement/bulk-edit', [
            'groups' => $groups,
            'posts' => $posts,
            'withPost' => array_map(strval(...), array_keys($posts)),
            'canForward' => BulkLotData::canForward($procIDs),
            'forwarded' => BulkLotData::forwarded($procIDs),
            'now' => now(BulkLotData::TIMEZONE)->format('Y-m-d\TH:i'),
            'modes' => ModeOfProcurement::query()->orderBy('id')->get(['id', 'modeofprocurements'])
                ->map(fn (ModeOfProcurement $m): array => ['id' => $m->id, 'name' => (string) $m->modeofprocurements])->all(),
            'suppliers' => Supplier::query()->get(['id', 'name'])
                ->map(fn (Supplier $s): array => ['id' => $s->id, 'name' => (string) $s->name])->all(),
            // v1 cancel(): back to the list with its filters, without the picked PRs.
            'backQuery' => http_build_query(Arr::except($request->query(), 'items')),
            'ids' => $ids,
        ]);
    }
}
