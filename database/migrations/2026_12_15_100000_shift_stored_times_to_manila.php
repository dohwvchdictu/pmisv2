<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * One-time data change: every stored datetime / timestamp was UTC (as PMIS v1
 * wrote it); from here the app runs on Asia/Manila (APP_TIMEZONE) and stores
 * Manila wall-clock time. Manila has no daylight saving, so it is a flat +8 hours.
 *
 * Plain `date` columns and integer columns (jobs, job_batches) are untouched.
 *
 * Guarded: a marker row is written in the same transaction as the shift, so a
 * second run (which would shift everything another 8 hours) does nothing. The
 * shift is wall-clock arithmetic, so it does not depend on the MySQL session
 * timezone or on its timezone tables.
 */
return new class extends Migration
{
    private const string MARKER = 'manila_time_migration';

    private const int HOURS = 8;

    /** Columns left alone: filled by MySQL itself (CURRENT_TIMESTAMP default), not by the app. */
    private const array SKIP = ['failed_jobs.failed_at'];

    public function up(): void
    {
        // DDL commits implicitly, so the marker table is created before the transaction.
        if (! Schema::hasTable(self::MARKER)) {
            Schema::create(self::MARKER, function (Blueprint $table): void {
                $table->id();
                $table->unsignedSmallInteger('hours');
                $table->unsignedInteger('columns');
                $table->timestamp('shifted_at')->nullable();
            });
        }

        // `migrate --pretend` runs no SELECTs, so the guard and the column list below
        // cannot work. Use `php artisan manila:preflight` to inspect instead.
        if (DB::pretending()) {
            return;
        }

        if (DB::table(self::MARKER)->exists()) {
            return;
        }

        $byTable = $this->columns();

        // A new or test database has no stored times, so there is nothing to shift and the
        // server's timezone does not matter. The guard is for databases that hold v1's data.
        if ($this->hasStoredTimes($byTable)) {
            $this->assertServerRanOnManilaTime();
        }

        DB::transaction(function () use ($byTable): void {
            foreach ($byTable as $table => $columns) {
                // One statement per table that sets every column explicitly, so
                // no column can pick up an automatic ON UPDATE value.
                $sets = implode(', ', array_map(
                    fn (string $c): string => "`{$c}` = `{$c}` + INTERVAL ".self::HOURS.' HOUR',
                    $columns,
                ));
                DB::update("UPDATE `{$table}` SET {$sets}");
            }

            $this->moveSupplyForwardedDate(forward: true);

            DB::table(self::MARKER)->insert([
                'hours' => self::HOURS,
                'columns' => array_sum(array_map(count(...), $byTable)),
                'shifted_at' => now(),
            ]);
        });
    }

    /**
     * Reverses the shift. Only safe while nothing has been saved since the
     * migration; otherwise restore the backup instead.
     */
    public function down(): void
    {
        if (! Schema::hasTable(self::MARKER) || ! DB::table(self::MARKER)->exists()) {
            return;
        }

        $byTable = $this->columns();

        DB::transaction(function () use ($byTable): void {
            // Before the times go back: the rule reads the Manila forward time.
            $this->moveSupplyForwardedDate(forward: false);

            foreach ($byTable as $table => $columns) {
                $sets = implode(', ', array_map(
                    fn (string $c): string => "`{$c}` = `{$c}` - INTERVAL ".self::HOURS.' HOUR',
                    $columns,
                ));
                DB::update("UPDATE `{$table}` SET {$sets}");
            }
        });

        Schema::dropIfExists(self::MARKER);
    }

    /**
     * `supplies.date_forwarded` is a plain date that v1 took from the UTC moment of the
     * "forward to Supply" action, so a forward before 08:00 Manila carries the day
     * before. Move exactly those rows to the Manila day. A row is only touched when
     * its date equals the UTC day of the latest forward of its PO and that differs
     * from the Manila day. Other mismatches (for example a PO forwarded again later
     * in v1) are v1 data, not a timezone effect, and are left alone.
     *
     * Runs after the +8 hours (pmu_po.forwarded_to_supply_at is Manila). With
     * forward: false it is the exact reverse and runs before the times go back.
     */
    private function moveSupplyForwardedDate(bool $forward): void
    {
        [$from, $to] = $forward
            ? ['DATE(x.latest - INTERVAL '.self::HOURS.' HOUR)', 'DATE(x.latest)']
            : ['DATE(x.latest)', 'DATE(x.latest - INTERVAL '.self::HOURS.' HOUR)'];

        DB::update(
            "UPDATE `supplies` s
             JOIN (SELECT po_contract_number, MAX(forwarded_to_supply_at) AS latest
                   FROM `pmu_po` WHERE deleted_at IS NULL AND forwarded_to_supply_at IS NOT NULL
                   GROUP BY po_contract_number) x ON x.po_contract_number = s.po_contract_number
             SET s.date_forwarded = {$to}
             WHERE s.date_forwarded = {$from}
               AND DATE(x.latest) <> DATE(x.latest - INTERVAL ".self::HOURS.' HOUR)',
        );
    }

    /**
     * A `timestamp` column holds an instant and MySQL shows it in the session's
     * timezone. PMIS v1 never set one, so it used the server's default. The
     * +8 hours is only right if that default was already +08:00 (then v1's
     * UTC text was stored as an instant 8 hours earlier, and reading it under the
     * pinned +08:00 session gives the same text back). If the server defaults
     * to UTC, the pinned session alone already shows Manila time and shifting
     * would put those columns 8 hours too far. Refuse rather than guess.
     */
    private function assertServerRanOnManilaTime(): void
    {
        // Only tests set this (config/database.php), to run with a known server timezone
        // whatever MySQL the test database happens to be on. It is null everywhere else.
        $override = config('database.manila_shift_server_offset_minutes');

        if (is_int($override)) {
            $minutes = $override;
        } else {
            $current = (string) DB::scalar('SELECT @@session.time_zone');
            $default = (string) DB::scalar('SELECT @@global.time_zone');

            DB::statement('SET time_zone = ?', [$default]);
            $minutes = (int) DB::scalar('SELECT TIMESTAMPDIFF(MINUTE, UTC_TIMESTAMP(), NOW())');
            DB::statement('SET time_zone = ?', [$current]);
        }

        if ($minutes !== self::HOURS * 60) {
            throw new RuntimeException(
                "MySQL's default timezone is {$minutes} minutes from UTC, not +".self::HOURS.':00. '
                .'The timestamp columns would be shifted the wrong amount. Stop and read '
                .'deploy/STAGING-REHEARSAL.md (step "Timezone gate") before running this migration.',
            );
        }
    }

    /**
     * Whether any datetime / timestamp column holds a value.
     *
     * @param  array<string, list<string>>  $byTable
     */
    private function hasStoredTimes(array $byTable): bool
    {
        foreach ($byTable as $table => $columns) {
            foreach ($columns as $column) {
                if (DB::table($table)->whereNotNull($column)->exists()) {
                    return true;
                }
            }
        }

        return false;
    }

    /**
     * Every datetime / timestamp column of base tables, read at run time so a
     * column added since this was written is not missed.
     *
     * @return array<string, list<string>>
     */
    private function columns(): array
    {
        $rows = DB::select(
            "SELECT c.table_name AS t, c.column_name AS c
             FROM information_schema.columns c
             JOIN information_schema.tables tb ON tb.table_schema = c.table_schema AND tb.table_name = c.table_name
             WHERE c.table_schema = DATABASE() AND tb.table_type = 'BASE TABLE'
               AND c.data_type IN ('datetime', 'timestamp') AND c.table_name <> ?
             ORDER BY c.table_name, c.column_name",
            [self::MARKER],
        );

        $byTable = [];
        foreach ($rows as $row) {
            if (in_array("{$row->t}.{$row->c}", self::SKIP, true)) {
                continue;
            }
            $byTable[$row->t][] = $row->c;
        }

        return $byTable;
    }
};
