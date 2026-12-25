<?php

namespace App\Http\Controllers\ModeOfProcurement;

use App\Actions\ModeOfProcurement\ForwardLotsToPmu;
use App\Http\Controllers\Controller;
use App\Rules\ReasonableDate;
use App\Support\Alert;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Date;

/**
 * Bulk Edit per Lot, tab 2: v1 forwardToPmu(). The date is entered in
 * Manila time.
 */
class BulkForwardController extends Controller
{
    public function __invoke(Request $request, ForwardLotsToPmu $forward): RedirectResponse
    {
        $data = $request->validate([
            'items' => ['required', 'array', 'min:1'],
            'items.*' => ['string'],
            'actual_date_forwarded' => ['required', 'date', new ReasonableDate],
        ], [
            'actual_date_forwarded.required' => 'Please enter the actual date and time forwarded.',
            'actual_date_forwarded.date' => 'Please enter a valid date and time.',
        ]);

        /** @var list<string> $items */
        $items = array_values($data['items']);
        Alert::show($forward->handle($items, Date::parse($data['actual_date_forwarded'])));

        return back();
    }
}
