<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['name', 'slug', 'is_active'])]
class FundSourceGroup extends Model
{
    /**
     * @return HasMany<FundSource, $this>
     */
    public function fundSources(): HasMany
    {
        return $this->hasMany(FundSource::class);
    }
}
