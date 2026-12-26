<?php

namespace App\Http\Controllers\ModeOfProcurement;

use App\Actions\ModeOfProcurement\BulkEditItems;
use App\Http\Controllers\Controller;
use App\Models\ModeOfProcurement;
use App\Models\MopItem;
use App\Models\Procurement;
use App\Models\User;
use App\Rules\ActiveOrSaved;
use App\Rules\ReasonableDate;
use App\Support\Alert;
use App\Support\Mop\MopRules;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

/**
 * Update per Item, tab 1: v1's Bulk Edit modal (applyBulkEdit()).
 */
class ItemBulkEditController extends Controller
{
    public function __invoke(Request $request, Procurement $procurement, BulkEditItems $bulk, #[CurrentUser] User $user): RedirectResponse
    {
        $rules = [
            'items' => ['required', 'array', 'min:1'],
            'items.*' => ['string'],
            'mode_of_procurement_id' => ['nullable', 'integer', new ActiveOrSaved(ModeOfProcurement::class, MopItem::query()
                ->where('procID', $procurement->procID)->pluck('mode_of_procurement_id')->all())],
            'add_mode' => ['sometimes', 'boolean'],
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
        Alert::show($bulk->handle($procurement, $items, $data, $user->can('edit_mode::of::procurement'), (bool) ($data['add_mode'] ?? false)));

        return back();
    }
}
