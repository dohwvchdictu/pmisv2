<?php

namespace App\Http\Controllers\ModeOfProcurement;

use App\Actions\ModeOfProcurement\BulkEditLots;
use App\Http\Controllers\Controller;
use App\Models\ModeOfProcurement;
use App\Models\MopLot;
use App\Models\User;
use App\Rules\ActiveOrSaved;
use App\Rules\ReasonableDate;
use App\Support\Alert;
use App\Support\Mop\MopRules;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

/**
 * Bulk Edit per Lot, tab 1: v1 save() of the Edit modal.
 */
class BulkEditSaveController extends Controller
{
    public function __invoke(Request $request, BulkEditLots $bulk, #[CurrentUser] User $user): RedirectResponse
    {
        $rules = [
            'items' => ['required', 'array', 'min:1'],
            'items.*' => ['string'],
            'mode_of_procurement_id' => ['nullable', 'integer', new ActiveOrSaved(ModeOfProcurement::class, MopLot::query()
                ->whereIn('procID', $request->array('items'))->pluck('mode_of_procurement_id')->all())],
            'add_form' => ['sometimes', 'boolean'],
        ];
        foreach (MopRules::SCHEDULE_FIELDS as $field) {
            $rules[$field] = ['nullable', in_array($field, MopRules::DATE_FIELDS, true) ? 'date' : 'string', 'max:65535'];
        }
        foreach (MopRules::DATE_FIELDS as $field) {
            if (isset($rules[$field])) {
                $rules[$field][] = new ReasonableDate;
            }
        }
        $data = $request->validate($rules);

        /** @var list<string> $items */
        $items = array_values($data['items']);
        Alert::show($bulk->handle($items, $data, (bool) ($data['add_form'] ?? false), $user->can('edit_mode::of::procurement')));

        return back();
    }
}
