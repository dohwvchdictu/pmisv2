<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Bidding statuses get the Active / Inactive flag every other lookup table
 * has: records are never deleted, only deactivated. Additive only; existing
 * rows start active, and PMIS v1 ignores the column.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasColumn('bidding_status', 'is_active')) {
            return;
        }

        Schema::table('bidding_status', function (Blueprint $table): void {
            $table->boolean('is_active')->default(true)->after('name');
        });
    }

    public function down(): void
    {
        Schema::table('bidding_status', function (Blueprint $table): void {
            $table->dropColumn('is_active');
        });
    }
};
