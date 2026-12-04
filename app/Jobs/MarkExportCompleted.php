<?php

namespace App\Jobs;

use App\Models\Export;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

/**
 * Chained after a queued Excel export: the file is stored, so mark it ready.
 */
class MarkExportCompleted implements ShouldQueue
{
    use Queueable;

    public function __construct(public readonly int $exportId) {}

    public function handle(): void
    {
        Export::query()->whereKey($this->exportId)->update([
            'status' => Export::COMPLETED,
            'finished_at' => now(),
        ]);
    }
}
