<?php

namespace App\Actions\ModeOfProcurement;

use App\Actions\Pmu\CorrectNoaNumber;
use App\Models\PostProcurement;
use App\Models\Procurement;
use App\Models\Supplier;
use App\Support\Mop\BulkLotData;
use App\Support\Mop\LotData;
use App\Support\Mop\MopRules;
use App\Support\Mop\SaveFailure;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * v1 ModeOfProcurementBulkEditPerLotPage tab 2: the Edit modal for the award
 * details of several Per Lot PRs.
 *
 *   check()   openPostBulkEditModal(): PRs that have award details must all
 *             have identical ones (PRs without any are filled in)
 *   handle()  savePostBulkEdit(): each filled field goes to every selected PR;
 *             blank fields leave the PR's value as it is
 */
final readonly class BulkEditLotPosts
{
    public function __construct(private CorrectNoaNumber $correct) {}

    /** The award columns, with the label v1 names them by. */
    public const array FIELDS = [
        'resolution_award_number' => 'Resolution Award Number',
        'resolution_award_date' => 'Resolution Award Date',
        'notice_of_award_number' => 'Notice of Award Number',
        'notice_of_award' => 'Notice of Award',
        'awarded_amount' => 'Awarded Amount',
        'philgeps_notice_of_award_no' => 'PhilGEPS Notice of Award No',
        'philgeps_posting_of_award' => 'PhilGEPS Posting of Award',
        'supplier_id' => 'Supplier',
        'date_receipt_of_supplier_noa' => 'Date Receipt of Supplier (NOA)',
    ];

    /**
     * @param  list<string>  $procIDs
     *
     * @throws ValidationException
     */
    public function check(array $procIDs): void
    {
        $groups = collect(BulkLotData::groups($procIDs))->keyBy('procID');
        $ids = array_values(array_unique($procIDs));
        $posts = PostProcurement::query()->whereIn('ref_id', $ids)->get();

        if ($posts->isEmpty()) {
            return;
        }

        if ($posts->count() < count($ids)) {
            throw ValidationException::withMessages(['post_bulk' => 'Some items do not have post-procurement data yet. All selected items must have post-procurement data for bulk editing. Please add data to these items first or deselect them.']);
        }

        $first = $posts->first();
        $different = [];
        foreach ($posts as $post) {
            $prNumber = $groups->get((string) $post->ref_id)['pr_number'] ?? $post->ref_id;

            foreach (self::FIELDS as $field => $label) {
                if ($this->comparable($post->getAttribute($field)) !== $this->comparable($first->getAttribute($field))) {
                    $shown = match ($field) {
                        'awarded_amount' => '₱'.number_format((float) $post->awarded_amount, 2),
                        'supplier_id' => Supplier::query()->find($post->supplier_id)?->getAttribute('business_name') ?? 'Unknown',
                        default => $post->getAttribute($field),
                    };
                    $different[$label][] = "{$prNumber} ({$shown})";
                }
            }
        }

        if ($different !== []) {
            $details = [];
            foreach ($different as $label => $prs) {
                $details[] = "{$label}: ".implode('; ', array_slice($prs, 0, 3)).(count($prs) > 3 ? '...' : '');
            }

            throw ValidationException::withMessages(['post_bulk' => 'Selected items have different values for: '.implode(', ', array_keys($different)).'. Bulk edit requires all selected PRs to have identical post-procurement data. Details: '.implode(' | ', array_slice($details, 0, 2))]);
        }
    }

    /**
     * @param  list<string>  $procIDs
     * @param  array<string, mixed>  $data
     * @return array{title: string, text: string, icon: string}
     *
     * @throws ValidationException
     */
    public function handle(array $procIDs, array $data): array
    {
        if (! array_any(array_keys(self::FIELDS), fn (string $field): bool => MopRules::hasValue($data[$field] ?? null))) {
            throw ValidationException::withMessages(['post_bulk_none' => 'Please enter at least one field to update.']);
        }

        $updated = 0;
        $ids = array_column(BulkLotData::groups($procIDs), 'procID');

        // v2: the single save's prerequisite, per PR (v1 did not check it here).
        $rows = LotData::rowsFor($ids);
        $blocked = Procurement::query()->whereIn('procID', $ids)->orderBy('pr_number')->get()
            ->reject(fn (Procurement $p): bool => MopRules::postAvailable($rows[(string) $p->procID] ?? [], $p->abc === null ? null : (float) $p->abc))
            ->pluck('pr_number');
        if ($blocked->isNotEmpty()) {
            throw ValidationException::withMessages(['post_bulk' => 'Cannot save post-procurement data. Prerequisites not met for PR: '.$blocked->implode(', ').'.']);
        }

        // v1's try/catch: "Error!" with the error's own text, not logged
        // (user, 2026-12-10: follow v1, module-wide).
        SaveFailure::guard(
            function () use ($ids, $data, &$updated): void {
                DB::transaction(function () use ($ids, $data, &$updated): void {
                    if (MopRules::hasValue($data['notice_of_award_number'] ?? null)) {
                        $this->correct->handle(array_fill_keys($ids, (string) $data['notice_of_award_number']));
                    }

                    foreach ($ids as $procID) {
                        $post = PostProcurement::query()->firstOrNew(['ref_id' => $procID]);
                        $changed = false;

                        foreach (array_keys(self::FIELDS) as $field) {
                            if (! MopRules::hasValue($data[$field] ?? null)) {
                                continue;
                            }
                            // v1 cleanAmount(): the money mask's commas removed.
                            $post->setAttribute($field, $field === 'awarded_amount' ? (float) str_replace(',', '', (string) $data[$field]) : $data[$field]);
                            $changed = true;
                        }

                        if ($changed) {
                            $post->save();
                            $updated++;
                        }
                    }
                });
            },
            SaveFailure::POST_BULK,
            'Failed to update post-procurement data: ',
            null,
            withError: true,
        );

        return ['title' => 'Success!', 'text' => "{$updated} post-procurement record(s) updated successfully.", 'icon' => 'success'];
    }

    private function comparable(mixed $value): string
    {
        return is_scalar($value) ? (string) $value : '';
    }
}
