<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\MorphTo;

#[Fillable(['schedule_for_procurement_id', 'itemable_type', 'itemable_UID'])]
#[Table(name: 'schedule_procurement_items')]
class ScheduleForProcurementItems extends Model
{
    /**
     * @return BelongsTo<ScheduleForProcurement, $this>
     */
    public function schedule(): BelongsTo
    {
        return $this->belongsTo(ScheduleForProcurement::class);
    }

    /**
     * @return MorphTo<Model, $this>
     */
    public function itemable(): MorphTo
    {
        return $this->morphTo();
    }
}
