<?php

namespace App\Http\Controllers\ModeOfProcurement;

use App\Actions\ModeOfProcurement\ForwardItemsToPmu;
use App\Actions\ModeOfProcurement\SaveItemPosts;
use App\Http\Controllers\Controller;
use App\Models\PostProcurement;
use App\Models\PrItemPrstage;
use App\Models\Procurement;
use App\Support\Alert;
use App\Support\Mop\ItemData;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Date;
use Illuminate\Validation\ValidationException;

/**
 * Update per Item, tab 2: v1 forwardToPmu() for the selected items. The
 * date is entered in Manila time and stored in UTC.
 */
class ForwardItemsToPmuController extends Controller
{
    public function __invoke(Request $request, Procurement $procurement, ForwardItemsToPmu $forward, SaveItemPosts $posts): RedirectResponse
    {
        $data = $request->validate([
            'items' => ['required', 'array', 'min:1'],
            'items.*' => ['string'],
            'actual_date_forwarded' => ['required', 'date'],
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

        // A forwarded item has no checkbox in v1, only a pencil for edit_mode::of::procurement.
        $already = PrItemPrstage::query()->where('procID', $procID)->whereIn('prItemID', $ids)
            ->where('pr_stage_id', ForwardItemsToPmu::STAGE)->whereNotNull('actual_date_forwarded')->exists();
        abort_if($already && ! $request->user()?->can('edit_mode::of::procurement'), 403);

        $at = Date::parse($data['actual_date_forwarded'], ItemData::TIMEZONE)->utc();
        Alert::show($forward->handle($procID, $ids, $at));

        return back();
    }
}
