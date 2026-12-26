<?php

namespace App\Jobs;

use App\Support\SystemStatus;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Queue\Attributes\UniqueFor;

/** Shows the queue worker is alive. Unique, so a stopped worker does not pile them up. */
#[UniqueFor(3600)]
final class QueueHeartbeat implements ShouldBeUnique, ShouldQueue
{
    use Queueable;

    public function handle(): void
    {
        SystemStatus::beat(SystemStatus::QUEUE_HEARTBEAT);
    }
}
