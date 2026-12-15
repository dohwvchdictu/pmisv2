<?php

namespace App\Models;

use App\Support\SerializesLocalDates;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'supply_id',
    'ref_id',
    'description',
    'deadline',
    'date_of_delivery',
    'date_of_acceptance',
    'delivery_completion',
    'date_received_from_end_user',
    'date_forwarded_to_budget',
])]
#[Table(name: 'supply_po')]
class SupplyPo extends Model
{
    use SerializesLocalDates;

    /**
     * @return BelongsTo<Supply, $this>
     */
    public function supply(): BelongsTo
    {
        return $this->belongsTo(Supply::class);
    }

    protected function casts(): array
    {
        return [
            'deadline' => 'date',
            'date_of_delivery' => 'date',
            'date_of_acceptance' => 'date',
            'delivery_completion' => 'date',
            'date_received_from_end_user' => 'datetime',
            'date_forwarded_to_budget' => 'datetime',
        ];
    }
}
