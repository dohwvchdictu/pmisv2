<?php

namespace Tests\Feature\Procurements;

use App\Models\PrLotPrstage;
use App\Models\PrLotRemark;
use App\Models\Procurement;
use App\Models\ProcurementStage;
use App\Models\Remarks;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

/**
 * PUT /procurements/bulk-status: Update Status for many Per Lot PRs at once.
 */
class BulkStatusTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();

        resolve(PermissionRegistrar::class)->forgetCachedPermissions();
        $this->user = User::factory()->create();
        $this->user->givePermissionTo(Permission::findOrCreate('update_procurement', 'web'));

        foreach ([1, 2] as $id) {
            ProcurementStage::factory()->create(['id' => $id]);
        }
    }

    public function test_it_needs_update_procurement(): void
    {
        $procurement = Procurement::factory()->create(['procurement_type' => 'perLot']);
        $viewer = User::factory()->create();
        $viewer->givePermissionTo(Permission::findOrCreate('view_any_procurement', 'web'));

        $this->actingAs($viewer)
            ->put('/procurements/bulk-status', ['items' => [$procurement->procID], 'selectedStageId' => 1])
            ->assertForbidden();
        $this->actingAs($viewer)
            ->get("/procurements?bulkStatus[]={$procurement->procID}")
            ->assertForbidden();
    }

    public function test_it_applies_one_stage_and_remark_to_every_per_lot_pr(): void
    {
        $lots = Procurement::factory()->count(3)->create(['procurement_type' => 'perLot']);
        PrLotPrstage::query()->create(['procID' => $lots[0]->procID, 'pr_stage_id' => 2]);
        $remark = Remarks::factory()->create();

        $this->actingAs($this->user)
            ->put('/procurements/bulk-status', [
                'items' => $lots->pluck('procID')->all(),
                'selectedStageId' => 1,
                'remarksId' => $remark->id,
                'lotNotes' => 'Bulk note',
            ])
            ->assertRedirect();

        foreach ($lots as $lot) {
            $this->assertSame(1, (int) PrLotPrstage::query()->where('procID', $lot->procID)->latest('id')->value('pr_stage_id'));
            $this->assertDatabaseHas('pr_lot_remark', ['procID' => $lot->procID, 'remarks_id' => $remark->id, 'notes' => 'Bulk note']);
        }
        // The one that had a stage keeps it as history.
        $this->assertDatabaseHas('pr_lot_prstage', ['procID' => $lots[0]->procID, 'pr_stage_id' => 1, 'stage_history' => '2']);
    }

    public function test_an_unchanged_stage_writes_no_new_row_and_a_blank_stage_keeps_the_current_one(): void
    {
        $lot = Procurement::factory()->create(['procurement_type' => 'perLot']);
        PrLotPrstage::query()->create(['procID' => $lot->procID, 'pr_stage_id' => 1]);

        $this->actingAs($this->user)
            ->put('/procurements/bulk-status', ['items' => [$lot->procID], 'selectedStageId' => 1])
            ->assertRedirect();
        $this->assertSame(1, PrLotPrstage::query()->where('procID', $lot->procID)->count());

        $this->actingAs($this->user)
            ->put('/procurements/bulk-status', ['items' => [$lot->procID], 'lotNotes' => 'Only a note'])
            ->assertRedirect();
        $this->assertSame(1, PrLotPrstage::query()->where('procID', $lot->procID)->count());
        $this->assertSame(1, PrLotRemark::query()->where('procID', $lot->procID)->count());
    }

    public function test_a_blank_remark_or_note_keeps_each_prs_current_one(): void
    {
        $lots = Procurement::factory()->count(2)->create(['procurement_type' => 'perLot']);
        [$old, $new] = [Remarks::factory()->create(), Remarks::factory()->create()];
        foreach ($lots as $i => $lot) {
            PrLotRemark::query()->create(['procID' => $lot->procID, 'remarks_id' => $old->id, 'notes' => "Note {$i}", 'remark_history' => '2026-01-01']);
        }
        $ids = $lots->pluck('procID')->all();

        $this->actingAs($this->user)
            ->put('/procurements/bulk-status', ['items' => $ids, 'remarksId' => $new->id])
            ->assertSessionHasNoErrors();
        foreach ($lots as $i => $lot) {
            $this->assertDatabaseHas('pr_lot_remark', ['procID' => $lot->procID, 'remarks_id' => $new->id, 'notes' => "Note {$i}"]);
        }

        $this->travel(1)->minutes();
        $this->actingAs($this->user)
            ->put('/procurements/bulk-status', ['items' => $ids, 'lotNotes' => 'Changed'])
            ->assertSessionHasNoErrors();
        foreach ($lots as $lot) {
            $this->assertDatabaseHas('pr_lot_remark', ['procID' => $lot->procID, 'remarks_id' => $new->id, 'notes' => 'Changed']);
        }
    }

    public function test_it_needs_something_to_apply(): void
    {
        $lot = Procurement::factory()->create(['procurement_type' => 'perLot']);

        $this->actingAs($this->user)
            ->put('/procurements/bulk-status', ['items' => [$lot->procID]])
            ->assertSessionHasErrors('selectedStageId');
        $this->actingAs($this->user)
            ->put('/procurements/bulk-status', ['selectedStageId' => 1])
            ->assertSessionHasErrors('items');
    }

    public function test_per_item_prs_are_skipped(): void
    {
        $lot = Procurement::factory()->create(['procurement_type' => 'perLot']);
        $item = Procurement::factory()->create(['procurement_type' => 'perItem']);

        $this->actingAs($this->user)
            ->put('/procurements/bulk-status', ['items' => [$lot->procID, $item->procID], 'selectedStageId' => 1])
            ->assertRedirect();

        $this->assertDatabaseHas('pr_lot_prstage', ['procID' => $lot->procID, 'pr_stage_id' => 1]);
        $this->assertDatabaseMissing('pr_lot_prstage', ['procID' => $item->procID]);
    }

    public function test_the_list_serves_the_modal_data(): void
    {
        $lot = Procurement::factory()->create(['procurement_type' => 'perLot']);
        $item = Procurement::factory()->create(['procurement_type' => 'perItem']);
        PrLotPrstage::query()->create(['procID' => $lot->procID, 'pr_stage_id' => 1]);
        $this->user->givePermissionTo(Permission::findOrCreate('view_any_procurement', 'web'));

        $this->actingAs($this->user)
            ->get("/procurements?bulkStatus[]={$lot->procID}&bulkStatus[]={$item->procID}")
            ->assertInertia(fn (Assert $page): Assert => $page
                ->has('bulkStatus.procurements', 1)
                ->where('bulkStatus.procurements.0.procID', $lot->procID)
                ->has('bulkStatus.stages')
                ->has('bulkStatus.remarks'));
    }
}
