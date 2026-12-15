<?php

namespace App\Models;

use Database\Factories\ModeOfProcurementFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['modeofprocurements', 'slug', 'is_active'])]
class ModeOfProcurement extends Model
{
    /** @use HasFactory<ModeOfProcurementFactory> */
    use HasFactory;

    /**
     * @return HasMany<Procurement, $this>
     */
    public function procurements(): HasMany
    {
        return $this->hasMany(Procurement::class);
    }

    /**
     * @return BelongsTo<BidModeOfProcurement, $this>
     */
    public function bidModeOfProcurements(): BelongsTo
    {
        return $this->belongsTo(BidModeOfProcurement::class, 'bid_mode_of_procurement_id');
    }
}
