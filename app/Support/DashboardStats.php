<?php

namespace App\Support;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * Dashboard headline figures, aggregated in SQL and cached with
 * stale-while-revalidate: fresh for 5 minutes, then served stale for up to
 * 15 minutes while one request refreshes it in the background.
 */
class DashboardStats
{
    public const string CACHE_KEY = 'dashboard.stats';

    /** [fresh seconds, stale-until seconds] for Cache::flexible(). */
    public const array TTL = [300, 900];

    /**
     * @return array{
     *     procurements: int,
     *     procurements_this_year: int,
     *     year: int,
     *     abc_total: float,
     *     awarded_total: float,
     *     awards: int,
     *     contracts: int,
     *     contract_total: float,
     *     active_suppliers: int,
     *     generated_at: string,
     * }
     */
    public static function get(): array
    {
        return Cache::flexible(self::CACHE_KEY, self::TTL, fn (): array => self::compute());
    }

    public static function forget(): void
    {
        Cache::forget(self::CACHE_KEY);
    }

    /**
     * Soft-deleted PMIS rows (deleted_at set) are excluded everywhere.
     *
     * @return array{procurements: int, procurements_this_year: int, year: int, abc_total: float, awarded_total: float, awards: int, contracts: int, contract_total: float, active_suppliers: int, generated_at: string}
     */
    private static function compute(): array
    {
        $year = (int) now()->year;

        $procurements = DB::table('procurements')
            ->whereNull('deleted_at')
            ->selectRaw('COUNT(*) AS total, COUNT(CASE WHEN date_receipt BETWEEN ? AND ? THEN 1 END) AS this_year, COALESCE(SUM(abc), 0) AS abc_total', [
                "{$year}-01-01", "{$year}-12-31",
            ])
            ->first();

        $awards = DB::table('post_procurements')
            ->whereNull('deleted_at')
            ->selectRaw('COUNT(*) AS total, COALESCE(SUM(awarded_amount), 0) AS amount')
            ->first();

        $contracts = DB::table('pmu_po')
            ->whereNull('deleted_at')
            ->selectRaw('COUNT(*) AS total, COALESCE(SUM(contract_amount), 0) AS amount')
            ->first();

        return [
            'procurements' => (int) ($procurements->total ?? 0),
            'procurements_this_year' => (int) ($procurements->this_year ?? 0),
            'year' => $year,
            'abc_total' => (float) ($procurements->abc_total ?? 0),
            'awarded_total' => (float) ($awards->amount ?? 0),
            'awards' => (int) ($awards->total ?? 0),
            'contracts' => (int) ($contracts->total ?? 0),
            'contract_total' => (float) ($contracts->amount ?? 0),
            'active_suppliers' => DB::table('suppliers')->where('is_active', true)->count(),
            'generated_at' => now()->toIso8601String(),
        ];
    }
}
