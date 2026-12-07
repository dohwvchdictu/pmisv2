<?php

namespace App\Queries;

use App\Models\Procurement;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

/**
 * v1 App\Livewire\Reports\BacPrsReceivedPage / BacPrsReceivedBPage (and
 * their exports): the PRs of one category (A = BAC type 1, B = BAC type 2)
 * by date received, newest first.
 */
final class BacPrsReceivedIndexQuery
{
    public const array CATEGORIES = ['A' => 1, 'B' => 2];

    private const array WITH = [
        'currentPrStage.procurementStage',
        'division',
        'clusterCommittee',
        'category.bacType',
        'fundSource.fundSourceGroup',
        'endUser',
        'mopLots.modeOfProcurement',
        'currentLotRemark.remark',
        'postProcurement.supplier',
        'postProcurement.pmu',
        'pr_items.mopItems.modeOfProcurement',
        'pr_items.prstage.stage',
        'pr_items.currentItemRemark.remark',
        'pr_items.postProcurement.supplier',
        'pr_items.postProcurement.pmu',
    ];

    /**
     * @param  array{category: 'A'|'B', search?: string, from?: string|null, to?: string|null, mode?: int|null, cluster?: int|null, stage?: int|null, fund_source?: int|null, fund_source_group?: int|null, remark?: int|null}  $filters
     * @param  bool  $export  v1's exports drop the page's Per Lot limit on the Remarks filter
     * @return Builder<Procurement>
     */
    public static function make(array $filters, bool $export = false): Builder
    {
        $catB = $filters['category'] === 'B';
        $search = trim((string) ($filters['search'] ?? ''));
        $from = $filters['from'] ?? null;
        $to = $filters['to'] ?? null;
        $mode = $filters['mode'] ?? null;
        $stage = $filters['stage'] ?? null;
        $remark = $filters['remark'] ?? null;

        return Procurement::query()
            ->with(self::WITH)
            ->whereHas('category', fn (Builder $q) => $q->where('bac_type_id', self::CATEGORIES[$filters['category']]))
            ->when($search !== '', function (Builder $q) use ($search): void {
                $term = '%'.$search.'%';
                $q->where(fn (Builder $q2) => $q2
                    ->where('pr_number', 'like', $term)
                    ->orWhere('procurement_program_project', 'like', $term));
            })
            // v1's Period Covered on date_receipt.
            ->when($from && $to, fn (Builder $q) => $q->whereBetween('date_receipt', [$from, $to]))
            ->when($from && ! $to, fn (Builder $q) => $q->whereDate('date_receipt', '>=', (string) $from))
            ->when(! $from && $to, fn (Builder $q) => $q->whereDate('date_receipt', '<=', (string) $to))
            ->when($mode !== null, fn (Builder $q) => $q->where(function (Builder $q2) use ($mode, $catB): void {
                $q2->where('procurement_type', 'perLot')
                    ->whereHas('mopLots', fn (Builder $m) => $m
                        ->where('mode_of_procurement_id', $mode)
                        ->whereRaw('mode_order = (SELECT MAX(mode_order) FROM mop_lot WHERE procID = procurements.procID)'));
                // Category B also matches an item's latest mode.
                if ($catB) {
                    $q2->orWhere('procurement_type', 'perItem')
                        ->whereHas('pr_items.mopItems', fn (Builder $m) => $m
                            ->where('mode_of_procurement_id', $mode)
                            ->whereRaw('mode_order = (SELECT MAX(mode_order) FROM mop_item WHERE prItemID = pr_items.prItemID)'));
                }
            }))
            ->when($filters['cluster'] ?? null, fn (Builder $q, int $id) => $q->where('cluster_committees_id', $id))
            ->when($stage !== null && ! $catB, fn (Builder $q) => $q->whereHas('currentPrStage', fn (Builder $s) => $s->where('pr_stage_id', $stage)))
            // Category B: a Per Lot PR's stage, or any item's current stage.
            ->when($stage !== null && $catB, fn (Builder $q) => $q->where(fn (Builder $q2) => $q2
                ->where(fn (Builder $lot) => $lot
                    ->where('procurement_type', 'perLot')
                    ->whereHas('currentPrStage', fn (Builder $s) => $s->where('pr_stage_id', $stage)))
                ->orWhere(fn (Builder $items) => $items
                    ->where('procurement_type', 'perItem')
                    ->whereHas('pr_items', fn (Builder $i) => $i->whereHas('prstage', fn (Builder $s) => $s->where('pr_stage_id', $stage))))))
            ->when($filters['fund_source'] ?? null, fn (Builder $q, int $id) => $q->where('fund_source_id', $id))
            ->when($filters['fund_source_group'] ?? null, fn (Builder $q, int $id) => $q->whereHas('fundSource', fn (Builder $f) => $f->where('fund_source_group_id', $id)))
            // The PR's latest lot remark. The pages count Per Lot PRs only.
            ->when($remark !== null, fn (Builder $q) => $q
                ->unless($export, fn (Builder $q2) => $q2->where('procurement_type', 'perLot'))
                ->whereHas('prLotRemarks', fn (Builder $r) => $r
                    ->where('remarks_id', $remark)
                    ->whereRaw('remark_history = (SELECT MAX(remark_history) FROM pr_lot_remark WHERE procID = procurements.procID)')))
            ->orderByDesc('date_receipt')
            ->orderByDesc('procID');
    }

    /**
     * Category B's row count: one per Per Lot PR, one per item of a Per Item
     * PR, over the first $limit PRs of the query (all when null).
     *
     * @param  Builder<Procurement>  $query
     */
    public static function rowCount(Builder $query, ?int $limit = null): int
    {
        $prs = $query->clone()->setEagerLoads([])->select(['procurements.procID', 'procurements.procurement_type'])
            ->when($limit !== null, fn (Builder $q) => $q->limit((int) $limit));

        return (int) DB::query()->fromSub($prs->toBase(), 't')
            ->selectRaw("COALESCE(SUM(CASE WHEN t.procurement_type = 'perLot' THEN 1 ELSE (SELECT COUNT(*) FROM pr_items WHERE pr_items.procID = t.procID) END), 0) AS n")
            ->value('n');
    }
}
