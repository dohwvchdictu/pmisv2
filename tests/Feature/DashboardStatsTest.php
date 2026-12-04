<?php

namespace Tests\Feature;

use App\Models\User;
use App\Support\DashboardStats;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class DashboardStatsTest extends TestCase
{
    use RefreshDatabase;

    public function test_stats_are_a_deferred_prop(): void
    {
        $this->actingAs(User::factory()->create())
            ->get(route('dashboard'))
            ->assertOk()
            ->assertInertia(fn (Assert $page): Assert => $page
                ->component('dashboard')
                ->missing('stats')
                ->loadDeferredProps(fn (Assert $reload): Assert => $reload
                    ->has('stats.procurements')
                    ->has('stats.abc_total'),
                ),
            );
    }

    public function test_stats_aggregate_in_sql_and_exclude_soft_deleted_rows(): void
    {
        $year = now()->year;

        DB::table('procurements')->insert([
            ['procID' => 'P-1', 'abc' => 1000.50, 'date_receipt' => "{$year}-02-01", 'deleted_at' => null],
            ['procID' => 'P-2', 'abc' => 2000.25, 'date_receipt' => ($year - 1).'-12-31', 'deleted_at' => null],
            ['procID' => 'P-3', 'abc' => 99999, 'date_receipt' => "{$year}-03-01", 'deleted_at' => now()],
        ]);
        DB::table('suppliers')->insert([
            ['name' => 'Active Co', 'slug' => 'active-co', 'is_active' => true],
            ['name' => 'Inactive Co', 'slug' => 'inactive-co', 'is_active' => false],
        ]);

        DashboardStats::forget();
        $stats = DashboardStats::get();

        $this->assertSame(2, $stats['procurements']);
        $this->assertSame(1, $stats['procurements_this_year']);
        $this->assertEqualsWithDelta(3000.75, $stats['abc_total'], 0.001);
        $this->assertSame(1, $stats['active_suppliers']);
        $this->assertSame($year, $stats['year']);
    }

    public function test_stats_are_cached(): void
    {
        DashboardStats::forget();
        $first = DashboardStats::get();

        DB::table('suppliers')->insert(['name' => 'New Co', 'slug' => 'new-co', 'is_active' => true]);

        $this->assertSame($first['active_suppliers'], DashboardStats::get()['active_suppliers']);
        $this->assertTrue(Cache::has(DashboardStats::CACHE_KEY));
    }
}
