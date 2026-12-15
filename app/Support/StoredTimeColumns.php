<?php

namespace App\Support;

use Illuminate\Support\Facades\DB;

/**
 * Read-only helpers for the one-time UTC to Manila shift
 * (migration 2026_12_15_100000_shift_stored_times_to_manila) and its
 * preflight / baseline / verify commands.
 */
final class StoredTimeColumns
{
    public const string MARKER_TABLE = 'manila_time_migration';

    public const int SHIFT_HOURS = 8;

    /**
     * Every datetime / timestamp column of base tables, by table.
     *
     * @return array<string, list<string>>
     */
    public static function all(): array
    {
        $rows = DB::select(
            "SELECT c.table_name AS t, c.column_name AS c
             FROM information_schema.columns c
             JOIN information_schema.tables tb ON tb.table_schema = c.table_schema AND tb.table_name = c.table_name
             WHERE c.table_schema = DATABASE() AND tb.table_type = 'BASE TABLE'
               AND c.data_type IN ('datetime', 'timestamp') AND c.table_name <> ?
             ORDER BY c.table_name, c.column_name",
            [self::MARKER_TABLE],
        );

        $byTable = [];
        foreach ($rows as $row) {
            $byTable[$row->t][] = $row->c;
        }

        return $byTable;
    }

    /** The table's single-column primary key, or null. */
    public static function primaryKey(string $table): ?string
    {
        $keys = DB::select(
            "SELECT column_name AS c FROM information_schema.key_column_usage
             WHERE table_schema = DATABASE() AND table_name = ? AND constraint_name = 'PRIMARY'",
            [$table],
        );

        return count($keys) === 1 ? (string) $keys[0]->c : null;
    }

    public static function markerExists(): bool
    {
        return DB::select('SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ?', [self::MARKER_TABLE]) !== []
            && DB::table(self::MARKER_TABLE)->exists();
    }

    /**
     * Run the callback with the MySQL session on the server's own default
     * timezone, which is what PMIS v1 used (it never set one), then put the
     * app's timezone back.
     *
     * @template T
     *
     * @param  callable(): T  $callback
     * @return T
     */
    public static function underServerDefaultTimezone(callable $callback): mixed
    {
        $pdo = DB::connection()->getPdo();
        $current = (string) DB::scalar('SELECT @@session.time_zone');
        $default = (string) DB::scalar('SELECT @@global.time_zone');

        DB::unprepared('SET time_zone = '.$pdo->quote($default));

        try {
            return $callback();
        } finally {
            DB::unprepared('SET time_zone = '.$pdo->quote($current));
        }
    }

    /** Minutes the server's default timezone is ahead of UTC (480 = +08:00). */
    public static function serverOffsetMinutes(): int
    {
        return self::underServerDefaultTimezone(
            fn (): int => (int) DB::scalar('SELECT TIMESTAMPDIFF(MINUTE, UTC_TIMESTAMP(), NOW())'),
        );
    }
}
