<?php

namespace App\Actions\Procurements;

use App\Models\MopItem;
use App\Models\MopLot;
use App\Models\PrItemPrstage;
use App\Models\PrLotPrstage;
use App\Models\Procurement;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\DB;

/**
 * v1 ProcurementCreatePage::confirmSave().
 *
 *   procID   "BAC{pr_number}{YmdHis}"
 *   Per Lot  mop_lot (mode 1, "MOP-1-1") + pr_lot_prstage (stage 1, history "1")
 *   Per Item for each item, in reverse form order ("{procID}-1" is the last
 *            item): pr_items + mop_item (mode 1) + pr_item_prstage (stage 1)
 *
 * v1 wrote these rows one by one; v2 writes them in one transaction.
 */
final class CreateProcurement
{
    /**
     * @param  array<string, mixed>  $form  validated ProcurementRequest data
     */
    public function handle(array $form): Procurement
    {
        return DB::transaction(function () use ($form): Procurement {
            $attributes = ProcurementData::attributes($form);
            $procID = 'BAC'.$attributes['pr_number'].Date::now()->format('YmdHis');

            $procurement = Procurement::query()->create([...$attributes, 'procID' => $procID]);

            if ($attributes['procurement_type'] === 'perItem') {
                /** @var list<array<string, mixed>> $items */
                $items = $form['items'] ?? [];

                foreach (array_reverse($items) as $index => $item) {
                    $prItemID = $procID.'-'.($index + 1);

                    $procurement->pr_items()->create([
                        'procID' => $procID,
                        'prItemID' => $prItemID,
                        'item_no' => $item['item_no'],
                        'description' => $item['description'],
                        'amount' => (float) $item['amount'],
                    ]);

                    self::defaultItemRows($procID, $prItemID);
                }
            } else {
                MopLot::query()->create([
                    'procID' => $procID,
                    'uid' => 'MOP-1-1',
                    'mode_of_procurement_id' => 1,
                    'mode_order' => 1,
                ]);

                PrLotPrstage::query()->create([
                    'procID' => $procID,
                    'pr_stage_id' => 1,
                    'stage_history' => '1',
                ]);
            }

            return $procurement;
        });
    }

    /** A new item's default Mode of Procurement (1) and Stage (1). */
    public static function defaultItemRows(string $procID, string $prItemID): void
    {
        MopItem::query()->create([
            'procID' => $procID,
            'prItemID' => $prItemID,
            'uid' => 'MOP-1-1',
            'mode_of_procurement_id' => 1,
            'mode_order' => 1,
        ]);

        PrItemPrstage::query()->create([
            'procID' => $procID,
            'prItemID' => $prItemID,
            'pr_stage_id' => 1,
            'stage_history' => '1',
        ]);
    }
}
