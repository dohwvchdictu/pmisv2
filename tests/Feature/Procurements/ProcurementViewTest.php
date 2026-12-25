<?php

namespace Tests\Feature\Procurements;

use App\Models\Audit;
use App\Models\BidSchedule;
use App\Models\ModeOfProcurement;
use App\Models\MopItem;
use App\Models\MopLot;
use App\Models\Pmu;
use App\Models\PmuPo;
use App\Models\PostProcurement;
use App\Models\PrItem;
use App\Models\PrLotPrstage;
use App\Models\Procurement;
use App\Models\ProcurementStage;
use App\Models\Supplier;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

/**
 * /procurements/{procID}/view (v1 ProcurementViewPage, read-only).
 */
class ProcurementViewTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();

        resolve(PermissionRegistrar::class)->forgetCachedPermissions();
        $this->user = User::factory()->create(['name' => 'Bea BAC']);
        $this->user->givePermissionTo(Permission::findOrCreate('view_procurement', 'web'));
        $this->user->givePermissionTo(Permission::findOrCreate('view_any_procurement', 'web'));

        ModeOfProcurement::factory()->create(['id' => 1, 'modeofprocurements' => 'Not set']);
        ModeOfProcurement::factory()->create(['id' => 2, 'modeofprocurements' => 'Competitive Bidding']);
        ModeOfProcurement::factory()->create(['id' => 7, 'modeofprocurements' => 'SVP']);
        foreach ([1 => 'Received', 7 => 'Forwarded to PMU', 14 => 'Forwarded to Supply'] as $id => $name) {
            ProcurementStage::factory()->create(['id' => $id, 'procurementstage' => $name]);
        }
    }

    public function test_it_needs_view_procurement(): void
    {
        $procurement = Procurement::factory()->create();
        $listOnly = User::factory()->create();
        $listOnly->givePermissionTo('view_any_procurement');

        $this->actingAs(User::factory()->create())->get("/procurements/{$procurement->procID}/view")->assertForbidden();
        // The View modal checks the same permission.
        $this->actingAs($listOnly)->get("/procurements?view={$procurement->procID}")->assertForbidden();
    }

    public function test_v1_page_url_opens_the_side_panel_on_the_list(): void
    {
        $procurement = Procurement::factory()->create();

        $this->actingAs($this->user)
            ->get("/procurements/{$procurement->procID}/view?page=2")
            ->assertRedirect("/procurements?page=2&view={$procurement->procID}");

        $this->actingAs($this->user)
            ->get('/procurements')
            ->assertInertia(fn (Assert $page): Assert => $page->where('details', null));

        $this->actingAs($this->user)
            ->get("/procurements?view={$procurement->procID}")
            ->assertInertia(fn (Assert $page): Assert => $page
                ->component('procurements/index')
                ->where('details.procID', $procurement->procID)
                // Only Details is open on an untouched PR.
                ->where('details.steps', ['mop' => false, 'post' => false, 'pmu' => false, 'supply' => false])
                ->missing('stageHistory'));

        $this->actingAs($this->user)->get('/procurements?view=NOPE')->assertNotFound();
    }

    public function test_without_the_list_permission_it_stays_a_page(): void
    {
        $procurement = Procurement::factory()->create();
        $viewer = User::factory()->create();
        $viewer->givePermissionTo('view_procurement');

        $this->actingAs($viewer)->get("/procurements/{$procurement->procID}/view")
            ->assertInertia(fn (Assert $page): Assert => $page
                ->component('procurements/view')
                ->where('procurement.procID', $procurement->procID)
                ->missing('stageHistory'));
    }

    public function test_per_lot_steps_award_and_po(): void
    {
        $procurement = Procurement::factory()->create(['immediate_date_needed' => 'ASAP, 30 days', 'date_needed' => '2026-05-04']);
        $id = $procurement->procID;
        MopLot::query()->create(['procID' => $id, 'uid' => 'MOP-1-1', 'mode_of_procurement_id' => 1, 'mode_order' => 1]);
        MopLot::query()->create(['procID' => $id, 'uid' => 'MOP-2-2', 'mode_of_procurement_id' => 2, 'mode_order' => 2]);
        BidSchedule::query()->create(['ref_id' => $id, 'mop_uid' => 'MOP-2-2', 'ib_number' => 'IB-1', 'bidding_result' => 'SUCCESSFUL', 'pre_bid_conf' => '2025-10-27', 'obsrvr_sub_open_of_bid' => '2025-10-29']);
        $supplier = Supplier::factory()->create(['name' => 'Acme Medical']);
        PostProcurement::query()->create(['ref_id' => $id, 'notice_of_award_number' => 'NOA-1', 'notice_of_award' => '2026-01-21', 'awarded_amount' => 1500, 'supplier_id' => $supplier->id]);
        $pmu = Pmu::query()->create(['notice_of_award_number' => 'NOA-1']);
        PmuPo::query()->create(['pmu_id' => $pmu->getKey(), 'ref_id' => $id, 'po_date' => '2026-02-05', 'contract_amount' => 0]);
        DB::table('pr_lot_prstage')->insert(['procID' => $id, 'pr_stage_id' => 7, 'created_at' => '2026-02-01']);

        $this->actingAs($this->user)
            ->get("/procurements?view={$id}")
            ->assertInertia(fn (Assert $page): Assert => $page
                ->where('details.steps', ['mop' => true, 'post' => true, 'pmu' => true, 'supply' => false])
                // v1 runs the free-text fields through its date formatter.
                ->where('details.details.immediate_date_needed', 'ASAP, 30 days')
                ->where('details.details.date_needed', 'May 4, 2026')
                // The default MOP-1-1 is left out.
                ->has('details.mop_lots', 1)
                ->where('details.mop_lots.0.mode', 'Competitive Bidding')
                ->where('details.mop_lots.0.ib_number', 'IB-1')
                ->where('details.mop_lots.0.pre_bid_conf', 'Oct 27, 2025')
                ->where('details.mop_lots.0.obsrvr_sub_open_of_bid', 'Oct 29, 2025')
                ->where('details.post.notice_of_award', 'Jan 21, 2026')
                ->where('details.post.awarded_amount', '1,500.00')
                ->where('details.pmu.po_date', 'Feb 5, 2026')
                // v1 shows a zero contract amount ("0.00" is truthy).
                ->where('details.pmu.contract_amount', '₱ 0.00')
                ->where('details.pmu.supplier', 'Acme Medical'));
    }

    public function test_per_item_rows_follow_v1(): void
    {
        $procurement = Procurement::factory()->perItem()->create();
        $id = $procurement->procID;
        PrItem::factory()->create(['procID' => $id, 'prItemID' => "{$id}-1", 'item_no' => '2', 'description' => 'Gloves']);
        PrItem::factory()->create(['procID' => $id, 'prItemID' => "{$id}-2", 'item_no' => '1', 'description' => 'Masks']);
        MopItem::query()->create(['procID' => $id, 'prItemID' => "{$id}-2", 'uid' => 'MOP-1-1', 'mode_of_procurement_id' => 1, 'mode_order' => 1]);
        MopItem::query()->create(['procID' => $id, 'prItemID' => "{$id}-1", 'uid' => 'MOP-1-1', 'mode_of_procurement_id' => 1, 'mode_order' => 1]);
        MopItem::query()->create(['procID' => $id, 'prItemID' => "{$id}-1", 'uid' => 'MOP-2-2', 'mode_of_procurement_id' => 2, 'mode_order' => 2]);
        MopItem::query()->create(['procID' => $id, 'prItemID' => "{$id}-1", 'uid' => 'MOP-7-3', 'mode_of_procurement_id' => 7, 'mode_order' => 3]);

        $this->actingAs($this->user)
            ->get("/procurements?view={$id}")
            ->assertInertia(fn (Assert $page): Assert => $page
                ->where('details.steps.mop', true)
                // Item 1 (no mode) once; item 2 once per mode, newest first.
                ->has('details.items', 3)
                ->where('details.items.0.description', 'Masks')
                ->where('details.items.0.mode', null)
                ->where('details.items.1.mode', 'SVP')
                ->where('details.items.2.mode', 'Competitive Bidding'));
    }

    public function test_stage_history_names_who_changed_it(): void
    {
        $procurement = Procurement::factory()->create();
        $stage = PrLotPrstage::query()->create(['procID' => $procurement->procID, 'pr_stage_id' => 7]);
        PrLotPrstage::query()->create(['procID' => $procurement->procID, 'pr_stage_id' => 1]);
        $audit = new Audit;
        $audit->forceFill([
            'user_type' => User::class, 'user_id' => $this->user->id, 'event' => 'created',
            'auditable_type' => PrLotPrstage::class, 'auditable_id' => (string) $stage->getKey(),
            'old_values' => [], 'new_values' => [],
        ]);
        $audit->created_at = $stage->created_at?->copy()->addMinute();
        $audit->save();

        // In the list's View modal.
        $this->actingAs($this->user)
            ->get("/procurements?view={$procurement->procID}&history=lot")
            ->assertInertia(fn (Assert $page): Assert => $page
                ->reloadOnly('stageHistory', fn (Assert $reload): Assert => $reload
                    ->where('stageHistory.0.stage', 'Forwarded to PMU')
                    ->where('stageHistory.0.user', 'Bea BAC')
                    ->where('stageHistory.1.user', 'System')));

        // On the page, for a user without the list.
        $viewer = User::factory()->create();
        $viewer->givePermissionTo('view_procurement');
        $this->actingAs($viewer)
            ->get("/procurements/{$procurement->procID}/view?history=lot")
            ->assertInertia(fn (Assert $page): Assert => $page
                ->reloadOnly('stageHistory', fn (Assert $reload): Assert => $reload
                    ->where('stageHistory.0.stage', 'Forwarded to PMU')));
    }
}
