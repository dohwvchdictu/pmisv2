<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The Audit Trail sorts and counts by date and action; the table only grows.
 * Additive, and skipped where an index of that name already exists.
 */
return new class extends Migration
{
    private const array INDEXES = [
        'audits_created_at_index' => ['created_at'],
        'audits_event_created_at_index' => ['event', 'created_at'],
    ];

    public function up(): void
    {
        foreach (self::INDEXES as $name => $columns) {
            if (! Schema::hasIndex('audits', $name)) {
                Schema::table('audits', fn (Blueprint $t) => $t->index($columns, $name));
            }
        }
    }

    public function down(): void
    {
        foreach (array_keys(self::INDEXES) as $name) {
            if (Schema::hasIndex('audits', $name)) {
                Schema::table('audits', fn (Blueprint $t) => $t->dropIndex($name));
            }
        }
    }
};
