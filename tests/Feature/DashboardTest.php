<?php

namespace Tests\Feature;

use App\Models\BACType;
use App\Models\Category;
use App\Models\ClusterCommittee;
use App\Models\Division;
use App\Models\FundSourceGroup;
use App\Models\Procurement;
use App\Models\ProcurementStage;
use App\Models\Remarks;
use App\Models\User;
use App\Support\HomeDashboard;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

/**
 * Parity with PMIS v1's dashboard (app/Livewire/HomePage.php).
 */
class DashboardTest extends TestCase
{
    use RefreshDatabase;

    private Division $msd;

    private Division $lhsd;

    protected function setUp(): void
    {
        parent::setUp();

        Cache::flush();
        $this->msd = Division::factory()->create(['id' => 2, 'abbreviation' => 'MSD', 'divisions' => 'Management Support Division']);
        $this->lhsd = Division::factory()->create(['id' => 3, 'abbreviation' => 'LHSD', 'divisions' => 'Local Health Support Division']);
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    private function pr(string $prNumber, float $abc, Division $division, array $attributes = []): Procurement
    {
        return Procurement::factory()->create([
            'procID' => 'BAC'.$prNumber.fake()->unique()->numerify('##############'),
            'pr_number' => $prNumber,
            'abc' => $abc,
            'divisions_id' => $division->id,
            'date_receipt' => '2026-02-10',
            ...$attributes,
        ]);
    }

    public function test_guests_are_redirected_to_login(): void
    {
        $this->get(route('dashboard'))->assertRedirect(route('login'));
    }

    public function test_defaults_to_the_current_year_and_defers_the_figures(): void
    {
        $this->actingAs(User::factory()->create())
            ->get(route('dashboard'))
            ->assertOk()
            ->assertInertia(fn (Assert $page): Assert => $page
                ->component('dashboard')
                ->where('filters', [
                    'selectedYear' => (string) now()->year,
                    'selectedQuarter' => 'all',
                    'selectedDivision' => 'all',
                ])
                ->missing('stats')
                ->where('divisionDetail', null)
                ->loadDeferredProps(fn (Assert $reload): Assert => $reload->has('stats.summary')),
            );
    }

    public function test_all_years_clears_the_quarter_as_v1(): void
    {
        $this->actingAs(User::factory()->create())
            ->get(route('dashboard', ['selectedYear' => 'all', 'selectedQuarter' => '2']))
            ->assertInertia(fn (Assert $page): Assert => $page
                ->where('filters.selectedYear', 'all')
                ->where('filters.selectedQuarter', 'all'),
            );
    }

    public function test_year_filter_uses_the_pr_number_prefix_not_the_receipt_date(): void
    {
        $this->pr('2026-0001', 100, $this->msd, ['date_receipt' => '2025-12-30']);
        $this->pr('2025-0009', 50, $this->msd, ['date_receipt' => '2026-01-05']);

        $stats = new HomeDashboard('2026', 'all', 'all')->stats();

        $this->assertSame(1, $stats['summary']['total']);
        $this->assertSame('100.00', $stats['summary']['totalAbc']);
    }

    public function test_the_monthly_trend_includes_early_procurement_received_the_year_before(): void
    {
        $this->pr('2026-0001', 100, $this->msd, ['date_receipt' => '2025-12-30']);
        $this->pr('2026-0002', 200, $this->msd, ['date_receipt' => '2026-01-05']);

        $monthly = new HomeDashboard('2026', 'all', 'all')->stats()['monthly'];

        $this->assertSame(['2025-12', '2026-01'], array_column($monthly, 'month'));
    }

    public function test_quarter_filter_uses_the_receipt_date_within_the_year(): void
    {
        $this->pr('2026-0001', 100, $this->msd, ['date_receipt' => '2026-02-10']);
        $this->pr('2026-0002', 200, $this->msd, ['date_receipt' => '2026-05-10']);

        $this->assertSame(1, new HomeDashboard('2026', '1', 'all')->stats()['summary']['total']);
        $this->assertSame(1, new HomeDashboard('2026', '2', 'all')->stats()['summary']['total']);
        $this->assertSame(0, new HomeDashboard('2026', '3', 'all')->stats()['summary']['total']);
    }

    public function test_soft_deleted_prs_are_excluded(): void
    {
        $this->pr('2026-0001', 100, $this->msd);
        $this->pr('2026-0002', 999, $this->msd)->delete();

        $summary = new HomeDashboard('2026', 'all', 'all')->stats()['summary'];

        $this->assertSame(1, $summary['total']);
        $this->assertSame('100.00', $summary['totalAbc']);
    }

    public function test_summary_breakdowns_match_v1_shape_order_and_formatting(): void
    {
        $catA = BACType::query()->create(['abbreviation' => 'A', 'name' => 'Category A', 'slug' => 'a', 'is_active' => true]);
        $catB = BACType::query()->create(['abbreviation' => 'B', 'name' => 'Category B', 'slug' => 'b', 'is_active' => true]);

        $this->pr('2026-0001', 1000.5, $this->msd, ['bac_type_id' => $catB->id]);
        $this->pr('2026-0002', 2000, $this->lhsd, ['bac_type_id' => $catA->id]);
        $this->pr('2026-0003', 3000, $this->lhsd, ['bac_type_id' => $catA->id]);

        $stats = new HomeDashboard('2026', 'all', 'all')->stats();
        $summary = $stats['summary'];

        $this->assertSame(3, $summary['total']);
        $this->assertSame('6,000.50', $summary['totalAbc']);
        // BAC categories: most PRs first.
        $this->assertSame([
            ['name' => 'A', 'fullName' => 'Category A', 'count' => 2, 'totalAbc' => '5,000.00'],
            ['name' => 'B', 'fullName' => 'Category B', 'count' => 1, 'totalAbc' => '1,000.50'],
        ], $summary['bacCategories']);
        // Division ABC: highest total first.
        $this->assertSame(['LHSD', 'MSD'], array_column($summary['divisionAbc'], 'abbreviation'));
        $this->assertSame('5,000.00', $summary['divisionAbc'][0]['totalAbc']);
        // Division cards: by division id.
        $this->assertSame([
            ['id' => 2, 'division' => 'MSD', 'name' => 'Management Support Division', 'count' => 1],
            ['id' => 3, 'division' => 'LHSD', 'name' => 'Local Health Support Division', 'count' => 2],
        ], $stats['divisionCounts']);
    }

    public function test_division_filter_and_chart_counts(): void
    {
        $category = Category::factory()->create(['category' => 'Drugs and Medicines']);
        $groupId = DB::table('fund_source_groups')->insertGetId(['name' => 'GAA', 'slug' => 'gaa', 'is_active' => true]);
        $fundId = DB::table('fund_sources')->insertGetId(['fundsources' => 'GAA 2026', 'fund_source_group_id' => $groupId, 'slug' => 'gaa-2026', 'is_active' => true]);

        $this->pr('2026-0001', 100, $this->msd, ['category_id' => $category->id, 'fund_source_id' => $fundId]);
        $this->pr('2026-0002', 100, $this->msd, ['category_id' => $category->id]);
        $this->pr('2026-0003', 100, $this->lhsd, ['category_id' => $category->id, 'fund_source_id' => $fundId]);

        $msdOnly = new HomeDashboard('2026', 'all', (string) $this->msd->id)->stats();

        $this->assertSame(2, $msdOnly['summary']['total']);
        $this->assertSame([['name' => 'Drugs and Medicines', 'count' => 2]], $msdOnly['categoryCounts']);
        // PRs without a fund source are left out of that chart, as v1.
        $this->assertSame([['name' => 'GAA 2026', 'count' => 1]], $msdOnly['fundSourceCounts']);
    }

    public function test_cluster_breakdown_ignores_the_division_filter_but_keeps_the_period(): void
    {
        $cluster = ClusterCommittee::factory()->create(['clustercommittee' => 'Cluster 1']);
        $this->pr('2026-0001', 100, $this->msd, ['cluster_committees_id' => $cluster->id]);
        $this->pr('2026-0002', 250, $this->msd, ['cluster_committees_id' => $cluster->id]);
        $this->pr('2025-0001', 999, $this->msd, ['cluster_committees_id' => $cluster->id]);

        // Division filter set to LHSD; the MSD drill-down still shows MSD's clusters.
        $detail = new HomeDashboard('2026', 'all', (string) $this->lhsd->id)->clusterBreakdown($this->msd->id);

        $this->assertSame('Management Support Division', $detail['division']);
        $this->assertSame([['name' => 'Cluster 1', 'count' => 2, 'totalAbc' => '350.00']], $detail['clusters']);
    }

    public function test_division_detail_is_sent_when_requested(): void
    {
        $this->actingAs(User::factory()->create())
            ->get(route('dashboard', ['division_detail' => $this->msd->id]))
            ->assertInertia(fn (Assert $page): Assert => $page
                ->where('divisionDetail.id', $this->msd->id)
                ->where('divisionDetail.division', 'Management Support Division')
                ->where('divisionDetail.clusters', []),
            );
    }

    public function test_year_options_come_from_pr_numbers_newest_first(): void
    {
        $this->pr('2025-0001', 1, $this->msd);
        $this->pr('2026-0001', 1, $this->msd);
        $this->pr('2026-0002', 1, $this->msd);

        $this->assertSame(['2026', '2025'], HomeDashboard::availableYears());
    }

    public function test_filters_and_reports_list_inactive_values(): void
    {
        $division = Division::factory()->create(['is_active' => false]);
        $category = Category::factory()->create(['category' => 'Retired category', 'is_active' => false]);
        ProcurementStage::factory()->create(['is_active' => false]);
        Remarks::factory()->create(['is_active' => false]);
        FundSourceGroup::query()->forceCreate(['name' => 'Old group', 'slug' => 'old', 'is_active' => false]);

        $this->assertContains($division->id, array_column(HomeDashboard::divisionOptions(), 'id'));

        $user = User::factory()->create();
        $user->givePermissionTo(Permission::findOrCreate('view_reports', 'web'), Permission::findOrCreate('view_bac_reports', 'web'));

        $this->actingAs($user)->get('/reports/bac/procurement-status')
            ->assertInertia(fn (Assert $page): Assert => $page->where('options.categories', [$category->category]));
        $this->actingAs($user)->get('/reports/bac/prs-received')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->has('options.stages', 1)
                ->has('options.remarks', 1)
                ->has('options.fund_source_groups', 1));
    }
}
