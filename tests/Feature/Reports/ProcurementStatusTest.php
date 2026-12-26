<?php

namespace Tests\Feature\Reports;

use App\Models\Category;
use App\Models\Export;
use App\Models\Pmu;
use App\Models\PmuPo;
use App\Models\PostProcurement;
use App\Models\PrItem;
use App\Models\Procurement;
use App\Models\ProcurementStage;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use PhpOffice\PhpSpreadsheet\IOFactory;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

/**
 * /reports/bac/procurement-status (v1 ProcurementStatusPage and ProcurementStatusExport).
 */
class ProcurementStatusTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake('local');
        resolve(PermissionRegistrar::class)->forgetCachedPermissions();
        $this->user = User::factory()->create();
        foreach (['view_reports', 'view_bac_reports'] as $name) {
            $this->user->givePermissionTo(Permission::findOrCreate($name, 'web'));
        }
        foreach ([1, 3, 7] as $id) {
            ProcurementStage::factory()->create(['id' => $id]);
        }
    }

    /** A Per Lot PR forwarded to PMU (stage 7) and awarded. */
    private function completedLot(string $pr, float $abc, float $awarded, string $category = 'Office Supplies', string $received = '2026-02-10'): Procurement
    {
        $p = Procurement::factory()->create([
            'pr_number' => $pr, 'abc' => $abc, 'date_receipt' => $received,
            'category_id' => Category::factory()->create(['category' => $category])->id,
        ]);
        DB::table('pr_lot_prstage')->insert(['procID' => $p->procID, 'pr_stage_id' => 7]);
        PostProcurement::query()->create(['ref_id' => $p->procID, 'notice_of_award_number' => 'NOA-'.$pr, 'notice_of_award' => '2026-03-02', 'awarded_amount' => $awarded]);
        $pmu = Pmu::query()->create(['notice_of_award_number' => 'NOA-'.$pr]);
        PmuPo::query()->create(['pmu_id' => $pmu->id, 'ref_id' => $p->procID, 'contract_signing_date' => '2026-03-09']);

        return $p;
    }

    private function filters(): string
    {
        return 'year=2026&quarter=1';
    }

    /**
     * A once prop is remembered by its name, so two reports sharing one would
     * show the other's dropdown lists (and this page came up blank).
     */
    public function test_each_report_keeps_its_own_dropdown_options(): void
    {
        $names = [];
        foreach (['pmr-cat-a', 'bac/prs-received', 'bac/procurement-status'] as $report) {
            $page = $this->actingAs($this->user)->get("/reports/{$report}")->assertOk()->viewData('page');
            array_push($names, ...array_keys($page['onceProps']));
        }

        $this->assertCount(3, array_unique($names));
    }

    public function test_it_needs_view_bac_reports(): void
    {
        $viewer = User::factory()->create();
        $viewer->givePermissionTo('view_reports');

        $this->actingAs($viewer)->get('/reports/bac/procurement-status')->assertForbidden();
    }

    public function test_sections_rows_and_totals(): void
    {
        $this->completedLot('2026-0001', 100000, 90000);
        // Equipment of 50,000 or more is Capital Outlay.
        $this->completedLot('2026-0002', 60000, 55000, 'Medical Equipment', '2026-02-05');
        // Not yet at PMU: on-going.
        Procurement::factory()->create(['pr_number' => '2026-0003', 'abc' => 40000, 'date_receipt' => '2026-01-15']);
        // A Per Item PR with one item at PMU and one not: listed in both sections.
        $mixed = Procurement::factory()->perItem()->create(['pr_number' => '2026-0004', 'date_receipt' => '2026-01-20']);
        $mixedID = $mixed->procID;
        PrItem::factory()->create(['procID' => $mixedID, 'prItemID' => $mixedID.'-1', 'description' => 'Gloves', 'amount' => 1000]);
        PrItem::factory()->create(['procID' => $mixedID, 'prItemID' => $mixedID.'-2', 'description' => 'Masks', 'amount' => 500]);
        DB::table('pr_item_prstage')->insert([
            ['procID' => $mixedID, 'prItemID' => $mixedID.'-1', 'pr_stage_id' => 7],
            ['procID' => $mixedID, 'prItemID' => $mixedID.'-2', 'pr_stage_id' => 3],
        ]);
        PostProcurement::query()->create(['ref_id' => $mixedID.'-1', 'notice_of_award' => '2026-03-01', 'awarded_amount' => 950]);
        // Received after the quarter: not listed.
        Procurement::factory()->create(['pr_number' => '2026-0009', 'date_receipt' => '2026-05-01']);

        $this->actingAs($this->user)
            ->get('/reports/bac/procurement-status?'.$this->filters().'&per_page=10&ongoing_per_page=10')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->component('reports/procurement-status')
                ->where('quarterName', '1st')
                ->where('completed.total', 3)
                ->where('completed.data.0.code_pap', '2026-0001')
                ->where('completed.data.0.abc_mooe', 100000)
                ->where('completed.data.0.abc_co', 0)
                ->where('completed.data.0.notice_of_award', 'Mar 2, 2026')
                ->where('completed.data.0.contract_signing', 'Mar 9, 2026')
                ->where('completed.data.1.code_pap', '2026-0002')
                ->where('completed.data.1.abc_co', 60000)
                ->where('completed.data.1.contract_co', 55000)
                // A completed Per Item PR lists all its items (v1).
                ->where('completed.data.2.project', 'Gloves')
                ->where('completed.data.3.project', 'Masks')
                ->where('ongoing.total', 2)
                ->where('ongoing.data.0.code_pap', '2026-0004')
                ->where('ongoing.data.0.project', 'Masks')
                ->where('ongoing.data.1.code_pap', '2026-0003')
                ->missing('totals')
                ->loadDeferredProps(fn (Assert $reload): Assert => $reload
                    // Gloves (stage 7) is completed; Masks goes to the on-going budget.
                    ->where('totals.completed_abc', 161000)
                    ->where('totals.completed_contract', 145950)
                    ->where('totals.savings', 15050)
                    // Masks (500) + the not-yet-PMU PR (40,000).
                    ->where('totals.ongoing_abc', 40500)
                    ->where('totals.completed_rows', 3)
                    ->where('totals.ongoing_rows', 2)));
    }

    public function test_the_code_pap_opens_the_procurements_view_details_modal(): void
    {
        $id = $this->completedLot('2026-0001', 100000, 90000)->procID;
        $url = '/reports/bac/procurement-status?'.$this->filters();

        $this->actingAs($this->user)->get($url)
            ->assertInertia(fn (Assert $page): Assert => $page->where('details', null)->missing('stageHistory'));

        // Same permission as the Procurements view (view_procurement).
        $this->actingAs($this->user)->get($url."&pr={$id}")->assertForbidden();

        $this->user->givePermissionTo(Permission::findOrCreate('view_procurement', 'web'));
        $this->actingAs($this->user)->get($url."&pr={$id}")
            ->assertInertia(fn (Assert $page): Assert => $page
                ->where('details.pr_number', '2026-0001')
                ->where('completed.total', 1));
        $this->actingAs($this->user)->get($url.'&pr=NOPE')->assertNotFound();
    }

    public function test_export_is_built_in_the_background_with_v1s_layout(): void
    {
        $this->completedLot('2026-0001', 100000, 90000);
        Procurement::factory()->create(['pr_number' => '2026-0003', 'abc' => 40000, 'date_receipt' => '2026-01-15']);

        $this->actingAs($this->user)
            ->post('/reports/bac/procurement-status/export?'.$this->filters())
            ->assertExactJson(['id' => Export::query()->value('id')]);

        $export = Export::query()->sole();
        $this->assertSame(Export::COMPLETED, $export->status);
        $this->assertStringStartsWith('Procurement_Status_Report_2026_Q1-', $export->file_name);

        $sheet = IOFactory::load(Storage::disk('local')->path((string) $export->file_path))->getActiveSheet();
        $this->assertSame('Procurement Status Report', $sheet->getCell('A1')->getValue());
        $this->assertSame('Year: 2026    Quarter: 1st', $sheet->getCell('A2')->getValue());
        $this->assertSame('COMPLETED PROCUREMENT ACTIVITIES', $sheet->getCell('A6')->getValue());
        $this->assertSame('2026-0001', $sheet->getCell('A7')->getValue());
        $this->assertSame('02-MAR-26', $sheet->getCell('L7')->getValue());
        $this->assertSame('Total Allotted Budget of Procurement Activities', $sheet->getCell('A8')->getValue());
        $this->assertEqualsWithDelta(100000.0, (float) $sheet->getCell('R8')->getValue(), 0.001);
        $this->assertEqualsWithDelta(10000.0, (float) $sheet->getCell('R10')->getValue(), 0.001);
        $this->assertSame('ON-GOING PROCUREMENT ACTIVITIES', $sheet->getCell('A11')->getValue());
        $this->assertSame('2026-0003', $sheet->getCell('A12')->getValue());
        $this->assertSame('SUMMARY', $sheet->getCell('A15')->getValue());
        $this->assertSame('A6', $sheet->getFreezePane());
    }
}
