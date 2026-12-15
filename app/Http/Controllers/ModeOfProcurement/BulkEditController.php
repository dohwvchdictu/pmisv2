<?php

namespace App\Http\Controllers\ModeOfProcurement;

use App\Http\Controllers\Controller;
use App\Support\Alert;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;

/**
 * v1 ModeOfProcurementBulkEditPerLotPage (/mode-of-procurement/bulk-edit?items[]=):
 * the PRs picked on the Mode of Procurement list, to edit their modes (tab 1)
 * and award details (tab 2) together. It now opens as a modal over the list
 * (?bulk[]=procID; user, 2026-12-10); this URL redirects there.
 */
class BulkEditController extends Controller
{
    public function index(Request $request): RedirectResponse
    {
        /** @var list<string> $ids */
        $ids = array_values(array_filter(Arr::wrap($request->query('items', [])), is_string(...)));

        if ($ids === []) {
            Alert::warning('No Items Selected', 'Please select procurement items to edit.');

            return to_route('mode-of-procurement.index');
        }

        // The list's query is kept, the picked PRs move to ?bulk[]=.
        return to_route('mode-of-procurement.index', [...Arr::except($request->query(), 'items'), 'bulk' => $ids]);
    }
}
