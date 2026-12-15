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
#[Signature('manila:verify {file : The baseline JSON from manila:baseline} {--canary= : Manila clock time of a change made in PMIS v1 before the shift, e.g. "2026-12-15 15:42"}')]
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

        // 1. The shift ran exactly once.
        $marker = StoredTimeColumns::markerExists() ? DB::table(StoredTimeColumns::MARKER_TABLE)->get() : collect();
        if ($marker->count() === 1) {
            $this->components->info('Marker: the shift ran once ('.$marker->first()->columns.' columns).');
        } else {
            $this->components->error('Marker rows: '.$marker->count().' (expected 1).');
            $failed++;
        }

        // 2. Sample rows are exactly +8 hours, NULL stays NULL.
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
                    $expected = Date::parse($value)->addHours(StoredTimeColumns::SHIFT_HOURS)->format('Y-m-d H:i:s');
                    if ($now !== $expected) {
                        $this->problem($bad, "{$table}.{$column} (pk {$old[$sample['pk']]}): was {$value}, now ".($now ?? 'missing').", expected {$expected}");
                    }
                }
            }
        }
        $bad === 0
            ? $this->components->info("Samples: {$checked} values are exactly +8 hours; {$nulls} NULLs stayed NULL.")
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

        // 4. Canary: a change made in v1 at a noted Manila clock time must now show that time.
        if (($canary = (string) $this->option('canary')) !== '') {
            $failed += $this->canary($canary);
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

    private function canary(string $manilaTime): int
    {
        $at = Date::parse($manilaTime);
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
