<?php

namespace App\Http\Controllers\Procurements;

use App\Actions\Procurements\UpdateStatus;
use App\Http\Controllers\Controller;
use App\Models\PrItem;
use App\Models\Procurement;
use App\Models\ProcurementStage;
use App\Models\Remarks;
use App\Support\Alert;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/**
 * v1 PRUpdateStatus (/procurements/{procID}/update_status): a new stage
 * and/or remark for the lot, or for each item of a Per Item PR.
 */
class ProcurementStatusController extends Controller
{
    public function edit(Request $request, Procurement $procurement): Response
    {
        $procurement->load([
            'pr_items.prstage',
            'pr_items.currentItemRemark',
            'currentPrStage',
            'currentLotRemark',
        ]);

        $option = fn (iterable $rows, string $label): array => array_values(collect($rows)
            ->map(fn ($row): array => ['value' => (int) $row->getKey(), 'label' => (string) $row->getAttribute($label)])
            ->all());

        return Inertia::render('procurements/update-status', [
            'procurement' => [
                'procID' => $procurement->procID,
                'pr_number' => $procurement->pr_number,
                'procurement_program_project' => $procurement->procurement_program_project,
                'procurement_type' => $procurement->procurement_type,
                // v1 pre-selects the current lot stage, remark and notes.
                'stage_id' => $procurement->currentPrStage?->pr_stage_id,
                'remarks_id' => $procurement->currentLotRemark?->remarks_id,
                'notes' => $procurement->currentLotRemark?->notes,
                'items' => $procurement->procurement_type === 'perItem'
                    ? array_values($procurement->pr_items->map(fn (PrItem $item): array => [
                        'prItemID' => $item->prItemID,
                        'item_no' => $item->item_no,
                        'description' => $item->description,
                        'amount' => number_format((float) $item->amount, 2),
                        'stage_id' => $item->prstage?->pr_stage_id,
                        'remarks_id' => $item->currentItemRemark?->remarks_id,
                        'notes' => $item->currentItemRemark->notes ?? '',
                    ])->all())
                    : [],
            ],
            // v1: active stages and remarks, by name.
            'stages' => $option(ProcurementStage::query()->where('is_active', true)->orderBy('procurementstage')->get(['id', 'procurementstage']), 'procurementstage'),
            'remarks' => $option(Remarks::query()->where('is_active', true)->orderBy('remarks')->get(['id', 'remarks']), 'remarks'),
            'backQuery' => http_build_query($request->query()),
        ]);
    }

    public function update(Request $request, Procurement $procurement, UpdateStatus $updateStatus): RedirectResponse
    {
        if ($procurement->procurement_type === 'perLot') {
            $data = $request->validate([
                'selectedStageId' => ['required', 'exists:procurement_stages,id'],
                'remarksId' => ['nullable', 'exists:remarks,id'],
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

            return to_route('procurements.index', $request->query());
        }

        // v1 didn't validate item values; v2 checks they exist (no 500s).
        $data = $request->validate([
            'items' => ['array'],
            'items.*.prItemID' => ['required', 'string'],
            'items.*.stage_id' => ['nullable', 'exists:procurement_stages,id'],
            'items.*.remarks_id' => ['nullable', 'exists:remarks,id'],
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

        return to_route('procurements.index', $request->query());
    }
}
