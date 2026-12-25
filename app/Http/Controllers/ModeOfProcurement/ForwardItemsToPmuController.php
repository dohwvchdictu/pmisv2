<?php

namespace App\Http\Controllers\ModeOfProcurement;

use App\Actions\ModeOfProcurement\ForwardItemsToPmu;
use App\Actions\ModeOfProcurement\SaveItemPosts;
use App\Http\Controllers\Controller;
use App\Models\PostProcurement;
use App\Models\Procurement;
use App\Rules\ReasonableDate;
use App\Support\Alert;
use App\Support\Mop\ItemData;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Date;
use Illuminate\Validation\ValidationException;

/**
 * Update per Item, tab 2: v1 forwardToPmu() for the selected items. The
 * date is entered in Manila time.
 */
class ForwardItemsToPmuController extends Controller
{
    public function __invoke(Request $request, Procurement $procurement, ForwardItemsToPmu $forward, SaveItemPosts $posts): RedirectResponse
    {
        $data = $request->validate([
            'items' => ['required', 'array', 'min:1'],
            'items.*' => ['string'],
            'actual_date_forwarded' => ['required', 'date', new ReasonableDate],
        ], [
            'items.required' => 'Please select at least one item to forward to PMU.',
            'actual_date_forwarded.required' => 'Please enter the actual date and time forwarded.',
            'actual_date_forwarded.date' => 'Please enter a valid date and time.',
        ]);

        $procID = (string) $procurement->procID;
        [$eligible] = $posts->eligible($procID);
        /** @var list<string> $ids */
        $ids = array_values(array_unique(array_filter($data['items'], fn (mixed $id): bool => isset($eligible[$id]))));
        if ($ids === []) {
            throw ValidationException::withMessages(['items' => 'Please select at least one item to forward to PMU.']);
        }

        // v1 openForwardModal(): every selected item needs six award fields.
        $saved = PostProcurement::query()->whereIn('ref_id', $ids)->get()->keyBy('ref_id');
        $missing = array_filter($ids, function (string $id) use ($saved): bool {
            $post = $saved->get($id);

            return ! ItemData::forwardable($post instanceof PostProcurement ? $post : null);
        });
        if ($missing !== []) {
            $list = implode(', ', array_map(fn (string $id): string => 'Item #'.($eligible[$id]['item_no'] ?? $id), $missing));

            throw ValidationException::withMessages(['items' => "The following item(s) are missing required post-procurement fields (Resolution Award Number/Date, Notice of Award Number/Date, Awarded Amount, or Supplier): {$list}. Please complete all fields before forwarding."]);
        }

        // v1 shows the re-forward pencil only to edit_mode::of::procurement but
        // does not check it on the server; kept (user, 2026-12-07).
        $at = Date::parse($data['actual_date_forwarded']);
        Alert::show($forward->handle($procID, $ids, $at));

        return back();
    }
}
