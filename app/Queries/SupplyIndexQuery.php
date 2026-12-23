<?php

namespace App\Queries;

use App\Models\Supply;
use Closure;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Query\Builder as QueryBuilder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\DB;

/**
 * v1 App\Livewire\Supply\SupplyIndexPage (and SupplyEditPage's linked rows).
 *
 * A Supply record is one PO / Contract No. It is listed once at least one
 * live PMU PO with that number has reached stage 14 "Forwarded to Supply",
 * per lot (pr_lot_prstage) or per item (pr_item_prstage).
 */
final class SupplyIndexQuery
{
    public const int STAGE = 14;

    /** The calendar users see; the database stores UTC. */
    public const string TIMEZONE = 'Asia/Manila';

    public const array PER_PAGE_OPTIONS = [5, 10, 25, 50];

    public const int DEFAULT_PER_PAGE = 10;

    /** Sortable columns: the table's column id => the query column. */
    private const array SORTS = [
        'po_contract_number' => 'supplies.po_contract_number',
        'forwarded_at' => 'forwarded_to_supply_at',
        'date_received' => 'supplies.date_received',
    ];

    /**
     * Pending (no date_received) or received records, with the latest PMU
     * "forwarded to supply" time, searched by PO / Contract No. or remarks.
     * `$from` / `$to` (Y-m-d, both included) filter the tab's own date: Date
     * Received, or for Pending the forwarded time on the Manila calendar.
     *
     * @return Builder<Supply>
     */
    public static function make(string $search, bool $received, ?string $sort = null, ?string $from = null, ?string $to = null): Builder
    {
        $query = Supply::query()
            ->select('supplies.*')
            ->selectSub(self::latestForwarded(), 'forwarded_to_supply_at')
            ->whereExists(fn (QueryBuilder $q) => $q->selectRaw('1')
                ->from('pmu_po')
                ->whereColumn('pmu_po.po_contract_number', 'supplies.po_contract_number')
                ->whereNull('pmu_po.deleted_at')
                ->where(fn (QueryBuilder $q2) => $q2
                    ->whereExists(fn (QueryBuilder $q3) => $q3->selectRaw('1')
                        ->from('pr_lot_prstage')
                        ->whereColumn('pr_lot_prstage.procID', 'pmu_po.ref_id')
                        ->where('pr_lot_prstage.pr_stage_id', self::STAGE))
                    ->orWhereExists(fn (QueryBuilder $q3) => $q3->selectRaw('1')
                        ->from('pr_item_prstage')
                        ->whereColumn('pr_item_prstage.prItemID', 'pmu_po.ref_id')
                        ->where('pr_item_prstage.pr_stage_id', self::STAGE))))
            ->when($search !== '', function (Builder $q) use ($search): void {
                $like = '%'.$search.'%';
                $q->where(fn (Builder $q2) => $q2
                    ->where('supplies.po_contract_number', 'like', $like)
                    ->orWhere('supplies.remarks', 'like', $like));
            });

        if ($received) {
            $query->when($from, fn (Builder $q) => $q->where('supplies.date_received', '>=', $from))
                ->when($to, fn (Builder $q) => $q->where('supplies.date_received', '<=', $to));
        } else {
            $query->when($from, fn (Builder $q) => $q->where(self::latestForwarded(), '>=', self::manilaMidnight((string) $from)))
                ->when($to, fn (Builder $q) => $q->where(self::latestForwarded(), '<', self::manilaMidnight((string) $to, addDays: 1)));
        }

        $column = self::SORTS[ltrim((string) $sort, '-')] ?? null;
        if ($column !== null) {
            return ($received ? $query->whereNotNull('supplies.date_received') : $query->whereNull('supplies.date_received'))
                ->orderBy($column, str_starts_with((string) $sort, '-') ? 'desc' : 'asc')
                ->orderByDesc('supplies.id');
        }

        return $received
            ? $query->whereNotNull('supplies.date_received')->orderByDesc('supplies.date_received')->orderByDesc('supplies.id')
            : $query->whereNull('supplies.date_received')->latest('forwarded_to_supply_at')->orderByDesc('supplies.id');
    }

    /** The list row's latest PMU "forwarded to supply" time (UTC), as a subquery. */
    private static function latestForwarded(): Closure
    {
        return fn (QueryBuilder $q) => $q->from('pmu_po')
            ->selectRaw('MAX(pmu_po.forwarded_to_supply_at)')
            ->whereColumn('pmu_po.po_contract_number', 'supplies.po_contract_number')
            ->whereNull('pmu_po.deleted_at');
    }

    /** The start of a Manila calendar day, as the UTC time the database stores. */
    private static function manilaMidnight(string $date, int $addDays = 0): string
    {
        return Date::parse($date, self::TIMEZONE)->addDays($addDays)->utc()->format('Y-m-d H:i:s');
    }

    /**
     * The latest PMU "forwarded to supply" time (UTC) of a PO / Contract No.,
     * the value the list shows as Date Forwarded from PMU.
     */
    public static function forwardedAt(string $poNumber): ?string
    {
        $value = DB::table('pmu_po')
            ->where('po_contract_number', $poNumber)
            ->whereNull('deleted_at')
            ->max('forwarded_to_supply_at');

        return is_string($value) && $value !== '' ? $value : null;
    }

    /**
     * The PRs (per lot) and items (per item) under a PO / Contract No. that
     * reached stage 14, lots first, as in v1. rowKey is pmu_po.ref_id.
     *
     * @return Collection<int, \stdClass>
     */
    public static function rows(string $poNumber): Collection
    {
        $columns = [
            'pmu_po.ref_id as rowKey',
            'procurements.procID',
            'procurements.pr_number',
            'suppliers.name as supplier_name',
            'end_users.endusers as end_user_name',
            'pmu_po.date_po_receipt_by_supplier',
            'pmu_po.date_coa_stamped_received',
            'pmu_po.contract_amount',
        ];

        $lots = DB::table('pmu_po')
            ->join('procurements', 'procurements.procID', '=', 'pmu_po.ref_id')
            ->leftJoin('post_procurements', 'post_procurements.ref_id', '=', 'pmu_po.ref_id')
            ->leftJoin('suppliers', 'suppliers.id', '=', 'post_procurements.supplier_id')
            ->leftJoin('end_users', 'end_users.id', '=', 'procurements.end_users_id')
            ->whereNotExists(fn (QueryBuilder $q) => $q->selectRaw('1')
                ->from('pr_items')
                ->whereColumn('pr_items.prItemID', 'pmu_po.ref_id'))
            ->where('pmu_po.po_contract_number', $poNumber)
            ->whereNull('pmu_po.deleted_at')
            ->whereExists(fn (QueryBuilder $q) => $q->selectRaw('1')
                ->from('pr_lot_prstage')
                ->whereColumn('pr_lot_prstage.procID', 'pmu_po.ref_id')
                ->where('pr_lot_prstage.pr_stage_id', self::STAGE))
            ->select([...$columns, 'procurements.procurement_program_project as description'])
            ->get();

        $items = DB::table('pmu_po')
            ->join('pr_items', 'pr_items.prItemID', '=', 'pmu_po.ref_id')
            ->join('procurements', 'procurements.procID', '=', 'pr_items.procID')
            ->leftJoin('post_procurements', 'post_procurements.ref_id', '=', 'pmu_po.ref_id')
            ->leftJoin('suppliers', 'suppliers.id', '=', 'post_procurements.supplier_id')
            ->leftJoin('end_users', 'end_users.id', '=', 'procurements.end_users_id')
            ->where('pmu_po.po_contract_number', $poNumber)
            ->whereNull('pmu_po.deleted_at')
            ->whereExists(fn (QueryBuilder $q) => $q->selectRaw('1')
                ->from('pr_item_prstage')
                ->whereColumn('pr_item_prstage.prItemID', 'pmu_po.ref_id')
                ->where('pr_item_prstage.pr_stage_id', self::STAGE))
            ->select([...$columns, 'pr_items.description'])
            ->get();

        return $lots->concat($items)->values();
    }
}
