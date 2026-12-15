<?php

namespace App\Support;

use DateTimeInterface;

/**
 * Dates are stored as Manila wall-clock time (APP_TIMEZONE). Laravel's default
 * JSON form converts them to UTC, so a date-only value of Dec 7 would come out
 * as "2026-12-06T16:00:00Z" and the front end's slice(0, 10) would read Dec 6.
 * Keep the app's own offset instead: "2026-12-07T00:00:00+08:00".
 */
trait SerializesLocalDates
{
    protected function serializeDate(DateTimeInterface $date): string
    {
        return $date->format('Y-m-d\TH:i:sP');
    }
}
