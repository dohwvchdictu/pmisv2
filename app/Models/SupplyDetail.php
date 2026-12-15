<?php

namespace App\Models;

use App\Support\SerializesLocalDates;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'ref_id',
    'batch_no',
    'delivery_completion',
    'date_received_from_end_user',
    'soa_amount',
    'date_forwarded_to_budget',
])]
class SupplyDetail extends Model
{
    use SerializesLocalDates;

    /**
     * @return BelongsTo<Supply, $this>
     */
    public function supply(): BelongsTo
    {
        return $this->belongsTo(Supply::class, 'ref_id');
    }

    protected function casts(): array
    {
        return [
            'delivery_completion' => 'date',
            'date_received_from_end_user' => 'datetime',
            'soa_amount' => 'decimal:2',
            'date_forwarded_to_budget' => 'datetime',
        ];
    }
}
