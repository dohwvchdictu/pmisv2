<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use OwenIt\Auditing\Contracts\Auditable;

#[Fillable([
    'procID',
    'remarks_id',
    'notes',
    'remark_history',
])]
#[Table(name: 'pr_lot_remark')]
class PrLotRemark extends Model implements Auditable
{
    use \OwenIt\Auditing\Auditable;

    /** @var list<string> */
    protected $auditInclude = [
        'procID',
        'remarks_id',
        'notes',
        'remark_history',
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
     * @return BelongsTo<Remarks, $this>
     */
    public function remark(): BelongsTo
    {
        return $this->belongsTo(Remarks::class, 'remarks_id', 'id');
    }

    protected function casts(): array
    {
        return [
            'remark_history' => 'datetime',
        ];
    }
}
