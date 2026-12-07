<?php

namespace Tests\Feature\Pmu;

use App\Models\Pmu;
use App\Models\PmuPo;
use App\Models\PostProcurement;
use App\Models\Procurement;
use App\Models\ProcurementStage;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

/**
 * /pmu (v1 App\Livewire\PMU\PmuIndexPage and PmuEditPage).
 */
class PmuTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();

        resolve(PermissionRegistrar::class)->forgetCachedPermissions();
        Date::setTestNow('2026-12-07 02:00:00'); // 10:00 in Manila
        $this->user = User::factory()->create();
        foreach (['view_any_pmu', 'view_pmu', 'update_pmu'] as $name) {
            $this->user->givePermissionTo(Permission::findOrCreate($name, 'web'));
        }
        foreach ([1, 7, 14] as $id) {
            ProcurementStage::factory()->create(['id' => $id]);
        }
    }

    protected function tearDown(): void
    {
        Date::setTestNow();

        parent::tearDown();
    }

    /** A Per Lot PR awarded under $noa and forwarded to PMU (stage 7). */
    private function forwardedLot(string $noa, string $pr, float $awarded = 1000, ?string $received = null): Procurement
    {
        $procurement = Procurement::factory()->create(['pr_number' => $pr, 'abc' => $awarded]);
        DB::table('pr_lot_prstage')->insert(['procID' => $procurement->procID, 'pr_stage_id' => 7, 'stage_history' => '1', 'created_at' => '2026-12-01 00:00:00']);
        PostProcurement::query()->create(['ref_id' => $procurement->procID, 'notice_of_award_number' => $noa, 'notice_of_award' => '2026-11-20', 'awarded_amount' => $awarded]);
        Pmu::query()->firstOrCreate(['notice_of_award_number' => $noa], ['date_forwarded' => '2026-12-01 01:30:00', 'date_received' => $received]);

        return $procurement;
    }

    private function po(string $noa, string $ref, array $values): PmuPo
    {
        return PmuPo::query()->create(['pmu_id' => Pmu::query()->where('notice_of_award_number', $noa)->value('id'), 'ref_id' => $ref, ...$values]);
    }

    public function test_it_needs_view_any_pmu(): void
    {
        $this->actingAs(User::factory()->create())->get('/pmu')->assertForbidden();
    }

    public function test_pending_and_received_lists(): void
    {
        $this->forwardedLot('NOA-1', '2026-0001');
        $received = $this->forwardedLot('NOA-2', '2026-0002', received: '2026-12-02 03:00:00');
        $this->forwardedLot('NOA-2', '2026-0003', received: '2026-12-02 03:00:00');
        $this->po('NOA-2', $received->procID, ['po_date' => '2026-12-03', 'po_contract_number' => 'PO-1', 'po_date_deadline' => '2026-12-05']);

        $this->actingAs($this->user)
            ->get('/pmu')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->component('pmu/index')
                ->where('pending.total', 1)
                ->where('pending.data.0.noa', 'NOA-1')
                // Stored in UTC, shown in Manila time.
                ->where('pending.data.0.date_forwarded', 'Dec 01, 2026 09:30 AM')
                ->where('received.data.0.noa', 'NOA-2')
                ->where('received.data.0.date_received', 'Dec 02, 2026 11:00 AM')
                ->where('received.data.0.count', 1)
                ->where('received.data.0.po_status', [['label' => '1/1 PO Preparation', 'tone' => 'amber']])
                ->where('received.data.0.po_issuance', [['label' => 'On Track', 'tone' => 'emerald']])
                ->reloadOnly('expanded', fn (Assert $reload): Assert => $reload->missing('expanded.0')));

        $this->actingAs($this->user)
            ->get('/pmu?noa=NOA-2')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->reloadOnly('expanded', fn (Assert $reload): Assert => $reload
                    ->has('expanded', 2)
                    ->where('expanded.0.status', 'PO Preparation')));
    }

    public function test_po_filters(): void
    {
        $late = $this->forwardedLot('NOA-L', '2026-0011', received: '2026-12-02 03:00:00');
        $this->forwardedLot('NOA-N', '2026-0012', received: '2026-12-02 03:00:00');
        // Not issued and the deadline has passed: overdue.
        $this->po('NOA-L', $late->procID, ['po_date_deadline' => '2026-12-01', 'manual_status' => 'return_to_bac']);

        $get = fn (string $query) => $this->actingAs($this->user)->get('/pmu?'.$query);

        $get('po_issuance=overdue')->assertInertia(fn (Assert $page): Assert => $page->where('received.total', 1)->where('received.data.0.noa', 'NOA-L'));
        $get('po_issuance=on_track')->assertInertia(fn (Assert $page): Assert => $page->where('received.total', 1)->where('received.data.0.noa', 'NOA-N'));
        $get('po_status=return_to_bac')->assertInertia(fn (Assert $page): Assert => $page->where('received.total', 1));
        $get('po_status=not_started')->assertInertia(fn (Assert $page): Assert => $page->where('received.data.0.noa', 'NOA-N'));
        $get('search=2026-0012')->assertInertia(fn (Assert $page): Assert => $page->where('received.total', 1));
    }

    public function test_bulk_receive_takes_manila_time(): void
    {
        $this->forwardedLot('NOA-1', '2026-0001');
        $this->forwardedLot('NOA-2', '2026-0002');

        $this->actingAs($this->user)
            ->from('/pmu')
            ->post('/pmu/receive', ['noas' => ['NOA-1', 'NOA-2'], 'date_received' => '2026-12-07T09:15', 'remarks' => 'Complete docs'])
            ->assertRedirect('/pmu');

        $this->assertDatabaseHas('pmus', ['notice_of_award_number' => 'NOA-1', 'date_received' => '2026-12-07 01:15:00', 'received_remarks' => 'Complete docs']);
        $this->assertDatabaseHas('pmus', ['notice_of_award_number' => 'NOA-2', 'date_received' => '2026-12-07 01:15:00']);
    }

    public function test_bulk_po_edit_checks_the_awarded_amount(): void
    {
        $a = $this->forwardedLot('NOA-1', '2026-0001', 5000, '2026-12-02 03:00:00');

        $this->actingAs($this->user)
            ->from('/pmu/NOA-1/edit')
            ->put('/pmu/NOA-1/po', ['rows' => [$a->procID], 'po_contract_number' => 'PO-9', 'contract_amount' => '4000'])
            ->assertRedirect('/pmu/NOA-1/edit');
        $this->assertDatabaseMissing('pmu_po', ['ref_id' => $a->procID]);
        $this->assertSame('Contract Amount Mismatch', session('inertia.flash_data')['alert']['title'] ?? null);

        $this->actingAs($this->user)
            ->put('/pmu/NOA-1/po', ['rows' => [$a->procID], 'po_contract_number' => '', 'po_date' => '2026-12-04'])
            ->assertSessionHasErrors(['po_contract_number' => 'PO / Contract number is required.']);

        $this->actingAs($this->user)
            ->put('/pmu/NOA-1/po', ['rows' => [$a->procID], 'po_contract_number' => 'PO-9', 'contract_amount' => '5000', 'po_date' => '2026-12-04', 'manual_status' => 'for_end_user_compliance'])
            ->assertSessionHasNoErrors();
        $this->assertDatabaseHas('pmu_po', ['ref_id' => $a->procID, 'po_contract_number' => 'PO-9', 'contract_amount' => 5000, 'po_date' => '2026-12-04', 'manual_status' => 'for_end_user_compliance']);
    }

    public function test_forward_to_supply_writes_stage_14_and_the_supply_row(): void
    {
        $a = $this->forwardedLot('NOA-1', '2026-0001', 5000, '2026-12-02 03:00:00');
        $complete = [
            'po_date' => '2026-12-03', 'po_contract_number' => 'PO-9', 'contract_amount' => 5000,
            'contract_signing_date' => '2026-12-04', 'po_contract_number_link' => 'https://docs/po.pdf',
            'date_po_receipt_by_supplier' => '2026-12-05', 'date_coa_stamped_received' => '2026-12-05',
        ];

        // Incomplete (no COA stamp): refused, as in v1.
        $this->po('NOA-1', $a->procID, [...$complete, 'date_coa_stamped_received' => null]);
        $this->actingAs($this->user)->post('/pmu/NOA-1/forward', ['rows' => [$a->procID], 'actual_date_forwarded' => '2026-12-07T10:00']);
        $this->assertSame('Incomplete Data', session('inertia.flash_data')['alert']['title'] ?? null);
        $this->assertDatabaseMissing('pr_lot_prstage', ['procID' => $a->procID, 'pr_stage_id' => 14]);

        PmuPo::query()->where('ref_id', $a->procID)->update(['date_coa_stamped_received' => '2026-12-05']);

        $this->actingAs($this->user)
            ->post('/pmu/NOA-1/forward', ['rows' => [$a->procID], 'actual_date_forwarded' => '2026-12-07T10:00'])
            ->assertSessionHasNoErrors();

        $this->assertDatabaseHas('pmu_po', ['ref_id' => $a->procID, 'manual_status' => 'forwarded_to_supply', 'forwarded_to_supply_at' => '2026-12-07 02:00:00']);
        $this->assertDatabaseHas('pr_lot_prstage', ['procID' => $a->procID, 'pr_stage_id' => 14, 'stage_history' => '7', 'actual_date_forwarded' => '2026-12-07 02:00:00']);
        $this->assertDatabaseHas('supplies', ['po_contract_number' => 'PO-9', 'date_forwarded' => '2026-12-07']);

        // Forwarding again updates the stage 14 row instead of adding one.
        $this->actingAs($this->user)->post('/pmu/NOA-1/forward', ['rows' => [$a->procID], 'actual_date_forwarded' => '2026-12-07T15:30']);
        $this->assertSame(1, DB::table('pr_lot_prstage')->where('procID', $a->procID)->where('pr_stage_id', 14)->count());
        $this->assertDatabaseHas('pr_lot_prstage', ['procID' => $a->procID, 'pr_stage_id' => 14, 'actual_date_forwarded' => '2026-12-07 07:30:00']);
    }

    public function test_noa_remarks_and_v1_urls(): void
    {
        $this->forwardedLot('NOA-1', '2026-0001', received: '2026-12-02 03:00:00');

        $this->actingAs($this->user)->put('/pmu/NOA-1/remarks', ['remarks' => 'Missing NTP'])->assertSessionHasNoErrors();
        $this->assertDatabaseHas('pmus', ['notice_of_award_number' => 'NOA-1', 'received_remarks' => 'Missing NTP']);

        $this->actingAs($this->user)->get('/pmu/NOA-1/view')->assertRedirect('/pmu?view=NOA-1');
        $this->actingAs($this->user)
            ->get('/pmu/NOA-1/edit')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->component('pmu/edit')
                ->where('remarks', 'Missing NTP')
                ->has('rows', 1));
    }
}
