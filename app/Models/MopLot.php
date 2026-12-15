<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use OwenIt\Auditing\Contracts\Auditable;

#[Fillable([
    'procID',
    'uid',
    'mode_of_procurement_id',
    'mode_order',
])]
#[Table(name: 'mop_lot')]
class MopLot extends Model implements Auditable
{
    use \OwenIt\Auditing\Auditable;

    /** @var list<string> */
    protected $auditInclude = [
        'procID',
        'uid',
        'mode_of_procurement_id',
        'mode_order',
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
        return $this->belongsTo(Procurement::class, 'procID', 'procID');
    }

    /**
     * @return BelongsTo<ModeOfProcurement, $this>
     */
    public function modeOfProcurement(): BelongsTo
    {
        return $this->belongsTo(ModeOfProcurement::class, 'mode_of_procurement_id');
    }

    /**
     * @return HasMany<BidSchedule, $this>
     */
    public function bidSchedules(): HasMany
    {
        return $this->hasMany(BidSchedule::class, 'procID', 'procID');
    }

    /**
     * @return HasMany<NtfBidSchedule, $this>
     */
    public function ntfBidSchedules(): HasMany
    {
        return $this->hasMany(NtfBidSchedule::class, 'procID', 'procID');
    }

    /**
     * @return HasOne<PrSvp, $this>
     */
    public function prSvp(): HasOne
    {
        return $this->hasOne(PrSvp::class, 'procID', 'procID');
    }
}
