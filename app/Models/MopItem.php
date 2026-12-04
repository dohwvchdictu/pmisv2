<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use OwenIt\Auditing\Contracts\Auditable;

#[Fillable([
    'procID',
    'prItemID',
    'uid',
    'mode_of_procurement_id',
    'mode_order',
])]
#[Table(name: 'mop_item')]
class MopItem extends Model implements Auditable
{
    use \OwenIt\Auditing\Auditable;

    /** @var list<string> */
    protected $auditInclude = [
        'procID',
        'prItemID',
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
        return $this->belongsTo(Procurement::class, 'procID');
    }

    /**
     * @return BelongsTo<PrItem, $this>
     */
    public function item(): BelongsTo
    {
        return $this->belongsTo(PrItem::class, 'prItemID');
    }

    /**
     * @return BelongsTo<ModeOfProcurement, $this>
     */
    public function modeOfProcurement(): BelongsTo
    {
        return $this->belongsTo(ModeOfProcurement::class, 'mode_of_procurement_id');
    }
}
