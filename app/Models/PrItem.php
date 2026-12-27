<?php

namespace App\Models;

use Database\Factories\PrItemFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Attributes\WithoutIncrementing;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\Relations\MorphMany;
use Illuminate\Database\Eloquent\Relations\MorphPivot;
use Illuminate\Database\Eloquent\Relations\MorphToMany;
use OwenIt\Auditing\Contracts\Auditable;

#[Fillable([
    'procID',
    'prItemID',   // since you manually assign it
    'item_no',
    'description',
    'amount',
])]
#[Table(name: 'pr_items', key: 'prItemID', keyType: 'string')]
#[WithoutIncrementing]
class PrItem extends Model implements Auditable
{
    /** @use HasFactory<PrItemFactory> */
    use HasFactory;

    use \OwenIt\Auditing\Auditable;

    /** @var list<string> */
    protected $auditInclude = [
        'procID',
        'prItemID',
        'item_no',
        'description',
        'amount',
    ];

    /**
     * @return BelongsTo<Procurement, $this>
     */
    public function procurement(): BelongsTo
    {
        return $this->belongsTo(Procurement::class, 'procID', 'procID');
    }

    /**
     * @return HasOne<PrItemPrstage, $this>
     */
    public function prstage(): HasOne
    {
        return $this->hasOne(PrItemPrstage::class, 'prItemID', 'prItemID')
            ->latest('id'); // Get the most recently inserted stage record
    }

    /**
     * Compared as money: without it every save would see "100" as a change from
     * the stored "100.00", and record one for each untouched item.
     */
    protected function casts(): array
    {
        return ['amount' => 'decimal:2'];
    }

    /**
     * @return Attribute<string|null, never>
     */
    protected function stageName(): Attribute
    {
        return Attribute::make(get: fn () => $this->prstage?->stage?->procurementstage);
    }

    /**
     * @return MorphMany<Mop, $this>
     */
    public function mops(): MorphMany
    {
        return $this->morphMany(Mop::class, 'procurable', 'procurable_type', 'procurable_id', 'prItemID');
    }

    /**
     * @return HasMany<MopItem, $this>
     */
    public function mopItems(): HasMany
    {
        return $this->hasMany(MopItem::class, 'prItemID', 'prItemID');
    }

    /**
     * @return MorphToMany<MopGroup, $this, MorphPivot>
     */
    public function mopGroups(): MorphToMany
    {
        return $this->morphToMany(
            MopGroup::class,
            'biddable',
            'mop_group_items',
            'biddable_id',
            'mop_group_id',
            'prItemID'
        );
    }

    /**
     * @return MorphMany<ScheduleForProcurementItems, $this>
     */
    public function scheduleItems(): MorphMany
    {
        return $this->morphMany(ScheduleForProcurementItems::class, 'itemable', 'itemable_type', 'itemable_id', 'prItemID');
    }

    /**
     * @return HasOne<PrItemRemark, $this>
     */
    public function currentItemRemark(): HasOne
    {
        return $this->hasOne(PrItemRemark::class, 'prItemID', 'prItemID')
            ->latest('remark_history');
    }

    /**
     * @return HasOne<PostProcurement, $this>
     */
    public function postProcurement(): HasOne
    {
        return $this->hasOne(PostProcurement::class, 'ref_id', 'prItemID');
    }
}
