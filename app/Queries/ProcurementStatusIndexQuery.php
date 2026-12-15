<?php

namespace App\Queries;

use App\Models\Procurement;
use Illuminate\Database\Eloquent\Builder;

/**
 * v1 App\Livewire\Reports\ProcurementStatusPage (and ProcurementStatusExport):
 * the PRs of the year received from January of the previous year to the end
 * of the chosen quarter, newest first, in v1's sections:
 *
 *   completed    reached stage 7 (Forwarded to PMU) and awarded by the end
 *                of the quarter (Per Item: any item)
 *   ongoing      Per Lot: never reached stage 7; Per Item: has an item with
 *                no stage 7 (mixed PRs are listed in both sections)
 *   ongoing_all  the on-going total's PRs: never reached stage 7 at all
 */
final class ProcurementStatusIndexQuery
{
    private const array QUARTER_END = [1 => '03-31', 2 => '06-30', 3 => '09-30', 4 => '12-31'];

    private const array WITH = [
        'category',
        'clusterCommittee',
        'fundSource',
        'currentPrStage',
        'mopLots.modeOfProcurement',
        'pr_items.prstage',
        'pr_items.mopItems.modeOfProcurement',
        'pr_items.postProcurement.pmu.pmuPos',
        'postProcurement.pmu.pmuPos',
    ];

    /**
     * @param  array{year: int, quarter: int, search?: string, end_user?: string, fund_source?: string, category?: string}  $filters
     * @param  'completed'|'ongoing'|'ongoing_all'  $section
     * @return Builder<Procurement>
     */
    public static function make(array $filters, string $section): Builder
    {
        [$start, $end] = self::dates($filters['year'], $filters['quarter']);

        $query = Procurement::query()
            ->whereBetween('date_receipt', [$start, $end])
            ->where('pr_number', 'like', $filters['year'].'-%');

        match ($section) {
            'completed' => $query->with(self::WITH)->where(fn (Builder $q) => $q
                ->where(fn (Builder $lot) => $lot
                    ->where('procurement_type', 'perLot')
                    ->whereHas('prLotPrstages', fn (Builder $s) => $s->where('pr_stage_id', 7))
                    ->whereHas('postProcurement', fn (Builder $p) => $p->where('notice_of_award', '<=', $end)))
                ->orWhere(fn (Builder $items) => $items
                    ->where('procurement_type', '!=', 'perLot')
                    ->whereHas('prItemPrstages', fn (Builder $s) => $s->where('pr_stage_id', 7))
                    ->whereHas('pr_items.postProcurement', fn (Builder $p) => $p->where('notice_of_award', '<=', $end)))),
            'ongoing' => $query->with(self::WITH)->where(fn (Builder $q) => $q
                ->where(fn (Builder $lot) => $lot
                    ->where('procurement_type', 'perLot')
                    ->whereDoesntHave('prLotPrstages', fn (Builder $s) => $s->where('pr_stage_id', 7)))
                ->orWhere(fn (Builder $items) => $items
                    ->where('procurement_type', '!=', 'perLot')
                    ->whereHas('pr_items', fn (Builder $i) => $i->whereDoesntHave('prstage', fn (Builder $s) => $s->where('pr_stage_id', 7))))),
            'ongoing_all' => $query->with('pr_items')->where(fn (Builder $q) => $q
                ->where(fn (Builder $lot) => $lot
                    ->where('procurement_type', 'perLot')
                    ->whereDoesntHave('prLotPrstages', fn (Builder $s) => $s->where('pr_stage_id', 7)))
                ->orWhere(fn (Builder $items) => $items
                    ->where('procurement_type', '!=', 'perLot')
                    ->whereDoesntHave('prItemPrstages', fn (Builder $s) => $s->where('pr_stage_id', 7)))),
        };

        $search = trim((string) ($filters['search'] ?? ''));
        // v1 filters by name, not id.
        $endUser = $filters['end_user'] ?? '';
        $fundSource = $filters['fund_source'] ?? '';
        $category = $filters['category'] ?? '';

        return $query
            ->when($search !== '', function (Builder $q) use ($search): void {
                $term = '%'.$search.'%';
                $q->where(fn (Builder $q2) => $q2
                    ->where('pr_number', 'like', $term)
                    ->orWhere('procurement_program_project', 'like', $term));
            })
            ->when($endUser !== '', fn (Builder $q) => $q->whereHas('clusterCommittee', fn (Builder $c) => $c->where('clustercommittee', $endUser)))
            ->when($fundSource !== '', fn (Builder $q) => $q->whereHas('fundSource', fn (Builder $f) => $f->where('fundsources', $fundSource)))
            ->when($category !== '', fn (Builder $q) => $q->whereHas('category', fn (Builder $c) => $c->where('category', $category)))
            ->orderByDesc('date_receipt')
            ->orderByDesc('procID');
    }

    /**
     * v1 getQuarterDates(): January 1 of the previous year to the end of the quarter.
     *
     * @return array{0: string, 1: string}
     */
    public static function dates(int $year, int $quarter): array
    {
        return [($year - 1).'-01-01', $year.'-'.(self::QUARTER_END[$quarter] ?? '12-31')];
    }
}
