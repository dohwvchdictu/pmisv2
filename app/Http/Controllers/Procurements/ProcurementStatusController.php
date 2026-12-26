<?php

namespace App\Http\Controllers\Procurements;

use App\Actions\Procurements\UpdateStatus;
use App\Http\Controllers\Controller;
use App\Models\Procurement;
use App\Models\ProcurementStage;
use App\Models\Remarks;
use App\Rules\ActiveOrSaved;
use App\Support\Alert;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;

/**
 * v1 PRUpdateStatus (/procurements/{procID}/update_status): a new stage
 * and/or remark for the lot, or for each item of a Per Item PR.
 */
class ProcurementStatusController extends Controller
{
    /**
     * v1's page URL: now the list with the Update Status modal open
     * (?status=procID, see ProcurementController::index), keeping the list's query.
     */
    public function edit(Request $request, Procurement $procurement): RedirectResponse
    {
        return to_route('procurements.index', [...$request->query(), 'status' => $procurement->procID]);
    }

    public function update(Request $request, Procurement $procurement, UpdateStatus $updateStatus): RedirectResponse
    {
        if ($procurement->procurement_type === 'perLot') {
            $data = $request->validate([
                'selectedStageId' => ['required', new ActiveOrSaved(ProcurementStage::class, [$procurement->currentPrStage?->pr_stage_id])],
                'remarksId' => ['nullable', new ActiveOrSaved(Remarks::class, [$procurement->currentLotRemark?->remarks_id])],
                'lotNotes' => ['nullable', 'string', 'max:5000'],
            ], [
                'selectedStageId.required' => 'Please select a procurement stage.',
                'lotNotes.max' => 'Notes cannot exceed 5000 characters.',
            ]);

            $updateStatus->lot(
                $procurement,
                (int) $data['selectedStageId'],
                isset($data['remarksId']) ? (int) $data['remarksId'] : null,
                $data['lotNotes'] ?? null,
            );

            Alert::success('Saved!', 'Procurement status updated successfully.');

            return $this->toList($request);
        }

        // v1 didn't validate item values; v2 checks they exist (no 500s).
        $data = $request->validate([
            ...$this->itemLookupRules($request, $procurement),
            'items' => ['array'],
            'items.*.prItemID' => ['required', 'string'],
            'items.*.notes' => ['nullable', 'string', 'max:5000'],
        ]);

        $values = [];
        foreach ($data['items'] ?? [] as $item) {
            $values[(string) $item['prItemID']] = [
                'stage_id' => isset($item['stage_id']) ? (int) $item['stage_id'] : null,
                'remarks_id' => isset($item['remarks_id']) ? (int) $item['remarks_id'] : null,
                'notes' => $item['notes'] ?? null,
            ];
        }

        $written = $updateStatus->items($procurement, $values);

        if ($written['stages'] === 0 && $written['remarks'] === 0) {
            Alert::info('No Changes', 'No stage, remark, or note changes were made.');

            return back();
        }

        $messages = [];
        if ($written['stages'] > 0) {
            $messages[] = $written['stages'].' item(s) status updated';
        }
        if ($written['remarks'] > 0) {
            $messages[] = $written['remarks'].' note(s)/remark(s) added';
        }
        Alert::success('Saved!', implode(' and ', $messages).' successfully.');

        // Bulk Edit inside the modal: it stays open on the list.
        return $request->boolean('keep_open') ? back() : $this->toList($request);
    }

    /** Back to the list with its filters and page, and the modal closed. */
    private function toList(Request $request): RedirectResponse
    {
        return to_route('procurements.index', Arr::except($request->query(), ['status']));
    }

    /**
     * Each item may keep its own stage and remark, even if deactivated since.
     *
     * @return array<string, list<mixed>>
     */
    private function itemLookupRules(Request $request, Procurement $procurement): array
    {
        $procurement->load(['pr_items.prstage', 'pr_items.currentItemRemark']);
        $items = $procurement->pr_items->keyBy('prItemID');

        $rules = [];
        foreach ((array) $request->input('items', []) as $index => $row) {
            $item = is_array($row) && is_string($row['prItemID'] ?? null) ? $items->get($row['prItemID']) : null;
            $rules["items.{$index}.stage_id"] = ['nullable', new ActiveOrSaved(ProcurementStage::class, [$item?->prstage?->pr_stage_id])];
            $rules["items.{$index}.remarks_id"] = ['nullable', new ActiveOrSaved(Remarks::class, [$item?->currentItemRemark?->remarks_id])];
        }

        return $rules;
    }
}
