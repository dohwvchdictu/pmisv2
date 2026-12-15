<?php

namespace App\Actions\Procurements;

use App\Models\BidSchedule;
use App\Models\MopLot;
use App\Models\NtfBidSchedule;
use App\Models\PostProcurement;
use App\Models\PrLotPrstage;
use App\Models\PrLotRemark;
use App\Models\Procurement;
use App\Models\PrSvp;

/**
 * Clears a Per Lot PR's Mode of Procurement data when it is converted to Per
 * Item, so it starts over like a fresh Per Item PR. Every query is scoped to this
 * PR's id (mop_uid values like "MOP-1-1" repeat across PRs). The schedule, SVP and
 * award tables are soft-deleted by their models; the rest are plain deletes.
 *
 * Not touched: the PR's BAC approved PDF and its Schedule for PR rows (neither is MOP data).
 */
final class DeleteLotMopData
{
    /**
     * @return array<string, int> rows removed per table
     */
    public function handle(Procurement $procurement): array
    {
        $id = (string) $procurement->procID;

        return [
            'bid_schedules' => BidSchedule::query()->where('ref_id', $id)->delete(),
            'ntf_bid_schedules' => NtfBidSchedule::query()->where('ref_id', $id)->delete(),
            'pr_svps' => PrSvp::query()->where('ref_id', $id)->delete(),
            'post_procurements' => PostProcurement::query()->where('ref_id', $id)->delete(),
            'mop_lot' => MopLot::query()->where('procID', $id)->delete(),
            'pr_lot_prstage' => PrLotPrstage::query()->where('procID', $id)->delete(),
            'pr_lot_remark' => PrLotRemark::query()->where('procID', $id)->delete(),
        ];
    }
}
