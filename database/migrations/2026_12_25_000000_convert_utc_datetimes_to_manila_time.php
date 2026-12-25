<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Moves the data of PMIS v1 (UTC) to Manila time. Run once, on a database
 * imported as deploy/README.md B.5 says. An approved exception to the
 * "additive only" rule.
 *
 * TIMESTAMP columns need nothing here: the import reads them as UTC, and
 * MySQL shows them in the session's +08:00. DATETIME columns are not
 * converted by MySQL, so 8 hours are added. Plain DATE columns, and the
 * supply_po DATETIMEs that v1 saved as typed, are already Manila time.
 */
return new class extends Migration
{
    private const array UTC_COLUMNS = [
        'pmus' => ['date_forwarded', 'date_received'],
        'pr_lot_prstage' => ['actual_date_forwarded'],
        'pr_item_prstage' => ['actual_date_forwarded'],
    ];

    public function up(): void
    {
        // "migrate --pretend" only lists the statements; there is nothing to check.
        if (! DB::connection()->pretending()) {
            $this->assertImportedForManilaTime();
        }

        DB::transaction(function (): void {
            $this->shift(8);
            $this->correctSupplyDates();
        });
    }

    /** Puts the DATETIME columns back to UTC. The corrected supply dates stay. */
    public function down(): void
    {
        DB::transaction(fn () => $this->shift(-8));
    }

    private function shift(int $hours): void
    {
        foreach (self::UTC_COLUMNS as $table => $columns) {
            foreach ($columns as $column) {
                DB::statement(
                    "UPDATE `{$table}` SET `{$column}` = DATE_ADD(`{$column}`, INTERVAL {$hours} HOUR) WHERE `{$column}` IS NOT NULL",
                );
            }
        }
    }

    /**
     * v1 put the UTC date of "forward to supply" in supplies.date_forwarded, a
     * day early before 8:00 AM. Only rows exactly one day early are changed.
     */
    private function correctSupplyDates(): void
    {
        DB::statement(<<<'SQL'
            UPDATE supplies
            JOIN (
                SELECT po_contract_number, DATE(MAX(forwarded_to_supply_at)) AS forwarded_on
                FROM pmu_po
                WHERE deleted_at IS NULL AND forwarded_to_supply_at IS NOT NULL
                GROUP BY po_contract_number
            ) AS po ON po.po_contract_number = supplies.po_contract_number
            SET supplies.date_forwarded = po.forwarded_on
            WHERE supplies.date_forwarded = DATE_SUB(po.forwarded_on, INTERVAL 1 DAY)
            SQL);
    }

    /**
     * Stops before any change when the clock or the import is wrong: adding
     * 8 hours to data in that state would damage it.
     */
    private function assertImportedForManilaTime(): void
    {
        $offset = DB::selectOne('SELECT TIMEDIFF(NOW(), UTC_TIMESTAMP()) AS offset')?->offset;

        if (! str_starts_with((string) $offset, '08:00')) {
            throw new RuntimeException("MySQL must run this on Manila time (+08:00); its offset is {$offset}.");
        }

        // Office hours in Manila. Read as UTC (a dump imported the old way), about half fall outside.
        $created = DB::selectOne(
            'SELECT COUNT(*) AS total, SUM(HOUR(created_at) BETWEEN 6 AND 19) AS daytime FROM pr_lot_prstage WHERE created_at IS NOT NULL',
        );

        if ((int) $created->total >= 100 && (int) $created->daytime < 0.8 * (int) $created->total) {
            throw new RuntimeException(
                'These timestamps are not in Manila time, so nothing was changed. Import the v1 dump again as deploy/README.md B.5 says.',
            );
        }
    }
};
