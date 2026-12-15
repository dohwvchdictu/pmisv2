<?php

namespace App\Console\Commands;

use App\Support\StoredTimeColumns;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

/**
 * Read-only snapshot taken BEFORE the Manila shift: row counts, plus sample rows
 * (every datetime/timestamp column) to compare with manila:verify afterwards.
 */
#[Signature('manila:baseline {file : Where to write the JSON snapshot, e.g. D:\\backups\\manila-baseline.json} {--per-table=25 : Sample rows per table}')]
#[Description('Read-only snapshot of row counts and sample times before the UTC to Manila shift')]
class ManilaBaselineCommand extends Command
{
    public function handle(): int
    {
        $file = (string) $this->argument('file');
        if (is_file($file)) {
            $this->components->error("{$file} already exists. Use a new name so an old baseline is never overwritten.");

            return self::FAILURE;
        }

        $perTable = max(5, (int) $this->option('per-table'));
        $counts = [];
        foreach (DB::select("SELECT table_name AS t FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'") as $row) {
            $counts[$row->t] = DB::table($row->t)->count();
        }

        $samples = [];
        foreach (StoredTimeColumns::all() as $table => $columns) {
            $pk = StoredTimeColumns::primaryKey($table);
            $total = $counts[$table] ?? 0;
            if ($pk === null || $total === 0) {
                continue;
            }
            $step = max(1, intdiv($total, $perTable));
            $rows = DB::table($table)->select([$pk, ...$columns])->orderBy($pk)->get();
            // Evenly spread rows, plus the five newest.
            $picked = $rows->filter(fn (object $r, int $i): bool => $i % $step === 0)->take($perTable)
                ->merge($rows->slice(-5))->unique(fn (object $r) => $r->{$pk})->values();
            $samples[$table] = ['pk' => $pk, 'rows' => $picked->map(fn (object $r): array => (array) $r)->all()];
        }

        file_put_contents($file, json_encode([
            'taken_at' => now()->format('Y-m-d H:i:s T'),
            'database' => DB::scalar('SELECT DATABASE()'),
            'marker_existed' => StoredTimeColumns::markerExists(),
            'counts' => $counts,
            'samples' => $samples,
        ], JSON_PRETTY_PRINT));

        $this->components->info(sprintf('Wrote %s: %d tables counted, %d sample rows from %d tables.', $file, count($counts), array_sum(array_map(fn (array $s): int => count($s['rows']), $samples)), count($samples)));

        return self::SUCCESS;
    }
}
