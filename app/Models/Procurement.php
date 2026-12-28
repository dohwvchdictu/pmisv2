<?php

namespace App\Models;

use Database\Factories\ProcurementFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\RouteKey;
use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Attributes\WithoutIncrementing;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\Relations\MorphMany;
use Illuminate\Database\Eloquent\Relations\MorphPivot;
use Illuminate\Database\Eloquent\Relations\MorphToMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Facades\DB;
use OwenIt\Auditing\Contracts\Auditable;

#[Fillable([
    'procID',
    'pr_number',
    'procurement_type',
    'procurement_program_project',
    'date_receipt',
    'dtrack_no',
    'unicode',
    'divisions_id',
    'cluster_committees_id',
    'category_id',
    'category_type_id',
    'bac_type_id',
    'venue_specific_id',
    'venue_province_huc_id',
    'category_venue',
    'approved_ppmp',
    'app_updated',
    'immediate_date_needed',
    'date_needed',
    'end_users_id',
    'early_procurement',
    'fund_source_id',
    'expense_class',
    'abc',
    'abc_50k',
])]
#[RouteKey('procID')]
#[WithoutIncrementing]
class Procurement extends Model implements Auditable
{
    public const string TYPE_LOCKED = 'Procurement Type can only be changed from Per Lot to Per Item, and not once the PR has been forwarded from the Mode of Procurement stage or has a purchase order.';

    public const string CONVERSION_STALE = 'The Mode of Procurement data changed while you were reviewing. Check what will be removed, then confirm again.';

    /** @use HasFactory<ProcurementFactory> */
    use HasFactory;

    use \OwenIt\Auditing\Auditable;
    use SoftDeletes;

    // Define string primary key
    #[\Override]
    protected $primaryKey = 'procID';

    #[\Override]
    protected $keyType = 'string';

    /** @var list<string> */
    protected $auditInclude = [
        'procID',
        'pr_number',
        'procurement_type',
        'procurement_program_project',
        'date_receipt',
        'dtrack_no',
        'unicode',
        'divisions_id',
        'cluster_committees_id',
        'category_id',
        'category_type_id',
        'bac_type_id',
        'venue_specific_id',
        'venue_province_huc_id',
        'category_venue',
        'approved_ppmp',
        'app_updated',
        'immediate_date_needed',
        'date_needed',
        'end_users_id',
        'early_procurement',
        'fund_source_id',
        'expense_class',
        'abc',
        'abc_50k',
    ];

    /** @var bool */
    protected $auditTimestamps = true;

    /** @var bool */
    protected $auditStrict = false;

    public function generateTags(): array
    {
        // (string): a null pr_number gives the same stored tags as in v1.
        return ['procurement', (string) $this->pr_number];
    }

    public static function generatePrNumber(bool $isAdvance = false): string
    {
        $year = $isAdvance ? now()->year + 1 : now()->year;

        return DB::transaction(function () use ($year): string {
            // Ensure the row exists
            DB::table('pr_counters')->updateOrInsert(
                ['year' => $year],
                ['last_number' => DB::raw('last_number')] // No change if it exists
            );

            // Lock the row for update
            $counter = DB::table('pr_counters')
                ->where('year', $year)
                ->lockForUpdate()
                ->first();

            // The row was ensured just above; this only guards the type.
            throw_if($counter === null, \RuntimeException::class, "pr_counters row for {$year} is missing.");

            // Numbers can also be typed by hand, which doesn't move the counter, so skip
            // any already taken (soft-deleted PRs keep theirs).
            $next = $counter->last_number;

            do {
                $number = sprintf('%s-%04d', $year, ++$next);
            } while (self::withTrashed()->where('pr_number', $number)->exists());

            DB::table('pr_counters')
                ->where('year', $year)
                ->update(['last_number' => $next]);

            return $number;
        });
    }

    /**
     * @return BelongsTo<Division, $this>
     */
    public function division(): BelongsTo
    {
        return $this->belongsTo(Division::class, 'divisions_id');
    }

    /**
     * @return BelongsTo<ClusterCommittee, $this>
     */
    public function clusterCommittee(): BelongsTo
    {
        return $this->belongsTo(ClusterCommittee::class, 'cluster_committees_id');
    }

    /**
     * @return BelongsTo<Category, $this>
     */
    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class, 'category_id');
    }

    /**
     * @return BelongsTo<CategoryType, $this>
     */
    public function categoryType(): BelongsTo
    {
        return $this->belongsTo(CategoryType::class, 'category_type_id');
    }

    /**
     * @return BelongsTo<BACType, $this>
     */
    public function bacType(): BelongsTo
    {
        return $this->belongsTo(BACType::class, 'bac_type_id');
    }

    /**
     * @return BelongsTo<VenueSpecific, $this>
     */
    public function venueSpecific(): BelongsTo
    {
        return $this->belongsTo(VenueSpecific::class, 'venue_specific_id');
    }

    /**
     * @return BelongsTo<ProvinceHuc, $this>
     */
    public function venueProvincesHUC(): BelongsTo
    {
        return $this->belongsTo(ProvinceHuc::class, 'venue_province_huc_id');
    }

    /**
     * @return BelongsTo<FundSource, $this>
     */
    public function fundSource(): BelongsTo
    {
        return $this->belongsTo(FundSource::class, 'fund_source_id');
    }

    /**
     * @return BelongsTo<ModeOfProcurement, $this>
     */
    public function modeOfProcurement(): BelongsTo
    {
        return $this->belongsTo(ModeOfProcurement::class, 'mode_of_procurement_id');
    }

    /**
     * @return BelongsTo<Supplier, $this>
     */
    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class, 'supplier_id');
    }

    /**
     * @return BelongsTo<ProcurementStage, $this>
     */
    public function procurementStage(): BelongsTo
    {
        return $this->belongsTo(ProcurementStage::class, 'procurement_stage_id');
    }

    /**
     * @return BelongsTo<Remarks, $this>
     */
    public function remarks(): BelongsTo
    {
        return $this->belongsTo(Remarks::class, 'remarks_id');
    }

    /**
     * @return BelongsTo<FundClass, $this>
     */
    public function fundClass(): BelongsTo
    {
        return $this->belongsTo(FundClass::class, 'fund_class_id');
    }

    /**
     * @return BelongsTo<EndUser, $this>
     */
    public function endUser(): BelongsTo
    {
        return $this->belongsTo(EndUser::class, 'end_users_id');
    }

    /**
     * @return HasMany<BidModeOfProcurement, $this>
     */
    public function bidModeOfProcurement(): HasMany
    {
        return $this->hasMany(BidModeOfProcurement::class, 'procID', 'procID');
    }

    /**
     * @return HasMany<BidSchedule, $this>
     */
    public function bidSchedules(): HasMany
    {
        return $this->hasMany(BidSchedule::class, 'procID', 'procID');
    }

    /**
     * @return HasOne<PostProcurement, $this>
     */
    public function postProcurement(): HasOne
    {
        return $this->hasOne(PostProcurement::class, 'ref_id', 'procID');
    }

    /**
     * @return HasMany<PrItem, $this>
     */
    public function pr_items(): HasMany
    {
        return $this->hasMany(PrItem::class, 'procID', 'procID');
    }

    /**
     * @return HasMany<MopLot, $this>
     */
    public function mopLots(): HasMany
    {
        return $this->hasMany(MopLot::class, 'procID', 'procID');
    }

    /**
     * @return HasMany<MopItem, $this>
     */
    public function mopItems(): HasMany
    {
        return $this->hasMany(MopItem::class, 'procID', 'procID');
    }

    /**
     * @return HasOne<PrLotPrstage, $this>
     */
    public function currentPrStage(): HasOne
    {
        return $this->hasOne(PrLotPrstage::class, 'procID', 'procID')->latest();
    }

    /**
     * @return HasMany<PrLotPrstage, $this>
     */
    public function prLotPrstages(): HasMany
    {
        return $this->hasMany(PrLotPrstage::class, 'procID', 'procID');
    }

    /**
     * @return HasMany<PrItemPrstage, $this>
     */
    public function prItemPrstages(): HasMany
    {
        return $this->hasMany(PrItemPrstage::class, 'procID', 'procID');
    }

    /**
     * @return HasOne<BACApprovedPR, $this>
     */
    public function bacApprovedPr(): HasOne
    {
        return $this->hasOne(BACApprovedPR::class, 'procID', 'procID');
    }

    /**
     * @return MorphMany<Mop, $this>
     */
    public function mops(): MorphMany
    {
        return $this->morphMany(Mop::class, 'procurable', 'procurable_type', 'procurable_id', 'procID');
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
            'procID'
        );
    }

    /**
     * @return MorphMany<ScheduleForProcurementItems, $this>
     */
    public function scheduleItems(): MorphMany
    {
        return $this->morphMany(ScheduleForProcurementItems::class, 'itemable', 'itemable_type', 'itemable_id', 'procID');
    }

    /**
     * @return HasOne<PrLotRemark, $this>
     */
    public function currentLotRemark(): HasOne
    {
        return $this->hasOne(PrLotRemark::class, 'procID', 'procID')
            ->latest('remark_history');
    }

    /**
     * @return HasMany<PrLotRemark, $this>
     */
    public function prLotRemarks(): HasMany
    {
        return $this->hasMany(PrLotRemark::class, 'procID', 'procID');
    }

    /**
     * Untouched: a Per Lot PR whose lot stage never moved off 1 and whose Mode of
     * Procurement is still the default seeded at creation. Converting it to Per
     * Item keeps its lot rows. Whether it may be converted at all is
     * canConvertWithReset(); the reverse direction is never allowed.
     */
    public function canConvertToPerItem(): bool
    {
        if ($this->procurement_type !== 'perLot') {
            return false;
        }

        // Stage must never have moved off 1 (also catches advance-then-revert)
        if ($this->prLotPrstages()->where('pr_stage_id', '!=', 1)->exists()) {
            return false;
        }

        // Per Lot supports multiple modes, so a second row means the MOP page was used
        if ($this->mopLots()->count() > 1) {
            return false;
        }

        return ! $this->mopLots()->where('mode_of_procurement_id', '!=', 1)->exists();
    }

    /**
     * Whether a Per Lot PR may become Per Item at all. It is refused once the lot
     * moved on: forwarded from the MOP stage, or purchase-order records exist for
     * it. One with Mode of Procurement data loses that data (DeleteLotMopData) so
     * it restarts as a fresh Per Item PR.
     */
    public function canConvertWithReset(): bool
    {
        if ($this->procurement_type !== 'perLot') {
            return false;
        }

        $forwarded = $this->prLotPrstages()
            ->where('pr_stage_id', 7)
            ->whereNotNull('actual_date_forwarded')
            ->exists();

        return ! $forwarded
            && ! PmuPo::query()->where('ref_id', $this->procID)->exists()
            && ! SupplyPo::query()->where('ref_id', $this->procID)->exists();
    }

    /** Convertible, but not silently: lot MOP data exists and would be deleted. */
    public function conversionNeedsConfirm(): bool
    {
        return $this->canConvertWithReset() && ! $this->canConvertToPerItem();
    }

    /**
     * What a conversion would delete, for the confirm dialog (rows per kind, zeros omitted).
     *
     * @return list<array{label: string, count: int}>
     */
    public function lotMopSummary(): array
    {
        $id = $this->procID;

        $counts = [
            'Modes of Procurement' => MopLot::query()->where('procID', $id)->count(),
            'Bidding schedules' => BidSchedule::query()->where('ref_id', $id)->count(),
            'NTF schedules' => NtfBidSchedule::query()->where('ref_id', $id)->count(),
            'SVP / canvass records' => PrSvp::query()->where('ref_id', $id)->count(),
            'Post-procurement (award) records' => PostProcurement::query()->where('ref_id', $id)->count(),
            'Stage history' => PrLotPrstage::query()->where('procID', $id)->count(),
            'Remarks' => PrLotRemark::query()->where('procID', $id)->count(),
        ];

        $rows = [];
        foreach ($counts as $label => $count) {
            if ($count > 0) {
                $rows[] = ['label' => $label, 'count' => $count];
            }
        }

        return $rows;
    }

    /**
     * A fingerprint of everything a conversion would delete. The form sends back
     * the one it showed; if the MOP page saved since, the conversion is refused.
     * Contents, not counts: an edited row must change it too.
     */
    public function conversionVersion(): string
    {
        $id = $this->procID;

        $queries = [
            MopLot::query()->where('procID', $id),
            BidSchedule::query()->where('ref_id', $id),
            NtfBidSchedule::query()->where('ref_id', $id),
            PrSvp::query()->where('ref_id', $id),
            PostProcurement::query()->where('ref_id', $id),
            PrLotPrstage::query()->where('procID', $id),
            PrLotRemark::query()->where('procID', $id),
        ];

        $rows = array_map(
            fn (Builder $query): array => $query->orderBy('id')->get()->map(fn (Model $row): array => $row->getAttributes())->all(),
            $queries,
        );

        return hash('sha256', serialize($rows));
    }

    /**
     * The Schedule for PR entries that list this PR as a lot.
     *
     * @return list<array{ib_number: string, project_name: string}>
     */
    public function lotSchedules(): array
    {
        return array_values(ScheduleForProcurement::query()
            ->whereHas('items', fn (Builder $q) => $q->where('itemable_type', 'perLot')->where('itemable_UID', $this->procID))
            ->orderBy('ib_number')
            ->get(['ib_number', 'project_name'])
            ->map(fn (ScheduleForProcurement $schedule): array => [
                'ib_number' => (string) $schedule->ib_number,
                'project_name' => (string) $schedule->project_name,
            ])->all());
    }

    /**
     * PRs whose current remark (the latest by remark_history) is the given
     * one: the lot's for Per Lot, any item's for Per Item. v1 also matched
     * past remarks.
     *
     * Converted PRs keep their pr_lot_remark rows as history, so matching on the
     * lot remark without checking the type would surface a Per Item PR under a
     * remark it no longer displays.
     *
     * @param  Builder<static>  $query
     * @return Builder<static>
     */
    #[Scope]
    protected function filterByRemark(Builder $query, int|string $remarksId): Builder
    {
        return $query->where(function (Builder $q) use ($remarksId): void {
            $q->where(function (Builder $lot) use ($remarksId): void {
                $lot->where('procurement_type', 'perLot')
                    ->whereHas('currentLotRemark', fn (Builder $s) => $this->latestRemarkIs($s, 'pr_lot_remark', 'procID', $remarksId));
            })->orWhere(function (Builder $item) use ($remarksId): void {
                $item->where('procurement_type', 'perItem')
                    ->whereHas('pr_items.currentItemRemark', fn (Builder $s) => $this->latestRemarkIs($s, 'pr_item_remark', 'prItemID', $remarksId));
            });
        });
    }

    /**
     * whereHas() ignores the relation's ordering, so rule out rows that a
     * newer one of the same owner replaced.
     *
     * @param  Builder<covariant Model>  $query
     */
    private function latestRemarkIs(Builder $query, string $table, string $owner, int|string $remarksId): void
    {
        $query->where("{$table}.remarks_id", $remarksId)
            ->whereNotExists(fn (\Illuminate\Database\Query\Builder $newer) => $newer
                ->from("{$table} as newer")
                ->whereColumn("newer.{$owner}", "{$table}.{$owner}")
                ->whereColumn('newer.remark_history', '>', "{$table}.remark_history"));
    }
}
