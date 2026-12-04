<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\MorphTo;

#[Fillable([
    'mop_group_ref',
    'procurable_type',
    'procurable_id',
    'mode_of_procurement_id',
    'original_mode_of_procurement_id',
    'current_mode_of_procurement_id',
    'mode_order',
    'uid',
])]
class Mop extends Model
{
    protected static function boot()
    {
        parent::boot();

        static::creating(function ($mop): void {
            // Step 1: Default original_mode_of_procurement_id
            $mop->original_mode_of_procurement_id ??= $mop->mode_of_procurement_id
                ?? $mop->current_mode_of_procurement_id;

            // Step 2: Default current_mode_of_procurement_id
            $mop->current_mode_of_procurement_id ??= $mop->mode_of_procurement_id
                ?? $mop->original_mode_of_procurement_id;

            // Step 3: Generate stable UID (Option B)
            if (empty($mop->uid)) {
                $modeId = $mop->original_mode_of_procurement_id ?? '0';
                $order = $mop->mode_order ?? (static::query()->count() + 1);
                $mop->uid = sprintf('MOP-%s-%s', $modeId, $order);
            }
        });

        static::updating(function ($mop): void {
            // Detect mode change
            if ($mop->isDirty('current_mode_of_procurement_id')) {
                $old = $mop->getOriginal('current_mode_of_procurement_id');
                $new = $mop->current_mode_of_procurement_id;

                // Optional: Log to mode change table
                if (class_exists(MopModeChange::class)) {
                    MopModeChange::create([
                        'mop_id' => $mop->id,
                        'old_mode_id' => $old,
                        'new_mode_id' => $new,
                        'changed_by' => auth()->id(),
                    ]);
                }
            }
        });
    }

    /*
    |--------------------------------------------------------------------------
    | Relationships
    |--------------------------------------------------------------------------
    */

    // Polymorphic link to Procurement or PrItem
    /**
     * @return MorphTo<Model, $this>
     */
    public function procurable(): MorphTo
    {
        return $this->morphTo();
    }

    // Mode details
    /**
     * @return BelongsTo<ModeOfProcurement, $this>
     */
    public function modeDetails(): BelongsTo
    {
        return $this->belongsTo(ModeOfProcurement::class, 'mode_of_procurement_id');
    }

    // Original mode
    /**
     * @return BelongsTo<ModeOfProcurement, $this>
     */
    public function originalMode(): BelongsTo
    {
        return $this->belongsTo(ModeOfProcurement::class, 'original_mode_of_procurement_id');
    }

    // Current mode
    /**
     * @return BelongsTo<ModeOfProcurement, $this>
     */
    public function currentMode(): BelongsTo
    {
        return $this->belongsTo(ModeOfProcurement::class, 'current_mode_of_procurement_id');
    }

    /**
     * @return HasMany<BidSchedule, $this>
     */
    public function bidSchedules(): HasMany
    {
        return $this->hasMany(BidSchedule::class, 'mop_uid', 'uid');
    }

    /**
     * @return HasMany<NtfBidSchedule, $this>
     */
    public function ntfBidSchedules(): HasMany
    {
        return $this->hasMany(NtfBidSchedule::class, 'mop_uid', 'uid');
    }

    /**
     * @return HasMany<PrSvp, $this>
     */
    public function svpDetails(): HasMany
    {
        return $this->hasMany(PrSvp::class, 'mop_uid', 'uid');
    }

    protected function casts(): array
    {
        return [
            'mode_order' => 'integer',
        ];
    }
}
