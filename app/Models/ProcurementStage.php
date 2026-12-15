<?php

namespace App\Models;

use Database\Factories\ProcurementStageFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['procurementstage', 'slug', 'is_active'])]
class ProcurementStage extends Model
{
    /** @use HasFactory<ProcurementStageFactory> */
    use HasFactory;

    /**
     * @return HasMany<Procurement, $this>
     */
    public function procurements(): HasMany
    {
        return $this->hasMany(Procurement::class);
    }

    /**
     * @return HasMany<PrLotPrstage, $this>
     */
    public function prLotPrstages(): HasMany
    {
        return $this->hasMany(PrLotPrstage::class, 'pr_stage_id', 'id');
    }
}
