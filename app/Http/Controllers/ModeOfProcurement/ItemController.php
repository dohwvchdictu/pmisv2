<?php

namespace App\Http\Controllers\ModeOfProcurement;

use App\Actions\ModeOfProcurement\SaveItemModes;
use App\Http\Controllers\Controller;
use App\Models\ModeOfProcurement;
use App\Models\PostProcurement;
use App\Models\Procurement;
use App\Models\Supplier;
use App\Models\User;
use App\Support\Alert;
use App\Support\Mop\ItemData;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/**
 * v1 ModeOfProcurementPerItemPage (/mode-of-procurement/{procID}/update-per-item):
 * a Per Item PR's items with their modes and schedules (tab 1) and each
 * item's award details (tab 2).
 */
class ItemController extends Controller
{
    public function edit(Request $request, Procurement $procurement): Response|RedirectResponse
    {
        if ($procurement->procurement_type !== 'perItem') {
            return redirect("/mode-of-procurement/{$procurement->procID}/update-per-lot");
        }

        $procID = (string) $procurement->procID;
        $items = ItemData::items($procID);
        $ids = array_column($items, 'prItemID');
        $posts = $ids === [] ? collect() : PostProcurement::query()->whereIn('ref_id', $ids)->get()->keyBy('ref_id');

        return Inertia::render('mode-of-procurement/per-item', [
            'procurement' => [
                'procID' => $procID,
                'pr_number' => $procurement->pr_number,
                'procurement_program_project' => $procurement->procurement_program_project,
                'abc' => $procurement->abc === null ? null : (float) $procurement->abc,
            ],
            'items' => $items,
            'posts' => ItemData::posts($ids),
            'withPost' => $posts->keys()->map(fn (mixed $id): string => (string) $id)->values()->all(),
            'canForward' => $posts->filter(fn (PostProcurement $p): bool => ItemData::canForward($p))->keys()->map(fn (mixed $id): string => (string) $id)->values()->all(),
            'forwarded' => ItemData::forwarded($procID, $ids),
            'now' => now(ItemData::TIMEZONE)->format('Y-m-d\TH:i'),
            'modes' => ModeOfProcurement::query()->orderBy('id')->get(['id', 'modeofprocurements'])
                ->map(fn (ModeOfProcurement $m): array => ['id' => $m->id, 'name' => (string) $m->modeofprocurements])->all(),
            'suppliers' => Supplier::query()->get(['id', 'name'])
                ->map(fn (Supplier $s): array => ['id' => $s->id, 'name' => (string) $s->name])->all(),
            'backQuery' => $request->getQueryString() ?? '',
        ]);
    }

    /**
     * v1 saveTab1() (and updateHistoryItem() with editing_uid).
     */
    public function update(Request $request, Procurement $procurement, SaveItemModes $save, #[CurrentUser] User $user): RedirectResponse
    {
        $data = $request->validate([
            'items' => ['present', 'array'],
            'items.*.prItemID' => ['required', 'string'],
            'items.*.modes' => ['present', 'array'],
            'items.*.modes.*' => ['array'],
            'editing_uid' => ['nullable', 'string'],
        ]);

        /** @var list<array{prItemID: string, modes: list<array<string, mixed>>}> $items */
        $items = array_map(
            fn (array $item): array => ['prItemID' => (string) $item['prItemID'], 'modes' => array_values($item['modes'])],
            array_values($data['items']),
        );

        Alert::show($save->handle($procurement, $items, $data['editing_uid'] ?? null, $user->can('edit_mode::of::procurement')));

        return back();
    }
}
