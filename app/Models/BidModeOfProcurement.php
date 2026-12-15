<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

#[Fillable([
    'procID',
    'uid',
    'mode_of_procurement_id',
    'mode_order',
])]
#[Table(name: 'bid_mode_of_procurements')]
class BidModeOfProcurement extends Model
{
    use SoftDeletes;

    /**
     * Define the relationship with the ModeOfProcurement model
     *
     * @return BelongsTo<ModeOfProcurement, $this>
     */
    public function modeOfProcurement(): BelongsTo
    {
        return $this->belongsTo(ModeOfProcurement::class, 'mode_of_procurement_id');
    }

    /**
     * Define the relationship with the Procurement model (procID)
     *
     * @return BelongsTo<Procurement, $this>
     */
    public function procurement(): BelongsTo
    {
        return $this->belongsTo(Procurement::class, 'procID'); // Assuming 'procID' is the foreign key
    }
}
