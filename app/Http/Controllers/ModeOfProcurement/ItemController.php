<?php

namespace App\Http\Controllers\ModeOfProcurement;

use App\Actions\ModeOfProcurement\SaveItemModes;
use App\Http\Controllers\Controller;
use App\Models\Procurement;
use App\Support\Alert;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

/**
 * v1 ModeOfProcurementPerItemPage (/mode-of-procurement/{procID}/update-per-item):
 * a Per Item PR's items with their modes and schedules (tab 1) and each
 * item's award details (tab 2).
 */
class ItemController extends Controller
{
    /**
     * v1's page URL: Update per Item now opens as a modal over the list
     * (?update=procID, docs/modal-pattern.md; user, 2026-12-10). The list's
     * query is kept; the list picks Lot or Item from the PR.
     */
    public function edit(Request $request, Procurement $procurement): RedirectResponse
    {
        return to_route('mode-of-procurement.index', [...$request->query(), 'update' => (string) $procurement->procID]);
    }

    /**
     * v1 saveTab1() (and updateHistoryItem() with editing_uid).
     */
    public function update(Request $request, Procurement $procurement, SaveItemModes $save): RedirectResponse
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

        Alert::show($save->handle($procurement, $items, $data['editing_uid'] ?? null));

        return back();
    }
}
