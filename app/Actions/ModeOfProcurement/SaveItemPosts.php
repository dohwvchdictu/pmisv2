<?php

namespace App\Actions\ModeOfProcurement;

use App\Actions\Pmu\CorrectNoaNumber;
use App\Models\ModeOfProcurement;
use App\Models\PostProcurement;
use App\Models\Procurement;
use App\Models\Supplier;
use App\Rules\ActiveOrSaved;
use App\Rules\ReasonableDate;
use App\Support\Mop\ItemData;
use App\Support\Mop\MopRules;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;

/**
 * Update per Item, tab 2: each item's award details (post_procurements,
 * ref_id = prItemID). Only items whose current mode opens the tab (a
 * SUCCESSFUL bidding or a complete SVP) are saved.
 *
 *   handle()  v1 savePost(): an item with any award field needs its award
 *             resolution number; then v1's ABC check (PhilGEPS and Ads/Post
 *             IB from ₱200,000: the item's amount for bidding, the PR's ABC
 *             for SVP); then each item's stage.
 *   bulk()    v1 applyPostBulkEdit(): the same nine values for every
 *             selected item, blanks included; no stage update.
 */
final readonly class SaveItemPosts
{
    /** The award fields, in v1's column order. */
    public const array FIELDS = [
        'resolution_award_number', 'resolution_award_date', 'notice_of_award_number', 'notice_of_award', 'awarded_amount',
        'philgeps_notice_of_award_no', 'philgeps_posting_of_award', 'supplier_id', 'date_receipt_of_supplier_noa',
    ];

    /** v1 savePost()'s "has data" check for validation (no supplier NOA receipt date). */
    private const array VALIDATED_WHEN = [
        'resolution_award_number', 'resolution_award_date', 'notice_of_award_number', 'notice_of_award', 'awarded_amount',
        'philgeps_notice_of_award_no', 'philgeps_posting_of_award', 'supplier_id',
    ];

    /** v1 savePost()'s "has data" check for saving (two of its keys never existed). */
    private const array SAVED_WHEN = [
        'resolution_award_number', 'resolution_award_date', 'notice_of_award_number', 'notice_of_award', 'awarded_amount',
        'supplier_id', 'date_receipt_of_supplier_noa',
    ];

    public function __construct(private UpdateItemStage $stages, private CorrectNoaNumber $correct) {}

    /**
     * @param  array<string, array<string, mixed>>  $posts  by prItemID
     * @return array{title: string, text: string, icon: string}
     *
     * @throws ValidationException
     */
    public function handle(Procurement $procurement, array $posts): array
    {
        $procID = (string) $procurement->procID;
        [$items, $current] = $this->eligible($procID);

        $rules = [];
        $messages = [];
        $attributes = [];
        foreach ($current as $id => $row) {
            $post = $posts[$id] ?? [];
            if (! MopRules::hasAny($post, self::VALIDATED_WHEN)) {
                continue;
            }
            $label = $this->label($items[$id]);
            $key = 'posts.'.$id;
            $attributes["{$key}.supplier_id"] = "{$label}: Supplier";
            $rules += [
                "{$key}.resolution_award_number" => ['required', 'string', 'max:255'],
                "{$key}.resolution_award_date" => ['nullable', 'date', new ReasonableDate],
                "{$key}.notice_of_award_number" => ['nullable', 'string', 'max:255'],
                "{$key}.notice_of_award" => ['nullable', 'date', new ReasonableDate],
                "{$key}.awarded_amount" => ['nullable', 'regex:/^[0-9,]+\.?[0-9]{0,2}$/'],
                "{$key}.philgeps_notice_of_award_no" => ['nullable', 'string', 'max:255'],
                "{$key}.philgeps_posting_of_award" => ['nullable', 'date', new ReasonableDate],
                "{$key}.supplier_id" => ['nullable', 'integer', new ActiveOrSaved(Supplier::class, [
                    PostProcurement::query()->where('ref_id', $id)->value('supplier_id'),
                ])],
                "{$key}.date_receipt_of_supplier_noa" => ['nullable', 'date', new ReasonableDate],
            ];
            foreach (['resolution_award_date' => 'Resolution Award Date', 'notice_of_award' => 'Notice of Award', 'philgeps_posting_of_award' => 'PhilGEPS Posting of Award', 'date_receipt_of_supplier_noa' => 'Date Receipt of Supplier (NOA)'] as $field => $name) {
                $attributes["{$key}.{$field}"] = "{$label}: {$name}";
            }
            $messages += [
                "{$key}.resolution_award_number.required" => "{$label}: Resolution Award Number is required.",
                "{$key}.awarded_amount.regex" => "{$label}: Awarded Amount must be a valid number with up to 2 decimal places.",
                "{$key}.resolution_award_date.date" => "{$label}: Resolution Award must be a valid date.",
                "{$key}.notice_of_award.date" => "{$label}: Notice of Award must be a valid date.",
            ];
        }

        if ($rules === []) {
            return ['title' => 'No Changes', 'text' => 'No post-procurement data to save.', 'icon' => 'info'];
        }

        Validator::make(['posts' => $posts], $rules, $messages, $attributes)->validate();
        $this->checkAbc($procurement, $items, $current);

        $flags = ['added' => false, 'updated' => false];
        DB::transaction(function () use ($current, $posts, &$flags): void {
            $numbers = [];
            foreach (array_keys($current) as $id) {
                if (MopRules::hasAny($posts[$id] ?? [], self::SAVED_WHEN)) {
                    $numbers[$id] = $this->values($id, $posts[$id])['notice_of_award_number'];
                }
            }
            $this->correct->handle($numbers);

            foreach (array_keys($current) as $id) {
                $post = $posts[$id] ?? [];
                if (! MopRules::hasAny($post, self::SAVED_WHEN)) {
                    continue;
                }
                $model = PostProcurement::query()->updateOrCreate(['ref_id' => $id], $this->values($id, $post));
                if ($model->wasRecentlyCreated) {
                    $flags['added'] = true;
                } elseif ($model->wasChanged()) {
                    $flags['updated'] = true;
                }
            }
        });

        $this->stages->afterPost($procID, $current);

        return match (true) {
            $flags['added'] => ['title' => 'Post-Procurement Added!', 'text' => 'The procurement award details have been saved.', 'icon' => 'success'],
            $flags['updated'] => ['title' => 'Post-Procurement Updated!', 'text' => 'The procurement award details have been updated.', 'icon' => 'success'],
            default => ['title' => 'No Changes', 'text' => 'Post-procurement details remain unchanged.', 'icon' => 'info'],
        };
    }

    /**
     * @param  list<string>  $prItemIDs
     * @param  array<string, mixed>  $data  validated award fields
     * @return array{title: string, text: string, icon: string}
     *
     * @throws ValidationException
     */
    public function bulk(Procurement $procurement, array $prItemIDs, array $data): array
    {
        [, $current] = $this->eligible((string) $procurement->procID);
        $selected = array_values(array_filter(array_unique($prItemIDs), fn (string $id): bool => isset($current[$id])));
        if ($selected === []) {
            throw ValidationException::withMessages(['post_bulk' => 'Please select at least one item to edit.']);
        }

        // v1 validatePostBulkEditSelection(): the items' award details are identical.
        $saved = ItemData::posts($selected);
        $signatures = array_unique(array_map(
            fn (string $id): string => json_encode(array_intersect_key($saved[$id], array_flip(self::VALIDATED_WHEN)), JSON_THROW_ON_ERROR),
            $selected,
        ));
        if (count($signatures) > 1) {
            throw ValidationException::withMessages(['post_bulk' => 'Selected items have different post procurement field values. Bulk edit requires all selected items to have identical field values.']);
        }

        if (! array_any(self::FIELDS, fn (string $f): bool => ! empty($data[$f] ?? null))) {
            throw ValidationException::withMessages(['post_bulk_none' => 'Please fill in at least one field to update.']);
        }

        DB::transaction(function () use ($selected, $data): void {
            $this->correct->handle(array_fill_keys($selected, $this->values('', $data)['notice_of_award_number']));

            foreach ($selected as $id) {
                PostProcurement::query()->updateOrCreate(['ref_id' => $id], $this->values($id, $data));
            }
        });

        return ['title' => 'Post Procurement Bulk Edit Saved', 'text' => count($selected).' items updated successfully.', 'icon' => 'success'];
    }

    /**
     * The items whose current row opens the Post tab.
     *
     * @return array{0: array<string, array<string, mixed>>, 1: array<string, array<string, mixed>>}
     */
    public function eligible(string $procID): array
    {
        $items = [];
        $current = [];
        foreach (ItemData::items($procID) as $item) {
            $last = $item['modes'][count($item['modes']) - 1];
            if (MopRules::itemPostEligible($last)) {
                $items[$item['prItemID']] = $item;
                $current[$item['prItemID']] = $last;
            }
        }

        return [$items, $current];
    }

    /**
     * v1 validateAbcThresholdForPostItems().
     *
     * @param  array<string, array<string, mixed>>  $items
     * @param  array<string, array<string, mixed>>  $current
     */
    private function checkAbc(Procurement $procurement, array $items, array $current): void
    {
        $abc = (float) ($procurement->abc ?? 0);
        $names = ModeOfProcurement::query()->pluck('modeofprocurements', 'id');
        $errors = [];

        foreach ($current as $id => $row) {
            $modeId = (int) MopRules::modeId($row);
            $amount = MopRules::isBidding($modeId) ? (float) $items[$id]['amount'] : $abc;
            if (MopRules::isDirectContracting($modeId) || $amount < MopRules::ABC_THRESHOLD || (! empty($row['philgeps_posting_ref_no']) && ! empty($row['ads_post_ib']))) {
                continue;
            }
            $errors[] = sprintf(
                'Item #%s: PhilGEPS Posting Ref # and Ads/Post IB are required for %s when %s is ₱%s (>= ₱200,000.00).',
                $items[$id]['item_no'] ?? '',
                $names[$modeId] ?? 'Mode '.$modeId,
                MopRules::isBidding($modeId) ? 'item amount' : 'procurement ABC',
                number_format($amount, 2),
            );
        }

        if ($errors !== []) {
            throw ValidationException::withMessages(['post_abc' => implode(' ', $errors)]);
        }
    }

    /**
     * @param  array<string, mixed>  $post
     * @return array<string, mixed>
     */
    private function values(string $id, array $post): array
    {
        $text = fn (string $f): mixed => empty($post[$f] ?? null) ? null : $post[$f];
        $amount = $post['awarded_amount'] ?? null;

        return [
            'ref_id' => $id,
            'resolution_award_number' => $text('resolution_award_number'),
            'resolution_award_date' => $text('resolution_award_date'),
            'notice_of_award_number' => $text('notice_of_award_number'),
            'notice_of_award' => $text('notice_of_award'),
            // v1 cleanAmount(): the money mask's commas removed.
            'awarded_amount' => MopRules::hasValue($amount) ? (float) str_replace(',', '', (string) $amount) : null,
            'philgeps_notice_of_award_no' => $text('philgeps_notice_of_award_no'),
            'philgeps_posting_of_award' => $text('philgeps_posting_of_award'),
            'supplier_id' => $text('supplier_id'),
            'date_receipt_of_supplier_noa' => $text('date_receipt_of_supplier_noa'),
        ];
    }

    /**
     * @param  array<string, mixed>  $item
     */
    private function label(array $item): string
    {
        $description = (string) ($item['description'] ?? '');

        return sprintf('Item %s (%s)', $item['item_no'] ?? 'Unknown', mb_strlen($description) > 40 ? mb_substr($description, 0, 40).'...' : $description);
    }
}
