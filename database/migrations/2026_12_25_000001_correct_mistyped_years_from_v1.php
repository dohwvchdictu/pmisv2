<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * PMIS v1 saved half-typed years (0026, 0206, 2925). Every year outside
 * 2000-2099 becomes 2026, month and day kept (user, 2026-12-25: they are all
 * 2026 dates).
 *
 * Left for a person to check: 0001-01-01, which looks like a placeholder, and
 * any record saved in 2027 or later, whose mistyped year may not be 2026.
 */
return new class extends Migration
{
    private const array COLUMNS = [
        'procurements' => ['date_receipt'],
        'bid_schedules' => ['pre_proc_conference', 'ads_post_ib', 'pre_bid_conf', 'eligibility_check', 'sub_open_bids', 'bid_evaluation_date', 'post_qualification_date'],
        'ntf_bid_schedules' => ['pre_proc_conference', 'ads_post_ib', 'pre_bid_conf', 'eligibility_check', 'sub_open_bids', 'ntf_bidding_date', 'canvass_date', 'date_returned_of_canvass', 'abstract_of_canvass_date'],
        'pr_svps' => ['ads_post_ib', 'canvass_date', 'date_returned_of_canvass', 'abstract_of_canvass_date'],
        'post_procurements' => ['resolution_award_date', 'notice_of_award', 'philgeps_posting_of_award', 'date_receipt_of_supplier_noa'],
        'pmu_po' => ['po_date_deadline', 'date_coa_stamped_received', 'date_po_receipt_by_supplier', 'po_date', 'contract_signing_date', 'notice_to_proceed_date'],
        'supply_po' => ['deadline', 'date_of_delivery', 'date_of_acceptance', 'delivery_completion', 'date_received_from_end_user', 'date_forwarded_to_budget'],
        'supplies' => ['date_forwarded', 'date_received'],
        'pmus' => ['date_forwarded', 'date_received'],
        'schedule_for_pr' => ['opening_of_bids', 'next_bidding_schedule'],
        'pr_lot_prstage' => ['actual_date_forwarded'],
        'pr_item_prstage' => ['actual_date_forwarded'],
    ];

    public function up(): void
    {
        DB::transaction(function (): void {
            foreach (self::COLUMNS as $table => $columns) {
                foreach ($columns as $column) {
                    DB::statement(<<<SQL
                        UPDATE `{$table}` SET `{$column}` = `{$column}` + INTERVAL (2026 - YEAR(`{$column}`)) YEAR
                        WHERE YEAR(`{$column}`) NOT BETWEEN 2000 AND 2099
                            AND DATE(`{$column}`) <> '0001-01-01'
                            AND (updated_at IS NULL OR updated_at < '2027-01-01')
                        SQL);
                }
            }
        });
    }

    /** The mistyped values are not kept: restore a backup to get them back. */
    public function down(): void {}
};
