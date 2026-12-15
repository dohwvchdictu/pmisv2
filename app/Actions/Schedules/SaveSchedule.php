<?php

namespace App\Actions\Schedules;

use App\Models\PrItem;
use App\Models\Procurement;
use App\Models\ScheduleForProcurement;
use App\Models\ScheduleForProcurementItems;
use Illuminate\Support\Facades\DB;

/**
 * v1 ScheduleForPrCreatePage::save() / ScheduleForPrEditPage::save().
 *
 *   ABC          the sum of the picked PRs' ABC (Per Lot) or items' amounts (Per Item)
 *   2% 5% 30%    of that ABC
 *   links        one schedule_procurement_items row per PR (procID) or item
 *                (prItemID), itemable_type = the schedule's type; on edit the
 *                old links are deleted and recreated
 */
final class SaveSchedule
{
    /**
     * @param  array<string, mixed>  $form  validated fields
     * @param  'perLot'|'perItem'  $type
     * @param  list<int>  $ids  procurements.id (Per Lot) or pr_items.id (Per Item), in order
     */
    public function handle(?ScheduleForProcurement $schedule, array $form, string $type, array $ids): ScheduleForProcurement
    {
        $picked = self::picked($type, $ids);
        $abc = array_sum(array_column($picked, 'amount'));

        return DB::transaction(function () use ($schedule, $form, $type, $picked, $abc): ScheduleForProcurement {
            $attributes = [
                'ib_number' => $form['ib_number'],
                'opening_of_bids' => $form['opening_of_bids'],
                'project_name' => $form['project_name'],
                'is_framework' => (bool) ($form['is_framework'] ?? false),
                'status_id' => $form['status_id'] ?? null,
                'action_taken' => $form['action_taken'] ?? null,
                'next_bidding_schedule' => $form['next_bidding_schedule'] ?? null,
                'google_drive_link' => $form['filepath'],
                'ABC' => $abc,
                'two_percent' => $abc * 0.02,
                'five_percent' => $abc * 0.05,
                'thirty_percent' => $abc * 0.30,
            ];

            if ($schedule instanceof ScheduleForProcurement) {
                $schedule->update($attributes);
                $schedule->items()->delete();
            } else {
                $schedule = ScheduleForProcurement::query()->create($attributes);
            }

            foreach ($picked as $row) {
                ScheduleForProcurementItems::query()->create([
                    'schedule_for_procurement_id' => $schedule->getKey(),
                    'itemable_UID' => $row['uid'],
                    'itemable_type' => $type,
                ]);
            }

            return $schedule;
        });
    }

    /**
     * The picked PRs or items, read from the database (in the given order).
     *
     * @param  list<int>  $ids
     * @return list<array{uid: string, amount: float}>
     */
    public static function picked(string $type, array $ids): array
    {
        if ($ids === []) {
            return [];
        }

        $rows = $type === 'perItem'
            ? PrItem::query()->whereIn('id', $ids)->get(['id', 'prItemID', 'amount'])
                ->mapWithKeys(fn (PrItem $item): array => [(int) $item->getAttribute('id') => ['uid' => $item->prItemID, 'amount' => (float) $item->amount]])
            : Procurement::query()->whereIn('id', $ids)->get(['id', 'procID', 'abc'])
                ->mapWithKeys(fn (Procurement $p): array => [(int) $p->getAttribute('id') => ['uid' => $p->procID, 'amount' => (float) $p->abc]]);

        $out = [];
        foreach (array_unique($ids) as $id) {
            $row = $rows->get($id);
            if ($row !== null) {
                $out[] = $row;
            }
        }

        return $out;
    }
}
