<?php

namespace App\Actions\ModeOfProcurement;

use App\Models\BidSchedule;
use App\Models\ModeOfProcurement;
use App\Models\MopLot;
use App\Models\PostProcurement;
use App\Models\Procurement;
use App\Models\PrSvp;
use App\Rules\ActiveOrSaved;
use App\Rules\ReasonableDate;
use App\Support\Mop\MopRules;
use App\Support\Mop\SaveFailure;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * v1 ModeOfProcurementPerLotPage::saveTab1(): saves a Per Lot PR's modes
 * (mop_lot) and each mode's schedule (bid_schedules or pr_svps), then
 * updates the PR's stage.
 *
 * Checks, in v1's order, before anything is written:
 *   1. every row has a mode;
 *   2. the current row (and a history row being edited) passes v1's
 *      schedule rules (bidding number sequence, bidding result needs its
 *      dates, a saved schedule may not be emptied);
 *   3. without edit_mode::of::procurement, a SUCCESSFUL bidding can't be
 *      re-saved once post-procurement data exists.
 */
final readonly class SaveLotModes
{
    public function __construct(private UpdateLotStage $stages) {}

    /**
     * @param  list<array<string, mixed>>  $rows  oldest first, as on the page
     * @return array{title: string, text: string, icon: string}
     *
     * @throws ValidationException
     */
    public function handle(Procurement $procurement, array $rows, ?int $editingIndex, bool $canEditMop): array
    {
        $procID = (string) $procurement->procID;
        $abc = $procurement->abc === null ? null : (float) $procurement->abc;

        // v1's rule form.items.*.mode_of_procurement_id => required|integer,
        // with Laravel's own message for each empty row (oldest first, from 0).
        $missing = [];
        foreach ($rows as $index => $row) {
            if (MopRules::modeId($row) === null) {
                $missing[] = "The form.items.{$index}.mode_of_procurement_id field is required.";
            }
        }
        if ($missing !== []) {
            throw ValidationException::withMessages(['modes' => 'Please check the following errors: '.implode(' ', $missing)]);
        }

        // A newly picked mode must be Active; the PR's saved modes may stay.
        $saved = MopLot::query()->where('procID', $procID)->pluck('mode_of_procurement_id')->all();
        foreach ($rows as $row) {
            if (! ActiveOrSaved::allows(ModeOfProcurement::class, MopRules::modeId($row), $saved)) {
                throw ValidationException::withMessages(['modes' => 'The selected Mode of Procurement is inactive or does not exist.']);
            }
        }

        $errors = $this->scheduleErrors($procID, $rows, $editingIndex, $abc);
        if ($errors !== []) {
            throw ValidationException::withMessages(['modes' => implode(' ', $errors)]);
        }

        $hasPost = PostProcurement::query()->where('ref_id', $procID)->exists();
        if (! $canEditMop && $hasPost && collect($rows)->contains(fn (array $r): bool => ($r['bidding_result'] ?? null) === 'SUCCESSFUL')) {
            throw ValidationException::withMessages(['permission' => 'You do not have permission to edit procurement with post-procurement data.']);
        }

        $flags = ['mopAdded' => false, 'mopUpdated' => false, 'scheduleAdded' => false, 'scheduleUpdated' => false];

        // A plain closure, not fn (): an arrow function would copy $flags.
        SaveFailure::guard(
            function () use ($rows, $procID, &$flags): void {
                DB::transaction(function () use ($rows, $procID, &$flags): void {
                    foreach ($rows as $index => $row) {
                        $modeId = (int) MopRules::modeId($row);
                        $order = $index + 1;
                        $uid = (string) ($row['uid'] ?? '');

                        if (str_starts_with($uid, 'temp_') || str_starts_with($uid, 'new_')) {
                            $mop = MopLot::query()->create([
                                'procID' => $procID,
                                'uid' => "MOP-{$modeId}-{$order}",
                                'mode_of_procurement_id' => $modeId,
                                'mode_order' => $order,
                            ]);
                            $flags['mopAdded'] = true;
                        } else {
                            $mop = MopLot::query()->updateOrCreate(
                                ['procID' => $procID, 'uid' => $uid],
                                ['mode_of_procurement_id' => $modeId, 'mode_order' => $order],
                            );
                            $flags['mopUpdated'] = $flags['mopUpdated'] || $mop->wasChanged();
                        }

                        $this->saveSchedule($procID, (string) $mop->uid, $modeId, $row, $flags);
                    }
                });
            },
            SaveFailure::SAVE,
            'An error occurred while saving. Please try again or contact support.',
            'ModeOfProcurement save failed',
            ['procID' => $procID],
        );

        $post = PostProcurement::query()->where('ref_id', $procID)->first();
        $this->stages->afterModes($procID, $rows, $post?->getAttributes());

        return match (true) {
            $flags['mopAdded'] => ['title' => 'Mode Added Successfully!', 'text' => 'The mode of procurement has been added.', 'icon' => 'success'],
            // v1 said "Schedule Added! A new bidding schedule has been created." (also for SVP modes,
            // and on a first save of any field); user asked for an accurate message, 2026-12-10.
            $flags['scheduleAdded'] => ['title' => 'Saved!', 'text' => 'The mode of procurement details have been saved.', 'icon' => 'success'],
            $flags['mopUpdated'] || $flags['scheduleUpdated'] => ['title' => 'Updates Saved!', 'text' => 'Changes have been saved successfully.', 'icon' => 'success'],
            default => ['title' => 'No Changes', 'text' => 'No changes were detected.', 'icon' => 'info'],
        };
    }

    /**
     * v1 validateSchedules(): only the current (last) row and a history row
     * being edited are checked; saved history is left as it is.
     *
     * @param  list<array<string, mixed>>  $rows
     * @return list<string>
     */
    private function scheduleErrors(string $procID, array $rows, ?int $editingIndex, ?float $abc): array
    {
        $errors = [];
        $last = count($rows) - 1;
        $modeNames = ModeOfProcurement::query()->pluck('modeofprocurements', 'id');

        foreach ($rows as $index => $row) {
            if ($index !== $last && $index !== $editingIndex) {
                continue;
            }

            $modeId = MopRules::modeId($row);
            $uid = (string) ($row['uid'] ?? '');
            $name = (string) ($modeNames->get((int) $modeId) ?? 'Item '.($index + 1));
            $hasBidding = MopRules::hasAny($row, MopRules::BIDDING_DATA_FIELDS);

            // An empty new row has nothing to check.
            if (! $hasBidding && str_starts_with($uid, 'temp_')) {
                continue;
            }

            $errors = [...$errors, ...ReasonableDate::rowErrors($name, $row, MopRules::DATE_FIELDS)];

            if (MopRules::isBidding($modeId)) {
                $existing = BidSchedule::query()->where('ref_id', $procID)->where('mop_uid', $uid)->first();

                if (MopRules::hasValue($row['bidding_number'] ?? null)) {
                    $entered = (string) $row['bidding_number'];
                    if ($existing instanceof BidSchedule && MopRules::hasValue($existing->uid)) {
                        // The saved schedule's uid ends with its bidding number (MOP-2-2-1 → 1).
                        $parts = explode('-', (string) $existing->uid);
                        $expected = end($parts);
                        if ($entered !== $expected) {
                            $errors[] = "{$name}: Bidding Number must be \"{$expected}\" (based on record uid: {$existing->uid}).";
                        }
                    } elseif (! $existing instanceof BidSchedule) {
                        $expected = (string) ($this->scheduleCount(BidSchedule::class, $procID, (int) $modeId) + 1);
                        if ($entered !== $expected) {
                            $errors[] = "{$name}: Bidding Number must be \"{$expected}\" (next available sequence).";
                        }
                    }
                }

                if ($existing instanceof BidSchedule && ! $hasBidding) {
                    $errors[] = "{$name}: At least one bidding schedule field must be filled.";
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
                            $errors[] = "{$name}: Cannot set Bidding Result without ".implode(', ', $missing).' or Pre-Proc Conference.';
                        }
                    }

                    if ($result === 'SUCCESSFUL') {
                        $missing = array_keys(array_filter([
                            'Bid Evaluation Date' => ! MopRules::hasValue($row['bid_evaluation_date'] ?? null),
                            'Post Qualification Date' => ! MopRules::hasValue($row['post_qualification_date'] ?? null),
                        ]));
                        if ($missing !== []) {
                            $errors[] = "{$name}: ".implode(', ', $missing).' required for SUCCESSFUL bidding result.';
                        }
                    }
                }
            }

            if (MopRules::isSvp($modeId)) {
                $existing = PrSvp::query()->where('ref_id', $procID)->where('mop_uid', $uid)->exists();
                $fields = ['rfq_no', 'canvass_date', 'date_returned_of_canvass', 'abstract_of_canvass_date'];
                if ((float) ($abc ?? 0) >= MopRules::ABC_THRESHOLD && ! MopRules::isDirectContracting($modeId)) {
                    $fields = [...$fields, 'philgeps_posting_ref_no', 'ads_post_ib'];
                }
                if ($existing && ! MopRules::hasAny($row, $fields)) {
                    $errors[] = "{$name}: At least one SVP field must be filled.";
                }
            }
        }

        return $errors;
    }

    /**
     * v1 saveRelatedSchedules(): a bidding mode's bid_schedules row or an
     * SVP mode's pr_svps row. A new one is numbered after the PR's earlier
     * schedules of the same mode (uid "MOP-2-2-1").
     *
     * @param  array<string, mixed>  $row
     * @param  array<string, bool>  $flags
     */
    private function saveSchedule(string $procID, string $mopUid, int $modeId, array $row, array &$flags): void
    {
        $match = ['ref_id' => $procID, 'mop_uid' => $mopUid];
        [$class, $fields, $hasData] = match (true) {
            MopRules::isBidding($modeId) => [BidSchedule::class, MopRules::BID_FIELDS, MopRules::hasAny($row, MopRules::BIDDING_DATA_FIELDS)],
            MopRules::isSvp($modeId) => [PrSvp::class, MopRules::SVP_FIELDS, MopRules::hasAny($row, MopRules::SVP_FIELDS)],
            default => [null, [], false],
        };

        if ($class === null || ! $hasData) {
            // Nothing entered: an existing schedule is left untouched (v1).
            return;
        }

        $existing = $class::query()->where($match)->first();
        $uid = $existing instanceof Model && MopRules::hasValue($existing->getAttribute('uid'))
            ? (string) $existing->getAttribute('uid')
            : $mopUid.'-'.($this->scheduleCount($class, $procID, $modeId) + 1);

        $values = ['uid' => $uid, ...$match];
        foreach ($fields as $field) {
            $value = $row[$field] ?? null;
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
