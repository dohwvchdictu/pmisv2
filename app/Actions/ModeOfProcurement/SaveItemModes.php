<?php

namespace App\Actions\ModeOfProcurement;

use App\Models\BidSchedule;
use App\Models\MopItem;
use App\Models\PostProcurement;
use App\Models\Procurement;
use App\Models\PrSvp;
use App\Support\Mop\ItemData;
use App\Support\Mop\LotData;
use App\Support\Mop\MopRules;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * v1 ModeOfProcurementPerItemPage::saveTab1(): saves every item's modes
 * (mop_item) and each mode's schedule (bid_schedules or pr_svps, ref_id =
 * prItemID), then updates each item's stage.
 *
 * Checks, before anything is written:
 *   1. every row of every item has a mode;
 *   2. each item's current row (and a history row being edited) passes v1's
 *      schedule rules;
 *   3. v2: without edit_mode::of::procurement, rows the page locks (history
 *      rows; an item's current row once it has award details) are unchanged.
 *      v1 only disabled those inputs.
 *
 * v1 also: a new row's mode_order is the item's highest saved one plus one;
 * changing a saved row's mode rewrites its mop_item uid in place, leaving
 * its old schedule under the old uid.
 */
final readonly class SaveItemModes
{
    public function __construct(private UpdateItemStage $stages) {}

    /**
     * @param  list<array{prItemID: string, modes: list<array<string, mixed>>}>  $items  modes oldest first
     * @param  list<string>  $bulkItems  items changed by Bulk Edit, which checks its own permission
     * @return array{title: string, text: string, icon: string}
     *
     * @throws ValidationException
     */
    public function handle(Procurement $procurement, array $items, ?string $editingUid, bool $canEditMop, array $bulkItems = []): array
    {
        $procID = (string) $procurement->procID;
        $abc = (float) ($procurement->abc ?? 0);
        $saved = ItemData::keyed($procID);
        // Only the PR's own items; the item number and description come from the database.
        $items = array_values(array_filter($items, fn (array $item): bool => isset($saved[$item['prItemID']])));

        $missing = [];
        foreach ($items as $item) {
            foreach ($item['modes'] as $row) {
                if (MopRules::modeId($row) === null) {
                    $missing[] = 'Item '.($saved[$item['prItemID']]['item_no'] ?? '').': Mode of Procurement is required.';
                }
            }
        }
        if ($missing !== []) {
            throw ValidationException::withMessages(['modes' => implode(' ', $missing)]);
        }

        $errors = [];
        foreach ($items as $item) {
            $meta = $saved[$item['prItemID']];
            foreach ($item['modes'] as $index => $row) {
                $isCurrent = $index === count($item['modes']) - 1;
                if ($isCurrent || ($editingUid !== null && ($row['uid'] ?? null) === $editingUid)) {
                    array_push($errors, ...$this->scheduleErrors($item['prItemID'], $meta, $row, $abc));
                }
            }
        }
        if ($errors !== []) {
            throw ValidationException::withMessages(['modes' => implode(' ', $errors)]);
        }

        if (! $canEditMop) {
            $this->guardLockedRows($items, $saved, $bulkItems);
        }

        $flags = ['mopAdded' => false, 'mopUpdated' => false, 'scheduleAdded' => false, 'scheduleUpdated' => false];

        DB::transaction(function () use ($items, $procID, &$flags): void {
            foreach ($items as $item) {
                foreach ($item['modes'] as $row) {
                    $this->saveRow($procID, $item['prItemID'], $row, $flags);
                }
            }
        });

        $current = [];
        foreach ($items as $item) {
            $last = end($item['modes']);
            if (is_array($last)) {
                $current[$item['prItemID']] = $last;
            }
        }
        $this->stages->afterModes($procID, $current);

        return match (true) {
            $flags['mopAdded'] => ['title' => 'Mode Added Successfully!', 'text' => 'The mode of procurement has been added.', 'icon' => 'success'],
            $flags['scheduleAdded'] => ['title' => 'Schedule Added!', 'text' => 'A new bidding schedule has been created.', 'icon' => 'success'],
            $flags['mopUpdated'] || $flags['scheduleUpdated'] => ['title' => 'Updates Saved!', 'text' => 'Changes have been saved successfully.', 'icon' => 'success'],
            default => ['title' => 'No Changes', 'text' => 'No changes were detected.', 'icon' => 'info'],
        };
    }

    /**
     * v1 validateSchedules() for one row.
     *
     * @param  array<string, mixed>  $meta  the item (item_no, description)
     * @param  array<string, mixed>  $row
     * @return list<string>
     */
    private function scheduleErrors(string $prItemID, array $meta, array $row, float $abc): array
    {
        $modeId = MopRules::modeId($row);
        $uid = (string) ($row['uid'] ?? '');
        $description = (string) ($meta['description'] ?? 'Unknown Item');
        $label = sprintf('Item %s (%s)', $meta['item_no'] ?? '', mb_strlen($description) > 50 ? mb_substr($description, 0, 50).'...' : $description);

        $svpFields = ['rfq_no', 'canvass_date', 'date_returned_of_canvass', 'abstract_of_canvass_date'];
        if (MopRules::isSvp($modeId) && $abc >= MopRules::ABC_THRESHOLD) {
            $svpFields = [...$svpFields, 'philgeps_posting_ref_no', 'ads_post_ib'];
        }
        $hasBidding = MopRules::hasAny($row, MopRules::ITEM_BIDDING_FIELDS);
        $hasSvp = MopRules::hasAny($row, $svpFields);
        $hasResolution = MopRules::hasValue($row['resolution_number_mop'] ?? null);

        $bid = MopRules::isBidding($modeId) ? BidSchedule::query()->where('ref_id', $prItemID)->where('mop_uid', $uid)->first() : null;
        $svp = MopRules::isSvp($modeId) && PrSvp::query()->where('ref_id', $prItemID)->where('mop_uid', $uid)->exists();

        if (! $hasBidding && ! $hasSvp && ! $hasResolution && ! $bid instanceof BidSchedule && ! $svp) {
            return [];
        }

        $errors = [];

        if (MopRules::isBidding($modeId)) {
            if (MopRules::hasValue($row['bidding_number'] ?? null)) {
                $entered = (string) $row['bidding_number'];
                if ($bid instanceof BidSchedule && MopRules::hasValue($bid->uid)) {
                    $parts = explode('-', (string) $bid->uid);
                    $expected = end($parts);
                    if ($entered !== $expected) {
                        $errors[] = "{$label}: Bidding Number must be \"{$expected}\" (based on record uid: {$bid->uid}).";
                    }
                } elseif (! $bid instanceof BidSchedule) {
                    $expected = (string) ($this->scheduleCount(BidSchedule::class, $prItemID, (int) $modeId) + 1);
                    if ($entered !== $expected) {
                        $errors[] = "{$label}: Bidding Number must be \"{$expected}\" (next available sequence).";
                    }
                }
            }

            if ($bid instanceof BidSchedule && ! $hasBidding && ! $hasResolution) {
                return [...$errors, "{$label}: At least one bidding schedule field must be filled."];
            }

            $result = $row['bidding_result'] ?? null;
            if (MopRules::hasValue($result)) {
                if (! MopRules::hasValue($row['pre_proc_conference'] ?? null)) {
                    $missing = array_keys(array_filter([
                        'Bidding #' => ! MopRules::hasValue($row['bidding_number'] ?? null),
                        'IB No.' => ! MopRules::hasValue($row['ib_number'] ?? null),
                        'Submission & Opening of Bids' => ! MopRules::hasValue($row['sub_open_bids'] ?? null),
                    ]));
                    if ($missing !== []) {
                        $errors[] = sprintf("%s: Cannot set Bidding Result to '%s' without %s or Pre-Proc Conference.", $label, (string) $result, implode(', ', $missing));
                    }
                }

                if ($result === 'SUCCESSFUL') {
                    $missing = array_keys(array_filter([
                        'Bid Evaluation Date' => ! MopRules::hasValue($row['bid_evaluation_date'] ?? null),
                        'Post Qualification Date' => ! MopRules::hasValue($row['post_qualification_date'] ?? null),
                    ]));
                    if ($missing !== []) {
                        $errors[] = "{$label}: ".implode(', ', $missing).' required for SUCCESSFUL bidding result.';
                    }
                }
            }
        }

        if ($svp && ! $hasSvp && ! $hasResolution) {
            $errors[] = "{$label}: At least one SVP field must be filled.";
        }

        return $errors;
    }

    /**
     * Without edit_mode::of::procurement the page locks history rows and an
     * item's current row once the item has award details; the request may
     * not change them either.
     *
     * @param  list<array{prItemID: string, modes: list<array<string, mixed>>}>  $items
     * @param  array<string, array<string, mixed>>  $saved
     * @param  list<string>  $bulkItems
     */
    private function guardLockedRows(array $items, array $saved, array $bulkItems): void
    {
        $withPost = PostProcurement::query()->whereIn('ref_id', array_column($items, 'prItemID'))->pluck('ref_id')->map(fn (mixed $id): string => (string) $id)->all();

        foreach ($items as $item) {
            /** @var list<array<string, mixed>> $savedModes */
            $savedModes = $saved[$item['prItemID']]['modes'];
            $before = collect($savedModes)->keyBy('uid');
            $last = count($item['modes']) - 1;

            foreach ($item['modes'] as $index => $row) {
                $old = $before->get((string) ($row['uid'] ?? ''));
                if (! is_array($old) || $old['id'] === null) {
                    continue;
                }
                $locked = $index !== $last
                    || (in_array($item['prItemID'], $withPost, true) && ! in_array($item['prItemID'], $bulkItems, true));
                if ($locked && $this->differs($old, $row)) {
                    throw ValidationException::withMessages(['permission' => 'You do not have permission to edit successful bids with post-procurement data.']);
                }
            }
        }
    }

    /**
     * @param  array<string, mixed>  $old
     * @param  array<string, mixed>  $new
     */
    private function differs(array $old, array $new): bool
    {
        if (MopRules::modeId($old) !== MopRules::modeId($new)) {
            return true;
        }

        return array_any(MopRules::SCHEDULE_FIELDS, function (string $field) use ($old, $new): bool {
            $a = MopRules::hasValue($old[$field] ?? null) ? (string) LotData::cell($field, $old[$field]) : null;
            $b = MopRules::hasValue($new[$field] ?? null) ? (string) LotData::cell($field, $new[$field]) : null;

            return $a !== $b;
        });
    }

    /**
     * One mode row: a new row is added after the item's saved modes; a saved
     * row whose mode changed is re-labelled in place.
     *
     * @param  array<string, mixed>  $row
     * @param  array<string, bool>  $flags
     */
    private function saveRow(string $procID, string $prItemID, array $row, array &$flags): void
    {
        $modeId = (int) MopRules::modeId($row);
        $uid = (string) ($row['uid'] ?? '');

        if (str_starts_with($uid, 'new_') || str_starts_with($uid, 'temp_')) {
            $order = (int) MopItem::query()->where('procID', $procID)->where('prItemID', $prItemID)->max('mode_order') + 1;
            $mop = MopItem::query()->create([
                'uid' => "MOP-{$modeId}-{$order}",
                'mode_of_procurement_id' => $modeId,
                'mode_order' => $order,
                'procID' => $procID,
                'prItemID' => $prItemID,
            ]);
            $flags['mopAdded'] = true;
        } else {
            $mop = is_numeric($row['id'] ?? null)
                ? MopItem::query()->where('procID', $procID)->where('prItemID', $prItemID)->find((int) $row['id'])
                : null;
            if (! $mop instanceof MopItem) {
                return;
            }
            if ((int) $mop->mode_of_procurement_id !== $modeId) {
                $mop->update(['mode_of_procurement_id' => $modeId, 'uid' => "MOP-{$modeId}-{$mop->mode_order}"]);
                $flags['mopUpdated'] = true;
            }
        }

        $this->saveSchedule($prItemID, (string) $mop->uid, $modeId, $row, $flags);
    }

    /**
     * v1 saveRelatedSchedules() (per item).
     *
     * @param  array<string, mixed>  $row
     * @param  array<string, bool>  $flags
     */
    private function saveSchedule(string $prItemID, string $mopUid, int $modeId, array $row, array &$flags): void
    {
        $match = ['ref_id' => $prItemID, 'mop_uid' => $mopUid];
        [$class, $fields, $hasData] = match (true) {
            MopRules::isBidding($modeId) => [BidSchedule::class, MopRules::BID_FIELDS,
                MopRules::hasAny($row, MopRules::ITEM_BIDDING_FIELDS) || MopRules::hasValue($row['resolution_number_mop'] ?? null)],
            MopRules::isSvp($modeId) => [PrSvp::class, MopRules::SVP_FIELDS, MopRules::hasAny($row, MopRules::SVP_FIELDS)],
            default => [null, [], false],
        };

        if ($class === null || ! $hasData) {
            // Nothing entered: an existing schedule is left untouched (v1).
            return;
        }

        $existing = $class::query()->where($match)->first();
        $uid = $existing instanceof Model
            ? (string) $existing->getAttribute('uid')
            : $mopUid.'-'.($this->scheduleCount($class, $prItemID, $modeId) + 1);

        $values = ['uid' => $uid, ...$match];
        foreach ($fields as $field) {
            $value = $row[$field] ?? null;
            $values[$field] = in_array($field, MopRules::DATE_FIELDS, true) && empty($value) ? null : $value;
        }

        $model = $class::query()->updateOrCreate($match, $values);
        if ($model->wasRecentlyCreated) {
            $flags['scheduleAdded'] = true;
        } elseif ($model->wasChanged()) {
            $flags['scheduleUpdated'] = true;
        }
    }

    /**
     * The item's schedules (of $class) under its modes of the same type.
     *
     * @param  class-string<BidSchedule|PrSvp>  $class
     */
    private function scheduleCount(string $class, string $prItemID, int $modeId): int
    {
        $uids = MopItem::query()->where('prItemID', $prItemID)->where('mode_of_procurement_id', $modeId)->pluck('uid');

        return $class::query()->where('ref_id', $prItemID)->whereIn('mop_uid', $uids)->count();
    }
}
