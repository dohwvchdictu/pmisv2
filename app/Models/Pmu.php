<?php

namespace App\Models;

use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use OwenIt\Auditing\Contracts\Auditable;

/**
 * @property CarbonImmutable|null $date_forwarded
 */
#[Fillable([
    'notice_of_award_number',
    'date_forwarded',
    'date_received',
    'received_remarks',
])]
class Pmu extends Model implements Auditable
{
    use \OwenIt\Auditing\Auditable;
    use SoftDeletes;

    /** @var list<string> */
    protected $auditInclude = [
        'notice_of_award_number',
        'date_forwarded',
        'date_received',
        'received_remarks',
    ];

    /** @var bool */
    protected $auditTimestamps = true;

    /** @var bool */
    protected $auditStrict = false;

    public function generateTags(): array
    {
        return ['pmu', $this->notice_of_award_number];
    }

    // Get all procurements with this notice of award
    /**
     * @return HasMany<PostProcurement, $this>
     */
    public function procurements(): HasMany
    {
        return $this->hasMany(PostProcurement::class, 'notice_of_award_number', 'notice_of_award_number');
    }

    /**
     * @return HasMany<PmuPo, $this>
     */
    public function pmuPos(): HasMany
    {
        return $this->hasMany(PmuPo::class, 'pmu_id');
    }

    protected function casts(): array
    {
        return [
            'date_forwarded' => 'datetime',
            'date_received' => 'datetime',
        ];
    }
}
