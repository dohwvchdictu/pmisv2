<?php

namespace App\Actions\Procurements;

use App\Models\PrItem;
use App\Models\Procurement;
use App\Support\Alert;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Validation\ValidationException;
use OwenIt\Auditing\Events\AuditCustom;

/**
 * v1 ProcurementEditPage::confirmSave().
 *
 *   - A blank PR number gets the next number (Procurement::generatePrNumber,
 *     next year's series for Early Procurement).
 *   - Per Item: items are renumbered 1..n in form order; each is matched by
 *     its prItemID (new ones get "{procID}-{item_no}"), new rows get the
 *     default Mode (1) and Stage (1), and items no longer in the form are
 *     deleted. This is also how a Per Lot PR is converted to Per Item (never
 *     once it is forwarded or has a purchase order). An untouched PR keeps its
 *     lot rows (mop_lot, pr_lot_prstage, pr_lot_remark) as history; one with
 *     Mode of Procurement data has them cleared first (DeleteLotMopData), so it
 *     restarts as a fresh Per Item PR.
 *
 * v1 wrote these rows one by one; v2 writes them in one transaction.
 */
final class UpdateProcurement
{
    /** Changes whenever the PR or any of its items is saved, added or removed. */
    public static function version(Procurement $procurement): string
    {
        $items = $procurement->pr_items()->orderBy('prItemID')->get(['prItemID', 'updated_at'])
            ->map(fn (PrItem $item): string => $item->prItemID.'@'.$item->updated_at?->getTimestamp())
            ->implode('|');

        return hash('sha256', $procurement->updated_at?->getTimestamp().'|'.$items);
    }

    /**
     * The form sends every item, so saving an old copy would delete the items
     * someone else added since.
     *
     * @throws ValidationException
     */
    private function assertUnchanged(Procurement $stored, mixed $version): void
    {
        if (is_string($version) && $version !== '' && $version !== self::version($stored)) {
            $message = 'Someone else saved this PR after you opened it. Close the window, open it again and redo your changes.';
            Alert::error('Not saved', $message);

            throw ValidationException::withMessages(['version' => $message]);
        }
    }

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

            // Re-check under a row lock: the MOP page may have saved since the form was validated.
            $stored = Procurement::query()->whereKey($procID)->lockForUpdate()->firstOrFail();
            $this->assertUnchanged($stored, $form['version'] ?? null);

            if ($stored->procurement_type === 'perLot' && $attributes['procurement_type'] === 'perItem') {
                if (! $stored->canConvertWithReset()) {
                    throw ValidationException::withMessages(['procurement_type' => Procurement::TYPE_LOCKED]);
                }

                // Nothing is deleted that the user was not shown.
                if (($form['conversion_version'] ?? null) !== $stored->conversionVersion()) {
                    throw ValidationException::withMessages(['conversion_version' => Procurement::CONVERSION_STALE]);
                }

                if (! $stored->canConvertToPerItem()) {
                    $deleted = resolve(DeleteLotMopData::class)->handle($stored);
                    $this->auditReset($stored, $deleted);
                }
            }

            $procurement->update($attributes);

            if ($attributes['procurement_type'] === 'perItem') {
                /** @var list<array<string, mixed>> $items */
                $items = array_values($form['items'] ?? []);

                $existing = $procurement->pr_items()->pluck('prItemID')->all();
                $submitted = [];
                $suffix = $this->highestItemSuffix((string) $procID);

                foreach ($items as $i => $item) {
                    $itemNo = $i + 1;
                    // v1 used "{procID}-{item_no}" for a new item, which could be another
                    // item's ID after a removal and overwrote it.
                    $prItemID = empty($item['prItemID']) ? "{$procID}-".++$suffix : (string) $item['prItemID'];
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
                    // As v1, only the pr_items rows go. One by one, so each removal is audited.
                    $procurement->pr_items()->whereIn('prItemID', $removed)->get()->each->delete();
                }
            }

            return $procurement;
        });
    }

    /**
     * The highest "{procID}-{n}" suffix in any table that stores item IDs: rows of a
     * removed item stay behind, and a new item must not take them over.
     */
    private function highestItemSuffix(string $procID): int
    {
        $columns = [
            'pr_items' => 'prItemID',
            'mop_item' => 'prItemID',
            'pr_item_prstage' => 'prItemID',
            'pr_item_remark' => 'prItemID',
            'mop_group_pr_item' => 'pr_item_id',
            'pr_svps' => 'ref_id',
            'bid_schedules' => 'ref_id',
            'ntf_bid_schedules' => 'ref_id',
            'post_procurements' => 'ref_id',
            'pmu_po' => 'ref_id',
            'supply_po' => 'ref_id',
        ];

        $highest = 0;
        $prefix = "{$procID}-";

        foreach ($columns as $table => $column) {
            foreach (DB::table($table)->where($column, 'like', "{$prefix}%")->pluck($column) as $id) {
                $suffix = substr((string) $id, strlen($prefix));

                if (ctype_digit($suffix)) {
                    $highest = max($highest, (int) $suffix);
                }
            }
        }

        return $highest;
    }

    /**
     * Query deletes aren't audited by themselves, so the reset gets its own audit row
     * on the PR: what was removed, per table.
     *
     * @param  array<string, int>  $deleted
     */
    private function auditReset(Procurement $procurement, array $deleted): void
    {
        $procurement->auditEvent = 'mop_reset';
        $procurement->isCustomEvent = true;
        $procurement->auditCustomOld = ['deleted_rows' => array_filter($deleted)];
        $procurement->auditCustomNew = ['procurement_type' => 'perItem'];

        Event::dispatch(new AuditCustom($procurement));

        $procurement->isCustomEvent = false;
        $procurement->auditCustomOld = $procurement->auditCustomNew = null;
    }
}
