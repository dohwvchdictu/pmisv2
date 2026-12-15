<?php

namespace App\Support;

use App\Models\Supply;
use App\Models\SupplyPo;
use App\Queries\SupplyIndexQuery;
use Carbon\CarbonInterface;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Date;

/**
 * v1 SupplyEditPage's data: the record header and its PRs / items, whose
 * supply details are edited in bulk. Shown as a modal over the Supply list
 * (?edit=supplies.id; user, 2026-12-10). row() and details() also build the
 * list's expanded rows.
 */
final class SupplyEditData
{
    /** v1 shows the PMU forwarding time in Manila time; the database stores Manila time. */
    public const string TIMEZONE = 'Asia/Manila';

    /**
     * @return array<string, mixed>
     */
    public static function for(Supply $supply): array
    {
        $details = self::details($supply);

        return [
            'supply' => [
                'id' => $supply->id,
                'po_contract_number' => $supply->po_contract_number,
                // The list's timestamp, as a Manila date; v1 showed supplies.date_forwarded,
                // the UTC date, which can be a day earlier than the list.
                'date_forwarded' => self::manilaDate(SupplyIndexQuery::forwardedAt($supply->po_contract_number))
                    ?? self::castDate($supply->date_forwarded)?->format('M d, Y'),
                'date_received' => self::castDate($supply->date_received)?->format('M d, Y'),
                'remarks' => $supply->remarks,
            ],
            'rows' => array_values(SupplyIndexQuery::rows($supply->po_contract_number)
                ->map(function (\stdClass $r) use ($details): array {
                    $spo = $details->get((string) $r->rowKey);

                    return [
                        ...self::row($r, $spo),
                        'key' => (string) $r->rowKey,
                        // Raw values for the bulk edit form (v1 compares them across the selection).
                        'spo' => [
                            'description' => (string) ($spo->description ?? ''),
                            'deadline' => self::castDate($spo?->deadline)?->format('Y-m-d') ?? '',
                            'date_of_delivery' => self::castDate($spo?->date_of_delivery)?->format('Y-m-d') ?? '',
                            'date_of_acceptance' => self::castDate($spo?->date_of_acceptance)?->format('Y-m-d') ?? '',
                            'delivery_completion' => self::castDate($spo?->delivery_completion)?->format('Y-m-d') ?? '',
                            'date_received_from_end_user' => self::castDate($spo?->date_received_from_end_user)?->setTimezone(self::TIMEZONE)->format('Y-m-d\TH:i') ?? '',
                        ],
                    ];
                })->all()),
        ];
    }

    /**
     * The record's supply details, by PR / item.
     *
     * @return Collection<string, SupplyPo>
     */
    public static function details(Supply $supply): Collection
    {
        return SupplyPo::query()->where('supply_id', $supply->getKey())->get()
            ->keyBy(fn (SupplyPo $spo): string => (string) $spo->ref_id);
    }

    /**
     * One PR / item as the list's expanded rows and the modal show it.
     *
     * @return array<string, mixed>
     */
    public static function row(\stdClass $r, ?SupplyPo $spo): array
    {
        return [
            'procID' => (string) $r->procID,
            'pr_number' => $r->pr_number,
            'description' => $r->description,
            'supplier' => $r->supplier_name,
            'items' => $spo?->description,
            'contract_amount' => $r->contract_amount ? '₱ '.number_format((float) $r->contract_amount, 2) : null,
            'end_user' => $r->end_user_name,
            'date_po_receipt_by_supplier' => self::date($r->date_po_receipt_by_supplier),
            'date_of_acceptance' => self::castDate($spo?->date_of_acceptance)?->format('M d, Y'),
            'date_coa_stamped_received' => self::date($r->date_coa_stamped_received),
        ];
    }

    private static function castDate(mixed $value): ?CarbonInterface
    {
        if ($value instanceof CarbonInterface) {
            return $value->copy();
        }

        return is_string($value) && $value !== '' ? Date::parse($value) : null;
    }

    private static function manilaDate(?string $value): ?string
    {
        return $value !== null ? Date::parse($value)->setTimezone(self::TIMEZONE)->format('M d, Y') : null;
    }

    private static function date(mixed $value): ?string
    {
        return is_string($value) && $value !== '' ? Date::parse($value)->format('M d, Y') : null;
    }
}
