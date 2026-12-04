<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['fundsources', 'fund_source_group_id', 'slug', 'is_active'])]
class FundSource extends Model
{
    /**
     * @return BelongsTo<FundSourceGroup, $this>
     */
    public function fundSourceGroup(): BelongsTo
    {
        return $this->belongsTo(FundSourceGroup::class);
    }

    /**
     * @return HasMany<Procurement, $this>
     */
    public function procurements(): HasMany
    {
        return $this->hasMany(Procurement::class);
    }
}
