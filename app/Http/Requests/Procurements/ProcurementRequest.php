<?php

namespace App\Http\Requests\Procurements;

use App\Actions\Auth\ConfirmPassword;
use App\Models\Category;
use App\Models\ClusterCommittee;
use App\Models\Division;
use App\Models\EndUser;
use App\Models\FundSource;
use App\Models\Procurement;
use App\Models\ProvinceHuc;
use App\Models\User;
use App\Models\VenueSpecific;
use App\Rules\ActiveOrSaved;
use App\Rules\ReasonableDate;
use Illuminate\Contracts\Validation\Validator;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * v1 ProcurementCreatePage / ProcurementEditPage validateForm(): the same
 * normalisation, rules, field names and item messages. On edit the PR number
 * is optional (a blank one is generated on save) and the type may only go from
 * Per Lot to Per Item, confirmed with the user's password, before the lot is
 * forwarded or has a purchase order.
 *
 * `review: true` validates only (v1's "Save" before "Confirm & Save").
 */
class ProcurementRequest extends FormRequest
{
    public const string TYPE_LOCKED = Procurement::TYPE_LOCKED;

    public function authorize(): bool
    {
        return true; // Route middleware checks create_procurement / update_procurement.
    }

    public function procurement(): ?Procurement
    {
        $procurement = $this->route('procurement');

        return $procurement instanceof Procurement ? $procurement : null;
    }

    /** v1: strip everything but digits and the dot, then floatval(). */
    public static function amount(mixed $value): float
    {
        return (float) preg_replace('/[^0-9.]/', '', is_scalar($value) ? (string) $value : '');
    }

    #[\Override]
    protected function prepareForValidation(): void
    {
        $stored = $this->procurement()?->procurement_type;
        $type = $this->input('procurement_type');
        if (! in_array($type, ['perItem', 'perLot'], true)) {
            $type = $stored ?? 'perLot';
        }

        $items = [];
        if ($type === 'perItem') {
            foreach ((array) $this->input('items', []) as $item) {
                if (! is_array($item)) {
                    continue;
                }
                // An empty amount stays null so "required" rejects it.
                $raw = $item['amount'] ?? null;
                $item['amount'] = is_scalar($raw) && preg_replace('/[^0-9.]/', '', (string) $raw) !== ''
                    ? self::amount($raw)
                    : null;
                $items[] = $item;
            }
        }

        $this->merge([
            'procurement_type' => $type,
            'approved_ppmp' => $this->boolean('approved_ppmp'),
            'app_updated' => $this->boolean('app_updated'),
            'early_procurement' => $this->boolean('early_procurement'),
            // Per Item: the ABC is the sum of the items (v1's abc-item field).
            'abc' => $type === 'perItem'
                ? array_sum(array_column($items, 'amount'))
                : self::amount($this->input('abc', 0)),
            'items' => $items,
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $procurement = $this->procurement();

        return [
            'pr_number' => $procurement instanceof Procurement
                ? ['nullable', 'regex:/^\d{4}-\d{4}$/', Rule::unique('procurements', 'pr_number')->ignore($procurement->getAttribute('id'))]
                : ['required', 'regex:/^\d{4}-\d{4}$/', 'unique:procurements,pr_number'],
            'procurement_program_project' => ['required', 'string', 'max:1000'],
            'divisions_id' => ['required', 'integer', $this->lookup(Division::class, 'divisions_id')],
            'cluster_committees_id' => ['required', 'integer', $this->lookup(ClusterCommittee::class, 'cluster_committees_id')],
            'category_id' => ['required', 'integer', $this->lookup(Category::class, 'category_id')],
            'fund_source_id' => ['required', 'integer', $this->lookup(FundSource::class, 'fund_source_id')],
            'abc' => ['required', 'numeric', 'min:1'],
            'procurement_type' => ['required', 'in:perItem,perLot'],
            'date_receipt' => ['required', 'date', new ReasonableDate],
            'unicode' => ['required', 'string', 'max:255'],
            'immediate_date_needed' => ['required', 'string', 'max:255'],
            'date_needed' => ['required', 'string', 'max:255'],
            'end_users_id' => ['required', 'integer', $this->lookup(EndUser::class, 'end_users_id')],
            'items.*.item_no' => ['required'],
            'items.*.description' => ['required'],
            'items.*.amount' => ['required', 'numeric', 'min:0'],
            // Fields v1 saved without rules (typed here so validated() carries them).
            'items' => ['array'],
            'items.*.prItemID' => ['nullable', 'string'],
            // The edit form's snapshot marker (UpdateProcurement::version()).
            'version' => ['nullable', 'string'],
            // Per Lot -> Per Item: checked in after(), never saved.
            'conversion_version' => ['nullable', 'string'],
            'confirm_conversion' => ['nullable', 'boolean'],
            'current_password' => ['nullable', 'string'],
            'approved_ppmp' => ['boolean'],
            'app_updated' => ['boolean'],
            'early_procurement' => ['boolean'],
            'dtrack_no' => ['nullable', 'string', 'max:255'],
            'venue_specific_id' => ['nullable', 'integer', $this->lookup(VenueSpecific::class, 'venue_specific_id')],
            'venue_province_huc_id' => ['nullable', 'integer', $this->lookup(ProvinceHuc::class, 'venue_province_huc_id')],
            'expense_class' => ['nullable', 'string', 'max:255'],
            // The approved PR's PDF: uploaded to DMAS and saved as the PR's BAC Approved PR link.
            'document' => ['nullable', 'file', 'mimes:pdf', 'max:'.config('dmas.max_upload_kb')],
        ];
    }

    /**
     * @param  class-string<Model>  $model
     */
    private function lookup(string $model, string $column): ActiveOrSaved
    {
        return new ActiveOrSaved($model, [$this->procurement()?->getAttribute($column)]);
    }

    /**
     * @return array<string, string>
     */
    #[\Override]
    public function messages(): array
    {
        return [
            'items.*.item_no.required' => 'Item No. is Empty',
            'items.*.description.required' => 'Item Description is Empty',
            'items.*.amount.required' => 'Item Amount is required',
            'document.mimes' => 'The Approved PR Document must be a PDF.',
            'document.max' => 'The Approved PR Document may not be greater than :max kilobytes.',
        ];
    }

    /**
     * @return array<string, string>
     */
    #[\Override]
    public function attributes(): array
    {
        return [
            'pr_number' => 'PR Number',
            'document' => 'Approved PR Document',
            'procurement_type' => 'Procurement Type',
            'procurement_program_project' => 'Procurement Project',
            'divisions_id' => 'Division',
            'cluster_committees_id' => 'Cluster Committee',
            'category_id' => 'Category',
            'fund_source_id' => 'Fund Source',
            'abc' => 'ABC',
            'date_receipt' => 'Date Receipt',
            'unicode' => 'UniCode',
            'immediate_date_needed' => 'Immediate Date Needed',
            'date_needed' => 'Date Needed',
            'end_users_id' => 'PMO/End-User',
        ];
    }

    /**
     * v1 edit guard: Per Item -> Per Lot is never allowed; Per Lot -> Per
     * Item only while canConvertWithReset().
     *
     * @return list<callable(Validator): void>
     */
    public function after(): array
    {
        return [function (Validator $validator): void {
            $procurement = $this->procurement();
            if (! $procurement instanceof Procurement) {
                return;
            }

            $requested = $this->input('procurement_type');
            $original = $procurement->procurement_type;

            if ($requested === $original) {
                return;
            }

            $perLotToItem = $original === 'perLot' && $requested === 'perItem';
            if (! $perLotToItem || ! $procurement->canConvertWithReset()) {
                $validator->errors()->add('procurement_type', self::TYPE_LOCKED);

                return;
            }

            // Every conversion needs the user's confirmation and password on the final
            // save (the "Save" review step only validates). The password goes last, so
            // the HRIS call is made only once everything else is valid.
            if (! $this->boolean('review') && $validator->errors()->isEmpty()) {
                if ($this->input('conversion_version') !== $procurement->conversionVersion()) {
                    $validator->errors()->add('conversion_version', Procurement::CONVERSION_STALE);

                    return;
                }

                if (! $this->boolean('confirm_conversion')) {
                    $validator->errors()->add('confirm_conversion', 'Please confirm the change to Per Item.');

                    return;
                }

                $user = $this->user();
                $error = $user instanceof User
                    ? resolve(ConfirmPassword::class)->handle($user, $this->string('current_password')->toString())
                    : 'You must be signed in.';

                if ($error !== null) {
                    $validator->errors()->add('current_password', $error);
                }
            }
        }];
    }
}
