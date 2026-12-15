<?php

namespace App\Support;

use Illuminate\Support\Facades\Date;

/**
 * v1's per-PO badges (pmu/partials/expanded-table): the PO status and the
 * PO issuance warning of one pmu_po row.
 */
final class PmuPoStatus
{
    public const array MANUAL = [
        'return_to_bac' => 'Return to BAC',
        'for_end_user_compliance' => 'For End-User Compliance',
        'forwarded_to_supply' => 'Forwarded to Supply',
    ];

    /**
     * Forwarded to Supply > Ready to Forward (all fields) > the other manual
     * status > For Approval of HOPE (PO date, number and amount) > PO
     * Preparation (PO date and number) > none.
     */
    public static function label(\stdClass $row, bool $editPage = false): ?string
    {
        $filled = fn (string $key): bool => ! empty($row->{$key} ?? null);
        $amount = $filled('contract_amount') && (float) $row->contract_amount > 0;
        $manual = $row->manual_status ?? null;

        if ($manual === 'forwarded_to_supply') {
            return self::MANUAL['forwarded_to_supply'];
        }

        $complete = $editPage
            ? self::editComplete($row)
            : $filled('po_date') && $filled('po_contract_number') && $amount && $filled('contract_signing_date')
                && $filled('notice_to_proceed_date') && $filled('po_contract_number_link')
                && $filled('date_po_receipt_by_supplier') && $filled('date_coa_stamped_received');

        if ($complete) {
            return 'Ready to Forward';
        }

        if (is_string($manual) && isset(self::MANUAL[$manual])) {
            return self::MANUAL[$manual];
        }

        if ($filled('po_date') && $filled('po_contract_number')) {
            return $amount ? 'For Approval of HOPE' : 'PO Preparation';
        }

        return null;
    }

    /**
     * v1 PmuEditPage::isRowComplete(), which gates Forward to Supply. Unlike
     * the list it doesn't need the NTP date, and it accepts a 0.00 amount
     * (the decimal string is not empty).
     */
    public static function editComplete(\stdClass $row): bool
    {
        return array_all(['po_date', 'po_contract_number', 'contract_amount', 'contract_signing_date', 'po_contract_number_link', 'date_po_receipt_by_supplier', 'date_coa_stamped_received'], fn (string $key): bool => ! empty($row->{$key} ?? null));
    }

    /**
     * exceeded (PO dated after the deadline), overdue (no PO, deadline
     * passed), soon (no PO, deadline within 3 days), on_track, or null when
     * there is no deadline.
     */
    public static function issuance(\stdClass $row): ?string
    {
        $deadline = $row->po_date_deadline ?? null;
        if (empty($deadline)) {
            return null;
        }

        $deadlineDate = Date::parse((string) $deadline)->startOfDay();
        $poDate = $row->po_date ?? null;

        if (! empty($poDate) && Date::parse((string) $poDate)->gt($deadlineDate)) {
            return 'exceeded';
        }

        // Today in Manila, as a plain date like the deadline.
        $today = Date::parse(Date::now(PmuEditData::TIMEZONE)->toDateString())->startOfDay();
        $days = (int) $today->diffInDays($deadlineDate, false);

        if (empty($poDate) && $days < 0) {
            return 'overdue';
        }

        if (empty($poDate) && $days <= 3) {
            return 'soon';
        }

        return 'on_track';
    }
}
