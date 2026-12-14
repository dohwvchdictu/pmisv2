<?php

namespace Tests\Feature\Reports;

use App\Models\Category;
use App\Models\Export;
use App\Models\ModeOfProcurement;
use App\Models\PostProcurement;
use App\Models\PrItem;
use App\Models\Procurement;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;
use PhpOffice\PhpSpreadsheet\IOFactory;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

/**
 * /reports/pmr-cat-a and /reports/pmr-cat-b (v1 App\Livewire\Reports\PmrCatAPage,
 * PmrCatBPage and their exports).
 */
class PmrTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    private Category $catA;

    private Category $catB;

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake('local');
        resolve(PermissionRegistrar::class)->forgetCachedPermissions();
        $this->user = User::factory()->create();
        $this->user->givePermissionTo(Permission::findOrCreate('view_reports', 'web'));

        DB::table('bac_types')->insert([
            ['id' => 1, 'name' => 'Regional BAC', 'abbreviation' => 'RBAC'],
            ['id' => 2, 'name' => 'Sub BAC', 'abbreviation' => 'SBAC'],
        ]);
        $this->catA = Category::factory()->create(['bac_type_id' => 1]);
        $this->catB = Category::factory()->create(['bac_type_id' => 2]);
        foreach ([2 => 'Public Bidding', 7 => 'Small Value Procurement'] as $id => $name) {
            ModeOfProcurement::factory()->create(['id' => $id, 'modeofprocurements' => $name]);
        }
    }

    /** A Per Lot PR that started as SVP and is now in bidding, with a 1st and 2nd bidding. */
    private function biddingPr(string $pr, ?Category $category = null): Procurement
    {
        $p = Procurement::factory()->create(['pr_number' => $pr, 'category_id' => ($category ?? $this->catA)->id, 'abc' => 150000, 'approved_ppmp' => 1]);
        $uid = (string) Str::uuid();
        DB::table('mop_lot')->insert([
            ['procID' => $p->procID, 'uid' => (string) Str::uuid(), 'mode_of_procurement_id' => 7, 'mode_order' => 1],
            ['procID' => $p->procID, 'uid' => $uid, 'mode_of_procurement_id' => 2, 'mode_order' => 2],
        ]);
        DB::table('bid_schedules')->insert([
            ['ref_id' => $p->procID, 'mop_uid' => $uid, 'uid' => (string) Str::uuid(), 'ib_number' => 'IB-1', 'bidding_number' => 1, 'sub_open_bids' => '2026-03-02', 'bidding_result' => 'Failed'],
            ['ref_id' => $p->procID, 'mop_uid' => $uid, 'uid' => (string) Str::uuid(), 'ib_number' => 'IB-2', 'bidding_number' => 2, 'sub_open_bids' => '2026-04-06', 'bidding_result' => 'Successful'],
        ]);

        return $p;
    }

    /** A CAT B Per Item PR with two items; the first went through SVP and was awarded. */
    private function perItemPr(string $pr): Procurement
    {
        $p = Procurement::factory()->perItem()->create(['pr_number' => $pr, 'category_id' => $this->catB->id]);
        $procID = $p->procID;
        $first = PrItem::factory()->create(['procID' => $procID, 'prItemID' => $procID.'-1', 'description' => 'Gloves', 'amount' => 1200]);
        PrItem::factory()->create(['procID' => $procID, 'prItemID' => $procID.'-2', 'description' => 'Masks', 'amount' => 800]);
        $uid = (string) Str::uuid();
        DB::table('mop_item')->insert(['procID' => $procID, 'prItemID' => $first->prItemID, 'uid' => $uid, 'mode_of_procurement_id' => 7, 'mode_order' => 1]);
        DB::table('pr_svps')->insert(['ref_id' => $first->prItemID, 'mop_uid' => $uid, 'uid' => (string) Str::uuid(), 'rfq_no' => 'RFQ-7', 'canvass_date' => '2026-05-04']);
        PostProcurement::query()->create(['ref_id' => $first->prItemID, 'notice_of_award_number' => 'NOA-7', 'awarded_amount' => 1100]);

        return $p;
    }

    public function test_it_needs_view_reports(): void
    {
        $this->actingAs(User::factory()->create())->get('/reports/pmr-cat-a')->assertForbidden();
        $this->actingAs(User::factory()->create())->get('/reports/pmr-cat-b')->assertForbidden();
    }

    public function test_cat_a_lists_the_years_prs_with_their_latest_mode(): void
    {
        $this->biddingPr('2026-0002');
        Procurement::factory()->perItem()->create(['pr_number' => '2026-0001', 'category_id' => $this->catA->id]);
        // Another year and a CAT B PR: not listed.
        Procurement::factory()->create(['pr_number' => '2025-0001', 'category_id' => $this->catA->id]);
        Procurement::factory()->create(['pr_number' => '2026-0003', 'category_id' => $this->catB->id]);

        $this->actingAs($this->user)
            ->get('/reports/pmr-cat-a?year=2026')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->component('reports/pmr')
                ->where('category', 'A')
                ->has('columns', 71)
                ->where('rows.meta.total', 2)
                ->where('rows.data.0.pr_number', '2026-0001')
                // The page shows "Multiple" for a Per Item PR, as v1.
                ->where('rows.data.0.mode', 'Multiple')
                ->where('rows.data.1.mode', 'Public Bidding')
                ->where('rows.data.1.bac', 'RBAC')
                ->where('rows.data.1.abc', 150000)
                ->where('rows.data.1.approved_ppmp', true)
                // The 1st bidding is the main schedule; the 2nd has its own columns.
                ->where('rows.data.1.ib_number', 'IB-1')
                ->where('rows.data.1.bidding1_date', 'Mar 02, 2026')
                ->where('rows.data.1.bidding1_result', 'Failed')
                ->where('rows.data.1.bidding2_date', 'Apr 06, 2026')
                ->where('rows.data.1.bidding2_result', 'Successful')
                ->where('rows.data.1.rfq_no', null));
    }

    public function test_cat_b_lists_a_row_per_item_of_a_per_item_pr(): void
    {
        $this->biddingPr('2026-0010', $this->catB);
        $this->perItemPr('2026-0011');

        $this->actingAs($this->user)
            ->get('/reports/pmr-cat-b?year=2026')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->where('category', 'B')
                // Paged by PR (2), shown as 3 rows.
                ->where('rows.meta.total', 2)
                ->has('rows.data', 3)
                ->where('rows.data.0.bac', 'SBAC')
                ->where('rows.data.0.ib_number', 'IB-1')
                ->where('rows.data.1.pr_number', '2026-0011')
                ->where('rows.data.1.project', 'Gloves')
                ->where('rows.data.1.abc', 1200)
                ->where('rows.data.1.mode', 'Small Value Procurement')
                ->where('rows.data.1.rfq_no', 'RFQ-7')
                ->where('rows.data.1.canvass_date', 'May 04, 2026')
                ->where('rows.data.1.notice_of_award_number', 'NOA-7')
                ->where('rows.data.1.awarded_amount', 1100)
                ->where('rows.data.2.project', 'Masks')
                ->where('rows.data.2.mode', null)
                ->where('rows.data.2.notice_of_award_number', null));

        // CAT B's mode filter also matches an item's latest mode.
        $this->actingAs($this->user)
            ->get('/reports/pmr-cat-b?year=2026&mode=7')
            ->assertInertia(fn (Assert $page): Assert => $page->where('rows.meta.total', 1)->where('rows.data.0.pr_number', '2026-0011'));
    }

    public function test_filters(): void
    {
        $this->biddingPr('2026-0002');
        Procurement::factory()->create(['pr_number' => '2026-0005', 'category_id' => $this->catA->id, 'procurement_program_project' => 'Dental supplies']);

        $get = fn (string $q) => $this->actingAs($this->user)->get('/reports/pmr-cat-a?year=2026&'.$q);

        $get('search=dental')->assertInertia(fn (Assert $page): Assert => $page->where('rows.meta.total', 1)->where('rows.data.0.pr_number', '2026-0005'));
        // The latest mode only: 2026-0002 started as SVP (7) and is now bidding (2).
        $get('mode=2')->assertInertia(fn (Assert $page): Assert => $page->where('rows.meta.total', 1));
        $get('mode=7')->assertInertia(fn (Assert $page): Assert => $page->where('rows.meta.total', 0));
    }

    public function test_the_list_page_filters_arrive_as_filter_params_and_rows_carry_their_pr(): void
    {
        $pr = $this->biddingPr('2026-0002');
        Procurement::factory()->create(['pr_number' => '2026-0005', 'category_id' => $this->catA->id, 'procurement_program_project' => 'Dental supplies']);

        $this->actingAs($this->user)
            ->get('/reports/pmr-cat-a?filter[year]=2026&filter[search]=dental')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->where('rows.meta.total', 1)
                ->where('rows.data.0.pr_number', '2026-0005')
                ->where('table.filter', ['search' => 'dental', 'year' => '2026'])
                ->where('table.sort', null));

        // No filters in the URL: nothing is "applied" (the year defaults).
        $this->actingAs($this->user)
            ->get('/reports/pmr-cat-a')
            ->assertInertia(fn (Assert $page): Assert => $page->where('table.filter', []));

        $this->actingAs($this->user)
            ->get('/reports/pmr-cat-a?filter[year]=2026&filter[mode]=2')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->where('rows.meta.total', 1)
                ->where('rows.data.0.proc_id', (string) $pr->procID)
                ->where('rows.data.0.row_key', $pr->procID.'#0'));
    }

    public function test_the_pr_number_opens_the_procurements_view_details_modal(): void
    {
        $id = $this->biddingPr('2026-0002')->procID;

        $this->actingAs($this->user)
            ->get('/reports/pmr-cat-a?filter[year]=2026')
            ->assertInertia(fn (Assert $page): Assert => $page->where('details', null)->missing('stageHistory'));

        // Same permission as the Procurements view (view_procurement).
        $this->actingAs($this->user)->get("/reports/pmr-cat-a?filter[year]=2026&pr={$id}")->assertForbidden();

        $this->user->givePermissionTo(Permission::findOrCreate('view_procurement', 'web'));
        $this->actingAs($this->user)
            ->get("/reports/pmr-cat-a?filter[year]=2026&pr={$id}&history=lot")
            ->assertInertia(fn (Assert $page): Assert => $page
                ->component('reports/pmr')
                ->where('details.procID', (string) $id)
                ->where('details.pr_number', '2026-0002')
                ->has('details.steps')
                // The report stays under it.
                ->where('rows.meta.total', 1)
                ->reloadOnly('stageHistory', fn (Assert $reload): Assert => $reload->has('stageHistory')));

        $this->actingAs($this->user)->get('/reports/pmr-cat-a?pr=NOPE')->assertNotFound();
    }

    public function test_cat_a_export_runs_in_the_background_with_v1s_columns(): void
    {
        $this->biddingPr('2026-0002');

        $this->actingAs($this->user)
            ->post('/reports/pmr-cat-a/export', ['year' => 2026])
            ->assertExactJson(['id' => Export::query()->value('id')]);

        // QUEUE_CONNECTION=sync in tests: the file is already written.
        $export = Export::query()->sole();
        $this->assertSame(Export::COMPLETED, $export->status);
        $this->assertSame(1, $export->row_count);
        $this->assertStringStartsWith('PMR_CAT_A_2026-', $export->file_name);

        $sheet = IOFactory::load(Storage::disk('local')->path((string) $export->file_path))->getActiveSheet();
        $rows = $sheet->toArray();
        $this->assertCount(71, $rows[0]);
        $this->assertSame('PR Number', $rows[0][0]);
        $this->assertSame('Delivery/Completion/Acceptance', $rows[0][69]);
        $this->assertSame('2026-0002', $rows[1][0]);
        $this->assertSame('IB-1', $rows[1][1]);
        $this->assertSame('Yes', $rows[1][14]);
        $this->assertSame('Public Bidding', $rows[1][23]);
        $this->assertEqualsWithDelta(150000.0, (float) $sheet->getCell('W2')->getValue(), 0.001);
        $this->assertSame('059669', $sheet->getStyle('A1')->getFill()->getStartColor()->getRGB());
    }

    public function test_cat_b_export_writes_a_row_per_item(): void
    {
        $this->perItemPr('2026-0011');

        $this->actingAs($this->user)->post('/reports/pmr-cat-b/export', ['year' => 2026]);

        $export = Export::query()->sole();
        $this->assertSame(Export::COMPLETED, $export->status);
        $sheet = IOFactory::load(Storage::disk('local')->path((string) $export->file_path))->getActiveSheet();
        $rows = $sheet->toArray();
        $this->assertCount(3, $rows);
        $this->assertSame(['Gloves', 'Masks'], [$rows[1][3], $rows[2][3]]);
        $this->assertSame('RFQ-7', $rows[1][40]);
        $this->assertSame('2563EB', $sheet->getStyle('A1')->getFill()->getStartColor()->getRGB());
    }
}
