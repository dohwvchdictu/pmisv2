<?php

namespace App\Actions\Procurements;

use App\Models\Procurement;
use Illuminate\Support\Facades\DB;

/**
 * v1 ProcurementEditPage::confirmSave().
 *
 *   - A blank PR number gets the next number (Procurement::generatePrNumber,
 *     next year's series for Early Procurement).
 *   - Per Item: items are renumbered 1..n in form order; each is matched by
 *     its prItemID (new ones get "{procID}-{item_no}"), new rows get the
 *     default Mode (1) and Stage (1), and items no longer in the form are
 *     deleted. This is also how a Per Lot PR is converted to Per Item; its
 *     lot rows (mop_lot, pr_lot_prstage, pr_lot_remark) stay as history.
 *
 * v1 wrote these rows one by one; v2 writes them in one transaction.
 */
final class UpdateProcurement
{
    /**
     * @param  array<string, mixed>  $form  validated ProcurementRequest data
     */
    public function handle(Procurement $procurement, array $form): Procurement
    {
        return DB::transaction(function () use ($procurement, $form): Procurement {
            $attributes = ProcurementData::attributes($form);

            if (empty($attributes['pr_number'])) {
                $attributes['pr_number'] = Procurement::generatePrNumber($attributes['early_procurement']);
            }

            $procID = $procurement->procID;
            $procurement->update($attributes);

            if ($attributes['procurement_type'] === 'perItem') {
                /** @var list<array<string, mixed>> $items */
                $items = array_values($form['items'] ?? []);

                $existing = $procurement->pr_items()->pluck('prItemID')->all();
                $submitted = [];

                foreach ($items as $i => $item) {
                    $itemNo = $i + 1;
                    $prItemID = empty($item['prItemID']) ? "{$procID}-{$itemNo}" : (string) $item['prItemID'];
                    $submitted[] = $prItemID;

                    $prItem = $procurement->pr_items()->updateOrCreate(
                        ['prItemID' => $prItemID],
                        [
                            'procID' => $procID,
                            'item_no' => $itemNo,
                            'description' => $item['description'],
                            'amount' => (float) $item['amount'],
                        ],
                    );

                    if ($prItem->wasRecentlyCreated) {
                        CreateProcurement::defaultItemRows($procID, $prItemID);
                    }
                }

                $removed = array_values(array_diff($existing, $submitted));
                if ($removed !== []) {
                    // v1 deleted only the pr_items rows (a query delete, not audited).
                    $procurement->pr_items()->whereIn('prItemID', $removed)->delete();
                }
            }

            return $procurement;
        });
    }
}
