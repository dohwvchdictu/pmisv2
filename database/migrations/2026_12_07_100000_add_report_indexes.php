<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Indexes for the reports' and lists' lookups (Phase 8). Additive only, and
 * skipped where an index of that name already exists.
 *
 *   bid_schedules / pr_svps  the schedules of a PR's or item's chosen mode
 *                            (ref_id + mop_uid, and mop_uid alone)
 *   pr_items.procID          a PR's items (whereHas('pr_items'), joins)
 *   procurements             date received (PR's Received, Procurement
 *                            Status) and PR number (year prefix, sorting)
 *   pmu_po                   PO / Contract No. (Supply, PMR)
 *   post_procurements        Notice of Award number (PMU)
 *   pr_lot_remark            a PR's latest remark (procID + remark_history)
 */
return new class extends Migration
{
    /** table => [index name => columns] */
    private const array INDEXES = [
        'bid_schedules' => [
            'bid_schedules_ref_id_mop_uid_index' => ['ref_id', 'mop_uid'],
            'bid_schedules_mop_uid_index' => ['mop_uid'],
        ],
        'pr_svps' => [
            'pr_svps_ref_id_mop_uid_index' => ['ref_id', 'mop_uid'],
            'pr_svps_mop_uid_index' => ['mop_uid'],
        ],
        'pr_items' => [
            'pr_items_procid_index' => ['procID'],
        ],
        'procurements' => [
            'procurements_date_receipt_index' => ['date_receipt'],
            'procurements_pr_number_index' => ['pr_number'],
        ],
        'pmu_po' => [
            'pmu_po_po_contract_number_index' => ['po_contract_number'],
        ],
        'post_procurements' => [
            'post_procurements_notice_of_award_number_index' => ['notice_of_award_number'],
        ],
        'pr_lot_remark' => [
            'pr_lot_remark_procid_remark_history_index' => ['procID', 'remark_history'],
        ],
    ];

    public function up(): void
    {
        foreach (self::INDEXES as $table => $indexes) {
            foreach ($indexes as $name => $columns) {
                if (! Schema::hasIndex($table, $name)) {
                    Schema::table($table, fn (Blueprint $t) => $t->index($columns, $name));
                }
            }
        }
    }

    public function down(): void
    {
        foreach (self::INDEXES as $table => $indexes) {
            foreach (array_keys($indexes) as $name) {
                if (Schema::hasIndex($table, $name)) {
                    Schema::table($table, fn (Blueprint $t) => $t->dropIndex($name));
                }
            }
        }
    }
};
