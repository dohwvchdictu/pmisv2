<?php

namespace App\Rules;

use Closure;
use Illuminate\Contracts\Validation\ValidationRule;

/**
 * Catches a mistyped year (0026, 0206, 2925), which the "date" rule accepts.
 * It checks the year only: use it beside "date", which checks the format.
 */
class ReasonableDate implements ValidationRule
{
    public const int FIRST_YEAR = 2000;

    public const int LAST_YEAR = 2099;

    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        if (! self::passes($value)) {
            $fail('Please check the year of :attribute. It must be from '.self::FIRST_YEAR.' to '.self::LAST_YEAR.'.');
        }
    }

    /** True for anything without a year to check (empty, or free text). */
    public static function passes(mixed $value): bool
    {
        if (! is_string($value) || trim($value) === '') {
            return true;
        }

        // A browser date field can send a 5 or 6 digit year, which date_parse() misreads.
        $year = preg_match('/^\s*(\d+)-\d{1,2}-\d{1,2}/', $value, $matches) === 1
            ? (int) $matches[1]
            : date_parse($value)['year'];

        return ! is_int($year) || ($year >= self::FIRST_YEAR && $year <= self::LAST_YEAR);
    }

    /**
     * For the Mode of Procurement saves, which list their errors as sentences.
     *
     * @param  array<string, mixed>  $row
     * @param  list<string>  $fields
     * @return list<string>
     */
    public static function rowErrors(string $label, array $row, array $fields): array
    {
        $errors = [];
        foreach ($fields as $field) {
            if (! self::passes($row[$field] ?? null)) {
                $errors[] = sprintf('%s: Please check the year of %s.', $label, str_replace('_', ' ', $field));
            }
        }

        return $errors;
    }
}
