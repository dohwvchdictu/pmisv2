<?php

namespace Tests\Feature\ModeOfProcurement;

use App\Models\Audit;
use App\Models\ModeOfProcurement;
use App\Models\MopLot;
use App\Models\PostProcurement;
use App\Models\PrLotPrstage;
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
 * /mode-of-procurement/bulk-edit (v1 ModeOfProcurementBulkEditPerLotPage).
 */
class BulkEditTest extends TestCase
{
    use RefreshDatabase;

    private const string URL = '/mode-of-procurement/bulk-edit';

    private User $user;

    private Procurement $a;

    private Procurement $b;

    protected function setUp(): void
    {
        parent::setUp();

        resolve(PermissionRegistrar::class)->forgetCachedPermissions();
        $this->user = User::factory()->create();
        $this->user->givePermissionTo(Permission::findOrCreate('update_mode::of::procurement', 'web'));
        // Bulk Edit opens over the list, which needs view_any.
        $this->user->givePermissionTo(Permission::findOrCreate('view_any_mode::of::procurement', 'web'));

        foreach ([1 => 'Pending', 2 => 'Public Bidding', 3 => 'Limited Source Bidding', 8 => 'Small Value Procurement'] as $id => $name) {
            ModeOfProcurement::factory()->create(['id' => $id, 'modeofprocurements' => $name]);
        }
        foreach ([1, 3, 4, 7, 17, 31, 32] as $id) {
            ProcurementStage::factory()->create(['id' => $id]);
        }
        foreach ([1, 3] as $id) {
            Remarks::factory()->create(['id' => $id]);
        }

        $this->a = Procurement::factory()->create(['pr_number' => '2026-0001', 'abc' => 150000]);
        $this->b = Procurement::factory()->create(['pr_number' => '2026-0002', 'abc' => 90000]);
        foreach ([$this->a, $this->b] as $pr) {
            DB::table('mop_lot')->insert(['procID' => $pr->procID, 'uid' => 'MOP-1-1', 'mode_of_procurement_id' => 1, 'mode_order' => 1]);
            DB::table('pr_lot_prstage')->insert(['procID' => $pr->procID, 'pr_stage_id' => 1, 'created_at' => '2026-01-01 00:00:00']);
        }
    }

    /** A complete SVP row, which opens the award (Post) step. */
    private function awardable(Procurement $pr): void
    {
        DB::table('mop_lot')->where('procID', $pr->procID)->update(['mode_of_procurement_id' => 8, 'uid' => 'MOP-8-1']);
        $row = ['uid' => 'MOP-8-1-1', 'ref_id' => $pr->procID, 'mop_uid' => 'MOP-8-1'];
        foreach (MopRules::svpCompleteFields(8) as $field) {
            $row[$field] = in_array($field, MopRules::DATE_FIELDS, true) ? '2026-02-01' : 'X';
        }
        DB::table('pr_svps')->insert($row);
    }

    /**
     * @return list<string>
     */
    private function ids(): array
    {
        return [(string) $this->a->procID, (string) $this->b->procID];
    }

    private function alertTitle(): ?string
    {
        return session('inertia.flash_data')['alert']['title'] ?? null;
    }

    /** The list with the Bulk Edit modal open for $ids (?bulk[]=…). */
    private function modal(array $ids, array $query = []): string
    {
        return '/mode-of-procurement?'.http_build_query([...$query, 'bulk' => $ids]);
    }

    public function test_a_mode_changed_in_place_is_audited(): void
    {
        config(['audit.console' => true]);

        $this->actingAs($this->user)->put(self::URL.'/modes', ['items' => $this->ids(), 'mode_of_procurement_id' => 2])
            ->assertSessionHasNoErrors();

        $this->assertSame(2, Audit::query()->where('auditable_type', MopLot::class)->where('event', 'updated')->count());
    }

    public function test_it_needs_update_permission(): void
    {
        $this->actingAs(User::factory()->create())->get(self::URL.'?items[]='.$this->a->procID)->assertForbidden();

        // The list alone does not open the modal (v1's page needed update_…).
        $listOnly = User::factory()->create();
        $listOnly->givePermissionTo(Permission::findOrCreate('view_any_mode::of::procurement', 'web'));
        $this->actingAs($listOnly)->get($this->modal($this->ids()))->assertForbidden();
    }

    public function test_without_a_selection_it_goes_back_to_the_list(): void
    {
        $this->actingAs($this->user)->get(self::URL)->assertRedirect('/mode-of-procurement');
    }

    public function test_the_old_page_url_opens_the_modal_on_the_list(): void
    {
        $this->actingAs($this->user)->get(self::URL.'?'.http_build_query(['items' => $this->ids(), 'page' => 2]))
            ->assertRedirect($this->modal($this->ids(), ['page' => 2]));

        $this->actingAs($this->user)->get('/mode-of-procurement')
            ->assertInertia(fn (Assert $page): Assert => $page->where('bulk', null));

        // An old v1 filter link (?search=) keeps the modal through its redirect.
        $this->actingAs($this->user)->get('/mode-of-procurement?'.http_build_query(['search' => 'x', 'bulk' => $this->ids()]))
            ->assertRedirect('/mode-of-procurement?'.http_build_query(['filter' => ['search' => 'x'], 'bulk' => $this->ids()]));
    }

    public function test_modal_lists_the_picked_prs_by_pr_number(): void
    {
        $this->actingAs($this->user)->get($this->modal(array_reverse($this->ids()), ['filter' => ['search' => 'x']]))
            ->assertInertia(fn (Assert $page): Assert => $page
                ->component('mode-of-procurement/index')
                ->has('bulk.groups', 2)
                ->where('bulk.groups.0.pr_number', '2026-0001')
                ->where('bulk.groups.1.pr_number', '2026-0002')
                ->where('bulk.groups.0.modes.0.uid', 'MOP-1-1')
                ->where('bulk.withPost', [])
                ->where('bulk.canForward', []));
    }

    public function test_a_save_returns_to_the_list_with_the_modal_open(): void
    {
        $this->actingAs($this->user)->from($this->modal($this->ids()))
            ->put(self::URL.'/modes', ['items' => $this->ids(), 'mode_of_procurement_id' => 2])
            ->assertRedirect($this->modal($this->ids()));
    }

    public function test_selection_must_share_one_mode_and_identical_fields(): void
    {
        DB::table('mop_lot')->where('procID', $this->b->procID)->update(['mode_of_procurement_id' => 2, 'uid' => 'MOP-2-1']);

        $this->actingAs($this->user)->put(self::URL.'/check', ['items' => $this->ids()])
            ->assertSessionHasErrors(['bulk_selection' => 'Items have different modes: Pending: 2026-0001; Public Bidding: 2026-0002. Bulk edit requires all selected PRs to have the same mode of procurement.']);

        // Same mode, one with data and one without.
        DB::table('mop_lot')->where('procID', $this->b->procID)->update(['mode_of_procurement_id' => 1, 'uid' => 'MOP-1-1']);
        $this->actingAs($this->user)->put(self::URL.'/check', ['items' => $this->ids()])->assertSessionHasNoErrors();
    }

    public function test_svp_needs_one_abc_side(): void
    {
        foreach ([$this->a, $this->b] as $pr) {
            DB::table('mop_lot')->where('procID', $pr->procID)->update(['mode_of_procurement_id' => 8, 'uid' => 'MOP-8-1']);
        }
        $this->a->update(['abc' => 250000]);

        $this->actingAs($this->user)->put(self::URL.'/check', ['items' => $this->ids()])
            ->assertSessionHasErrors('bulk_selection');
        $this->actingAs($this->user)->put(self::URL.'/modes', ['items' => $this->ids(), 'mode_of_procurement_id' => 8, 'rfq_no' => 'RFQ-1'])
            ->assertSessionHasErrors('bulk_abc');
    }

    public function test_a_mode_is_applied_to_every_pending_pr_in_place(): void
    {
        $this->actingAs($this->user)->put(self::URL.'/modes', ['items' => $this->ids(), 'mode_of_procurement_id' => 2])->assertSessionHasNoErrors();

        foreach ($this->ids() as $procID) {
            $this->assertDatabaseHas('mop_lot', ['procID' => $procID, 'uid' => 'MOP-1-1', 'mode_of_procurement_id' => 2]);
            // Mode 2 → stage 3 (For Pre-Procurement).
            $this->assertDatabaseHas('pr_lot_prstage', ['procID' => $procID, 'pr_stage_id' => 3, 'stage_history' => '1']);
            // v1 saves the mode's bid schedule even when every field is blank.
            $this->assertDatabaseHas('bid_schedules', ['ref_id' => $procID, 'mop_uid' => 'MOP-1-1', 'uid' => 'MOP-1-1-1']);
        }
        $this->assertSame('Schedule Added!', $this->alertTitle());
    }

    public function test_schedule_fields_go_to_each_prs_bid_schedule_with_the_bidding_number_checked(): void
    {
        DB::table('mop_lot')->where('procID', $this->a->procID)->update(['mode_of_procurement_id' => 2, 'uid' => 'MOP-2-1']);
        DB::table('mop_lot')->where('procID', $this->b->procID)->update(['mode_of_procurement_id' => 2, 'uid' => 'MOP-2-1']);

        $this->actingAs($this->user)->put(self::URL.'/modes', ['items' => $this->ids(), 'mode_of_procurement_id' => 2, 'bidding_number' => '2', 'ib_number' => 'IB-1'])
            ->assertSessionHasErrors(['bulk' => 'PR 2026-0001: Bidding Number must be "1" (next available sequence). PR 2026-0002: Bidding Number must be "1" (next available sequence).']);

        $this->actingAs($this->user)->put(self::URL.'/modes', [
            'items' => $this->ids(), 'mode_of_procurement_id' => 2, 'bidding_number' => '1', 'ib_number' => 'IB-1', 'pre_bid_conf' => '2026-02-20',
        ])->assertSessionHasNoErrors();

        foreach ($this->ids() as $procID) {
            $this->assertDatabaseHas('bid_schedules', ['ref_id' => $procID, 'mop_uid' => 'MOP-2-1', 'uid' => 'MOP-2-1-1', 'ib_number' => 'IB-1']);
            // Mode 2 → stage 3, then the pre-bid conference → stage 4.
            $this->assertDatabaseHas('pr_lot_prstage', ['procID' => $procID, 'pr_stage_id' => 3]);
            $this->assertDatabaseHas('pr_lot_prstage', ['procID' => $procID, 'pr_stage_id' => 4, 'stage_history' => '3']);
        }
        $this->assertSame('Schedule Added!', $this->alertTitle());
    }

    public function test_saved_schedule_cannot_be_emptied(): void
    {
        DB::table('mop_lot')->where('procID', $this->a->procID)->update(['mode_of_procurement_id' => 2, 'uid' => 'MOP-2-1']);
        DB::table('bid_schedules')->insert(['uid' => 'MOP-2-1-1', 'ref_id' => $this->a->procID, 'mop_uid' => 'MOP-2-1', 'bidding_number' => '1', 'ib_number' => 'IB-1']);

        $this->actingAs($this->user)->put(self::URL.'/modes', ['items' => [(string) $this->a->procID], 'mode_of_procurement_id' => 2])
            ->assertSessionHasErrors(['bulk_clear' => 'Cannot clear existing bidding data for PR 2026-0001 without providing replacement data or Pre-Proc Conference.']);
    }

    public function test_post_details_must_match_before_editing_and_blank_fields_are_kept(): void
    {
        $this->awardable($this->a);
        $this->awardable($this->b);

        $supplier = Supplier::factory()->create();
        foreach ([$this->a, $this->b] as $pr) {
            DB::table('post_procurements')->insert(['ref_id' => $pr->procID, 'resolution_award_number' => 'RES-1', 'resolution_award_date' => '2026-03-01', 'awarded_amount' => 1000]);
        }
        DB::table('post_procurements')->where('ref_id', $this->b->procID)->update(['resolution_award_number' => 'RES-2']);

        $this->actingAs($this->user)->put(self::URL.'/post/check', ['items' => $this->ids()])
            ->assertSessionHasErrors('post_bulk');

        DB::table('post_procurements')->where('ref_id', $this->b->procID)->update(['resolution_award_number' => 'RES-1']);
        $this->actingAs($this->user)->put(self::URL.'/post/check', ['items' => $this->ids()])->assertSessionHasNoErrors();

        $this->actingAs($this->user)->put(self::URL.'/post', ['items' => $this->ids(), 'notice_of_award_number' => 'NOA-1', 'awarded_amount' => '2,500.50', 'supplier_id' => $supplier->id])
            ->assertSessionHasNoErrors();
        foreach ($this->ids() as $procID) {
            $this->assertDatabaseHas('post_procurements', ['ref_id' => $procID, 'resolution_award_number' => 'RES-1', 'notice_of_award_number' => 'NOA-1', 'awarded_amount' => 2500.5, 'supplier_id' => $supplier->id]);
        }
        $this->assertSame('Success!', $this->alertTitle());

        $this->actingAs($this->user)->put(self::URL.'/post', ['items' => $this->ids()])->assertSessionHasErrors('post_bulk_none');
    }

    public function test_an_award_is_refused_for_a_pr_without_a_successful_mode(): void
    {
        $this->awardable($this->a);

        $this->actingAs($this->user)->put(self::URL.'/post', ['items' => $this->ids(), 'resolution_award_number' => 'RES-1'])
            ->assertSessionHasErrors(['post_bulk' => 'Cannot save post-procurement data. Prerequisites not met for PR: 2026-0002.']);
        $this->assertDatabaseCount('post_procurements', 0);
    }

    public function test_forward_skips_prs_with_incomplete_award_details(): void
    {
        $supplier = Supplier::factory()->create();
        DB::table('post_procurements')->insert([
            'ref_id' => $this->a->procID, 'resolution_award_number' => 'RES-1', 'resolution_award_date' => '2026-03-01', 'notice_of_award_number' => 'NOA-1',
            'notice_of_award' => '2026-03-05', 'awarded_amount' => 1000, 'supplier_id' => $supplier->id, 'date_receipt_of_supplier_noa' => '2026-03-09',
        ]);
        DB::table('post_procurements')->insert(['ref_id' => $this->b->procID, 'resolution_award_number' => 'RES-1']);

        $this->actingAs($this->user)->post(self::URL.'/forward', ['items' => $this->ids(), 'actual_date_forwarded' => '2026-03-10T10:00'])->assertSessionHasNoErrors();

        // Stored as entered, in Manila time.
        $this->assertDatabaseHas('pr_lot_prstage', ['procID' => $this->a->procID, 'pr_stage_id' => 7, 'stage_history' => '1', 'actual_date_forwarded' => '2026-03-10 10:00:00']);
        $this->assertDatabaseMissing('pr_lot_prstage', ['procID' => $this->b->procID, 'pr_stage_id' => 7]);
        $this->assertDatabaseHas('pmus', ['notice_of_award_number' => 'NOA-1']);
        $this->assertSame('Forwarded to PMU!', $this->alertTitle());

        // Forwarding again only updates the date.
        $this->actingAs($this->user)->post(self::URL.'/forward', ['items' => $this->ids(), 'actual_date_forwarded' => '2026-03-11T10:00'])->assertSessionHasNoErrors();
        $this->assertDatabaseHas('pr_lot_prstage', ['procID' => $this->a->procID, 'pr_stage_id' => 7, 'actual_date_forwarded' => '2026-03-11 10:00:00']);
        $this->assertSame(1, DB::table('pr_lot_prstage')->where('procID', $this->a->procID)->where('pr_stage_id', 7)->count());
    }

    public function test_an_svp_rows_philgeps_comes_from_pr_svps_only_on_this_page(): void
    {
        // A bidding row changed to SVP keeps its uid and its old bid schedule.
        DB::table('mop_lot')->where('procID', $this->a->procID)->update(['mode_of_procurement_id' => 8, 'uid' => 'MOP-2-1']);
        DB::table('bid_schedules')->insert(['uid' => 'MOP-2-1-1', 'ref_id' => $this->a->procID, 'mop_uid' => 'MOP-2-1', 'philgeps_posting_ref_no' => 'PHL-BID']);
        DB::table('pr_svps')->insert(['uid' => 'MOP-2-1-1', 'ref_id' => $this->a->procID, 'mop_uid' => 'MOP-2-1', 'rfq_no' => 'RFQ-1']);

        // v1's Bulk Edit map has no fallback; Update per Lot's has.
        $this->actingAs($this->user)->get($this->modal([(string) $this->a->procID]))->assertInertia(fn (Assert $page): Assert => $page
            ->where('bulk.groups.0.modes.0.philgeps_posting_ref_no', null)
            ->where('bulk.groups.0.modes.0.rfq_no', 'RFQ-1'));
        $this->actingAs($this->user)->get('/mode-of-procurement?update='.$this->a->procID)->assertInertia(fn (Assert $page): Assert => $page
            ->where('update.rows.0.philgeps_posting_ref_no', 'PHL-BID'));
    }

    public function test_failed_bulk_saves_are_reported_like_v1(): void
    {
        $this->awardable($this->a);
        $this->awardable($this->b);

        // Post Bulk Edit: v1 shows "Error!" with the error's own text.
        Event::listen('eloquent.saving: '.PostProcurement::class, fn (): never => throw new RuntimeException('boom'));
        $this->actingAs($this->user)->put(self::URL.'/post', ['items' => $this->ids(), 'notice_of_award_number' => 'NOA-1'])
            ->assertSessionHasErrors([SaveFailure::POST_BULK => 'Failed to update post-procurement data: boom']);
        Event::forget('eloquent.saving: '.PostProcurement::class);

        // Forward: "Forward Failed", nothing forwarded.
        $supplier = Supplier::factory()->create();
        DB::table('post_procurements')->insert([
            'ref_id' => $this->a->procID, 'resolution_award_number' => 'RES-1', 'resolution_award_date' => '2026-03-01', 'notice_of_award_number' => 'NOA-1',
            'notice_of_award' => '2026-03-05', 'awarded_amount' => 1000, 'supplier_id' => $supplier->id,
        ]);
        Event::listen('eloquent.creating: '.PrLotPrstage::class, fn (): never => throw new RuntimeException('boom'));
        $this->actingAs($this->user)->post(self::URL.'/forward', ['items' => $this->ids(), 'actual_date_forwarded' => '2026-03-10T10:00'])
            ->assertSessionHasErrors([SaveFailure::FORWARD => 'Failed to forward to PMU. Please try again.']);
        $this->assertDatabaseMissing('pr_lot_prstage', ['procID' => $this->a->procID, 'pr_stage_id' => 7]);
        Event::forget('eloquent.creating: '.PrLotPrstage::class);
    }

    public function test_bulk_saves_refuse_a_newly_picked_inactive_supplier_and_keep_a_saved_one(): void
    {
        $saved = Supplier::query()->forceCreate(['name' => 'Saved', 'slug' => 'saved', 'is_active' => false]);
        $other = Supplier::query()->forceCreate(['name' => 'Other', 'slug' => 'other', 'is_active' => false]);
        PostProcurement::query()->forceCreate(['ref_id' => $this->ids()[0], 'supplier_id' => $saved->id]);

        $this->actingAs($this->user)->put(self::URL.'/post', ['items' => $this->ids(), 'supplier_id' => $other->id])
            ->assertSessionHasErrors('supplier_id');
        $this->actingAs($this->user)->put(self::URL.'/post', ['items' => $this->ids(), 'supplier_id' => $saved->id])
            ->assertSessionDoesntHaveErrors('supplier_id');
    }
}
