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
    'philgeps_posting_ref_no',
    'ads_post_ib',
    'resolution_number_mop',
    'rfq_no',
    'canvass_date',
    'date_returned_of_canvass',
    'abstract_of_canvass_date',
])]
class PrSvp extends Model implements Auditable
{
    use \OwenIt\Auditing\Auditable;
    use SoftDeletes;

    /** @var list<string> */
    protected $auditInclude = [
        'ref_id',
        'mop_uid',
        'uid',
        'philgeps_posting_ref_no',
        'ads_post_ib',
        'resolution_number_mop',
        'rfq_no',
        'canvass_date',
        'date_returned_of_canvass',
        'abstract_of_canvass_date',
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
