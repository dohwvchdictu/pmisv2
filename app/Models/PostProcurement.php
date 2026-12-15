<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;
use OwenIt\Auditing\Contracts\Auditable;

#[Fillable([
    'ref_id',
    'resolution_award_number',
    'resolution_award_date',
    'notice_of_award_number',
    'notice_of_award',
    'philgeps_notice_of_award_no',
    'awarded_amount',
    'philgeps_posting_of_award',
    'supplier_id',
    'date_receipt_of_supplier_noa',
])]
class PostProcurement extends Model implements Auditable
{
    use \OwenIt\Auditing\Auditable;
    use SoftDeletes;

    /** @var list<string> */
    protected $auditInclude = [
        'ref_id',
        'resolution_award_number',
        'resolution_award_date',
        'notice_of_award_number',
        'notice_of_award',
        'philgeps_notice_of_award_no',
        'awarded_amount',
        'philgeps_posting_of_award',
        'supplier_id',
        'date_receipt_of_supplier_noa',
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

    /**
     * @return BelongsTo<Supplier, $this>
     */
    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class, 'supplier_id');
    }

    /**
     * @return HasOne<Pmu, $this>
     */
    public function pmu(): HasOne
    {
        return $this->hasOne(Pmu::class, 'notice_of_award_number', 'notice_of_award_number');
    }
}
