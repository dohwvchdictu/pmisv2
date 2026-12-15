<?php

namespace App\Console\Commands;

use App\Support\StoredTimeColumns;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

/**
 * Read-only gate before the UTC to Manila shift migration. Exit code 1 means
 * STOP: do not run the migration. Writes nothing.
 */
#[Signature('manila:preflight')]
#[Description('Read-only checks before the one-time UTC to Manila time shift (exit 1 = STOP)')]
class ManilaPreflightCommand extends Command
{
    public function handle(): int
    {
        $stop = false;
        $database = (string) DB::scalar('SELECT DATABASE()');
        $this->components->info("Database: {$database} on ".config('database.connections.mysql.host').':'.config('database.connections.mysql.port'));
        $this->line('  Check this is the COPY you meant to change, not the live database.');

        // 1. Already shifted?
        if (StoredTimeColumns::markerExists()) {
            $this->components->error('STOP: the shift already ran on this database (marker row exists). Running it again would shift everything another 8 hours.');
            $stop = true;
        } else {
            $this->components->info('Marker: not shifted yet.');
        }

        // 2. Timezone gate.
        $minutes = StoredTimeColumns::serverOffsetMinutes();
        $this->line(sprintf(
            '  @@global.time_zone=%s  @@system_time_zone=%s  @@session.time_zone=%s',
            DB::scalar('SELECT @@global.time_zone'), DB::scalar('SELECT @@system_time_zone'), DB::scalar('SELECT @@session.time_zone'),
        ));
        if ($minutes === StoredTimeColumns::SHIFT_HOURS * 60) {
            $this->components->info('Server default timezone is +08:00: the timestamp columns need the +8 hours too.');
        } else {
            $this->components->error("STOP: the server default timezone is {$minutes} minutes from UTC, not +08:00. Do not run the migration; see deploy/STAGING-REHEARSAL.md.");
            $stop = true;
        }
        $this->line('  Also confirm PMIS v1 has no timezone setting (config/database.php "timezone" key, DB_TIMEZONE in its .env). Read-only.');

        // 3. Tables the shift cannot roll back, and database objects that could write times.
        $engines = DB::select("SELECT table_name AS t, engine AS e FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE' AND engine <> 'InnoDB'");
        if ($engines === []) {
            $this->components->info('Engines: every table is InnoDB (the shift is transactional).');
        } else {
            $this->components->error('STOP: non-InnoDB tables cannot be rolled back: '.implode(', ', array_map(fn (\stdClass $r): string => "{$r->t} ({$r->e})", $engines)));
            $stop = true;
        }

        foreach (['triggers' => 'trigger_schema', 'routines' => 'routine_schema', 'events' => 'event_schema', 'views' => 'table_schema'] as $kind => $schemaColumn) {
            $n = (int) DB::scalar("SELECT COUNT(*) FROM information_schema.{$kind} WHERE {$schemaColumn} = DATABASE()");
            $n === 0
                ? $this->components->info("Database {$kind}: none.")
                : $this->components->warn("Database {$kind}: {$n}. Check they do not write NOW() or UTC times.");
        }

        // 4. Nothing v2 does not port may exist.
        foreach (['mop_groups', 'mops'] as $table) {
            $n = DB::table($table)->count();
            $n === 0
                ? $this->components->info("{$table}: 0 rows (v2 skips the v1 page that writes it).")
                : $this->components->warn("{$table}: {$n} rows. v2 does not write these; confirm that is acceptable.");
        }

        // 5. Hour-of-day histogram per column, read as PMIS v1 read it.
        $this->newLine();
        $this->components->info('Stored hour of day per column (00-09 = UTC-like office hours in Manila, 10-17 = Manila-like). Review every MIXED / MANILA-LIKE line.');
        $rows = [];
        StoredTimeColumns::underServerDefaultTimezone(function () use (&$rows): void {
            foreach (StoredTimeColumns::all() as $table => $columns) {
                foreach ($columns as $column) {
                    $n = DB::table($table)->whereNotNull($column)->count();
                    if ($n === 0) {
                        continue;
                    }
                    // Hour of day counted here, not in SQL: a column name cannot go into a raw expression safely.
                    $hours = array_count_values(array_map(
                        fn (mixed $value): int => (int) substr((string) $value, 11, 2),
                        DB::table($table)->whereNotNull($column)->pluck($column)->all(),
                    ));
                    $utc = $manila = 0;
                    foreach ($hours as $h => $c) {
                        $h <= 9 ? $utc += $c : ($h <= 17 ? $manila += $c : null);
                    }
                    $label = $manila > $n * 0.5 ? 'MANILA-LIKE?' : ($utc >= $n * 0.5 ? 'utc-like' : 'MIXED?');
                    $rows[] = ["{$table}.{$column}", $n, $utc, $manila, $n - $utc - $manila, $label];
                }
            }
        });
        $this->table(['column', 'rows', '00-09', '10-17', '18-23', 'looks'], $rows);
        $odd = count(array_filter($rows, fn (array $r): bool => $r[5] !== 'utc-like'));
        $this->line($odd === 0 ? '  Every column looks UTC.' : "  {$odd} column(s) are not clearly UTC. Small lookup or test tables are expected; a big table (audits, procurements, pr_*, pmus, pmu_po) is not: STOP and look.");

        $this->newLine();
        $stop
            ? $this->components->error('RESULT: STOP. Fix the items above before running the migration.')
            : $this->components->info('RESULT: no blocking problem found. Review the warnings and the histogram, then continue with the runbook.');

        return $stop ? self::FAILURE : self::SUCCESS;
    }
}
