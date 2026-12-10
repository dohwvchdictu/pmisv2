<?php

namespace App\Http\Controllers\ModeOfProcurement;

use App\Actions\ModeOfProcurement\SaveLotModes;
use App\Http\Controllers\Controller;
use App\Models\Procurement;
use App\Models\User;
use App\Support\Alert;
use App\Support\Mop\LotData;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

/**
 * v1 ModeOfProcurementPerLotPage (/mode-of-procurement/{procID}/update-per-lot):
 * a Per Lot PR's modes and schedules (tab 1) and award details (tab 2).
 */
class LotController extends Controller
{
    public const string TIMEZONE = LotData::TIMEZONE;

    /**
     * v1's page URL: Update per Lot now opens as a modal over the list
     * (?update=procID, docs/modal-pattern.md; user, 2026-12-10). The list's
     * query is kept; the list picks Lot or Item from the PR.
     */
    public function edit(Request $request, Procurement $procurement): RedirectResponse
    {
        return to_route('mode-of-procurement.index', [...$request->query(), 'update' => (string) $procurement->procID]);
    }

    /**
     * v1 saveTab1() (and updateHistoryItem() with editing_index).
     */
    public function update(Request $request, Procurement $procurement, SaveLotModes $save, #[CurrentUser] User $user): RedirectResponse
    {
        $data = $request->validate([
            'rows' => ['present', 'array'],
            'rows.*' => ['array'],
            'editing_index' => ['nullable', 'integer', 'min:0'],
        ]);

        /** @var list<array<string, mixed>> $rows */
        $rows = array_values($data['rows']);
        $alert = $save->handle($procurement, $rows, $data['editing_index'] ?? null, $user->can('edit_mode::of::procurement'));

        $alert['icon'] === 'success' ? Alert::success($alert['title'], $alert['text']) : Alert::info($alert['title'], $alert['text']);

        return back();
    }
}
