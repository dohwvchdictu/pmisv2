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
 * /reports/bac/prs-received(-b) (v1 BacPrsReceivedPage, BacPrsReceivedBPage
 * and their exports).
 */
class BacPrsReceivedTest extends TestCase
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
        foreach (['view_reports', 'view_bac_reports'] as $name) {
            $this->user->givePermissionTo(Permission::findOrCreate($name, 'web'));
        }

        DB::table('bac_types')->insert([
            ['id' => 1, 'name' => 'Regional BAC', 'abbreviation' => 'RBAC'],
            ['id' => 2, 'name' => 'Sub BAC', 'abbreviation' => 'SBAC'],
        ]);
        $this->catA = Category::factory()->create(['bac_type_id' => 1]);
        $this->catB = Category::factory()->create(['bac_type_id' => 2]);
        ModeOfProcurement::factory()->create(['id' => 2, 'modeofprocurements' => 'Public Bidding']);
    }

    private function biddingPr(string $pr, Category $category, string $received): Procurement
    {
        $p = Procurement::factory()->create([
            'pr_number' => $pr, 'category_id' => $category->id, 'abc' => 50000, 'date_receipt' => $received,
            'approved_ppmp' => 0, 'immediate_date_needed' => '10-Mar-2026', 'date_needed' => '15-30 days upon receipt of PO',
        ]);
        $uid = (string) Str::uuid();
        DB::table('mop_lot')->insert(['procID' => $p->procID, 'uid' => $uid, 'mode_of_procurement_id' => 2, 'mode_order' => 1]);
        DB::table('bid_schedules')->insert(['ref_id' => $p->procID, 'mop_uid' => $uid, 'uid' => (string) Str::uuid(), 'ib_number' => 'IB-'.$pr, 'bidding_number' => 1]);

        return $p;
    }

    private function perItemPr(string $pr, string $received): Procurement
    {
        $p = Procurement::factory()->perItem()->create(['pr_number' => $pr, 'category_id' => $this->catB->id, 'date_receipt' => $received, 'abc' => 999]);
        $procID = $p->procID;
        $item = PrItem::factory()->create(['procID' => $procID, 'prItemID' => $procID.'-1', 'description' => 'Gloves', 'amount' => 1200]);
        PrItem::factory()->create(['procID' => $procID, 'prItemID' => $procID.'-2', 'description' => 'Masks', 'amount' => 800]);
        $uid = (string) Str::uuid();
        DB::table('mop_item')->insert(['procID' => $procID, 'prItemID' => $item->prItemID, 'uid' => $uid, 'mode_of_procurement_id' => 2, 'mode_order' => 1]);
        DB::table('bid_schedules')->insert(['ref_id' => $item->prItemID, 'mop_uid' => $uid, 'uid' => (string) Str::uuid(), 'ib_number' => 'IB-ITEM', 'bidding_number' => 1]);
        PostProcurement::query()->create(['ref_id' => $item->prItemID, 'awarded_amount' => 1100]);

        return $p;
    }

    public function test_it_needs_view_bac_reports(): void
    {
        $viewer = User::factory()->create();
        $viewer->givePermissionTo('view_reports');

        $this->actingAs($viewer)->get('/reports/bac/prs-received')->assertForbidden();
    }

    public function test_cat_a_lists_prs_by_date_received_with_v1s_placeholders(): void
    {
        $this->biddingPr('2026-0001', $this->catA, '2026-02-01');
        $this->biddingPr('2026-0002', $this->catA, '2026-03-01');
        $this->perItemPr('2026-0003', '2026-01-01'); // CAT B: not listed

        $this->actingAs($this->user)
            ->get('/reports/bac/prs-received')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->component('reports/bac-prs-received')
                ->has('columns', 27)
                ->where('columns.17.empty', 'No Stage')
                ->where('rows.meta.total', 2)
                ->where('rows.data.0.pr_number', '2026-0002')
                ->where('rows.data.0.ib_no', 'IB-2026-0002')
                ->where('rows.data.0.mode', 'Public Bidding')
                ->where('rows.data.0.abc', 50000)
                // v1 shows the stored value when it isn't 1 / yes.
                ->where('rows.data.0.approved_ppmp', 0)
                ->where('rows.data.0.immediate_date_needed', 'Mar 10, 2026')
                ->where('rows.data.0.date_needed', '15-30 days upon receipt of PO')
                ->where('rows.data.0.stage', null));

        $this->actingAs($this->user)
            ->get('/reports/bac/prs-received?from=2026-02-15&to=2026-12-31')
            ->assertInertia(fn (Assert $page): Assert => $page->where('rows.meta.total', 1));
    }

    public function test_filters_arrive_as_filter_params_and_the_pr_number_opens_the_view_details_modal(): void
    {
        $first = $this->biddingPr('2026-0001', $this->catA, '2026-02-01');
        $this->biddingPr('2026-0002', $this->catA, '2026-03-01');

        $this->actingAs($this->user)
            ->get('/reports/bac/prs-received?filter[from]=2026-02-15&filter[to]=2026-12-31')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->where('rows.meta.total', 1)
                ->where('rows.data.0.pr_number', '2026-0002')
                ->where('table.filter', ['from' => '2026-02-15', 'to' => '2026-12-31'])
                ->where('details', null)
                ->missing('stageHistory'));

        // Same permission as the Procurements view (view_procurement).
        $id = $first->procID;
        $this->actingAs($this->user)->get("/reports/bac/prs-received?pr={$id}")->assertForbidden();
        $this->user->givePermissionTo(Permission::findOrCreate('view_procurement', 'web'));
        $this->actingAs($this->user)
            ->get("/reports/bac/prs-received?pr={$id}")
            ->assertInertia(fn (Assert $page): Assert => $page
                ->where('details.pr_number', '2026-0001')
                ->where('rows.meta.total', 2));
        $this->actingAs($this->user)->get('/reports/bac/prs-received?pr=NOPE')->assertNotFound();
    }

    public function test_cat_b_page_lists_items_and_counts_rows(): void
    {
        $this->biddingPr('2026-0010', $this->catB, '2026-02-01');
        $this->perItemPr('2026-0011', '2026-03-01');

        $this->actingAs($this->user)
            ->get('/reports/bac/prs-received-b')
            ->assertInertia(fn (Assert $page): Assert => $page
                // 2 PRs, 3 rows (the Per Item PR is a row per item).
                ->where('rows.meta.total', 3)
                ->where('rows.meta.from', 1)
                ->where('rows.meta.to', 3)
                ->has('rows.data', 3)
                ->where('rows.data.0.project', 'Gloves')
                ->where('rows.data.0.ib_no', 'IB-ITEM')
                ->where('rows.data.0.abc', 1200)
                ->where('rows.data.0.awarded_amount', 1100)
                ->where('rows.data.1.project', 'Masks')
                ->where('rows.data.1.mode', null)
                ->where('rows.data.2.ib_no', 'IB-2026-0010'));

        // Page 2 of one PR per page starts after the first PR's 2 rows.
        $this->actingAs($this->user)
            ->get('/reports/bac/prs-received-b?per_page=10&page=1&search=2026-0010')
            ->assertInertia(fn (Assert $page): Assert => $page->where('rows.meta.total', 1));
    }

    public function test_exports_follow_v1s_column_order(): void
    {
        $this->biddingPr('2026-0001', $this->catA, '2026-02-01');
        $this->perItemPr('2026-0011', '2026-03-01');

        $this->actingAs($this->user)->post('/reports/bac/prs-received/export');
        $this->actingAs($this->user)->post('/reports/bac/prs-received-b/export');

        [$a, $b] = Export::query()->orderBy('id')->get()->all();
        $this->assertSame(Export::COMPLETED, $a->status);
        $this->assertSame(Export::COMPLETED, $b->status);
        $this->assertSame(2, $b->row_count);

        $rowsA = IOFactory::load(Storage::disk('local')->path((string) $a->file_path))->getActiveSheet()->toArray();
        $this->assertSame(['Procurement Stage', 'Current Mode', 'Remarks'], array_slice($rowsA[0], 17, 3));
        $this->assertSame(['2026-0001', 'IB-2026-0001'], array_slice($rowsA[1], 0, 2));
        // CAT A writes Immediate Date Needed as entered; empty cells are N/A / No Stage.
        $this->assertSame('10-Mar-2026', $rowsA[1][10]);
        $this->assertSame(['No Stage', 'Public Bidding', 'N/A'], array_slice($rowsA[1], 17, 3));

        $rowsB = IOFactory::load(Storage::disk('local')->path((string) $b->file_path))->getActiveSheet()->toArray();
        $this->assertSame('Description', $rowsB[0][2]);
        $this->assertSame(['Procurement Stage', 'Remarks', 'Current Mode'], array_slice($rowsB[0], 17, 3));
        $this->assertCount(3, $rowsB);
        $this->assertSame(['Gloves', 'IB-ITEM'], [$rowsB[1][2], $rowsB[1][1]]);
        $this->assertSame(['Masks', 'N/A'], [$rowsB[2][2], $rowsB[2][1]]);
    }
}
