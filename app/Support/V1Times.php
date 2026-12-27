<?php

namespace App\Support;

use App\Models\Audit;
use Illuminate\Support\Facades\Date;

/**
 * The values inside audit rows written by PMIS v1 are UTC text. They are turned
 * into Manila time for display only; the data is unchanged.
 */
final class V1Times
{
    /** Fields v1 logged in UTC. Dates, and values saved as typed, are not listed. */
    private const array FIELDS = [
        'created_at', 'updated_at', 'deleted_at', 'email_verified_at',
        'date_forwarded', 'date_received', 'actual_date_forwarded', 'forwarded_to_supply_at',
    ];

    /**
     * @param  array<string, mixed>  $values  one audit row's old or new values
     * @return array<string, mixed>
     */
    public static function toManila(Audit $audit, array $values): array
    {
        if ($audit->created_at === null || $audit->created_at->gte(Date::parse((string) config('app.v1_audits_until')))) {
            return $values;
        }

        foreach (self::FIELDS as $field) {
            $value = $values[$field] ?? null;

            // A time of day only: a plain date has nothing to shift.
            if (is_string($value) && preg_match('/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/', $value) === 1) {
                $values[$field] = Date::parse($value, 'UTC')->setTimezone((string) config('app.timezone'))->format('Y-m-d H:i:s');
            }
        }

        return $values;
    }
}
