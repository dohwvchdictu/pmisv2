<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Additive only: the HRIS refresh-token cookie of each signed-in HRIS user,
 * encrypted. Kept out of the Laravel session payload because the database
 * session driver rewrites the whole payload per request, which would let a
 * slow request overwrite a freshly rotated refresh token.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('hris_sessions')) {
            return;
        }

        Schema::create('hris_sessions', function (Blueprint $table): void {
            $table->id();
            // Random key kept in the Laravel session (its id changes on login).
            $table->string('token_key', 64)->unique();
            // No foreign key: `users` belongs to PMIS and stays untouched.
            $table->unsignedBigInteger('user_id')->index();
            $table->text('refresh_cookie');
            $table->timestamp('refreshed_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('hris_sessions');
    }
};
