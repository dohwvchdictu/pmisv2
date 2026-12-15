<?php

namespace App\Models;

use App\Support\SerializesLocalDates;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable([
    'ib_number',
    'opening_of_bids',
    'project_name',
    'is_framework',
    'status_id',
    'action_taken',
    'next_bidding_schedule',
    'google_drive_link',
    'ABC',
    'two_percent',
    'five_percent',
    'thirty_percent',
])]
#[Table(name: 'schedule_for_pr')]
class ScheduleForProcurement extends Model
{
    use SerializesLocalDates;

    #[\Override]
    protected $guarded = [];

    /**
     * @return BelongsTo<BiddingStatus, $this>
     */
    public function biddingStatus(): BelongsTo
    {
        return $this->belongsTo(BiddingStatus::class, 'status_id');
    }

    /**
     * @return HasMany<ScheduleForProcurementItems, $this>
     */
    public function items(): HasMany
    {
        return $this->hasMany(ScheduleForProcurementItems::class);
    }

    protected function casts(): array
    {
        return [
            'opening_of_bids' => 'date',
            'is_framework' => 'boolean',
            'next_bidding_schedule' => 'date',
            'abc' => 'decimal:2',
        ];
    }
}
