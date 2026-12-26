<?php

namespace App\Http\Controllers\Procurements;

use App\Actions\Procurements\UpdateStatus;
use App\Http\Controllers\Controller;
use App\Models\ProcurementStage;
use App\Models\Remarks;
use App\Rules\ActiveOrSaved;
use App\Support\Alert;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Validation\ValidationException;

/**
 * Bulk Update Status (Per Lot): one stage and/or remark and notes for the PRs
 * picked on the Procurement list. Blank values leave each PR as it is.
 */
class BulkStatusController extends Controller
{
    public function __invoke(Request $request, UpdateStatus $updateStatus): RedirectResponse
    {
        $data = $request->validate([
            'items' => ['required', 'array', 'min:1'],
            'items.*' => ['string', 'exists:procurements,procID'],
            'selectedStageId' => ['nullable', new ActiveOrSaved(ProcurementStage::class)],
            'remarksId' => ['nullable', new ActiveOrSaved(Remarks::class)],
            'lotNotes' => ['nullable', 'string', 'max:5000'],
        ], [
            'items.required' => 'Please select the procurements to update.',
            'lotNotes.max' => 'Notes cannot exceed 5000 characters.',
        ]);

        $stageId = isset($data['selectedStageId']) ? (int) $data['selectedStageId'] : null;
        $remarksId = isset($data['remarksId']) ? (int) $data['remarksId'] : null;
        $notes = $data['lotNotes'] ?? null;

        if ($stageId === null && $remarksId === null && ($notes === null || $notes === '')) {
            throw ValidationException::withMessages(['selectedStageId' => 'Choose a stage, remark or notes to apply.']);
        }

        $written = $updateStatus->lots(array_values($data['items']), $stageId, $remarksId, $notes);

        $messages = [];
        if ($written['stages'] > 0) {
            $messages[] = $written['stages'].' PR(s) status updated';
        }
        if ($written['remarks'] > 0) {
            $messages[] = $written['remarks'].' note(s)/remark(s) added';
        }
        $skipped = $written['skipped'] > 0 ? ' '.$written['skipped'].' Per Item PR(s) were skipped.' : '';

        if ($messages === []) {
            Alert::info('No Changes', 'No stage, remark, or note changes were made.'.$skipped);
        } else {
            Alert::success('Saved!', implode(' and ', $messages).' successfully.'.$skipped);
        }

        return to_route('procurements.index', Arr::except($request->query(), ['bulkStatus']));
    }
}
