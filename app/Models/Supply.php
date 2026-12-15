<?php

namespace App\Models;

use App\Support\SerializesLocalDates;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable([
    'po_contract_number',
    'date_forwarded',
    'date_received',
    'remarks',
])]
class Supply extends Model
{
    use SerializesLocalDates;

    /**
     * @return HasMany<SupplyDetail, $this>
     */
    public function details(): HasMany
    {
        return $this->hasMany(SupplyDetail::class, 'ref_id');
    }

    /**
     * @return HasMany<SupplyPo, $this>
     */
    public function supplyPos(): HasMany
    {
        return $this->hasMany(SupplyPo::class);
    }

    protected function casts(): array
    {
        return [
            'date_forwarded' => 'date',
            'date_received' => 'date',
        ];
    }
}
