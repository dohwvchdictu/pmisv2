<?php

namespace App\Actions\ModeOfProcurement;

use App\Models\BidSchedule;
use App\Models\ModeOfProcurement;
use App\Models\MopLot;
use App\Models\PostProcurement;
use App\Models\PrSvp;
use App\Support\Mop\BulkLotData;
use App\Support\Mop\MopRules;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * v1 ModeOfProcurementBulkEditPerLotPage tab 1: the Edit (Bulk Edit) modal
 * for several Per Lot PRs at once.
 *
 *   check()   openBulkEditModal(): every selected PR has the same mode and
 *             identical schedule fields (and, for SVP, the same ABC side of
 *             ₱200,000)
 *   handle()  save(): the same mode and fields go to each PR's current mode
 *             (changed in place while it has no schedule, a new mode after a
 *             Pending one or a failed bidding), then each PR's stage
 *
 * @phpstan-import-type Group from BulkLotData
 *
 * Errors are thrown as ValidationException keyed by v1's toast:
 *   bulk_selection, bulk_abc_open, bulk_none, bulk_abc, permission,
 *   bulk_clear, bulk_add, bulk.
 */
final readonly class BulkEditLots
{
    public function __construct(private UpdateLotStage $stages) {}

    /**
     * @param  list<string>  $procIDs
     *
     * @throws ValidationException
     */
    public function check(array $procIDs): void
    {
        $groups = BulkLotData::groups($procIDs);
        if ($groups === []) {
            throw ValidationException::withMessages(['bulk_selection' => 'No valid items found in selection.']);
        }

        [$errors, $commonMode] = $this->selectionErrors($groups);
        if ($errors !== []) {
            throw ValidationException::withMessages(['bulk_selection' => implode(' ', $errors)]);
        }

        if ($commonMode !== null && MopRules::isSvp($commonMode) && ! MopRules::isDirectContracting($commonMode)) {
            [$below, $above] = $this->sides($groups);
            if ($below !== [] && $above !== []) {
                $list = fn (array $prs): string => implode(', ', array_slice($prs, 0, 5)).(count($prs) > 5 ? '...' : '');

                throw ValidationException::withMessages(['bulk_abc_open' => 'Cannot bulk edit SVP mode PRs with different ABC thresholds. Below ₱200,000: '.$list($below).'; ₱200,000 and above: '.$list($above).'. For SVP modes, bulk edit requires all PRs to have the same amount threshold.']);
            }
        }
    }

    /**
     * @param  list<string>  $procIDs
     * @param  array<string, mixed>  $data  mode_of_procurement_id and the schedule fields
     * @return array{title: string, text: string, icon: string}
     *
     * @throws ValidationException
     */
    public function handle(array $procIDs, array $data, bool $addForm, bool $canEditMop): array
    {
        $groups = BulkLotData::groups($procIDs);
        if ($groups === []) {
            throw ValidationException::withMessages(['bulk_none' => 'Please select at least one procurement to edit.']);
        }

        $modeId = MopRules::hasValue($data['mode_of_procurement_id'] ?? null) ? (int) $data['mode_of_procurement_id'] : null;

        if ($modeId !== null && MopRules::isSvp($modeId) && ! MopRules::isDirectContracting($modeId)) {
            [$below, $above] = $this->sides($groups);
            if ($below !== [] && $above !== []) {
                throw ValidationException::withMessages(['bulk_abc' => 'PRs have mixed ABC threshold categories. Below ₱200K: '.implode(', ', $below).'; ₱200K and above: '.implode(', ', $above).'. For SVP and Other modes, all PRs must be in the same threshold category.']);
            }
        }

        $this->guardSuccessfulBids($groups, $canEditMop);
        $this->guardClearing($groups, $modeId, $data);
        if ($addForm) {
            $this->guardRebid($groups);
        }

        $errors = $this->scheduleErrors($groups, $modeId, $data, $addForm);
        if ($errors !== []) {
            throw ValidationException::withMessages(['bulk' => implode(' ', $errors)]);
        }

        $flags = ['mopAdded' => false, 'mopUpdated' => false, 'scheduleAdded' => false, 'scheduleUpdated' => false];

        DB::transaction(function () use ($groups, $modeId, $data, $addForm, &$flags): void {
            foreach ($groups as $group) {
                $this->saveGroup($group, (int) $modeId, $data, $addForm, $flags);
            }
        });

        // v1 then runs the three stage updaters over the selected PRs, reading the saved data.
        $ids = array_column($groups, 'procID');
        $posts = PostProcurement::query()->whereIn('ref_id', $ids)->get()->keyBy('ref_id');
        foreach (BulkLotData::groups($ids) as $group) {
            $this->stages->afterModes($group['procID'], [BulkLotData::current($group)], $posts->get($group['procID'])?->getAttributes());
        }

        return match (true) {
            $flags['mopAdded'] => ['title' => 'Mode Added Successfully!', 'text' => 'The mode of procurement has been added.', 'icon' => 'success'],
            $flags['scheduleAdded'] => ['title' => 'Schedule Added!', 'text' => 'A new bidding schedule has been created.', 'icon' => 'success'],
            $flags['mopUpdated'] || $flags['scheduleUpdated'] => ['title' => 'Updates Saved!', 'text' => 'Changes have been saved successfully.', 'icon' => 'success'],
            default => ['title' => 'No Changes', 'text' => 'No changes were detected.', 'icon' => 'info'],
        };
    }

    /**
     * v1 validateBulkEditSelection().
     *
     * @param  list<Group>  $groups
     * @return array{0: list<string>, 1: int|null} the errors and the common mode
     */
    private function selectionErrors(array $groups): array
    {
        $errors = [];
        $modes = [];
        $schedules = [];
        $prNumbers = [];
        $numbers = [];

        foreach ($groups as $group) {
            $current = BulkLotData::current($group);
            $prNumber = (string) $group['pr_number'];
            $prNumbers[] = $prNumber;
            $numbers[$group['procID']] = $prNumber;
            $modeId = MopRules::modeId($current);
            if ($modeId !== null) {
                $modes[$modeId][] = $prNumber;
            }
            $schedules[$group['procID']] = ['mode_of_procurement_id' => $modeId, ...array_intersect_key($current, array_flip(MopRules::SCHEDULE_FIELDS))];
        }

        if (count($modes) > 1) {
            $names = ModeOfProcurement::query()->pluck('modeofprocurements', 'id');
            $details = [];
            foreach ($modes as $id => $prs) {
                $details[] = ($names->get($id) ?? 'Unknown').': '.implode(', ', $prs);
            }
            $errors[] = 'Items have different modes: '.implode('; ', $details).'. Bulk edit requires all selected PRs to have the same mode of procurement.';
        }
        if ($modes === []) {
            // v1's text, without a final full stop (user, 2026-12-10).
            $errors[] = 'No valid mode selected for PRs: '.implode(', ', $prNumbers);
        }

        $withData = [];
        $withoutData = [];
        foreach ($schedules as $procID => $schedule) {
            unset($schedule['mode_of_procurement_id']);
            MopRules::hasAny($schedule, array_keys($schedule)) ? $withData[] = $procID : $withoutData[] = $procID;
        }

        if (count($modes) === 1 && $withData !== [] && $withoutData !== []) {
            $errors[] = 'Data mismatch: Some items have schedule data while others do not. All selected items must either all have data or all be empty for bulk editing.';
        }

        if (count($modes) === 1 && $withData !== [] && $withoutData === []) {
            $hashes = array_map(fn (array $schedule): string => (string) json_encode($schedule), $schedules);
            if (count(array_unique($hashes)) > 1) {
                $counts = array_count_values($hashes);
                arsort($counts);
                $majority = array_key_first($counts);
                $different = [];
                foreach ($hashes as $procID => $hash) {
                    if ($hash !== $majority) {
                        $different[] = $numbers[$procID];
                    }
                }
                $many = count($different) > 1;
                $errors[] = 'Field mismatch: PR'.($many ? 's' : '').' '.implode(', ', $different).' '.($many ? 'have' : 'has').' different field values from the others. Bulk edit requires all selected PRs to have identical field values.';
            }
        }

        $common = count($modes) === 1 ? array_key_first($modes) : null;
        if ($common !== null && MopRules::isSvp($common) && ! MopRules::isDirectContracting($common)) {
            [$below, $above] = $this->sides($groups);
            if ($below !== [] && $above !== []) {
                $errors[] = 'Mixed amount thresholds: Below ₱200,000: '.implode(', ', $below).'; ₱200,000 and above: '.implode(', ', $above).'. Bulk edit requires all PRs to have the same amount threshold for SVP modes.';
            }
        }

        return [$errors, $common];
    }

    /**
     * The PR numbers below and at/above the ABC threshold.
     *
     * @param  list<Group>  $groups
     * @return array{0: list<string>, 1: list<string>}
     */
    private function sides(array $groups): array
    {
        $below = [];
        $above = [];
        foreach ($groups as $group) {
            ((float) ($group['abc'] ?? 0)) < MopRules::ABC_THRESHOLD ? $below[] = (string) $group['pr_number'] : $above[] = (string) $group['pr_number'];
        }

        return [$below, $above];
    }

    /**
     * v1 canModifySuccessfulBidsInBulk().
     *
     * @param  list<Group>  $groups
     */
    private function guardSuccessfulBids(array $groups, bool $canEditMop): void
    {
        if ($canEditMop) {
            return;
        }

        foreach ($groups as $group) {
            if ((BulkLotData::current($group)['bidding_result'] ?? null) === 'SUCCESSFUL'
                && PostProcurement::query()->where('ref_id', $group['procID'])->exists()) {
                throw ValidationException::withMessages(['permission' => "Cannot modify PR {$group['pr_number']} - it has a SUCCESSFUL bidding result with post-procurement data. This requires 'Edit Mode of Procurement' permission."]);
            }
        }
    }

    /**
     * v1 validateBulkEditScheduleDeletion(): a mode that stays the same may
     * not have its saved schedule emptied.
     *
     * @param  list<Group>  $groups
     * @param  array<string, mixed>  $data
     */
    private function guardClearing(array $groups, ?int $modeId, array $data): void
    {
        foreach ($groups as $group) {
            $current = BulkLotData::current($group);
            if (MopRules::modeId($current) !== $modeId) {
                continue;
            }

            if (MopRules::isBidding($modeId)
                && MopRules::hasAny($current, ['bidding_number', 'ib_number', 'sub_open_bids'])
                && ! MopRules::hasAny($data, ['bidding_number', 'ib_number', 'sub_open_bids', 'pre_proc_conference'])) {
                throw ValidationException::withMessages(['bulk_clear' => "Cannot clear existing bidding data for PR {$group['pr_number']} without providing replacement data or Pre-Proc Conference."]);
            }

            if (MopRules::isSvp($modeId)
                && MopRules::hasAny($current, ['rfq_no', 'canvass_date', 'abstract_of_canvass_date'])
                && ! MopRules::hasAny($data, ['rfq_no', 'canvass_date', 'abstract_of_canvass_date'])) {
                throw ValidationException::withMessages(['bulk_clear' => "Cannot clear existing SVP data for PR {$group['pr_number']} without providing replacement data."]);
            }
        }
    }

    /**
     * v1 addItem(): a new mode may follow a Pending one, or a scheduled
     * UNSUCCESSFUL bidding; never an SVP.
     *
     * @param  list<Group>  $groups
     */
    private function guardRebid(array $groups): void
    {
        foreach ($groups as $group) {
            $current = BulkLotData::current($group);
            if (MopRules::isSvp(MopRules::modeId($current))) {
                throw ValidationException::withMessages(['bulk_add' => "Cannot add rebid for SVP/Alternative modes. PR: {$group['pr_number']}"]);
            }

            $scheduled = MopRules::hasAny($current, ['ib_number']) && MopRules::hasAny($current, ['bidding_number']) && MopRules::hasAny($current, ['sub_open_bids'])
                || MopRules::hasAny($current, ['pre_proc_conference']);
            if (MopRules::modeId($current) !== MopRules::PENDING && (! $scheduled || ($current['bidding_result'] ?? '') !== 'UNSUCCESSFUL')) {
                throw ValidationException::withMessages(['bulk_add' => "PR {$group['pr_number']} does not meet requirements for adding a new mode."]);
            }
        }
    }

    /**
     * v1 validateBulkSchedules().
     *
     * @param  list<Group>  $groups
     * @param  array<string, mixed>  $data
     * @return list<string>
     */
    private function scheduleErrors(array $groups, ?int $modeId, array $data, bool $addForm): array
    {
        if ($modeId === null) {
            return ['Mode of Procurement is required.'];
        }

        $errors = [];

        if (MopRules::isBidding($modeId)) {
            if (MopRules::hasValue($data['bidding_number'] ?? null)) {
                $entered = (string) $data['bidding_number'];

                foreach ($groups as $group) {
                    $current = BulkLotData::current($group);
                    $mopUid = $current['uid'] ?? null;
                    if (! $mopUid) {
                        continue;
                    }

                    $procID = $group['procID'];
                    $existing = BidSchedule::query()->where('ref_id', $procID)->where('mop_uid', $mopUid)->first();

                    if (! $addForm && $existing instanceof BidSchedule && MopRules::hasValue($existing->uid)) {
                        $parts = explode('-', (string) $existing->uid);
                        $expected = end($parts);
                        if ($entered !== $expected) {
                            $errors[] = "PR {$group['pr_number']}: Bidding Number must be \"{$expected}\" (based on record uid: {$existing->uid}).";
                        }
                    } else {
                        $expected = (string) ($this->scheduleCount(BidSchedule::class, $procID, $modeId) + 1);
                        if ($entered !== $expected) {
                            $errors[] = "PR {$group['pr_number']}: Bidding Number must be \"{$expected}\" (next available sequence).";
                        }
                    }
                }

                if ($errors !== []) {
                    return $errors;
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
                        $errors[] = 'Cannot set Bidding Result without '.implode(', ', $missing).' or Pre-Proc Conference.';
                    }
                }

                if ($result === 'SUCCESSFUL') {
                    $missing = array_keys(array_filter([
                        'Bid Evaluation Date' => ! MopRules::hasValue($data['bid_evaluation_date'] ?? null),
                        'Post Qualification Date' => ! MopRules::hasValue($data['post_qualification_date'] ?? null),
                    ]));
                    if ($missing !== []) {
                        $errors[] = implode(', ', $missing).' required for SUCCESSFUL bidding result.';
                    }
                }

                if (! MopRules::hasValue($data['resolution_number_mop'] ?? null)) {
                    $errors[] = 'Resolution Number is required when Bidding Result is set.';
                }
            }
        }

        if (MopRules::isSvp($modeId) && ! MopRules::isDirectContracting($modeId) && array_any($groups, fn (array $group): bool => (float) ($group['abc'] ?? 0) >= MopRules::ABC_THRESHOLD)) {
            $hasPhilgeps = MopRules::hasValue($data['philgeps_posting_ref_no'] ?? null);
            $hasAds = MopRules::hasValue($data['ads_post_ib'] ?? null);

            if ($hasPhilgeps || $hasAds) {
                $missing = array_keys(array_filter([
                    'PhilGEPS Posting Ref No' => ! $hasPhilgeps,
                    'Advertisement/Posting of IB/REI' => ! $hasAds,
                ]));
                if ($missing !== []) {
                    $errors[] = implode(', ', $missing).' required (ABC ≥ ₱200,000).';
                }
            }
        }

        return $errors;
    }

    /**
     * v1 save(), one PR: the mode row and its schedule.
     *
     * @param  Group  $group
     * @param  array<string, mixed>  $data
     * @param  array<string, bool>  $flags
     */
    private function saveGroup(array $group, int $modeId, array $data, bool $addForm, array &$flags): void
    {
        $procID = (string) $group['procID'];
        $current = BulkLotData::current($group);
        $currentMode = MopRules::modeId($current);

        $changed = $currentMode !== $modeId && $modeId !== MopRules::PENDING;
        $adding = $addForm || ($currentMode === MopRules::PENDING && $modeId !== MopRules::PENDING);

        if ($changed && ! MopRules::hasSchedule($current)) {
            // No schedule yet: the mode is changed in place.
            // Through the model, so the change is audited.
            $mop = MopLot::query()->whereKey($current['id'])->first();
            $mop?->update(['mode_of_procurement_id' => $modeId]);
            $flags['mopUpdated'] = true;
        } elseif ($adding && $modeId !== MopRules::PENDING) {
            $order = (int) ($current['mode_order'] ?? 0) + 1;
            $mop = MopLot::query()->create([
                'procID' => $procID,
                'uid' => "MOP-{$modeId}-{$order}",
                'mode_of_procurement_id' => $modeId,
                'mode_order' => $order,
            ]);
            $flags['mopAdded'] = true;
        } else {
            $mop = MopLot::query()->find($current['id']);
            $flags['mopUpdated'] = true;
        }

        if ($mop instanceof MopLot) {
            $this->saveSchedule($procID, $mop, $modeId, $data, $flags);
        }
    }

    /**
     * v1 saveRelatedSchedules(): the bid_schedules or pr_svps row of the
     * mode, written even when every field is blank.
     *
     * @param  array<string, mixed>  $data
     * @param  array<string, bool>  $flags
     */
    private function saveSchedule(string $procID, MopLot $mop, int $modeId, array $data, array &$flags): void
    {
        $match = ['ref_id' => $procID, 'mop_uid' => (string) $mop->uid];
        $class = match (true) {
            MopRules::isBidding($modeId) => BidSchedule::class,
            MopRules::isSvp($modeId) => PrSvp::class,
            default => null,
        };
        if ($class === null) {
            return;
        }

        $existing = $class::query()->where($match)->first();
        $uid = $existing !== null
            ? $existing->getAttribute('uid')
            : $mop->uid.'-'.($this->scheduleCount($class, $procID, $modeId) + 1);

        $values = ['uid' => $uid, ...$match];
        foreach ($class === BidSchedule::class ? MopRules::BID_FIELDS : MopRules::SVP_FIELDS as $field) {
            $value = $data[$field] ?? null;
            $values[$field] = in_array($field, MopRules::DATE_FIELDS, true) && ! MopRules::hasValue($value) ? null : $value;
        }

        $model = $class::query()->updateOrCreate($match, $values);
        if ($model->wasRecentlyCreated) {
            $flags['scheduleAdded'] = true;
        } elseif ($model->wasChanged()) {
            $flags['scheduleUpdated'] = true;
        }
    }

    /**
     * The PR's schedules (of $class) under its modes of the same type.
     *
     * @param  class-string<BidSchedule|PrSvp>  $class
     */
    private function scheduleCount(string $class, string $procID, int $modeId): int
    {
        $uids = MopLot::query()->where('procID', $procID)->where('mode_of_procurement_id', $modeId)->pluck('uid');

        return $class::query()->where('ref_id', $procID)->whereIn('mop_uid', $uids)->count();
    }
}
