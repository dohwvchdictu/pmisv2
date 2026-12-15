<?php

namespace App\Console\Commands;

use App\Support\StoredTimeColumns;
use Carbon\CarbonInterface;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\DB;

/**
 * Read-only check AFTER the Manila shift against a manila:baseline file.
 * Exit code 1 means a check failed. Writes nothing.
 */
#[Signature('manila:verify {file : The baseline JSON from manila:baseline} {--canary= : Manila clock time of a known event, e.g. "2026-12-15 15:42" (an edit made in PMIS v1, or an audit row as the live v1 Audit Trail shows it)} {--canary-id= : With --canary: the id of that exact audit row (the id the live v1 Audit Trail shows)} {--reverted : Check a rollback instead: values must equal the baseline and the marker must be gone}')]
#[Description('Read-only check of the UTC to Manila shift against a baseline (exit 1 = a check failed)')]
class ManilaVerifyCommand extends Command
{
    /** Tables whose row counts change by themselves (not by the shift). */
    private const array COUNT_MAY_CHANGE = ['cache', 'cache_locks', 'sessions', 'jobs', 'job_batches', 'failed_jobs', 'migrations', StoredTimeColumns::MARKER_TABLE];

    public function handle(): int
    {
        $file = (string) $this->argument('file');
        if (! is_file($file)) {
            $this->components->error("Baseline not found: {$file}");

            return self::FAILURE;
        }

        /** @var array{counts: array<string, int>, samples: array<string, array{pk: string, rows: list<array<string, mixed>>}>, marker_existed: bool} $baseline */
        $baseline = json_decode((string) file_get_contents($file), true, 512, JSON_THROW_ON_ERROR);
        $failed = 0;
        $reverted = (bool) $this->option('reverted');
        $hours = $reverted ? 0 : StoredTimeColumns::SHIFT_HOURS;

        // 1. The shift ran exactly once (or, after a rollback, not at all).
        $marker = StoredTimeColumns::markerExists() ? DB::table(StoredTimeColumns::MARKER_TABLE)->get() : collect();
        if ($marker->count() === ($reverted ? 0 : 1)) {
            $this->components->info($reverted ? 'Marker: gone, as after a rollback.' : 'Marker: the shift ran once ('.$marker->first()->columns.' columns).');
        } else {
            $this->components->error('Marker rows: '.$marker->count().' (expected '.($reverted ? 0 : 1).').');
            $failed++;
        }

        // 2. Sample rows are exactly +8 hours (0 after a rollback), NULL stays NULL.
        $checked = $nulls = $bad = 0;
        foreach ($baseline['samples'] as $table => $sample) {
            foreach ($sample['rows'] as $old) {
                $new = DB::table($table)->where($sample['pk'], $old[$sample['pk']])->first();
                foreach ($old as $column => $value) {
                    if ($column === $sample['pk']) {
                        continue;
                    }
                    $now = $new?->{$column};
                    if ($value === null) {
                        $nulls++;
                        if ($now !== null) {
                            $this->problem($bad, "{$table}.{$column} (pk {$old[$sample['pk']]}) was NULL, now {$now}");
                        }

                        continue;
                    }
                    $checked++;
                    $expected = Date::parse($value)->addHours($hours)->format('Y-m-d H:i:s');
                    if ($now !== $expected) {
                        $this->problem($bad, "{$table}.{$column} (pk {$old[$sample['pk']]}): was {$value}, now ".($now ?? 'missing').", expected {$expected}");
                    }
                }
            }
        }
        $bad === 0
            ? $this->components->info("Samples: {$checked} values are exactly +{$hours} hours; {$nulls} NULLs stayed NULL.")
            : $this->components->error("Samples: {$bad} problem(s) out of {$checked} values.");
        $failed += $bad > 0 ? 1 : 0;

        // 3. Row counts.
        $diff = 0;
        foreach ($baseline['counts'] as $table => $count) {
            if (in_array($table, self::COUNT_MAY_CHANGE, true)) {
                continue;
            }
            $now = DB::table($table)->count();
            if ($now !== $count) {
                $this->problem($diff, "{$table}: {$count} rows before, {$now} now");
            }
        }
        $diff === 0 ? $this->components->info('Row counts: unchanged in every table.') : $this->components->error("Row counts: {$diff} table(s) differ.");
        $failed += $diff > 0 ? 1 : 0;

        // 4. Canary: an event at a known Manila clock time must now show that time.
        if (($canary = (string) $this->option('canary')) !== '') {
            $id = (string) $this->option('canary-id');
            $failed += $id !== '' ? $this->canaryRow((int) $id, $canary, $reverted) : $this->canary($canary, $reverted);
        } else {
            $this->components->warn('No --canary given. That is the only check that does not depend on server settings; do it.');
        }

        $this->newLine();
        $failed === 0
            ? $this->components->info('RESULT: all checks passed. Now compare the same screens in the browser.')
            : $this->components->error("RESULT: {$failed} check(s) FAILED. Do not open the system to users; see the rollback section of deploy/STAGING-REHEARSAL.md.");

        return $failed === 0 ? self::SUCCESS : self::FAILURE;
    }

    private function problem(int &$counter, string $message): bool
    {
        $counter++;
        if ($counter <= 15) {
            $this->line("  - {$message}");
        }

        return false;
    }

    /**
     * One exact audit row, by id, as the live PMIS v1 Audit Trail shows it (Manila time).
     * It must now be stored at that time (8 hours earlier after a rollback).
     */
    private function canaryRow(int $id, string $manilaTime, bool $reverted): int
    {
        $row = DB::table('audits')->where('id', $id)->first(['id', 'created_at']);
        if ($row === null) {
            $this->components->error("Canary: audit row {$id} does not exist in this database. Use an id from the live v1 Audit Trail that is older than the dump.");

            return 1;
        }

        $expected = Date::parse($manilaTime)->subHours($reverted ? StoredTimeColumns::SHIFT_HOURS : 0);
        $stored = Date::parse((string) $row->created_at);
        // The Audit Trail shows minutes, so allow one.
        if (abs($stored->diffInMinutes($expected, false)) <= 1) {
            $this->components->info("Canary: audit row {$id} is stored at {$row->created_at}, which is {$manilaTime} as the live v1 Audit Trail shows it".($reverted ? ' minus 8 hours (rolled back)' : '').'.');

            return 0;
        }

        $offset = (int) round($stored->diffInHours($expected, false));
        $hint = match (true) {
            $offset === StoredTimeColumns::SHIFT_HOURS => 'It is 8 hours EARLIER than it should be: the shift did not apply to audits.',
            $offset === -StoredTimeColumns::SHIFT_HOURS => 'It is 8 hours LATER than it should be: the shift ran twice, or the timestamp columns were shifted by the session as well.',
            default => 'It does not match any of the expected times: check the id and the time you noted.',
        };
        $this->components->error("Canary: audit row {$id} is stored at {$row->created_at}; expected {$expected->format('Y-m-d H:i:s')}. {$hint}");

        return 1;
    }

    private function canary(string $manilaTime, bool $reverted = false): int
    {
        $at = Date::parse($manilaTime)->subHours($reverted ? StoredTimeColumns::SHIFT_HOURS : 0);
        $count = fn (CarbonInterface $from, CarbonInterface $to): int => DB::table('audits')->whereBetween('created_at', [$from->copy()->subMinutes(3)->format('Y-m-d H:i:s'), $to->copy()->addMinutes(3)->format('Y-m-d H:i:s')])->count();

        $here = $count($at, $at);
        $early = $count($at->copy()->subHours(8), $at->copy()->subHours(8));
        $late = $count($at->copy()->addHours(8), $at->copy()->addHours(8));

        if ($here > 0) {
            $this->components->info("Canary: {$here} audit row(s) within 3 minutes of {$manilaTime}. The change shows its Manila clock time.");

            return 0;
        }
        $hint = $early > 0 ? 'It still shows 8 hours earlier: the shift did not apply to audits.' : ($late > 0 ? 'It shows 8 hours LATER: the shift ran twice or the timestamp columns were shifted by the session as well.' : 'No row near any of the three times: check the time you noted, and the timezone of the staging server.');
        $this->components->error("Canary: no audit row within 3 minutes of {$manilaTime}. {$hint}");

        return 1;
    }
}
