<?php

namespace App\Actions\ModeOfProcurement;

use App\Models\BidSchedule;
use App\Models\ModeOfProcurement;
use App\Models\MopItem;
use App\Models\PostProcurement;
use App\Models\Procurement;
use App\Support\Mop\ItemData;
use App\Support\Mop\LotData;
use App\Support\Mop\MopRules;
use Illuminate\Validation\ValidationException;

/**
 * v1 ModeOfProcurementPerItemPage::applyBulkEdit(): one mode and one set of
 * schedule values for several items' current rows, then the normal save
 * (v1 saveTab1()) of the whole PR.
 *
 * Checks, in v1's order (each fails with its own error key, so the page can
 * use v1's toast titles):
 *   bulk_selection  the items share one mode and identical schedule data
 *   bulk            mode chosen; bidding number per item; result needs its fields
 *   permission      without edit_mode::of::procurement, no SUCCESSFUL
 *                   bidding that has award details
 *   bulk_clear      saved schedule data is not blanked
 *   bulk_none       the mode changes or some field is filled
 *
 * Applying: a changed mode replaces the current row's mode in place (fields
 * of the other mode type are cleared), and every filled field is copied.
 * With add_mode (the modal's Add Mode of Procurement; user, 2026-12-10) a new
 * round is appended after the current one instead (v1 changed it in place). If the save then rejects the rows (e.g. another item has
 * no mode), nothing is saved but "Bulk Edit Applied" is still shown, as in v1.
 * When the save finds nothing to change it says "No Changes" instead.
 */
final readonly class BulkEditItems
{
    /** Bidding fields the modal edits (v1 updateBiddingFields()). */
    private const array BIDDING = MopRules::BID_FIELDS;

    /** SVP fields the modal edits; PhilGEPS / Ads too when ABC ≥ 200,000. */
    private const array SVP = ['rfq_no', 'canvass_date', 'date_returned_of_canvass', 'abstract_of_canvass_date', 'resolution_number_mop'];

    public function __construct(private SaveItemModes $save) {}

    /**
     * The SVP fields for a mode: Direct Contracting has no Resolution # (MOP).
     *
     * @return list<string>
     */
    private static function svpFields(?int $modeId): array
    {
        return MopRules::isDirectContracting($modeId)
            ? array_values(array_diff(self::SVP, ['resolution_number_mop']))
            : self::SVP;
    }

    /**
     * @param  list<string>  $prItemIDs
     * @param  array<string, mixed>  $data  mode_of_procurement_id and the field values
     * @return array{title: string, text: string, icon: string}
     *
     * @throws ValidationException
     */
    public function handle(Procurement $procurement, array $prItemIDs, array $data, bool $canEditMop, bool $addMode = false): array
    {
        $procID = (string) $procurement->procID;
        $highAbc = (float) ($procurement->abc ?? 0) >= MopRules::ABC_THRESHOLD;
        $items = ItemData::keyed($procID);
        $selected = array_values(array_filter(array_unique($prItemIDs), fn (string $id): bool => isset($items[$id])));
        if ($selected === []) {
            throw ValidationException::withMessages(['bulk_selection' => 'Please select at least one item to edit.']);
        }

        /** @var array<string, array<string, mixed>> $current */
        $current = [];
        foreach ($selected as $id) {
            /** @var list<array<string, mixed>> $modes */
            $modes = $items[$id]['modes'];
            $current[$id] = $modes[count($modes) - 1];
        }

        $this->checkSelection($current);

        $modeId = MopRules::modeId($data);
        $this->checkData($selected, $current, $items, $data, $modeId, $addMode);
        $this->checkPermission($current, $items, $canEditMop);
        if (! $addMode) {
            $this->checkClearing($current, $items, $data, $modeId);
        }

        $fields = MopRules::isBidding($modeId) ? self::BIDDING : (MopRules::isSvp($modeId) ? [...self::svpFields($modeId), ...($highAbc && ! MopRules::isDirectContracting($modeId) ? ['philgeps_posting_ref_no', 'ads_post_ib'] : [])] : []);
        $modeChanges = $addMode || array_any($current, fn (array $row): bool => MopRules::modeId($row) !== $modeId);
        if (! $modeChanges && ! array_any($fields, fn (string $f): bool => ! empty($data[$f] ?? null))) {
            throw ValidationException::withMessages(['bulk_none' => 'Please change the mode or fill in at least one field to update.']);
        }

        $payload = [];
        foreach ($items as $id => $item) {
            /** @var list<array<string, mixed>> $modes */
            $modes = $item['modes'];
            if (in_array($id, $selected, true)) {
                if ($addMode) {
                    // Add Mode of Procurement: a new round after the current one.
                    $modes[] = $this->apply(ItemData::blankRow('new_'.$id.'_'.count($modes), count($modes) + 1), $modeId, $fields, $data);
                } else {
                    $last = count($modes) - 1;
                    $modes[$last] = $this->apply($modes[$last], $modeId, $fields, $data);
                }
            }
            $payload[] = ['prItemID' => (string) $id, 'modes' => $modes];
        }

        try {
            $result = $this->save->handle($procurement, $payload, null);
            // Nothing changed: say so (user, 2026-12-14; v1 always said "Bulk Edit Applied").
            if ($result['title'] === 'No Changes') {
                return $result;
            }
        } catch (ValidationException) {
            // v1: when saveTab1() rejects the rows nothing is saved, yet its
            // error toast is replaced by "Bulk Edit Applied" (kept, user 2026-12-07).
        }

        return ['title' => 'Bulk Edit Applied', 'text' => count($selected).' items updated successfully.', 'icon' => 'success'];
    }

    /**
     * v1 validateBulkEditSelection().
     *
     * @param  array<string, array<string, mixed>>  $current
     */
    private function checkSelection(array $current): void
    {
        $errors = [];
        $modes = array_values(array_unique(array_filter(array_map(MopRules::modeId(...), $current))));

        if (count($modes) > 1) {
            $names = ModeOfProcurement::query()->pluck('modeofprocurements', 'id');
            $errors[] = 'Items have different modes: '.implode(', ', array_map(fn (int $m): string => (string) ($names[$m] ?? 'Unknown'), $modes))
                .'. Bulk edit requires all selected items to have the same mode of procurement.';
        }
        if ($modes === []) {
            $errors[] = 'No valid mode selected. Please ensure all selected items have a mode of procurement.';
        }
        if (count($modes) === 1) {
            $fields = MopRules::isBidding($modes[0]) ? self::BIDDING : (MopRules::isSvp($modes[0]) ? self::svpFields($modes[0]) : []);
            $signatures = array_unique(array_map(
                fn (array $row): string => json_encode(array_map(fn (string $f): ?string => LotData::cell($f, $row[$f] ?? null), $fields), JSON_THROW_ON_ERROR),
                $current,
            ));
            if (count($signatures) > 1) {
                $errors[] = 'Selected items have different schedule data. Bulk edit requires all selected items to have identical schedule data.';
            }
        }

        if ($errors !== []) {
            throw ValidationException::withMessages(['bulk_selection' => implode(' ', $errors)]);
        }
    }

    /**
     * v1 validateBulkEditData().
     *
     * @param  list<string>  $selected
     * @param  array<string, array<string, mixed>>  $current
     * @param  array<string, array<string, mixed>>  $items
     * @param  array<string, mixed>  $data
     */
    private function checkData(array $selected, array $current, array $items, array $data, ?int $modeId, bool $addMode = false): void
    {
        if ($modeId === null) {
            throw ValidationException::withMessages(['bulk' => 'Mode of Procurement is required.']);
        }
        if (! MopRules::isBidding($modeId)) {
            return;
        }

        $errors = [];
        if (MopRules::hasValue($data['bidding_number'] ?? null)) {
            $entered = (string) $data['bidding_number'];
            foreach ($selected as $id) {
                $itemNo = $items[$id]['item_no'] ?? $id;
                $uid = (string) ($current[$id]['uid'] ?? '');
                $bid = BidSchedule::query()->where('ref_id', $id)->where('mop_uid', $uid)->first();
                if (! $addMode && $bid instanceof BidSchedule && MopRules::hasValue($bid->uid)) {
                    $parts = explode('-', (string) $bid->uid);
                    $expected = end($parts);
                    if ($entered !== $expected) {
                        $errors[] = "Item {$itemNo}: Bidding Number must be \"{$expected}\" (based on record uid: {$bid->uid}).";
                    }
                } else {
                    $uids = MopItem::query()->where('prItemID', $id)->where('mode_of_procurement_id', $modeId)->pluck('uid');
                    $expected = (string) (BidSchedule::query()->where('ref_id', $id)->whereIn('mop_uid', $uids)->count() + 1);
                    if ($entered !== $expected) {
                        $errors[] = "Item {$itemNo}: Bidding Number must be \"{$expected}\" (next available sequence).";
                    }
                }
            }
            if ($errors !== []) {
                throw ValidationException::withMessages(['bulk' => implode(' ', $errors)]);
            }
        }

        $result = $data['bidding_result'] ?? null;
        if (MopRules::hasValue($result)) {
            if (! MopRules::hasValue($data['pre_proc_conference'] ?? null)) {
                $missing = array_keys(array_filter([
                    'Bidding #' => ! MopRules::hasValue($data['bidding_number'] ?? null),
                    'IB No.' => ! MopRules::hasValue($data['ib_number'] ?? null),
                    'Submission & Opening of Bids' => ! MopRules::hasValue($data['sub_open_bids'] ?? null),
                ]));
                if ($missing !== []) {
                    $errors[] = 'Competitive Bidding: Cannot set Bidding Result without '.implode(', ', $missing).' or Pre-Proc Conference.';
                }
            }
            if ($result === 'SUCCESSFUL') {
                $missing = array_keys(array_filter([
                    'Bid Evaluation Date' => ! MopRules::hasValue($data['bid_evaluation_date'] ?? null),
                    'Post Qualification Date' => ! MopRules::hasValue($data['post_qualification_date'] ?? null),
                ]));
                if ($missing !== []) {
                    $errors[] = 'Competitive Bidding: '.implode(', ', $missing).' required for SUCCESSFUL bidding result.';
                }
            }
            if (! MopRules::hasValue($data['resolution_number_mop'] ?? null)) {
                $errors[] = 'Competitive Bidding: Resolution Number is required when Bidding Result is set.';
            }
        }

        if ($errors !== []) {
            throw ValidationException::withMessages(['bulk' => implode(' ', $errors)]);
        }
    }

    /**
     * v1 canModifySuccessfulBidsInBulk().
     *
     * @param  array<string, array<string, mixed>>  $current
     * @param  array<string, array<string, mixed>>  $items
     */
    private function checkPermission(array $current, array $items, bool $canEditMop): void
    {
        if ($canEditMop) {
            return;
        }
        foreach ($current as $id => $row) {
            if (($row['bidding_result'] ?? '') === 'SUCCESSFUL' && PostProcurement::query()->where('ref_id', $id)->exists()) {
                $itemNo = $items[$id]['item_no'] ?? $id;

                throw ValidationException::withMessages(['permission' => "Cannot modify Item #{$itemNo} - it has a SUCCESSFUL bidding result with post-procurement data. This requires 'Edit Mode of Procurement' permission."]);
            }
        }
    }

    /**
     * v1 validateBulkEditScheduleDeletion(): with the mode unchanged, saved
     * bidding (or SVP) data can't be blanked.
     *
     * @param  array<string, array<string, mixed>>  $current
     * @param  array<string, array<string, mixed>>  $items
     * @param  array<string, mixed>  $data
     */
    private function checkClearing(array $current, array $items, array $data, ?int $modeId): void
    {
        foreach ($current as $id => $row) {
            if (MopRules::modeId($row) !== $modeId) {
                continue;
            }
            $itemNo = $items[$id]['item_no'] ?? $id;

            if (MopRules::isBidding($modeId)
                && MopRules::hasAny($row, ['bidding_number', 'ib_number', 'sub_open_bids'])
                && ! MopRules::hasAny($data, ['bidding_number', 'ib_number', 'sub_open_bids', 'pre_proc_conference'])) {
                throw ValidationException::withMessages(['bulk_clear' => "Cannot clear existing bidding data for Item #{$itemNo} without providing replacement data or Pre-Proc Conference."]);
            }

            if (MopRules::isSvp($modeId)
                && MopRules::hasAny($row, ['rfq_no', 'canvass_date', 'abstract_of_canvass_date'])
                && ! MopRules::hasAny($data, ['rfq_no', 'canvass_date', 'abstract_of_canvass_date'])) {
                throw ValidationException::withMessages(['bulk_clear' => "Cannot clear existing SVP data for Item #{$itemNo} without providing replacement data."]);
            }
        }
    }

    /**
     * v1 clearFieldsForModeChange() and updateBiddingFields() / updateSvpFields().
     *
     * @param  array<string, mixed>  $row
     * @param  list<string>  $fields
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    private function apply(array $row, ?int $modeId, array $fields, array $data): array
    {
        $old = MopRules::modeId($row);
        if ($old !== $modeId) {
            $row['mode_of_procurement_id'] = $modeId;
            if (MopRules::isBidding($old) && MopRules::isSvp($modeId)) {
                foreach (self::BIDDING as $f) {
                    $row[$f] = '';
                }
            }
            if (MopRules::isSvp($old) && MopRules::isBidding($modeId)) {
                foreach ([...self::SVP, 'philgeps_posting_ref_no', 'ads_post_ib'] as $f) {
                    $row[$f] = '';
                }
            }
        }

        foreach ($fields as $f) {
            if (! empty($data[$f] ?? null)) {
                $row[$f] = $data[$f];
            }
        }

        return $row;
    }
}
