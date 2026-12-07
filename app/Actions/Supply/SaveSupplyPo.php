<?php

namespace App\Actions\Supply;

use App\Models\Supply;
use App\Models\SupplyPo;
use Illuminate\Support\Facades\DB;

/**
 * v1 SupplyEditPage::saveBulkEdit(): the same supply details on every
 * selected PR / item (supply_po, one row per supply and pmu_po.ref_id).
 *
 * Unlike v1, date_forwarded_to_budget is left as it is: v1's form has no
 * field for it and blanked it on every save.
 */
final class SaveSupplyPo
{
    public const array FIELDS = [
        'description',
        'deadline',
        'date_of_delivery',
        'date_of_acceptance',
        'delivery_completion',
        'date_received_from_end_user',
    ];

    /**
     * @param  list<string>  $rowKeys
     * @param  array<string, mixed>  $values
     */
    public function handle(Supply $supply, array $rowKeys, array $values): int
    {
        $data = [];
        foreach (self::FIELDS as $field) {
            $value = $values[$field] ?? null;
            $data[$field] = is_string($value) && $value !== '' ? $value : null;
        }

        return DB::transaction(function () use ($supply, $rowKeys, $data): int {
            foreach ($rowKeys as $rowKey) {
                SupplyPo::query()->updateOrCreate(
                    ['supply_id' => $supply->getKey(), 'ref_id' => $rowKey],
                    $data,
                );
            }

            return count($rowKeys);
        });
    }
}
