<?php

namespace Tests\Feature\Supply;

use App\Models\Pmu;
use App\Models\PmuPo;
use App\Models\PostProcurement;
use App\Models\Procurement;
use App\Models\ProcurementStage;
use App\Models\Supply;
use App\Models\SupplyPo;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

/**
 * /supply (v1 App\Livewire\Supply\SupplyIndexPage and SupplyEditPage).
 */
class SupplyTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();

        resolve(PermissionRegistrar::class)->forgetCachedPermissions();
        Date::setTestNow('2026-12-07 10:00:00');
        $this->user = User::factory()->create();
        foreach (['view_any_supply', 'update_supply'] as $name) {
            $this->user->givePermissionTo(Permission::findOrCreate($name, 'web'));
        }
        foreach ([1, 14] as $id) {
            ProcurementStage::factory()->create(['id' => $id]);
        }
    }

    protected function tearDown(): void
    {
        Date::setTestNow();

        parent::tearDown();
    }

    /**
     * A Per Lot PR whose PMU PO $po was forwarded to Supply (stage 14),
     * and the Supply record that forwarding upserts.
     */
    private function forwarded(string $po, string $pr, ?string $received = null, bool $stage14 = true): Procurement
    {
        $procurement = Procurement::factory()->create(['pr_number' => $pr, 'procurement_program_project' => "Project {$pr}"]);
        $procID = $procurement->procID;
        $noa = "NOA-{$pr}";

        if ($stage14) {
            DB::table('pr_lot_prstage')->insert(['procID' => $procID, 'pr_stage_id' => 14, 'stage_history' => '1', 'created_at' => '2026-12-05 00:00:00']);
        }
        PostProcurement::query()->create(['ref_id' => $procID, 'notice_of_award_number' => $noa, 'notice_of_award' => '2026-11-20']);
        $pmu = Pmu::query()->create(['notice_of_award_number' => $noa, 'date_forwarded' => '2026-12-01 01:30:00', 'date_received' => '2026-12-02 01:30:00']);
        PmuPo::query()->create([
            'pmu_id' => $pmu->id, 'ref_id' => $procID, 'po_contract_number' => $po, 'contract_amount' => 1234.5,
            'date_po_receipt_by_supplier' => '2026-12-03', 'forwarded_to_supply_at' => '2026-12-05 14:15:00',
        ]);
        Supply::query()->firstOrCreate(['po_contract_number' => $po], ['date_forwarded' => '2026-12-05', 'date_received' => $received]);

        return $procurement;
    }

    public function test_it_needs_view_any_supply(): void
    {
        $this->actingAs(User::factory()->create())->get('/supply')->assertForbidden();
    }

    public function test_received_is_the_default_tab_and_pending_is_one_filter_away(): void
    {
        $this->forwarded('PO-1', '2026-0001');
        $this->forwarded('PO-2', '2026-0002', received: '2026-12-06');
        // Not yet at stage 14: not listed.
        $this->forwarded('PO-3', '2026-0003', stage14: false);

        $this->actingAs($this->user)
            ->get('/supply?filter[tab]=pending')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->component('supply/index')
                ->where('tab', 'pending')
                ->where('counts', ['pending' => 1, 'received' => 1])
                ->where('supplies.meta.total', 1)
                ->where('supplies.data.0.po_contract_number', 'PO-1')
                // Stored and shown in Manila time.
                ->where('supplies.data.0.forwarded_at', 'Dec 5, 2026 2:15 PM')
                ->where('table.sort', '-forwarded_at'));

        // No filter[tab]: Received (v1 opened on Pending; user, 2026-12-14).
        $this->actingAs($this->user)
            ->get('/supply')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->where('tab', 'received')
                ->where('supplies.meta.total', 1)
                ->where('supplies.data.0.po_contract_number', 'PO-2')
                ->where('supplies.data.0.date_received', 'Dec 6, 2026')
                ->where('table.sort', '-date_received'));
    }

    public function test_search_narrows_both_tab_counts(): void
    {
        $this->forwarded('PO-1', '2026-0001');
        $this->forwarded('PO-2', '2026-0002', received: '2026-12-06');

        $this->actingAs($this->user)
            ->get('/supply?filter[tab]=pending&filter[search]=PO-2')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->where('counts', ['pending' => 0, 'received' => 1])
                ->where('supplies.meta.total', 0));
    }

    /** @param list<string> $expected PO numbers, sorted */
    private function assertListed(string $query, array $expected, int $pending, int $received): void
    {
        $this->actingAs($this->user)
            ->get('/supply?sort=po_contract_number&'.$query)
            ->assertInertia(fn (Assert $page): Assert => $page
                ->where('supplies.data', fn ($rows): bool => collect($rows)->pluck('po_contract_number')->all() === $expected)
                ->where('counts', ['pending' => $pending, 'received' => $received]));
    }

    public function test_pending_dates_filter_the_forwarded_time_on_the_manila_calendar(): void
    {
        foreach (['PO-1' => '2026-12-05 07:30:00', 'PO-2' => '2026-12-05 23:59:59', 'PO-3' => '2026-12-06 00:00:00'] as $po => $at) {
            $this->forwarded($po, $po);
            PmuPo::query()->where('po_contract_number', $po)->update(['forwarded_to_supply_at' => $at]);
        }
        $this->forwarded('PO-9', 'PO-9', received: '2026-12-06');

        // Dec 5 runs from 00:00 to 23:59:59. The other tab's count is untouched.
        $this->assertListed('filter[tab]=pending&filter[from]=2026-12-05&filter[to]=2026-12-05', ['PO-1', 'PO-2'], pending: 2, received: 1);
        $this->assertListed('filter[tab]=pending&filter[from]=2026-12-06', ['PO-3'], pending: 1, received: 1);
        $this->assertListed('filter[tab]=pending&filter[to]=2026-12-04', [], pending: 0, received: 1);
        $this->assertListed('filter[tab]=pending&filter[from]=2026-12-05&filter[to]=2026-12-05&filter[search]=PO-2', ['PO-2'], pending: 1, received: 0);
    }

    public function test_pending_dates_use_the_latest_forwarded_time(): void
    {
        $this->forwarded('PO-1', '2026-0001');
        $this->forwarded('PO-1', '2026-0002');
        PmuPo::query()->orderByDesc('id')->limit(1)->update(['forwarded_to_supply_at' => '2026-12-10 01:00:00']);

        $this->assertListed('filter[tab]=pending&filter[from]=2026-12-10', ['PO-1'], pending: 1, received: 0);
        $this->assertListed('filter[tab]=pending&filter[to]=2026-12-05', [], pending: 0, received: 0);
    }

    public function test_received_dates_filter_date_received(): void
    {
        $this->forwarded('PO-1', '2026-0001', received: '2026-12-06');
        $this->forwarded('PO-2', '2026-0002', received: '2026-12-08');
        $this->forwarded('PO-3', '2026-0003');

        $this->assertListed('filter[from]=2026-12-07', ['PO-2'], pending: 1, received: 1);
        $this->assertListed('filter[to]=2026-12-07', ['PO-1'], pending: 1, received: 1);
        $this->assertListed('filter[from]=2026-12-06&filter[to]=2026-12-06', ['PO-1'], pending: 1, received: 1);
    }

    public function test_invalid_dates_are_ignored_and_the_tab_is_kept(): void
    {
        $this->forwarded('PO-1', '2026-0001');

        $this->actingAs($this->user)
            ->get('/supply?filter[tab]=pending&filter[from]=2026-02-30&filter[to]=0002-01-01')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->where('tab', 'pending')
                ->where('table.filter', ['tab' => 'pending'])
                ->where('supplies.meta.total', 1));

        // A search for "0" is still echoed, so paging keeps it.
        $this->actingAs($this->user)
            ->get('/supply?filter[tab]=pending&filter[search]=0')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->where('table.filter', ['tab' => 'pending', 'search' => '0']));
    }

    public function test_sort_and_per_page_are_whitelisted(): void
    {
        $this->forwarded('PO-1', '2026-0001');
        $this->forwarded('PO-2', '2026-0002');

        $this->actingAs($this->user)
            ->get('/supply?filter[tab]=pending&sort=po_contract_number&per_page=7')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->where('supplies.data.0.po_contract_number', 'PO-1')
                ->where('table.per_page', 10));

        $this->actingAs($this->user)
            ->get('/supply?filter[tab]=pending&sort=-po_contract_number&per_page=25')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->where('supplies.data.0.po_contract_number', 'PO-2')
                ->where('table.per_page', 25));

        // 5 per page is offered, as on the PMU list.
        $this->actingAs($this->user)
            ->get('/supply?per_page=5')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->where('table.per_page', 5));

        // An unknown sort is ignored, not passed to the database.
        $this->actingAs($this->user)
            ->get('/supply?sort=remarks;drop')
            ->assertOk();
    }

    public function test_expanded_rows_show_the_supply_details(): void
    {
        $procurement = $this->forwarded('PO-1', '2026-0001');
        $procID = $procurement->procID;
        SupplyPo::query()->create(['supply_id' => Supply::query()->value('id'), 'ref_id' => $procID, 'description' => '10 boxes', 'date_of_acceptance' => '2026-12-06']);

        $this->actingAs($this->user)
            ->get('/supply?po=PO-1')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->reloadOnly('expanded', fn (Assert $reload): Assert => $reload
                    ->has('expanded', 1)
                    ->where('expanded.0.pr_number', '2026-0001')
                    ->where('expanded.0.description', 'Project 2026-0001')
                    ->where('expanded.0.items', '10 boxes')
                    ->where('expanded.0.contract_amount', '₱ 1,234.50')
                    ->where('expanded.0.date_po_receipt_by_supplier', 'Dec 3, 2026')
                    ->where('expanded.0.date_of_acceptance', 'Dec 6, 2026')));
    }

    public function test_bulk_receive(): void
    {
        $this->forwarded('PO-1', '2026-0001');
        $this->forwarded('PO-2', '2026-0002');
        $ids = Supply::query()->pluck('id')->all();

        $this->actingAs($this->user)
            ->from('/supply')
            ->post('/supply/receive', ['ids' => $ids, 'date_received' => '2026-12-07', 'remarks' => 'Complete docs'])
            ->assertRedirect('/supply');

        $this->assertSame(2, Supply::query()->where('date_received', '2026-12-07')->where('remarks', 'Complete docs')->count());
    }

    public function test_receive_and_edit_need_update_supply(): void
    {
        $this->forwarded('PO-1', '2026-0001');
        $viewer = User::factory()->create();
        $viewer->givePermissionTo('view_any_supply');
        $id = Supply::query()->value('id');

        $this->actingAs($viewer)->post('/supply/receive', ['ids' => [$id], 'date_received' => '2026-12-07'])->assertForbidden();
        $this->actingAs($viewer)->get("/supply/{$id}/edit")->assertForbidden();
        // The list alone does not open the Edit modal (v1's page needed update_supply).
        $this->actingAs($viewer)->get("/supply?edit={$id}")->assertForbidden();
    }

    public function test_the_pr_number_opens_the_procurements_view_details_modal(): void
    {
        $procurement = $this->forwarded('PO-1', '2026-0001', received: '2026-12-06');
        $id = $procurement->procID;
        $supplyId = Supply::query()->value('id');

        $this->actingAs($this->user)
            ->get('/supply')
            ->assertInertia(fn (Assert $page): Assert => $page->where('details', null)->missing('stageHistory'));

        // Same permission as the Procurements view (view_procurement).
        $this->actingAs($this->user)->get("/supply?pr={$id}")->assertForbidden();

        $this->user->givePermissionTo(Permission::findOrCreate('view_procurement', 'web'));
        $this->actingAs($this->user)
            ->get("/supply?pr={$id}&edit={$supplyId}&history=lot")
            ->assertInertia(fn (Assert $page): Assert => $page
                ->component('supply/index')
                ->where('details.procID', $id)
                ->where('details.pr_number', '2026-0001')
                ->has('details.steps')
                // The Edit modal stays open under it.
                ->where('edit.supply.id', $supplyId)
                ->reloadOnly('stageHistory', fn (Assert $reload): Assert => $reload->has('stageHistory')));

        $this->actingAs($this->user)->get('/supply?pr=NOPE')->assertNotFound();
    }

    public function test_edit_opens_as_a_modal_over_the_list(): void
    {
        $this->forwarded('PO-1', '2026-0001', received: '2026-12-06');
        $id = Supply::query()->value('id');

        // v1's page URL: the list on the Received tab with the modal open; the query is kept.
        $this->actingAs($this->user)->get("/supply/{$id}/edit?page=2")
            ->assertRedirect('/supply?'.http_build_query(['page' => 2, 'filter' => ['tab' => 'received'], 'edit' => $id]));

        $this->actingAs($this->user)->get('/supply?filter[tab]=received')
            ->assertInertia(fn (Assert $page): Assert => $page->where('edit', null));
        $this->actingAs($this->user)->get('/supply?edit=999999')->assertNotFound();
        $this->actingAs($this->user)->get('/supply?edit=abc')->assertNotFound();

        // Actions return to the list with the modal open.
        $this->actingAs($this->user)->from("/supply?edit={$id}")->put("/supply/{$id}/remarks", ['remarks' => 'OK'])
            ->assertRedirect("/supply?edit={$id}");
    }

    public function test_bulk_edit_saves_the_details_of_this_pos_rows_only(): void
    {
        $a = $this->forwarded('PO-1', '2026-0001', received: '2026-12-06');
        $aID = $a->procID;
        $other = $this->forwarded('PO-2', '2026-0002', received: '2026-12-06');
        $otherID = $other->procID;
        $supply = Supply::query()->where('po_contract_number', 'PO-1')->firstOrFail();
        SupplyPo::query()->create(['supply_id' => $supply->id, 'ref_id' => $aID, 'date_forwarded_to_budget' => '2026-12-01 08:00:00']);

        $this->actingAs($this->user)
            ->from("/supply?edit={$supply->id}")
            ->put("/supply/{$supply->id}/po", [
                'rows' => [$aID, $otherID],
                'description' => 'Delivered in full',
                'deadline' => '2026-12-20',
                'date_of_acceptance' => '2026-12-21',
                'date_received_from_end_user' => '2026-12-22T09:30',
            ])
            ->assertRedirect("/supply?edit={$supply->id}")
            ->assertSessionHasNoErrors();

        $this->assertDatabaseHas('supply_po', [
            'supply_id' => $supply->id, 'ref_id' => $aID, 'description' => 'Delivered in full',
            'deadline' => '2026-12-20', 'date_of_acceptance' => '2026-12-21', 'date_of_delivery' => null,
            'date_received_from_end_user' => '2026-12-22 09:30:00',
            // Not on v1's form, so kept.
            'date_forwarded_to_budget' => '2026-12-01 08:00:00',
        ]);
        $this->assertDatabaseMissing('supply_po', ['ref_id' => $otherID]);

        $this->actingAs($this->user)
            ->get("/supply?edit={$supply->id}")
            ->assertInertia(fn (Assert $page): Assert => $page
                ->component('supply/index')
                ->where('edit.supply.po_contract_number', 'PO-1')
                ->where('edit.supply.date_forwarded', 'Dec 5, 2026')
                ->has('edit.rows', 1)
                ->where('edit.rows.0.key', $aID)
                ->where('edit.rows.0.spo.deadline', '2026-12-20')
                ->where('edit.rows.0.spo.date_received_from_end_user', '2026-12-22T09:30'));
    }

    public function test_edit_header_date_matches_the_list(): void
    {
        $this->forwarded('PO-1', '2026-0001', received: '2026-12-06');
        // Forwarded early on Dec 05, which UTC storage showed as Dec 04.
        PmuPo::query()->update(['forwarded_to_supply_at' => '2026-12-05 07:30:00']);
        Supply::query()->update(['date_forwarded' => '2026-12-04']);
        $id = Supply::query()->value('id');

        $this->actingAs($this->user)
            ->get('/supply?filter[tab]=received')
            ->assertInertia(fn (Assert $page): Assert => $page->where('supplies.data.0.forwarded_at', 'Dec 5, 2026 7:30 AM'));
        $this->actingAs($this->user)
            ->get("/supply?edit={$id}")
            ->assertInertia(fn (Assert $page): Assert => $page->where('edit.supply.date_forwarded', 'Dec 5, 2026'));
    }

    public function test_remarks(): void
    {
        $this->forwarded('PO-1', '2026-0001', received: '2026-12-06');
        $id = Supply::query()->value('id');

        $this->actingAs($this->user)->put("/supply/{$id}/remarks", ['remarks' => 'Partial delivery'])->assertSessionHasNoErrors();
        $this->assertDatabaseHas('supplies', ['id' => $id, 'remarks' => 'Partial delivery']);

        $this->actingAs($this->user)->put("/supply/{$id}/remarks", ['remarks' => ''])->assertSessionHasNoErrors();
        $this->assertDatabaseHas('supplies', ['id' => $id, 'remarks' => null]);
    }

    public function test_receiving_again_keeps_the_first_receipt(): void
    {
        $this->forwarded('PO-1', '2026-0001', '2026-12-01');
        $id = Supply::query()->value('id');

        $this->actingAs($this->user)->post('/supply/receive', ['ids' => [$id], 'date_received' => '2026-12-07'])->assertSessionHasNoErrors();

        $this->assertDatabaseHas('supplies', ['id' => $id, 'date_received' => '2026-12-01']);
    }
}
