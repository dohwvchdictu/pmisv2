<?php

namespace App\Support\Reports;

use App\Models\BidSchedule;
use App\Models\PmuPo;
use Illuminate\Support\Collection;

/**
 * The lookups a PR's Received row reads: bid schedules by "ref_mopUid"
 * (ref = procID or prItemID) and PMU POs by ref_id.
 */
final readonly class PrsReceivedContext
{
    /**
     * @param  Collection<string, BidSchedule>  $bids
     * @param  Collection<string, PmuPo>  $pos
     */
    public function __construct(
        public Collection $bids,
        public Collection $pos,
    ) {}
}
