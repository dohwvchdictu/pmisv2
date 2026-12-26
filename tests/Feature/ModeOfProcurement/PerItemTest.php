<?php

namespace Tests\Feature\ModeOfProcurement;

use App\Actions\ModeOfProcurement\SaveItemModes;
use App\Models\ModeOfProcurement;
use App\Models\PostProcurement;
use App\Models\PrItem;
use App\Models\PrItemPrstage;
use App\Models\Procurement;
use App\Models\ProcurementStage;
use App\Models\Remarks;
use App\Models\Supplier;
use App\Models\User;
use App\Support\Mop\MopRules;
use App\Support\Mop\SaveFailure;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Inertia\Testing\AssertableInertia as Assert;
use RuntimeException;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

/**
 * /mode-of-procurement/{procID}/update-per-item (v1 ModeOfProcurementPerItemPage).
 */
class PerItemTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    private Procurement $pr;

    protected function setUp(): void
    {
        parent::setUp();

        resolve(PermissionRegistrar::class)->forgetCachedPermissions();
        $this->user = User::factory()->create();
        $this->user->givePermissionTo(Permission::findOrCreate('update_mode::of::procurement', 'web'));
        // Update per Item opens over the list, which needs view_any.
        $this->user->givePermissionTo(Permission::findOrCreate('view_any_mode::of::procurement', 'web'));
        Permission::findOrCreate('edit_mode::of::procurement', 'web');

        foreach ([1 => 'Pending', 2 => 'Public Bidding', 3 => 'Limited Source Bidding', 8 => 'Small Value Procurement'] as $id => $name) {
            ModeOfProcurement::factory()->create(['id' => $id, 'modeofprocurements' => $name]);
        }
        foreach ([1, 3, 4, 7, 8, 15, 16, 17, 29, 31, 32] as $id) {
            ProcurementStage::factory()->create(['id' => $id]);
        }
        foreach ([1, 3] as $id) {
            Remarks::factory()->create(['id' => $id]);
        }

        $this->pr = Procurement::factory()->perItem()->create(['pr_number' => '2026-0002', 'abc' => 150000]);
        foreach (['A' => ['Item 10', 300000], 'B' => ['Item 2', 50000]] as $suffix => [$no, $amount]) {
            PrItem::factory()->create([
                'procID' => $this->pr->procID, 'prItemID' => $this->id($suffix), 'item_no' => $no,
                'description' => "Supply {$suffix}", 'amount' => $amount,
            ]);
            DB::table('pr_item_prstage')->insert(['procID' => $this->pr->procID, 'prItemID' => $this->id($suffix), 'pr_stage_id' => 1, 'created_at' => '2026-01-01 00:00:00']);
        }
        $this->mop('A', 'MOP-1-1', 1, 1);
        $this->mop('B', 'MOP-1-1', 1, 1);
    }

    private function id(string $suffix): string
    {
        return $this->pr->procID.'-'.$suffix;
    }

    /** The list with the Update modal open (?update=procID). */
    private function modal(): string
    {
        return '/mode-of-procurement?update='.$this->pr->procID;
    }

    private function url(string $suffix = ''): string
    {
        return '/mode-of-procurement/'.$this->pr->procID.'/update-per-item'.$suffix;
    }

    private function mop(string $item, string $uid, int $mode, int $order): void
    {
        DB::table('mop_item')->insert(['procID' => $this->pr->procID, 'prItemID' => $this->id($item), 'uid' => $uid, 'mode_of_procurement_id' => $mode, 'mode_order' => $order]);
    }

    /**
     * The page's items, keyed by the item suffix (A, B).
     *
     * @return array<string, array<string, mixed>>
     */
    private function items(?User $as = null): array
    {
        $items = [];
        $this->actingAs($as ?? $this->user)->get($this->modal())->assertInertia(function (Assert $page) use (&$items): Assert {
            foreach ($page->toArray()['props']['update']['items'] as $item) {
                $items[substr((string) $item['prItemID'], -1)] = $item;
            }

            return $page;
        });

        return $items;
    }

    /**
     * @param  array<string, array<string, mixed>>  $items
     * @return array<string, mixed>
     */
    private function payload(array $items): array
    {
        return ['items' => array_values(array_map(fn (array $i): array => ['prItemID' => $i['prItemID'], 'modes' => $i['modes']], $items))];
    }

    /**
     * @param  array<string, mixed>  $values
     * @return array<string, mixed>
     */
    private function newRow(string $uid, int $mode, int $order, array $values = []): array
    {
        $row = ['id' => null, 'uid' => $uid, 'mode_of_procurement_id' => $mode, 'mode_order' => $order];
        foreach (MopRules::SCHEDULE_FIELDS as $field) {
            $row[$field] = null;
        }

        return [...$row, ...$values];
    }

    private function flash(): ?string
    {
        return session('inertia.flash_data')['alert']['title'] ?? null;
    }

    public function test_it_needs_update_permission(): void
    {
        $this->actingAs(User::factory()->create())->get($this->url())->assertForbidden();

        // The list alone does not open the modal (v1's page needed update_…).
        $listOnly = User::factory()->create();
        $listOnly->givePermissionTo(Permission::findOrCreate('view_any_mode::of::procurement', 'web'));
        $this->actingAs($listOnly)->get($this->modal())->assertForbidden();
    }

    public function test_the_old_page_url_opens_the_modal_on_the_list(): void
    {
        $this->actingAs($this->user)->get($this->url().'?page=2')
            ->assertRedirect('/mode-of-procurement?page=2&update='.$this->pr->procID);

        // A Per Lot PR's old Per Item URL lands on the same modal link (the list picks the type).
        $lot = Procurement::factory()->create();
        $this->actingAs($this->user)->get('/mode-of-procurement/'.$lot->procID.'/update-per-item')
            ->assertRedirect('/mode-of-procurement?update='.$lot->procID);
    }

    public function test_items_are_in_item_number_order(): void
    {
        $this->actingAs($this->user)->get($this->modal())->assertInertia(fn (Assert $page): Assert => $page
            ->component('mode-of-procurement/index')
            ->where('update.type', 'perItem')
            ->has('update.items', 2)
            ->where('update.items.0.item_no', 'Item 2')
            ->where('update.items.1.item_no', 'Item 10')
            ->where('update.items.0.modes.0.uid', 'MOP-1-1'));
    }

    public function test_a_save_returns_to_the_list_with_the_modal_open(): void
    {
        $this->actingAs($this->user)->from($this->modal())->put($this->url('/modes'), $this->payload($this->items()))
            ->assertRedirect($this->modal());
    }

    public function test_a_new_mode_takes_the_next_saved_order_and_moves_the_item_stage(): void
    {
        $items = $this->items();
        // The client's order is ignored: the saved order is the item's highest plus one.
        $items['A']['modes'][] = $this->newRow('temp_1', 2, 7);

        $this->actingAs($this->user)->put($this->url('/modes'), $this->payload($items))->assertSessionHasNoErrors();

        $this->assertSame('Mode Added Successfully!', $this->flash());
        $this->assertDatabaseHas('mop_item', ['prItemID' => $this->id('A'), 'uid' => 'MOP-2-2', 'mode_order' => 2]);
        // Only item A moves: mode 2 → stage 3, with an Ongoing remark.
        $this->assertDatabaseHas('pr_item_prstage', ['prItemID' => $this->id('A'), 'pr_stage_id' => 3, 'stage_history' => '1']);
        $this->assertDatabaseHas('pr_item_remark', ['prItemID' => $this->id('A'), 'remarks_id' => 3]);
        $this->assertDatabaseMissing('pr_item_prstage', ['prItemID' => $this->id('B'), 'pr_stage_id' => 3]);
    }

    public function test_every_item_needs_a_mode(): void
    {
        DB::table('mop_item')->where('prItemID', $this->id('B'))->delete();
        $items = $this->items();
        $this->assertStringStartsWith('new_', $items['B']['modes'][0]['uid']);

        $this->actingAs($this->user)->put($this->url('/modes'), $this->payload($items))
            ->assertSessionHasErrors(['modes' => 'Item Item 2: Mode of Procurement is required.']);
    }

    public function test_changing_a_saved_mode_relabels_it_in_place(): void
    {
        $this->mop('A', 'MOP-3-2', 3, 2);
        $items = $this->items();
        $items['A']['modes'][1]['mode_of_procurement_id'] = 2;

        $this->actingAs($this->user)->put($this->url('/modes'), $this->payload($items))->assertSessionHasNoErrors();

        $this->assertDatabaseHas('mop_item', ['prItemID' => $this->id('A'), 'uid' => 'MOP-2-2', 'mode_of_procurement_id' => 2, 'mode_order' => 2]);
        $this->assertDatabaseCount('mop_item', 3);
    }

    public function test_bidding_schedule_rules_per_item(): void
    {
        $this->mop('A', 'MOP-2-2', 2, 2);
        $items = $this->items();
        $row = &$items['A']['modes'][1];

        $row['bidding_number'] = '2';
        $this->actingAs($this->user)->put($this->url('/modes'), $this->payload($items))
            ->assertSessionHasErrors([SaveItemModes::SCHEDULE => 'Item Item 10 (Supply A): Bidding Number must be "1" (next available sequence).']);

        // v1 lists several errors as "• " lines ("Schedule Validation Failed").
        $row['bidding_number'] = '1';
        $row['bidding_result'] = 'SUCCESSFUL';
        $this->actingAs($this->user)->put($this->url('/modes'), $this->payload($items))
            ->assertSessionHasErrors([SaveItemModes::SCHEDULE => "\n• Item Item 10 (Supply A): Cannot set Bidding Result to 'SUCCESSFUL' without IB No., Submission & Opening of Bids or Pre-Proc Conference.\n• Item Item 10 (Supply A): Bid Evaluation Date, Post Qualification Date required for SUCCESSFUL bidding result."]);

        // From the history modal v1 checks first, under "Validation Failed".
        $this->actingAs($this->user)->put($this->url('/modes'), [...$this->payload($items), 'editing_uid' => 'MOP-2-2'])
            ->assertSessionHasErrors('modes');

        $row['bidding_result'] = null;
        $row['ib_number'] = 'IB-7';
        $row['pre_bid_conf'] = '2026-02-20';
        $this->actingAs($this->user)->put($this->url('/modes'), $this->payload($items))->assertSessionHasNoErrors();
        $this->assertDatabaseHas('bid_schedules', ['ref_id' => $this->id('A'), 'mop_uid' => 'MOP-2-2', 'uid' => 'MOP-2-2-1', 'ib_number' => 'IB-7']);
        $this->assertDatabaseHas('pr_item_prstage', ['prItemID' => $this->id('A'), 'pr_stage_id' => 4]);
    }

    public function test_bulk_edit(): void
    {
        $this->mop('A', 'MOP-2-2', 2, 2);
        $this->mop('B', 'MOP-3-2', 3, 2);

        $this->actingAs($this->user)->put($this->url('/bulk'), ['items' => [$this->id('A'), $this->id('B')], 'mode_of_procurement_id' => 2])
            ->assertSessionHasErrors(['bulk_selection' => 'Items have different modes: Public Bidding, Limited Source Bidding. Bulk edit requires all selected items to have the same mode of procurement.']);

        DB::table('mop_item')->where('uid', 'MOP-3-2')->update(['uid' => 'MOP-2-2', 'mode_of_procurement_id' => 2]);
        $this->actingAs($this->user)->put($this->url('/bulk'), [
            'items' => [$this->id('A'), $this->id('B')], 'mode_of_procurement_id' => 2,
            'bidding_number' => '1', 'ib_number' => 'IB-9', 'pre_proc_conference' => '2026-02-01',
        ])->assertSessionHasNoErrors();

        $this->assertSame('Bulk Edit Saved', $this->flash());
        $this->assertDatabaseHas('bid_schedules', ['ref_id' => $this->id('A'), 'mop_uid' => 'MOP-2-2', 'ib_number' => 'IB-9']);
        $this->assertDatabaseHas('bid_schedules', ['ref_id' => $this->id('B'), 'mop_uid' => 'MOP-2-2', 'ib_number' => 'IB-9']);
    }

    public function test_bulk_edit_with_nothing_to_change_says_no_changes(): void
    {
        $this->mop('A', 'MOP-2-2', 2, 2);
        DB::table('bid_schedules')->insert(['ref_id' => $this->id('A'), 'mop_uid' => 'MOP-2-2', 'uid' => 'MOP-2-2-1', 'bidding_number' => '1', 'ib_number' => 'IB-SAME']);
        $this->mop('B', 'MOP-2-2', 2, 2);
        DB::table('bid_schedules')->insert(['ref_id' => $this->id('B'), 'mop_uid' => 'MOP-2-2', 'uid' => 'MOP-2-2-1', 'bidding_number' => '1', 'ib_number' => 'IB-SAME']);

        $this->actingAs($this->user)->put($this->url('/bulk'), [
            'items' => [$this->id('A'), $this->id('B')], 'mode_of_procurement_id' => 2, 'bidding_number' => '1', 'ib_number' => 'IB-SAME',
        ])->assertSessionHasNoErrors();

        $this->assertSame('No Changes', $this->flash());
    }

    public function test_a_single_item_edit_can_clear_a_field(): void
    {
        // One item's Edit saves through /modes (v1's row save), so a blanked field is cleared.
        $this->mop('A', 'MOP-2-2', 2, 2);
        DB::table('bid_schedules')->insert(['ref_id' => $this->id('A'), 'mop_uid' => 'MOP-2-2', 'uid' => 'MOP-2-2-1', 'bidding_number' => '1', 'ib_number' => 'IB-OLD', 'pre_proc_conference' => '2026-02-01']);

        $items = $this->items();
        $items['A']['modes'][1]['ib_number'] = '';
        $this->actingAs($this->user)->put($this->url('/modes'), [...$this->payload($items), 'editing_uid' => null])->assertSessionHasNoErrors();

        $this->assertSame('Updates Saved!', $this->flash());
        $this->assertDatabaseMissing('bid_schedules', ['ref_id' => $this->id('A'), 'ib_number' => 'IB-OLD']);
        $this->assertDatabaseHas('bid_schedules', ['ref_id' => $this->id('A'), 'mop_uid' => 'MOP-2-2', 'pre_proc_conference' => '2026-02-01']);
    }

    public function test_bulk_edit_add_mode_appends_a_new_round_after_the_current_one(): void
    {
        // Both items are Pending (MOP-1-1). Add Mode of Procurement adds a round (user, 2026-12-10; v1 changed the row in place).
        $this->actingAs($this->user)->put($this->url('/bulk'), [
            'items' => [$this->id('A'), $this->id('B')], 'mode_of_procurement_id' => 2, 'add_mode' => true,
            'bidding_number' => '1', 'ib_number' => 'IB-ADD', 'pre_proc_conference' => '2026-02-01',
        ])->assertSessionHasNoErrors();

        $this->assertSame('Bulk Edit Saved', $this->flash());
        foreach (['A', 'B'] as $suffix) {
            // The Pending round stays as history; the new round is order 2 with uid MOP-{mode}-{order}.
            $this->assertDatabaseHas('mop_item', ['prItemID' => $this->id($suffix), 'uid' => 'MOP-1-1', 'mode_order' => 1]);
            $this->assertDatabaseHas('mop_item', ['prItemID' => $this->id($suffix), 'uid' => 'MOP-2-2', 'mode_of_procurement_id' => 2, 'mode_order' => 2]);
            $this->assertDatabaseHas('bid_schedules', ['ref_id' => $this->id($suffix), 'mop_uid' => 'MOP-2-2', 'ib_number' => 'IB-ADD']);
        }
    }

    public function test_bulk_edit_add_mode_still_requires_a_mode(): void
    {
        $this->actingAs($this->user)->put($this->url('/bulk'), [
            'items' => [$this->id('A')], 'add_mode' => true, 'ib_number' => 'IB-ADD',
        ])->assertSessionHasErrors(['bulk' => 'Mode of Procurement is required.']);
        $this->assertDatabaseMissing('mop_item', ['uid' => 'MOP-2-2']);
    }

    public function test_award_details_and_forward_to_pmu(): void
    {
        $this->mop('B', 'MOP-8-2', 8, 2);
        DB::table('pr_svps')->insert([
            'ref_id' => $this->id('B'), 'mop_uid' => 'MOP-8-2', 'uid' => 'MOP-8-2-1', 'resolution_number_mop' => 'RES-1',
            'rfq_no' => 'RFQ-1', 'canvass_date' => '2026-02-01', 'date_returned_of_canvass' => '2026-02-03', 'abstract_of_canvass_date' => '2026-02-05',
        ]);
        $supplier = Supplier::query()->create(['name' => 'ACME Medical', 'slug' => 'acme-medical']);

        // Per item only the award resolution number is required.
        $this->actingAs($this->user)->put($this->url('/post'), ['posts' => [$this->id('B') => ['notice_of_award_number' => 'NOA-9']]])
            ->assertSessionHasErrors(['posts.'.$this->id('B').'.resolution_award_number' => 'Item Item 2 (Supply B): Resolution Award Number is required.']);
        $this->actingAs($this->user)->put($this->url('/post'), ['posts' => [$this->id('B') => ['resolution_award_number' => 'RA-9', 'notice_of_award_number' => 'NOA-9']]])
            ->assertSessionHasNoErrors();
        $this->assertDatabaseHas('post_procurements', ['ref_id' => $this->id('B'), 'resolution_award_number' => 'RA-9', 'resolution_award_date' => null]);

        // Forwarding needs six award fields.
        $this->actingAs($this->user)->post($this->url('/forward'), ['items' => [$this->id('B')], 'actual_date_forwarded' => '2026-02-20T10:00'])
            ->assertSessionHasErrors(['items']);

        $this->actingAs($this->user)->put($this->url('/post'), ['posts' => [$this->id('B') => [
            'resolution_award_number' => 'RA-9', 'resolution_award_date' => '2026-02-10', 'notice_of_award_number' => 'NOA-9',
            'notice_of_award' => '2026-02-12', 'awarded_amount' => '45,000.00', 'supplier_id' => $supplier->id, 'date_receipt_of_supplier_noa' => '2026-02-13',
        ]]])->assertSessionHasNoErrors();
        $this->assertDatabaseHas('pr_item_prstage', ['prItemID' => $this->id('B'), 'pr_stage_id' => 17]);

        $this->actingAs($this->user)->post($this->url('/forward'), ['items' => [$this->id('B')], 'actual_date_forwarded' => '2026-02-20T10:00'])
            ->assertSessionHasNoErrors();
        $this->assertDatabaseHas('pr_item_prstage', ['prItemID' => $this->id('B'), 'pr_stage_id' => 7, 'stage_history' => '17', 'actual_date_forwarded' => '2026-02-20 10:00:00']);
        $this->assertDatabaseHas('pr_item_remark', ['prItemID' => $this->id('B'), 'remarks_id' => 1]);
        // The 10-day date (Feb 23) is the deadline, as Update per Lot writes it; v1 put it in po_date.
        $this->assertDatabaseHas('pmu_po', ['ref_id' => $this->id('B'), 'po_date_deadline' => '2026-02-23', 'po_date' => null]);
        DB::table('pmu_po')->where('ref_id', $this->id('B'))->update(['po_date' => '2026-02-19']);

        // Re-forwarding updates the date; like v1, the server doesn't check edit_mode::of::procurement.
        $this->actingAs($this->user)->post($this->url('/forward'), ['items' => [$this->id('B')], 'actual_date_forwarded' => '2026-02-21T10:00'])
            ->assertSessionHasNoErrors();
        $this->assertSame('Forwarded date updated for 1 procurement(s).', session('inertia.flash_data')['alert']['text'] ?? null);
        $this->assertDatabaseHas('pr_item_prstage', ['prItemID' => $this->id('B'), 'pr_stage_id' => 7, 'actual_date_forwarded' => '2026-02-21 10:00:00']);
        // The PO date entered in PMU survives.
        $this->assertDatabaseHas('pmu_po', ['ref_id' => $this->id('B'), 'po_date' => '2026-02-19']);
    }

    public function test_a_failed_forward_is_reported_like_v1(): void
    {
        $this->mop('B', 'MOP-8-2', 8, 2);
        DB::table('pr_svps')->insert([
            'ref_id' => $this->id('B'), 'mop_uid' => 'MOP-8-2', 'uid' => 'MOP-8-2-1', 'resolution_number_mop' => 'RES-1',
            'rfq_no' => 'RFQ-1', 'canvass_date' => '2026-02-01', 'date_returned_of_canvass' => '2026-02-03', 'abstract_of_canvass_date' => '2026-02-05',
        ]);
        $supplier = Supplier::query()->create(['name' => 'ACME Medical', 'slug' => 'acme-medical']);
        DB::table('post_procurements')->insert([
            'ref_id' => $this->id('B'), 'resolution_award_number' => 'RA-9', 'resolution_award_date' => '2026-02-10', 'notice_of_award_number' => 'NOA-9',
            'notice_of_award' => '2026-02-12', 'awarded_amount' => 45000, 'supplier_id' => $supplier->id, 'date_receipt_of_supplier_noa' => '2026-02-13',
        ]);
        Event::listen('eloquent.creating: '.PrItemPrstage::class, fn (): never => throw new RuntimeException('boom'));

        $this->actingAs($this->user)->post($this->url('/forward'), ['items' => [$this->id('B')], 'actual_date_forwarded' => '2026-02-20T10:00'])
            ->assertSessionHasErrors([SaveFailure::FORWARD => 'Failed to forward to PMU. Please try again.']);
        $this->assertDatabaseMissing('pr_item_prstage', ['prItemID' => $this->id('B'), 'pr_stage_id' => 7]);

        Event::forget('eloquent.creating: '.PrItemPrstage::class);
    }

    public function test_an_edited_history_row_is_saved(): void
    {
        $this->mop('A', 'MOP-2-2', 2, 2);
        DB::table('bid_schedules')->insert(['ref_id' => $this->id('A'), 'mop_uid' => 'MOP-2-2', 'uid' => 'MOP-2-2-1', 'bidding_number' => '1', 'ib_number' => 'IB-1', 'sub_open_bids' => '2026-02-01', 'bidding_result' => 'UNSUCCESSFUL']);
        $this->mop('A', 'MOP-3-3', 3, 3);
        $items = $this->items();
        $items['A']['modes'][1]['ib_number'] = 'IB-CHANGED';

        // Like v1, the server saves every row it is sent; the page hides the pencil from users without edit_mode.
        $this->actingAs($this->user)->put($this->url('/modes'), [...$this->payload($items), 'editing_uid' => 'MOP-2-2'])->assertSessionHasNoErrors();
        $this->assertDatabaseHas('bid_schedules', ['ref_id' => $this->id('A'), 'mop_uid' => 'MOP-2-2', 'ib_number' => 'IB-CHANGED']);
    }

    public function test_a_rejected_bulk_edit_shows_the_saves_error(): void
    {
        $this->mop('A', 'MOP-2-2', 2, 2);
        $this->mop('B', 'MOP-2-2', 2, 2);
        // Another item without a mode makes the save reject the whole PR.
        PrItem::factory()->create(['procID' => $this->pr->procID, 'prItemID' => $this->id('C'), 'item_no' => 'Item 3']);

        $this->actingAs($this->user)->put($this->url('/bulk'), [
            'items' => [$this->id('A'), $this->id('B')], 'mode_of_procurement_id' => 2, 'ib_number' => 'IB-9', 'pre_proc_conference' => '2026-02-01',
        ])->assertSessionHasErrors(['modes' => 'Item Item 3: Mode of Procurement is required.']);

        $this->assertDatabaseMissing('bid_schedules', ['ib_number' => 'IB-9']);
    }

    public function test_bulk_edit_add_mode_is_blocked_after_a_successful_item_with_award_details(): void
    {
        // Without edit_mode::of::procurement the v1 permission check still applies to Add Mode.
        // With that permission the server has no canAddRebid guard on add_mode: only the UI hides the button.
        $this->mop('A', 'MOP-2-2', 2, 2);
        DB::table('bid_schedules')->insert(['ref_id' => $this->id('A'), 'mop_uid' => 'MOP-2-2', 'uid' => 'MOP-2-2-1', 'bidding_result' => 'SUCCESSFUL', 'bidding_number' => '1']);
        DB::table('post_procurements')->insert(['ref_id' => $this->id('A'), 'resolution_award_number' => 'RA-1']);
        $this->actingAs($this->user)->put($this->url('/bulk'), [
            'items' => [$this->id('A')], 'mode_of_procurement_id' => 2, 'add_mode' => true, 'bidding_number' => '2', 'ib_number' => 'IB-X',
        ])->assertSessionHasErrors('permission');

        $this->assertDatabaseMissing('mop_item', ['prItemID' => $this->id('A'), 'mode_order' => 3]);
    }

    public function test_an_inactive_mode_or_supplier_cannot_be_picked_on_items(): void
    {
        ModeOfProcurement::query()->whereKey(3)->update(['is_active' => false]);
        $items = $this->items();
        $items['A']['modes'][] = $this->newRow('new_1', 3, 2);

        $this->actingAs($this->user)->put($this->url('/modes'), $this->payload($items))
            ->assertSessionHasErrors(['modes' => 'The selected Mode of Procurement is inactive or does not exist.']);

        $saved = Supplier::query()->forceCreate(['name' => 'Saved', 'slug' => 'saved', 'is_active' => false]);
        $other = Supplier::query()->forceCreate(['name' => 'Other', 'slug' => 'other', 'is_active' => false]);
        // Item B needs a mode that can be awarded.
        $this->mop('B', 'MOP-8-2', 8, 2);
        DB::table('pr_svps')->insert([
            'ref_id' => $this->id('B'), 'mop_uid' => 'MOP-8-2', 'uid' => 'MOP-8-2-1', 'resolution_number_mop' => 'RES-1',
            'rfq_no' => 'RFQ-1', 'canvass_date' => '2026-02-01', 'date_returned_of_canvass' => '2026-02-03', 'abstract_of_canvass_date' => '2026-02-05',
        ]);
        PostProcurement::query()->forceCreate(['ref_id' => $this->id('B'), 'supplier_id' => $saved->id]);
        $post = fn (Supplier $supplier): array => ['posts' => [$this->id('B') => ['resolution_award_number' => 'RA-1', 'supplier_id' => $supplier->id]]];
        $bulk = fn (Supplier $supplier): array => ['items' => [$this->id('B')], 'supplier_id' => $supplier->id];

        $this->actingAs($this->user)->put($this->url('/post'), $post($other))
            ->assertSessionHasErrors('posts.'.$this->id('B').'.supplier_id');
        $this->actingAs($this->user)->put($this->url('/post'), $post($saved))
            ->assertSessionDoesntHaveErrors('posts.'.$this->id('B').'.supplier_id');
        $this->actingAs($this->user)->put($this->url('/post/bulk'), $bulk($other))->assertSessionHasErrors('supplier_id');
        $this->actingAs($this->user)->put($this->url('/post/bulk'), $bulk($saved))->assertSessionDoesntHaveErrors('supplier_id');
    }
}
