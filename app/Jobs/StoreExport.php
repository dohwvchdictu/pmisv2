<?php

namespace App\Jobs;

use App\Models\Export as ExportRecord;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Maatwebsite\Excel\Concerns\Export;
use Maatwebsite\Excel\Facades\Excel;
use Throwable;

/**
 * Builds a whole Excel file in one background job, for reports that cannot
 * be written in chunks (their totals or layout need every row first), and
 * records the result on the `exports` row.
 */
class StoreExport implements ShouldQueue
{
    use Queueable;

    /** A large report may take a while. */
    public int $timeout = 600;

    public int $tries = 1;

    public function __construct(
        public readonly int $exportId,
        public readonly Export $export,
        public readonly string $path,
        public readonly string $disk,
    ) {}

    public function handle(): void
    {
        ExportRecord::query()->whereKey($this->exportId)->update(['status' => ExportRecord::PROCESSING, 'started_at' => now()]);

        Excel::store($this->export, $this->path, $this->disk);

        ExportRecord::query()->whereKey($this->exportId)->update(['status' => ExportRecord::COMPLETED, 'finished_at' => now()]);
    }

    public function failed(Throwable $exception): void
    {
        ExportRecord::query()->whereKey($this->exportId)->update([
            'status' => ExportRecord::FAILED,
            'error' => mb_substr($exception->getMessage(), 0, 1000),
            'finished_at' => now(),
        ]);
    }
}
