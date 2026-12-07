<?php

namespace App\Support\Reports;

use App\Models\BidSchedule;
use App\Models\PrSvp;
use App\Models\Supply;
use Illuminate\Support\Collection;

/**
 * The lookups a Procurement Status row reads: bid schedules and SVP rows by
 * "ref_mopUid", and Supply records by PO / Contract No.
 */
final readonly class StatusContext
{
    /**
     * @param  Collection<string, BidSchedule>  $bids
     * @param  Collection<string, PrSvp>  $svps
     * @param  Collection<string, Supply>  $supplies
     */
    public function __construct(
        public Collection $bids,
        public Collection $svps,
        public Collection $supplies,
    ) {}
}
