<?php

namespace Tests\Feature\ModeOfProcurement;

use App\Actions\ModeOfProcurement\UpdateLotStage;
use App\Models\ModeOfProcurement;
use App\Models\MopLot;
use App\Models\PrLotPrstage;
use App\Models\Procurement;
use App\Models\ProcurementStage;
use App\Models\Remarks;
use App\Models\Supplier;
use App\Models\User;
use App\Support\Mop\MopRules;
use App\Support\Mop\SaveFailure;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Inertia\Testing\AssertableInertia as Assert;
use RuntimeException;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

/**
 * /mode-of-procurement/{procID}/update-per-lot (v1 ModeOfProcurementPerLotPage).
 */
class PerLotTest extends TestCase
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
        // Update per Lot opens over the list, which needs view_any.
        $this->user->givePermissionTo(Permission::findOrCreate('view_any_mode::of::procurement', 'web'));

        foreach ([1 => 'Pending', 2 => 'Public Bidding', 3 => 'Limited Source Bidding', 8 => 'Small Value Procurement'] as $id => $name) {
            ModeOfProcurement::factory()->create(['id' => $id, 'modeofprocurements' => $name]);
        }
        foreach ([1, 3, 4, 7, 14, 15, 16, 17, 29, 31, 32] as $id) {
            ProcurementStage::factory()->create(['id' => $id]);
        }
        foreach ([1, 3] as $id) {
            Remarks::factory()->create(['id' => $id]);
        }

        $this->pr = Procurement::factory()->create(['pr_number' => '2026-0001', 'abc' => 150000]);
        DB::table('mop_lot')->insert(['procID' => $this->pr->procID, 'uid' => 'MOP-1-1', 'mode_of_procurement_id' => 1, 'mode_order' => 1]);
        DB::table('pr_lot_prstage')->insert(['procID' => $this->pr->procID, 'pr_stage_id' => 1, 'created_at' => '2026-01-01 00:00:00']);
    }

    private function url(string $suffix = ''): string
    {
        return '/mode-of-procurement/'.$this->pr->procID.'/update-per-lot'.$suffix;
    }

    /** The list with the Update modal open (?update=procID). */
    private function modal(): string
    {
        return '/mode-of-procurement?update='.$this->pr->procID;
    }

    /**
     * @return list<array<string, mixed>>
     */
    private function rows(): array
    {
        $rows = [];
        $this->actingAs($this->user)->get($this->modal())->assertInertia(function (Assert $page) use (&$rows): Assert {
            $rows = $page->toArray()['props']['update']['rows'];

            return $page;
        });

        return $rows;
    }

    /**
     * @param  array<string, mixed>  $values
     * @return array<string, mixed>
     */
    private function blank(string $uid, ?int $mode, int $order, array $values = []): array
    {
        $row = ['id' => null, 'uid' => $uid, 'mode_of_procurement_id' => $mode, 'mode_order' => $order];
        foreach (MopRules::SCHEDULE_FIELDS as $field) {
            $row[$field] = null;
        }

        return [...$row, ...$values];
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

        $this->actingAs($this->user)->get('/mode-of-procurement')
            ->assertInertia(fn (Assert $page): Assert => $page->where('update', null));
        $this->actingAs($this->user)->get('/mode-of-procurement?update=NOPE')->assertNotFound();
    }

    public function test_modal_lists_the_modes_oldest_first(): void
    {
        $this->actingAs($this->user)->get($this->modal())->assertInertia(fn (Assert $page): Assert => $page
            ->component('mode-of-procurement/index')
            ->where('update.type', 'perLot')
            ->where('update.procurement.pr_number', '2026-0001')
            ->where('update.procurement.abc', 150000)
            ->has('update.rows', 1)
            ->where('update.rows.0.uid', 'MOP-1-1')
            ->where('update.hasPost', false)
            ->where('update.canForward', false));
    }

    public function test_a_save_returns_to_the_list_with_the_modal_open(): void
    {
        $rows = $this->rows();
        $rows[] = $this->blank('temp_1', 2, 2);

        $this->actingAs($this->user)->from($this->modal())->put($this->url('/modes'), ['rows' => $rows])
            ->assertRedirect($this->modal());
    }

    public function test_adding_a_bidding_mode_moves_the_stage_to_pre_procurement(): void
    {
        $rows = $this->rows();
        $rows[] = $this->blank('temp_1', 2, 2);

        $this->actingAs($this->user)->from($this->url())->put($this->url('/modes'), ['rows' => $rows])->assertRedirect($this->url());

        $this->assertSame('Mode Added Successfully!', session('inertia.flash_data')['alert']['title'] ?? null);
        $this->assertDatabaseHas('mop_lot', ['procID' => $this->pr->procID, 'uid' => 'MOP-2-2', 'mode_of_procurement_id' => 2, 'mode_order' => 2]);
        // Mode 2 → stage 3 (For Pre-Procurement), with an Ongoing remark.
        $this->assertDatabaseHas('pr_lot_prstage', ['procID' => $this->pr->procID, 'pr_stage_id' => 3, 'stage_history' => '1']);
        $this->assertDatabaseHas('pr_lot_remark', ['procID' => $this->pr->procID, 'remarks_id' => 3]);
    }

    public function test_bidding_schedule_rules(): void
    {
        DB::table('mop_lot')->insert(['procID' => $this->pr->procID, 'uid' => 'MOP-2-2', 'mode_of_procurement_id' => 2, 'mode_order' => 2]);
        $rows = $this->rows();

        // The first schedule of the mode must be bidding #1.
        $rows[1]['bidding_number'] = '2';
        $rows[1]['ib_number'] = 'IB-1';
        $this->actingAs($this->user)->put($this->url('/modes'), ['rows' => $rows])
            ->assertSessionHasErrors(['modes' => 'Public Bidding: Bidding Number must be "1" (next available sequence).']);

        // A SUCCESSFUL result needs the evaluation and post-qualification dates.
        $rows[1]['bidding_number'] = '1';
        $rows[1]['sub_open_bids'] = '2026-03-02';
        $rows[1]['bidding_result'] = 'SUCCESSFUL';
        $this->actingAs($this->user)->put($this->url('/modes'), ['rows' => $rows])
            ->assertSessionHasErrors(['modes' => 'Public Bidding: Bid Evaluation Date, Post Qualification Date required for SUCCESSFUL bidding result.']);
        $this->assertDatabaseMissing('bid_schedules', ['ref_id' => $this->pr->procID]);

        $rows[1]['bidding_result'] = null;
        $rows[1]['pre_bid_conf'] = '2026-02-20';
        $this->actingAs($this->user)->put($this->url('/modes'), ['rows' => $rows])->assertSessionHasNoErrors();
        $this->assertDatabaseHas('bid_schedules', ['ref_id' => $this->pr->procID, 'mop_uid' => 'MOP-2-2', 'uid' => 'MOP-2-2-1', 'ib_number' => 'IB-1', 'sub_open_bids' => '2026-03-02']);
        // Pre-bid conference → stage 4.
        $this->assertDatabaseHas('pr_lot_prstage', ['procID' => $this->pr->procID, 'pr_stage_id' => 4]);
    }

    public function test_award_and_forward_to_pmu(): void
    {
        DB::table('mop_lot')->insert(['procID' => $this->pr->procID, 'uid' => 'MOP-8-2', 'mode_of_procurement_id' => 8, 'mode_order' => 2]);
        DB::table('pr_svps')->insert([
            'ref_id' => $this->pr->procID, 'mop_uid' => 'MOP-8-2', 'uid' => 'MOP-8-2-1', 'resolution_number_mop' => 'RES-1',
            'rfq_no' => 'RFQ-1', 'canvass_date' => '2026-02-01', 'date_returned_of_canvass' => '2026-02-03', 'abstract_of_canvass_date' => '2026-02-05',
        ]);
        $supplier = Supplier::query()->create(['name' => 'ACME Medical', 'slug' => 'acme-medical']);

        // A complete SVP opens the Post tab; the award resolution is then required.
        $this->actingAs($this->user)->put($this->url('/post'), ['notice_of_award_number' => 'NOA-1'])
            ->assertSessionHasErrors(['resolution_award_number', 'resolution_award_date']);

        $award = [
            'resolution_award_number' => 'RA-1', 'resolution_award_date' => '2026-02-10', 'notice_of_award_number' => 'NOA-1',
            'notice_of_award' => '2026-02-12', 'awarded_amount' => '140,000.50', 'supplier_id' => $supplier->id,
            'date_receipt_of_supplier_noa' => '2026-02-13',
        ];
        $this->actingAs($this->user)->put($this->url('/post'), $award)->assertSessionHasNoErrors();
        $this->assertDatabaseHas('post_procurements', ['ref_id' => $this->pr->procID, 'awarded_amount' => 140000.50, 'notice_of_award_number' => 'NOA-1']);
        // NOA date + supplier → stage 17 (NOA for Approval of HoPE).
        $this->assertDatabaseHas('pr_lot_prstage', ['procID' => $this->pr->procID, 'pr_stage_id' => 17]);

        $this->actingAs($this->user)->get($this->modal())->assertInertia(fn (Assert $page): Assert => $page
            ->where('update.canForward', true)
            ->where('update.post.awarded_amount', '140,000.50'));

        // Stored as entered; the PO deadline is 10 days after receipt
        // (Feb 23, a Monday).
        $this->actingAs($this->user)->post($this->url('/forward'), ['actual_date_forwarded' => '2026-02-20T10:00'])->assertSessionHasNoErrors();
        $this->assertDatabaseHas('pr_lot_prstage', ['procID' => $this->pr->procID, 'pr_stage_id' => 7, 'stage_history' => '17', 'actual_date_forwarded' => '2026-02-20 10:00:00']);
        $this->assertDatabaseHas('pr_lot_remark', ['procID' => $this->pr->procID, 'remarks_id' => 1]);
        $this->assertDatabaseHas('pmus', ['notice_of_award_number' => 'NOA-1']);
        $this->assertDatabaseHas('pmu_po', ['ref_id' => $this->pr->procID, 'po_date_deadline' => '2026-02-23']);

        // v1 does not check edit_mode::of::procurement on the server when the date is changed again.
        $this->actingAs($this->user)->post($this->url('/forward'), ['actual_date_forwarded' => '2026-02-21T10:00'])->assertSessionHasNoErrors();
        $this->assertDatabaseHas('pr_lot_prstage', ['procID' => $this->pr->procID, 'pr_stage_id' => 7, 'actual_date_forwarded' => '2026-02-21 10:00:00']);
    }

    public function test_a_row_without_a_mode_gets_v1s_message(): void
    {
        $rows = $this->rows();
        $rows[] = $this->blank('temp_1', null, 2);

        $this->actingAs($this->user)->put($this->url('/modes'), ['rows' => $rows])
            ->assertSessionHasErrors(['modes' => 'Please check the following errors: The form.items.1.mode_of_procurement_id field is required.']);
    }

    public function test_an_unexpected_error_is_reported_like_v1_and_nothing_is_saved(): void
    {
        Event::listen('eloquent.creating: '.MopLot::class, fn (): never => throw new RuntimeException('boom'));
        $rows = $this->rows();
        $rows[] = $this->blank('temp_1', 2, 2);

        $this->actingAs($this->user)->put($this->url('/modes'), ['rows' => $rows])
            ->assertSessionHasErrors([SaveFailure::SAVE => 'An error occurred while saving. Please try again or contact support.']);
        $this->assertDatabaseMissing('mop_lot', ['procID' => $this->pr->procID, 'mode_order' => 2]);

        Event::forget('eloquent.creating: '.MopLot::class);
    }

    public function test_a_failed_forward_is_reported_like_v1(): void
    {
        $this->forwardablePr();
        Event::listen('eloquent.creating: '.PrLotPrstage::class, fn (): never => throw new RuntimeException('boom'));

        $this->actingAs($this->user)->post($this->url('/forward'), ['actual_date_forwarded' => '2026-02-20T10:00'])
            ->assertSessionHasErrors([SaveFailure::FORWARD => 'Failed to forward to PMU. Please try again.']);
        $this->assertDatabaseMissing('pr_lot_prstage', ['procID' => $this->pr->procID, 'pr_stage_id' => 7]);

        Event::forget('eloquent.creating: '.PrLotPrstage::class);
    }

    public function test_the_forwarded_date_can_change_after_the_award_details_change(): void
    {
        // Not forwarded yet and the award details are incomplete: refused.
        $this->actingAs($this->user)->post($this->url('/forward'), ['actual_date_forwarded' => '2026-02-20T10:00'])
            ->assertSessionHasErrors('actual_date_forwarded');

        // Already forwarded: v1's pencil changes the date whatever the award details are now.
        DB::table('pr_lot_prstage')->insert(['procID' => $this->pr->procID, 'pr_stage_id' => 7, 'actual_date_forwarded' => '2026-02-19 10:00:00', 'created_at' => '2026-02-19 10:00:00']);
        $this->actingAs($this->user)->post($this->url('/forward'), ['actual_date_forwarded' => '2026-02-20T10:00'])->assertSessionHasNoErrors();
        $this->assertDatabaseHas('pr_lot_prstage', ['procID' => $this->pr->procID, 'pr_stage_id' => 7, 'actual_date_forwarded' => '2026-02-20 10:00:00']);
    }

    public function test_an_svp_row_reads_its_svp_fields_from_pr_svps_only(): void
    {
        // A bidding row whose mode was changed to SVP keeps its uid and its old bid schedule.
        DB::table('mop_lot')->insert(['procID' => $this->pr->procID, 'uid' => 'MOP-2-2', 'mode_of_procurement_id' => 8, 'mode_order' => 2]);
        DB::table('bid_schedules')->insert(['ref_id' => $this->pr->procID, 'mop_uid' => 'MOP-2-2', 'uid' => 'MOP-2-2-1', 'resolution_number_mop' => 'RES-BID', 'philgeps_posting_ref_no' => 'PHL-BID']);
        DB::table('pr_svps')->insert(['ref_id' => $this->pr->procID, 'mop_uid' => 'MOP-2-2', 'uid' => 'MOP-2-2-1', 'rfq_no' => 'RFQ-1']);

        $row = $this->rows()[1];
        $this->assertNull($row['resolution_number_mop']);
        $this->assertSame('RFQ-1', $row['rfq_no']);
        // PhilGEPS / Ads still fall back to the bid schedule, as in v1.
        $this->assertSame('PHL-BID', $row['philgeps_posting_ref_no']);
    }

    public function test_a_pr_forwarded_to_supply_stays_there(): void
    {
        $this->forwardablePr();
        DB::table('pr_lot_prstage')->insert(['procID' => $this->pr->procID, 'pr_stage_id' => 7, 'actual_date_forwarded' => '2026-02-19 10:00:00', 'created_at' => '2026-02-19 10:00:00']);
        DB::table('pr_lot_prstage')->insert(['procID' => $this->pr->procID, 'pr_stage_id' => 14, 'created_at' => '2026-02-25 10:00:00']);
        $stages = DB::table('pr_lot_prstage')->where('procID', $this->pr->procID)->count();

        // Changing the PMU date updates the stage 7 row and adds nothing on top.
        $this->actingAs($this->user)->post($this->url('/forward'), ['actual_date_forwarded' => '2026-02-20T10:00'])->assertSessionHasNoErrors();
        $this->assertDatabaseHas('pr_lot_prstage', ['procID' => $this->pr->procID, 'pr_stage_id' => 7, 'actual_date_forwarded' => '2026-02-20 10:00:00']);
        // Nor does the SVP data move it back to NOA (17).
        resolve(UpdateLotStage::class)->afterPost((string) $this->pr->procID, [['mode_of_procurement_id' => 8]], ['notice_of_award' => '2026-02-12', 'supplier_id' => 1]);

        $this->assertSame($stages, DB::table('pr_lot_prstage')->where('procID', $this->pr->procID)->count());
    }

    private function forwardablePr(): void
    {
        $supplier = Supplier::query()->create(['name' => 'ACME Medical', 'slug' => 'acme-medical']);
        DB::table('post_procurements')->insert([
            'ref_id' => $this->pr->procID, 'resolution_award_number' => 'RA-1', 'resolution_award_date' => '2026-02-10',
            'notice_of_award_number' => 'NOA-1', 'notice_of_award' => '2026-02-12', 'awarded_amount' => 1000,
            'supplier_id' => $supplier->id, 'date_receipt_of_supplier_noa' => '2026-02-13',
        ]);
    }

    public function test_old_urls_redirect(): void
    {
        $this->actingAs($this->user)->get('/mode-of-procurement/'.$this->pr->procID.'/update')->assertRedirect($this->url());
        $this->actingAs($this->user)->get('/mode-of-procurement/create')->assertRedirect('/mode-of-procurement');
    }

    protected function tearDown(): void
    {
        Date::setTestNow();

        parent::tearDown();
    }

    public function test_an_old_per_lot_window_cannot_write_to_a_pr_that_is_now_per_item(): void
    {
        $rows = $this->rows();
        DB::table('procurements')->where('procID', $this->pr->procID)->update(['procurement_type' => 'perItem']);

        foreach (['/modes' => ['rows' => $rows], '/post' => []] as $suffix => $data) {
            $this->actingAs($this->user)->put($this->url($suffix), $data)->assertSessionHasErrors('type');
        }
        $this->actingAs($this->user)->post($this->url('/forward'), ['actual_date_forwarded' => '2026-02-20T10:00'])->assertSessionHasErrors('type');
    }

    public function test_an_inactive_mode_cannot_be_picked_but_a_saved_one_stays(): void
    {
        ModeOfProcurement::query()->whereKey([1, 3])->update(['is_active' => false]);

        $this->actingAs($this->user)
            ->put($this->url('/modes'), ['rows' => [$this->blank('MOP-1-1', 1, 1), $this->blank('temp_1', 3, 2)]])
            ->assertSessionHasErrors(['modes' => 'The selected Mode of Procurement is inactive or does not exist.']);

        $this->actingAs($this->user)
            ->put($this->url('/modes'), ['rows' => [$this->blank('MOP-1-1', 1, 1)]])
            ->assertSessionHasNoErrors();

        $this->actingAs($this->user)->get($this->modal())->assertInertia(fn (Assert $page): Assert => $page
            ->where('update.modes.0.active', false)
            ->where('update.modes.1.active', true));
    }
}
