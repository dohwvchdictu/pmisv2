<?php

namespace App\Models;

use Database\Factories\RemarksFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['remarks', 'slug', 'is_active'])]
class Remarks extends Model
{
    /** @use HasFactory<RemarksFactory> */
    use HasFactory;

    /**
     * @return HasMany<Procurement, $this>
     */
    public function procurements(): HasMany
    {
        return $this->hasMany(Procurement::class);
    }
}
