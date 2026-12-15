<?php

use App\Models\Export;
use Illuminate\Support\Facades\Schedule;

// Delete exports (rows and files) older than Export::KEEP_DAYS.
Schedule::command('model:prune', ['--model' => [Export::class]])->dailyAt('01:00');
