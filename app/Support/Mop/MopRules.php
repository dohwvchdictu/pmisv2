<?php

namespace App\Support\Mop;

use Illuminate\Support\Facades\Date;

/**
 * v1's Mode of Procurement rules (ModeOfProcurementPerLotPage and its per
 * item / bulk siblings), on plain row arrays: which modes are bidding or
 * SVP, when the Post tab opens, when a re-bid row may be added, the PO
 * date deadline.
 *
 * A row holds the mode (id, uid, mode_of_procurement_id, mode_order) and its
 * schedule fields (SCHEDULE_FIELDS).
 */
final class MopRules
{
    /** Competitive bidding modes. */
    public const array BIDDING = [2, 3, 4, 5, 6];

    /** SVP / alternative modes: 7–24. */
    public const int SVP_FROM = 7;

    public const int SVP_TO = 24;

    /** "Pending" mode (v1 MODE_PENDING). */
    public const int PENDING = 1;

    /** SVP needs PhilGEPS posting and Ads/Post IB from this ABC up. */
    public const float ABC_THRESHOLD = 200000;

    /** Every schedule field a mode row carries (bid_schedules + pr_svps). */
    public const array SCHEDULE_FIELDS = [
        'bidding_number', 'ib_number', 'philgeps_posting_ref_no', 'ads_post_ib', 'pre_proc_conference',
        'list_invited_observers', 'obsrvr_prebid_conf', 'obsrvr_eligibility', 'obsrvr_sub_open_of_bid',
        'obsrvr_bid', 'obsrvr_post_qual', 'pre_bid_conf', 'eligibility_check', 'sub_open_bids',
        'bid_evaluation_date', 'post_qualification_date', 'bidding_result', 'resolution_number_mop',
        'rfq_no', 'canvass_date', 'date_returned_of_canvass', 'abstract_of_canvass_date',
    ];

    /** Fields saved to bid_schedules (bidding modes). */
    public const array BID_FIELDS = [
        'bidding_number', 'ib_number', 'philgeps_posting_ref_no', 'ads_post_ib', 'pre_proc_conference',
        'list_invited_observers', 'obsrvr_prebid_conf', 'obsrvr_eligibility', 'obsrvr_sub_open_of_bid',
        'obsrvr_bid', 'obsrvr_post_qual', 'pre_bid_conf', 'eligibility_check', 'sub_open_bids',
        'bid_evaluation_date', 'post_qualification_date', 'bidding_result', 'resolution_number_mop',
    ];

    /** Fields saved to pr_svps (SVP modes). */
    public const array SVP_FIELDS = [
        'philgeps_posting_ref_no', 'ads_post_ib', 'resolution_number_mop', 'rfq_no', 'canvass_date',
        'date_returned_of_canvass', 'abstract_of_canvass_date',
    ];

    /** Date columns: an empty value is saved as NULL (v1 nullableDate()). */
    public const array DATE_FIELDS = [
        'ads_post_ib', 'pre_proc_conference', 'obsrvr_prebid_conf', 'obsrvr_eligibility', 'obsrvr_sub_open_of_bid',
        'obsrvr_bid', 'obsrvr_post_qual', 'pre_bid_conf', 'eligibility_check', 'sub_open_bids',
        'bid_evaluation_date', 'post_qualification_date', 'canvass_date', 'date_returned_of_canvass',
        'abstract_of_canvass_date',
    ];

    /** The bidding fields v1 checks for "has bidding data" (bidding_date is never on the form). */
    public const array BIDDING_DATA_FIELDS = [
        'bidding_number', 'ib_number', 'philgeps_posting_ref_no', 'ads_post_ib', 'pre_proc_conference',
        'pre_bid_conf', 'eligibility_check', 'sub_open_bids', 'bid_evaluation_date', 'post_qualification_date',
        'bidding_date', 'bidding_result',
    ];

    /**
     * Update per Item's "has bidding data" (v1 ModeOfProcurementPerItemPage
     * validateSchedules() / saveRelatedSchedules()): every bidding column,
     * observers included; resolution_number_mop is checked beside it.
     */
    public const array ITEM_BIDDING_FIELDS = [
        'ib_number', 'philgeps_posting_ref_no', 'ads_post_ib', 'bidding_number', 'pre_proc_conference',
        'list_invited_observers', 'obsrvr_prebid_conf', 'obsrvr_eligibility', 'obsrvr_sub_open_of_bid',
        'obsrvr_bid', 'obsrvr_post_qual', 'pre_bid_conf', 'eligibility_check', 'sub_open_bids',
        'bid_evaluation_date', 'post_qualification_date', 'bidding_result',
    ];

    /** The five SVP fields that complete an SVP (Post tab, per item). */
    public const array SVP_COMPLETE_FIELDS = [
        'resolution_number_mop', 'rfq_no', 'canvass_date', 'date_returned_of_canvass', 'abstract_of_canvass_date',
    ];

    public static function isBidding(?int $modeId): bool
    {
        return $modeId !== null && in_array($modeId, self::BIDDING, true);
    }

    /** Direct Contracting (mode 7): no PhilGEPS Ref #, Ads/Post IB or Resolution # (MOP). */
    public const int DIRECT_CONTRACTING = 7;

    public static function isDirectContracting(?int $modeId): bool
    {
        return $modeId === self::DIRECT_CONTRACTING;
    }

    public static function isSvp(?int $modeId): bool
    {
        return $modeId !== null && $modeId >= self::SVP_FROM && $modeId <= self::SVP_TO;
    }

    /** v1 hasValue(): not null and not blank after trimming. */
    public static function hasValue(mixed $value): bool
    {
        return $value !== null && trim(is_scalar($value) ? (string) $value : '') !== '';
    }

    /**
     * @param  array<string, mixed>  $row
     * @param  list<string>  $fields
     */
    public static function hasAny(array $row, array $fields): bool
    {
        return array_any($fields, fn (string $field): bool => self::hasValue($row[$field] ?? null));
    }

    /**
     * v1 itemHasSchedule(): any schedule field filled.
     *
     * @param  array<string, mixed>  $row
     */
    public static function hasSchedule(array $row): bool
    {
        return self::hasAny($row, [
            'bidding_number', 'ib_number', 'philgeps_posting_ref_no', 'pre_proc_conference', 'ads_post_ib',
            'pre_bid_conf', 'eligibility_check', 'sub_open_bids', 'bid_evaluation_date', 'post_qualification_date',
            'bidding_date', 'bidding_result', 'resolution_number_mop', 'rfq_no', 'canvass_date',
            'date_returned_of_canvass', 'abstract_of_canvass_date',
        ]);
    }

    /**
     * v1 isPostAvailable: some row is a complete SUCCESSFUL bidding, or a
     * complete SVP (with PhilGEPS and Ads/Post IB when ABC ≥ 200,000).
     *
     * @param  list<array<string, mixed>>  $rows
     */
    public static function postAvailable(array $rows, ?float $abc): bool
    {
        foreach ($rows as $row) {
            $modeId = self::modeId($row);

            if (self::isBidding($modeId)
                && self::allFilled($row, [
                    'bidding_number', 'ib_number', 'philgeps_posting_ref_no', 'ads_post_ib', 'list_invited_observers',
                    'obsrvr_eligibility', 'obsrvr_sub_open_of_bid', 'obsrvr_bid', 'obsrvr_post_qual', 'eligibility_check',
                    'sub_open_bids', 'bid_evaluation_date', 'post_qualification_date', 'bidding_result', 'resolution_number_mop',
                ])
                && ($row['bidding_result'] ?? null) === 'SUCCESSFUL') {
                return true;
            }

            if (self::isSvp($modeId)
                && self::allFilled($row, self::svpCompleteFields($modeId))
                && (self::isDirectContracting($modeId) || (float) ($abc ?? 0) < self::ABC_THRESHOLD || self::allFilled($row, ['philgeps_posting_ref_no', 'ads_post_ib']))) {
                return true;
            }
        }

        return false;
    }

    /**
     * Update per Item: an item's current row opens its award details when
     * its bidding is SUCCESSFUL or its SVP is complete (v1
     * getPostAvailableItemsProperty(); no ABC check, unlike postAvailable()).
     *
     * @param  array<string, mixed>  $row
     */
    public static function itemPostEligible(array $row): bool
    {
        $modeId = self::modeId($row);

        return (self::isBidding($modeId) && ($row['bidding_result'] ?? null) === 'SUCCESSFUL')
            || (self::isSvp($modeId) && self::allFilled($row, self::svpCompleteFields($modeId)));
    }

    /**
     * The fields that complete an SVP row; Direct Contracting has no Resolution # (MOP).
     *
     * @return list<string>
     */
    public static function svpCompleteFields(?int $modeId): array
    {
        return self::isDirectContracting($modeId)
            ? array_values(array_diff(self::SVP_COMPLETE_FIELDS, ['resolution_number_mop']))
            : self::SVP_COMPLETE_FIELDS;
    }

    /**
     * v1 canAddRebidForItem(): a new row may follow a Pending row, or an
     * UNSUCCESSFUL bidding that was scheduled, while the Post tab is closed.
     *
     * @param  array<string, mixed>  $row
     */
    public static function canAddRebid(array $row, bool $postAvailable): bool
    {
        $modeId = self::modeId($row);
        if (self::isSvp($modeId)) {
            return false;
        }

        $scheduled = self::allFilled($row, ['ib_number', 'bidding_number', 'sub_open_bids'])
            || self::hasValue($row['pre_proc_conference'] ?? null);

        return $modeId === self::PENDING
            || ($scheduled && ($row['bidding_result'] ?? '') === 'UNSUCCESSFUL' && ! $postAvailable);
    }

    /**
     * v1 calculatePoDate(): ten days after the supplier received the NOA,
     * moved back to Friday when it lands on a weekend.
     */
    public static function poDateDeadline(mixed $dateReceiptOfSupplierNoa): ?string
    {
        if (! self::hasValue($dateReceiptOfSupplierNoa)) {
            return null;
        }

        $date = Date::parse((string) $dateReceiptOfSupplierNoa)->addDays(10);
        if ($date->isSunday()) {
            $date = $date->subDays(2);
        } elseif ($date->isSaturday()) {
            $date = $date->subDay();
        }

        return $date->format('Y-m-d');
    }

    /**
     * @param  array<string, mixed>  $row
     */
    public static function modeId(array $row): ?int
    {
        $value = $row['mode_of_procurement_id'] ?? null;

        return is_numeric($value) ? (int) $value : null;
    }

    /**
     * @param  array<string, mixed>  $row
     * @param  list<string>  $fields
     */
    private static function allFilled(array $row, array $fields): bool
    {
        return array_all($fields, fn (string $field): bool => self::hasValue($row[$field] ?? null));
    }
}
