<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Additive only: tracks queued Excel exports (status + file) per user.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('exports')) {
            return;
        }

        Schema::create('exports', function (Blueprint $table): void {
            $table->id();
            // No foreign key: `users` belongs to PMIS and stays untouched.
            $table->unsignedBigInteger('user_id')->index();
            $table->string('type', 100);
            $table->json('query')->nullable();
            $table->string('status', 20)->default('queued')->index();
            $table->unsignedInteger('row_count')->nullable();
            $table->string('disk', 50)->default('local');
            $table->string('file_path')->nullable();
            $table->string('file_name');
            $table->text('error')->nullable();
            $table->timestamp('started_at')->nullable();
            $table->timestamp('finished_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('exports');
    }
};
