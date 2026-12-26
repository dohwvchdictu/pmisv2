<?php

use App\Jobs\QueueHeartbeat;
use App\Models\Export;
use App\Support\DatabaseCache;
use App\Support\SystemStatus;
use Illuminate\Support\Facades\Schedule;

// Delete exports (rows and files) older than Export::KEEP_DAYS.
Schedule::command('model:prune', ['--model' => [Export::class]])->dailyAt('01:00');

// For Administrator > System Health: shows the scheduler and the queue worker are alive.
Schedule::call(fn () => SystemStatus::beat(SystemStatus::SCHEDULER_HEARTBEAT))->everyMinute()->name('heartbeat');
Schedule::job(new QueueHeartbeat)->everyMinute();

// Failed jobs are kept 30 days; expired rows of the database cache are removed.
Schedule::command('queue:prune-failed', ['--hours' => 720])->dailyAt('01:10');
Schedule::call(fn () => DatabaseCache::pruneExpired())->dailyAt('01:20')->name('prune-expired-cache');
