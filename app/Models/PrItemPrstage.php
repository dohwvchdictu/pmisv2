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
    'pr_stage_id',
    'stage_history',
    'actual_date_forwarded',
])]
#[Table(name: 'pr_item_prstage', key: 'id')]
class PrItemPrstage extends Model implements Auditable
{
    use \OwenIt\Auditing\Auditable;

    /** @var list<string> */
    protected $auditInclude = [
        'procID',
        'prItemID',
        'pr_stage_id',
        'stage_history',
        'actual_date_forwarded',
    ];

    /** @var bool */
    protected $auditTimestamps = true;

    /** @var bool */
    protected $auditStrict = false;

    /**
     * @return BelongsTo<PrItem, $this>
     */
    public function item(): BelongsTo
    {
        return $this->belongsTo(PrItem::class, 'prItemID', 'prItemID');
    }

    /**
     * @return BelongsTo<ProcurementStage, $this>
     */
    public function stage(): BelongsTo
    {
        return $this->belongsTo(ProcurementStage::class, 'pr_stage_id', 'id');
    }
}
