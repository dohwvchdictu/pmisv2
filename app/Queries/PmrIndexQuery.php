<?php

namespace App\Queries;

use App\Models\MopLot;
use App\Models\Procurement;
use Illuminate\Database\Eloquent\Builder;

/**
 * v1 App\Livewire\Reports\PmrCatAPage / PmrCatBPage (and their exports):
 * the year's PRs of one category, by PR number. Category A is BAC type 1,
 * category B is BAC type 2.
 */
final class PmrIndexQuery
{
    public const array CATEGORIES = ['A' => 1, 'B' => 2];

    /** Relations both reports read, as v1 eager-loads them. */
    private const array WITH = [
        'currentPrStage.procurementStage',
        'division',
        'clusterCommittee',
        'category.bacType',
        'fundSource',
        'endUser',
        'venueSpecific',
        'venueProvincesHUC',
        'mopLots.modeOfProcurement',
        'currentLotRemark.remark',
        'postProcurement.supplier',
        'postProcurement.pmu',
    ];

    /** Category B also lists the items of Per Item PRs. */
    private const array ITEM_WITH = [
        'pr_items.mopItems.modeOfProcurement',
        'pr_items.prstage.stage',
        'pr_items.currentItemRemark.remark',
        'pr_items.postProcurement.supplier',
        'pr_items.postProcurement.pmu',
    ];

    /**
     * @param  array{category: 'A'|'B', search?: string, year?: int, cluster?: int|null, fund_source?: int|null, mode?: int|null}  $filters
     * @return Builder<Procurement>
     */
    public static function make(array $filters): Builder
    {
        $catB = $filters['category'] === 'B';
        $year = (int) ($filters['year'] ?? now()->year);
        $search = trim((string) ($filters['search'] ?? ''));
        $mode = $filters['mode'] ?? null;

        return Procurement::query()
            ->with($catB ? [...self::WITH, ...self::ITEM_WITH] : self::WITH)
            ->whereHas('category', fn (Builder $q) => $q->where('bac_type_id', self::CATEGORIES[$filters['category']]))
            ->where('pr_number', 'like', $year.'-%')
            ->when($search !== '', function (Builder $q) use ($search): void {
                $term = '%'.$search.'%';
                $q->where(fn (Builder $q2) => $q2
                    ->where('pr_number', 'like', $term)
                    ->orWhere('procurement_program_project', 'like', $term));
            })
            ->when($filters['cluster'] ?? null, fn (Builder $q, int $id) => $q->where('cluster_committees_id', $id))
            ->when($filters['fund_source'] ?? null, fn (Builder $q, int $id) => $q->where('fund_source_id', $id))
            ->when($mode !== null && ! $catB, fn (Builder $q) => $q->whereHas('mopLots', fn (Builder $m): Builder => self::latestLotMode($m, (int) $mode)))
            // Category B: a Per Lot PR by its latest mode, a Per Item PR by any item's latest mode.
            ->when($mode !== null && $catB, fn (Builder $q) => $q->where(fn (Builder $q2) => $q2
                ->where(fn (Builder $lot) => $lot
                    ->where('procurement_type', 'perLot')
                    ->whereHas('mopLots', fn (Builder $m): Builder => self::latestLotMode($m, (int) $mode)))
                ->orWhere(fn (Builder $items) => $items
                    ->where('procurement_type', '!=', 'perLot')
                    ->whereHas('pr_items.mopItems', fn (Builder $m) => $m
                        ->where('mode_of_procurement_id', $mode)
                        ->whereRaw('mode_order = (SELECT MAX(mode_order) FROM mop_item WHERE prItemID = pr_items.prItemID)')))))
            ->orderBy('pr_number')
            // Stable pages (and export chunks) when PR numbers repeat.
            ->orderBy('procID');
    }

    /**
     * v1: the PR's latest mode (highest mode_order) is the chosen one.
     *
     * @param  Builder<MopLot>  $mops
     * @return Builder<MopLot>
     */
    private static function latestLotMode(Builder $mops, int $mode): Builder
    {
        return $mops
            ->where('mode_of_procurement_id', $mode)
            ->whereRaw('mode_order = (SELECT MAX(mode_order) FROM mop_lot WHERE procID = procurements.procID)');
    }
}
