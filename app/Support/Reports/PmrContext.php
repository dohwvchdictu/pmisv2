<?php

namespace App\Support\Reports;

use App\Models\BidSchedule;
use App\Models\PmuPo;
use App\Models\PrSvp;
use App\Models\Supply;
use Illuminate\Support\Collection;

/**
 * The lookups a PMR row reads (v1's $bidScheduleMap, $prSvpMap, $pmuPoMap
 * and $supplyMap), keyed as v1 keys them.
 */
final readonly class PmrContext
{
    /**
     * @param  Collection<array-key, \Illuminate\Database\Eloquent\Collection<array-key, BidSchedule>>  $bids  "procID_mopUid" => bidding_number => schedule
     * @param  Collection<string, PrSvp>  $svps  "procID_mopUid" => SVP row
     * @param  Collection<string, PmuPo>  $pos  ref_id => PMU PO
     * @param  Collection<string, Supply>  $supplies  PO / Contract No. => Supply
     */
    public function __construct(
        public Collection $bids,
        public Collection $svps,
        public Collection $pos,
        public Collection $supplies,
    ) {}
}
