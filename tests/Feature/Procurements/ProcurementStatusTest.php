<?php

namespace Tests\Feature\Procurements;

use App\Models\PrItem;
use App\Models\Procurement;
use App\Models\ProcurementStage;
use App\Models\Remarks;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

/**
 * /procurements/{procID}/update_status (v1 PRUpdateStatus::save()).
 */
class ProcurementStatusTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();

        resolve(PermissionRegistrar::class)->forgetCachedPermissions();
        Date::setTestNow('2026-12-07 10:00:00');
        $this->user = User::factory()->create();
        $this->user->givePermissionTo(Permission::findOrCreate('update_procurement', 'web'));

        foreach ([1, 2, 3] as $id) {
            ProcurementStage::factory()->create(['id' => $id]);
        }
    }

    protected function tearDown(): void
    {
        Date::setTestNow();

        parent::tearDown();
    }

    public function test_it_needs_update_procurement(): void
    {
        $procurement = Procurement::factory()->create();
        $viewer = User::factory()->create();
        $viewer->givePermissionTo(Permission::findOrCreate('view_any_procurement', 'web'));

        $this->actingAs($viewer)
            ->get("/procurements/{$procurement->procID}/update_status")
            ->assertForbidden();
        // The modal on the list checks the same permission.
        $this->actingAs($viewer)
            ->get("/procurements?status={$procurement->procID}")
            ->assertForbidden();
    }

    public function test_v1_page_url_opens_the_modal_on_the_list(): void
    {
        $procurement = Procurement::factory()->create();

        $this->actingAs($this->user)
            ->get("/procurements/{$procurement->procID}/update_status?page=2")
            ->assertRedirect("/procurements?page=2&status={$procurement->procID}");
    }

    public function test_per_lot_modal_preselects_the_current_values(): void
    {
        $this->user->givePermissionTo(Permission::findOrCreate('view_any_procurement', 'web'));
        $procurement = Procurement::factory()->create();
        $remark = Remarks::factory()->create();
        DB::table('pr_lot_prstage')->insert(['procID' => $procurement->procID, 'pr_stage_id' => 2, 'created_at' => '2026-01-01']);
        DB::table('pr_lot_remark')->insert(['procID' => $procurement->procID, 'remarks_id' => $remark->id, 'notes' => 'Waiting', 'remark_history' => '2026-01-01']);

        $this->actingAs($this->user)
            ->get('/procurements')
            ->assertInertia(fn (Assert $page): Assert => $page->where('status', null));

        $this->actingAs($this->user)
            ->get("/procurements?status={$procurement->procID}")
            ->assertInertia(fn (Assert $page): Assert => $page
                ->component('procurements/index')
                ->where('status.procurement.procID', $procurement->procID)
                ->where('status.procurement.stage_id', 2)
                ->where('status.procurement.remarks_id', $remark->id)
                ->where('status.procurement.notes', 'Waiting')
                ->has('status.stages', 3));

        $this->actingAs($this->user)->get('/procurements?status=NOPE')->assertNotFound();
    }

    public function test_per_lot_writes_v1_rows(): void
    {
        $procurement = Procurement::factory()->create();
        $id = $procurement->procID;
        DB::table('pr_lot_prstage')->insert(['procID' => $id, 'pr_stage_id' => 1, 'stage_history' => '1', 'created_at' => '2026-01-01']);
        $remark = Remarks::factory()->create();

        $this->actingAs($this->user)
            // Saved from the modal: back to the list's page, modal closed.
            ->put("/procurements/{$id}/update_status?page=3&status={$id}", ['selectedStageId' => 2, 'remarksId' => $remark->id, 'lotNotes' => 'Posted'])
            ->assertRedirect('/procurements?page=3');

        $this->assertDatabaseHas('pr_lot_prstage', ['procID' => $id, 'pr_stage_id' => 2, 'stage_history' => '1']);
        $this->assertDatabaseHas('pr_lot_remark', ['procID' => $id, 'remarks_id' => $remark->id, 'notes' => 'Posted', 'remark_history' => '2026-12-07 10:00:00']);

        // Same stage again: no new stage row, but v1 adds the remark again.
        $this->actingAs($this->user)
            ->put("/procurements/{$id}/update_status", ['selectedStageId' => 2, 'remarksId' => $remark->id, 'lotNotes' => 'Posted']);
        $this->assertDatabaseCount('pr_lot_prstage', 2);
        $this->assertDatabaseCount('pr_lot_remark', 2);

        // No remark and no notes: no remark row.
        $this->actingAs($this->user)
            ->put("/procurements/{$id}/update_status", ['selectedStageId' => 3]);
        $this->assertDatabaseHas('pr_lot_prstage', ['procID' => $id, 'pr_stage_id' => 3, 'stage_history' => '2']);
        $this->assertDatabaseCount('pr_lot_remark', 2);
    }

    public function test_per_lot_needs_a_stage(): void
    {
        $procurement = Procurement::factory()->create();

        $this->actingAs($this->user)
            ->put("/procurements/{$procurement->procID}/update_status", ['selectedStageId' => ''])
            ->assertSessionHasErrors(['selectedStageId' => 'Please select a procurement stage.']);
    }

    public function test_per_item_writes_v1_rows_and_message(): void
    {
        $procurement = Procurement::factory()->perItem()->create();
        $id = $procurement->procID;
        PrItem::factory()->create(['procID' => $id, 'prItemID' => "{$id}-1"]);
        PrItem::factory()->create(['procID' => $id, 'prItemID' => "{$id}-2"]);
        DB::table('pr_item_prstage')->insert([
            ['procID' => $id, 'prItemID' => "{$id}-1", 'pr_stage_id' => 1, 'stage_history' => '1', 'created_at' => '2026-01-01'],
            ['procID' => $id, 'prItemID' => "{$id}-2", 'pr_stage_id' => 1, 'stage_history' => '1', 'created_at' => '2026-01-01'],
        ]);
        $remark = Remarks::factory()->create();

        $this->actingAs($this->user)
            ->put("/procurements/{$id}/update_status", ['items' => [
                ['prItemID' => "{$id}-1", 'stage_id' => 2, 'remarks_id' => null, 'notes' => ''],
                ['prItemID' => "{$id}-2", 'stage_id' => 1, 'remarks_id' => $remark->id, 'notes' => 'Check'],
            ]])
            ->assertRedirect('/procurements');
        $this->assertSame('1 item(s) status updated and 1 note(s)/remark(s) added successfully.', session('inertia.flash_data')['alert']['text'] ?? null);

        $this->assertDatabaseHas('pr_item_prstage', ['prItemID' => "{$id}-1", 'pr_stage_id' => 2, 'stage_history' => '1']);
        $this->assertDatabaseCount('pr_item_prstage', 3);
        $this->assertDatabaseHas('pr_item_remark', ['prItemID' => "{$id}-2", 'remarks_id' => $remark->id, 'notes' => 'Check']);

        // Nothing selected: v1's "No Changes", and the modal stays open.
        $this->actingAs($this->user)
            ->from("/procurements?status={$id}")
            ->put("/procurements/{$id}/update_status?status={$id}", ['items' => [
                ['prItemID' => "{$id}-1", 'stage_id' => 2, 'remarks_id' => null, 'notes' => ''],
            ]])
            ->assertRedirect("/procurements?status={$id}");
        $this->assertSame('No Changes', session('inertia.flash_data')['alert']['title'] ?? null);
    }

    public function test_a_blank_remark_or_note_keeps_each_items_current_one(): void
    {
        $procurement = Procurement::factory()->perItem()->create();
        $id = $procurement->procID;
        [$old, $new] = [Remarks::factory()->create(), Remarks::factory()->create()];
        foreach ([1, 2] as $n) {
            PrItem::factory()->create(['procID' => $id, 'prItemID' => "{$id}-{$n}"]);
            DB::table('pr_item_remark')->insert(['procID' => $id, 'prItemID' => "{$id}-{$n}", 'remarks_id' => $old->id, 'notes' => "Note {$n}", 'remark_history' => '2026-01-01']);
        }
        $save = fn (?int $remarksId, string $notes, array $items) => $this->actingAs($this->user)
            ->put("/procurements/{$id}/update_status", ['items' => array_map(
                fn (int $n): array => ['prItemID' => "{$id}-{$n}", 'stage_id' => null, 'remarks_id' => $remarksId, 'notes' => $notes],
                $items,
            )])
            ->assertSessionHasNoErrors();

        // Remark only: each item keeps its own note.
        $save($new->id, '', [1, 2]);
        foreach ([1, 2] as $n) {
            $this->assertDatabaseHas('pr_item_remark', ['prItemID' => "{$id}-{$n}", 'remarks_id' => $new->id, 'notes' => "Note {$n}"]);
        }

        // Note only: the remark stays.
        Date::setTestNow('2026-12-07 11:00:00');
        $save(null, 'Changed', [1]);
        $this->assertDatabaseHas('pr_item_remark', ['prItemID' => "{$id}-1", 'remarks_id' => $new->id, 'notes' => 'Changed']);

        // Neither: no remark row.
        $save(null, '', [1]);
        $this->assertDatabaseCount('pr_item_remark', 5);
    }

    public function test_the_per_lot_form_can_still_clear_a_note(): void
    {
        $procurement = Procurement::factory()->create(['procurement_type' => 'perLot']);
        $id = $procurement->procID;
        $remark = Remarks::factory()->create();
        DB::table('pr_lot_remark')->insert(['procID' => $id, 'remarks_id' => $remark->id, 'notes' => 'Old', 'remark_history' => '2026-01-01']);

        $this->actingAs($this->user)
            ->put("/procurements/{$id}/update_status", ['selectedStageId' => 1, 'remarksId' => $remark->id, 'lotNotes' => ''])
            ->assertSessionHasNoErrors();

        $this->assertDatabaseHas('pr_lot_remark', ['procID' => $id, 'remark_history' => '2026-12-07 10:00:00', 'notes' => null]);
    }

    public function test_keep_open_stays_on_the_modal_after_saving_items(): void
    {
        $procurement = Procurement::factory()->create(['procurement_type' => 'perItem']);
        $id = $procurement->procID;
        PrItem::factory()->create(['procID' => $id, 'prItemID' => "{$id}-1"]);

        // Bulk Edit inside the modal: back to the open modal, not the closed list.
        $this->actingAs($this->user)
            ->from("/procurements?status={$id}")
            ->put("/procurements/{$id}/update_status?status={$id}", [
                'keep_open' => true,
                'items' => [['prItemID' => "{$id}-1", 'stage_id' => 2, 'remarks_id' => null, 'notes' => '']],
            ])
            ->assertRedirect("/procurements?status={$id}");
        $this->assertDatabaseHas('pr_item_prstage', ['prItemID' => "{$id}-1", 'pr_stage_id' => 2]);

        // The modal's own Save still returns to the list.
        $this->actingAs($this->user)
            ->from("/procurements?status={$id}")
            ->put("/procurements/{$id}/update_status?status={$id}", [
                'items' => [['prItemID' => "{$id}-1", 'stage_id' => 3, 'remarks_id' => null, 'notes' => '']],
            ])
            ->assertRedirect('/procurements');
    }

    public function test_an_inactive_stage_cannot_be_picked_but_the_current_one_stays(): void
    {
        $procurement = Procurement::factory()->create();
        $id = $procurement->procID;
        DB::table('pr_lot_prstage')->insert(['procID' => $id, 'pr_stage_id' => 1, 'stage_history' => '1', 'created_at' => '2026-01-01']);
        ProcurementStage::query()->whereKey([1, 2])->update(['is_active' => false]);

        $this->actingAs($this->user)
            ->put("/procurements/{$id}/update_status", ['selectedStageId' => 2])
            ->assertSessionHasErrors('selectedStageId');

        $this->actingAs($this->user)
            ->put("/procurements/{$id}/update_status", ['selectedStageId' => 1, 'lotNotes' => 'Still here'])
            ->assertSessionHasNoErrors();
    }

    public function test_each_item_keeps_only_its_own_inactive_stage(): void
    {
        $procurement = Procurement::factory()->perItem()->create();
        $id = $procurement->procID;
        foreach ([1 => 1, 2 => 2] as $item => $stage) {
            PrItem::factory()->create(['procID' => $id, 'prItemID' => "{$id}-{$item}"]);
            DB::table('pr_item_prstage')->insert(['procID' => $id, 'prItemID' => "{$id}-{$item}", 'pr_stage_id' => $stage, 'stage_history' => '1', 'created_at' => '2026-01-01']);
        }
        ProcurementStage::query()->whereKey([1, 2])->update(['is_active' => false]);
        $row = fn (int $item, int $stage): array => ['prItemID' => "{$id}-{$item}", 'stage_id' => $stage, 'remarks_id' => null, 'notes' => ''];

        $this->actingAs($this->user)
            ->put("/procurements/{$id}/update_status", ['items' => [$row(1, 1), $row(2, 1)]])
            ->assertSessionHasErrors('items.1.stage_id');

        $this->actingAs($this->user)
            ->put("/procurements/{$id}/update_status", ['items' => [$row(1, 1), $row(2, 2)]])
            ->assertSessionHasNoErrors();
    }
}
