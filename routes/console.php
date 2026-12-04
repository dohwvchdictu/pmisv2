<?php

use App\Models\Export;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function (): void {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Delete exports (rows and files) older than Export::KEEP_DAYS.
Schedule::command('model:prune', ['--model' => [Export::class]])->dailyAt('01:00');
