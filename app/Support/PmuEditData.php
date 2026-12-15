<?php

namespace App\Support;

use App\Models\Pmu;
use App\Models\PostProcurement;
use App\Queries\PmuIndexQuery;
use Carbon\CarbonInterface;
use Illuminate\Support\Facades\Date;

/**
 * v1 PmuEditPage's data: a NOA's PRs / items and their PMU POs, edited in
 * bulk and forwarded to Supply. Shown as a modal over the PMU list
 * (?edit=NOA number; user, 2026-12-10).
 */
final class PmuEditData
{
    /** v1 shows these dates in Manila time; the database is UTC. */
    public const string TIMEZONE = 'Asia/Manila';

    /**
     * @return array<string, mixed>
     */
    public static function for(Pmu $pmu): array
    {
        $id = (string) $pmu->notice_of_award_number;
        $noticeOfAward = PostProcurement::query()->where('notice_of_award_number', $id)->value('notice_of_award');

        $rows = PmuIndexQuery::rows($id)->map(function (\stdClass $r): array {
            $raw = fn (mixed $v): ?string => is_string($v) && $v !== '' ? substr($v, 0, 10) : null;

            return [
                'key' => (string) $r->row_key,
                'type' => (string) $r->row_type,
                'procID' => $r->procID,
                'pr_number' => $r->pr_number,
                'description' => $r->description,
                'abc' => '₱ '.number_format((float) $r->abc, 2),
                'awarded_amount' => $r->awarded_amount ? '₱ '.number_format((float) $r->awarded_amount, 2) : null,
                'supplier' => $r->supplier_name,
                'date_receipt_of_supplier_noa' => self::date($r->date_receipt_of_supplier_noa),
                'po_date_deadline' => self::date($r->po_date_deadline),
                'issuance' => PmuPoStatus::issuance($r),
                'status' => PmuPoStatus::label($r, editPage: true),
                'complete' => PmuPoStatus::editComplete($r),
                'forwarded' => $r->manual_status === 'forwarded_to_supply',
                'forwarded_at' => is_string($r->forwarded_to_supply_at) && $r->forwarded_to_supply_at !== ''
                    ? Date::parse($r->forwarded_to_supply_at, 'UTC')->setTimezone(self::TIMEZONE)->format('F d, Y g:i A')
                    : null,
                // Raw values for the bulk edit form (v1 compares them across the selection).
                'po' => [
                    'po_date_deadline' => $raw($r->po_date_deadline),
                    'po_date' => $raw($r->po_date),
                    'date_coa_stamped_received' => $raw($r->date_coa_stamped_received),
                    'date_po_receipt_by_supplier' => $raw($r->date_po_receipt_by_supplier),
                    'contract_amount' => $r->contract_amount === null ? '' : (string) $r->contract_amount,
                    'po_contract_number' => (string) ($r->po_contract_number ?? ''),
                    'po_contract_number_link' => (string) ($r->po_contract_number_link ?? ''),
                    'ntp_link' => (string) ($r->ntp_link ?? ''),
                    'contract_signing_date' => $raw($r->contract_signing_date),
                    'notice_to_proceed_date' => $raw($r->notice_to_proceed_date),
                    'remarks' => (string) ($r->remarks ?? ''),
                    'manual_status' => $r->manual_status,
                    'exists' => $r->pmu_po_id !== null,
                ],
            ];
        });

        return [
            'noa' => $id,
            'noticeOfAward' => self::date($noticeOfAward),
            // v1 reads it through the model's date cast (no time).
            'dateForwarded' => self::castDate($pmu->date_forwarded)?->format('M d, Y'),
            'remarks' => $pmu->received_remarks,
            // Largest PO / NTP PDF DMAS accepts, in MB (the document pickers check it).
            'maxUploadMb' => round(config('dmas.max_upload_kb') / 1024, 1),
            'rows' => array_values($rows->all()),
        ];
    }

    /**
     * pmus.date_forwarded as v1 read it: the model casts it to a date, so
     * the time of day is dropped.
     */
    private static function castDate(mixed $value): ?CarbonInterface
    {
        if ($value instanceof CarbonInterface) {
            return $value->copy();
        }

        return is_string($value) && $value !== '' ? Date::parse($value, 'UTC')->startOfDay() : null;
    }

    private static function date(mixed $value): ?string
    {
        return is_string($value) && $value !== '' ? Date::parse($value)->format('M d, Y') : null;
    }
}
