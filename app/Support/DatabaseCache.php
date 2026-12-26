<?php

namespace App\Support;

use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\DB;

/** The database cache store keeps expired rows until they are read again. */
final class DatabaseCache
{
    public static function pruneExpired(): void
    {
        DB::table((string) config('cache.stores.database.table', 'cache'))
            ->where('expiration', '<', Date::now()->getTimestamp())
            ->delete();
    }
}
