<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;
use OwenIt\Auditing\Contracts\Auditable;

#[Fillable([
    'ref_id',
    'mop_uid',
    'uid',
    'bidding_number',
    'ib_number',
    'philgeps_posting_ref_no',
    'ads_post_ib',
    'pre_proc_conference',
    'list_invited_observers',
    'obsrvr_prebid_conf',
    'obsrvr_eligibility',
    'obsrvr_sub_open_of_bid',
    'obsrvr_bid',
    'obsrvr_post_qual',
    'pre_bid_conf',
    'eligibility_check',
    'sub_open_bids',
    'bid_evaluation_date',
    'post_qualification_date',
    'bidding_result',
    'resolution_number_mop',
])]
class BidSchedule extends Model implements Auditable
{
    use \OwenIt\Auditing\Auditable;
    use SoftDeletes;

    /** @var list<string> */
    protected $auditInclude = [
        'ref_id',
        'mop_uid',
        'uid',
        'ib_number',
        'philgeps_posting_ref_no',
        'ads_post_ib',
        'pre_proc_conference',
        'list_invited_observers',
        'obsrvr_prebid_conf',
        'obsrvr_eligibility',
        'obsrvr_sub_open_of_bid',
        'obsrvr_bid',
        'obsrvr_post_qual',
        'pre_bid_conf',
        'eligibility_check',
        'sub_open_bids',
        'bid_evaluation_date',
        'post_qualification_date',
        'bidding_number',
        'bidding_result',
        'resolution_number_mop',
    ];

    /** @var bool */
    protected $auditTimestamps = true;

    /** @var bool */
    protected $auditStrict = false;

    /**
     * @return BelongsTo<Procurement, $this>
     */
    public function procurement(): BelongsTo
    {
        return $this->belongsTo(Procurement::class, 'ref_id', 'procID');
    }
}
