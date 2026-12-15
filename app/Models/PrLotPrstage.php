<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use OwenIt\Auditing\Contracts\Auditable;

#[Fillable([
    'procID',
    'pr_stage_id',
    'stage_history',
    'actual_date_forwarded',
])]
#[Table(name: 'pr_lot_prstage')]
class PrLotPrstage extends Model implements Auditable
{
    use \OwenIt\Auditing\Auditable;

    /** @var list<string> */
    protected $auditInclude = [
        'procID',
        'pr_stage_id',
        'stage_history',
        'actual_date_forwarded',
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

    // Change this to SINGULAR to match your blade
    /**
     * @return BelongsTo<ProcurementStage, $this>
     */
    public function procurementStage(): BelongsTo
    {
        return $this->belongsTo(ProcurementStage::class, 'pr_stage_id', 'id');
    }
}
