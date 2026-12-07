<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The supply detail columns that PMIS v1 added on 2026-04-13
 * (2026_04_13_000001_alter_supply_po_replace_batch_no_with_new_fields).
 *
 * A database where v1 already ran that migration has them and is left
 * alone. Elsewhere they are added. Additive only: v1's drop of batch_no and
 * soa_amount is not repeated.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('supply_po', function (Blueprint $table): void {
            if (! Schema::hasColumn('supply_po', 'description')) {
                $table->text('description')->nullable()->after('ref_id');
            }
            if (! Schema::hasColumn('supply_po', 'deadline')) {
                $table->date('deadline')->nullable()->after('description');
            }
            if (! Schema::hasColumn('supply_po', 'date_of_delivery')) {
                $table->date('date_of_delivery')->nullable()->after('deadline');
            }
            if (! Schema::hasColumn('supply_po', 'date_of_acceptance')) {
                $table->date('date_of_acceptance')->nullable()->after('date_of_delivery');
            }
        });
    }

    public function down(): void
    {
        // Shared with PMIS v1, which reads and writes these columns: never dropped from here.
    }
};
