<?php

namespace App\Http\Controllers\Supply;

use App\Http\Controllers\Controller;
use App\Models\Supply;
use App\Support\Alert;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

/**
 * Supply edit page: v1's "Edit Remarks" (supplies.remarks).
 */
class SupplyRemarksController extends Controller
{
    public function __invoke(Request $request, int $id): RedirectResponse
    {
        $supply = Supply::query()->findOrFail($id);

        $data = $request->validate(
            ['remarks' => ['nullable', 'string', 'max:1000']],
            ['remarks.max' => 'Remarks must not exceed 1000 characters.'],
        );

        $supply->update(['remarks' => ($data['remarks'] ?? '') !== '' ? $data['remarks'] : null]);
        Alert::success('Saved!', 'Remarks updated successfully.');

        return back();
    }
}
