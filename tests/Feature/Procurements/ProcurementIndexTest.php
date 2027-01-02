<?php

namespace Tests\Feature\Procurements;

use App\Models\BACType;
use App\Models\Category;
use App\Models\Division;
use App\Models\ModeOfProcurement;
use App\Models\PrItem;
use App\Models\Procurement;
use App\Models\ProcurementStage;
use App\Models\Remarks;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Testing\AssertableInertia as Assert;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

/**
 * /procurements (v1 ProcurementIndexPage).
 */
class ProcurementIndexTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();

        resolve(PermissionRegistrar::class)->forgetCachedPermissions();
        $this->user = User::factory()->create();
        $this->user->givePermissionTo(Permission::findOrCreate('view_any_procurement', 'web'));
    }

    private function lotRemark(Procurement $procurement, Remarks $remark, string $at): void
    {
        DB::table('pr_lot_remark')->insert([
            'procID' => $procurement->procID, 'remarks_id' => $remark->id,
            'remark_history' => $at, 'created_at' => $at, 'updated_at' => $at,
        ]);
    }

    public function test_it_needs_view_any_procurement(): void
    {
        $this->actingAs(User::factory()->create())->get('/procurements')->assertForbidden();
        $this->actingAs($this->user)->get('/procurements')->assertOk();
    }

    public function test_a_remark_filter_narrows_a_per_item_prs_items(): void
    {
        $ongoing = Remarks::factory()->create(['remarks' => 'Ongoing']);
        $awarded = Remarks::factory()->create(['remarks' => 'Awarded']);
        $pr = Procurement::factory()->perItem()->create();
        foreach ([1 => $ongoing, 2 => $awarded, 3 => null] as $number => $remark) {
            $item = PrItem::factory()->create(['procID' => $pr->procID, 'prItemID' => $pr->procID.'-'.$number, 'item_no' => (string) $number]);
            if ($remark !== null) {
                DB::table('pr_item_remark')->insert([
                    'procID' => $pr->procID, 'prItemID' => $item->prItemID, 'remarks_id' => $remark->id,
                    'remark_history' => '2026-02-01 00:00:00',
                ]);
            }
        }

        $this->actingAs($this->user)
            ->get('/procurements?filter[remark]='.$ongoing->id)
            ->assertInertia(fn (Assert $page): Assert => $page
                ->where('procurements.data.0.items_count', 1)
                ->where('procurements.data.0.remark_summary', [['remark' => 'Ongoing', 'count' => 1]]));

        $this->actingAs($this->user)
            ->withHeaders(['X-Inertia' => 'true', 'X-Inertia-Version' => Inertia::getVersion(), 'X-Inertia-Partial-Component' => 'procurements/index', 'X-Inertia-Partial-Data' => 'expanded'])
            ->get('/procurements?expand='.$pr->procID.'&filter[remark]='.$ongoing->id)
            ->assertJsonCount(1, 'props.expanded.items')
            ->assertJsonPath('props.expanded.items.0.item_no', '1');
    }

    public function test_rows_follow_v1(): void
    {
        $division = Division::factory()->create(['abbreviation' => 'LHSD']);
        $stage = ProcurementStage::factory()->create(['procurementstage' => 'Received by BAC']);
        $remark = Remarks::factory()->create(['remarks' => 'Ongoing']);

        $lot = Procurement::factory()->create([
            'pr_number' => '2026-0002', 'divisions_id' => $division->id, 'abc' => 1234567.5,
            'date_receipt' => '2026-01-05', 'early_procurement' => 1,
        ]);
        DB::table('pr_lot_prstage')->insert(['procID' => $lot->procID, 'pr_stage_id' => $stage->id, 'created_at' => '2026-02-10 03:00:00']);
        $this->lotRemark($lot, Remarks::factory()->create(['remarks' => 'Old']), '2026-01-01 00:00:00');
        $this->lotRemark($lot, $remark, '2026-02-01 00:00:00');

        $item = Procurement::factory()->perItem()->create(['pr_number' => '2026-0001']);
        PrItem::factory()->create(['procID' => $item->procID, 'prItemID' => $item->procID.'-1', 'item_no' => '1', 'amount' => 500]);

        $this->actingAs($this->user)
            ->get('/procurements')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->component('procurements/index')
                ->where('table.per_page', 25)
                ->where('table.per_page_options', [5, 10, 25, 50, 100])
                // v1: pr_number DESC.
                ->where('procurements.data.0.pr_number', '2026-0002')
                ->where('procurements.data.0.stage', 'Received by BAC')
                ->where('procurements.data.0.remark', 'Ongoing')
                ->where('procurements.data.0.division', 'LHSD')
                ->where('procurements.data.0.date_receipt', '2026-01-05')
                ->where('procurements.data.0.abc', 1234567.5)
                ->where('procurements.data.0.early_procurement', true)
                ->where('procurements.data.0.bac_category', 'N/A')
                ->where('procurements.data.0.last_updated', Date::parse($lot->updated_at)->max(Date::parse('2026-02-10 03:00:00'))->format('M j, Y'))
                ->where('procurements.data.0.items_count', 0)
                ->where('procurements.data.0.remark_summary', [])
                ->where('procurements.data.1.stage', null)
                ->where('procurements.data.1.items_count', 1)
                ->where('procurements.data.1.remark_summary', [['remark' => null, 'count' => 1]])
                ->missing('expanded'));

        // Items load on demand, as a partial reload of "expanded".
        $this->actingAs($this->user)
            ->withHeaders(['X-Inertia' => 'true', 'X-Inertia-Version' => Inertia::getVersion(), 'X-Inertia-Partial-Component' => 'procurements/index', 'X-Inertia-Partial-Data' => 'expanded'])
            ->get('/procurements?expand='.$item->procID)
            ->assertJsonPath('props.expanded.procID', $item->procID)
            ->assertJsonPath('props.expanded.items.0.amount', '500.00');
    }

    public function test_ib_number_comes_from_the_current_mode(): void
    {
        foreach ([2 => 'Public Bidding', 7 => 'Small Value Procurement'] as $id => $name) {
            ModeOfProcurement::factory()->create(['id' => $id, 'modeofprocurements' => $name]);
        }

        // Per Lot, SVP then bidding: the bidding's IB number, not the older mode's.
        $lot = Procurement::factory()->create(['pr_number' => '2026-0003']);
        DB::table('mop_lot')->insert([
            ['procID' => $lot->procID, 'uid' => 'MOP-7-1', 'mode_of_procurement_id' => 7, 'mode_order' => 1],
            ['procID' => $lot->procID, 'uid' => 'MOP-2-2', 'mode_of_procurement_id' => 2, 'mode_order' => 2],
        ]);
        DB::table('bid_schedules')->insert([
            ['ref_id' => $lot->procID, 'mop_uid' => 'MOP-2-2', 'ib_number' => 'IB-2026-0003'],
            ['ref_id' => $lot->procID, 'mop_uid' => 'MOP-7-1', 'ib_number' => 'OLD-2026-0003'],
        ]);

        // Per Lot without any mode: no IB number.
        Procurement::factory()->create(['pr_number' => '2026-0002']);

        // Per Item: the IB numbers are on the items.
        $items = Procurement::factory()->perItem()->create(['pr_number' => '2026-0001']);
        $item = PrItem::factory()->create(['procID' => $items->procID, 'prItemID' => $items->procID.'-1', 'item_no' => '1']);
        PrItem::factory()->create(['procID' => $items->procID, 'prItemID' => $items->procID.'-2', 'item_no' => '2']);
        DB::table('mop_item')->insert(['procID' => $items->procID, 'prItemID' => $item->prItemID, 'uid' => 'MOP-2-1', 'mode_of_procurement_id' => 2, 'mode_order' => 1]);
        DB::table('bid_schedules')->insert(['ref_id' => $item->prItemID, 'mop_uid' => 'MOP-2-1', 'ib_number' => 'IB-ITEM']);

        $this->actingAs($this->user)
            ->get('/procurements')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->where('procurements.data.0.pr_number', '2026-0003')
                ->where('procurements.data.0.ib_number', 'IB-2026-0003')
                ->where('procurements.data.1.ib_number', null)
                ->where('procurements.data.2.ib_number', null));

        $this->actingAs($this->user)
            ->withHeaders(['X-Inertia' => 'true', 'X-Inertia-Version' => Inertia::getVersion(), 'X-Inertia-Partial-Component' => 'procurements/index', 'X-Inertia-Partial-Data' => 'expanded'])
            ->get('/procurements?expand='.$items->procID)
            ->assertJsonPath('props.expanded.items.0.ib_number', 'IB-ITEM')
            ->assertJsonPath('props.expanded.items.1.ib_number', null);

        // The search box finds the same numbers, whole or in part.
        $search = fn (string $term) => $this->flushHeaders()->actingAs($this->user)->get('/procurements?filter[search]='.$term);

        $search('IB-2026-0003')->assertInertia(fn (Assert $page): Assert => $page
            ->has('procurements.data', 1)
            ->where('procurements.data.0.pr_number', '2026-0003'));
        $search('B-ITE')->assertInertia(fn (Assert $page): Assert => $page
            ->has('procurements.data', 1)
            ->where('procurements.data.0.pr_number', '2026-0001'));
        // Not an earlier mode's number.
        $search('OLD-2026')->assertInertia(fn (Assert $page): Assert => $page->has('procurements.data', 0));
    }

    public function test_search_and_filters(): void
    {
        $a = Division::factory()->create();
        $b = Division::factory()->create();
        $ongoing = Remarks::factory()->create(['remarks' => 'Ongoing']);

        $first = Procurement::factory()->create(['pr_number' => '2026-0101', 'procurement_program_project' => 'Vaccines', 'divisions_id' => $a->id, 'early_procurement' => 1]);
        Procurement::factory()->create(['pr_number' => '2026-0102', 'procurement_program_project' => 'Laptops', 'divisions_id' => $b->id, 'early_procurement' => 0]);
        $this->lotRemark($first, $ongoing, '2026-02-01 00:00:00');

        $get = fn (string $query) => $this->actingAs($this->user)->get('/procurements?'.$query);

        $get('filter[search]=vacc')->assertInertia(fn (Assert $page): Assert => $page->has('procurements.data', 1));
        $get('filter[search]=0102')->assertInertia(fn (Assert $page): Assert => $page->has('procurements.data', 1));
        $get("filter[division]={$a->id}")->assertInertia(fn (Assert $page): Assert => $page
            ->has('procurements.data', 1)
            // Cascading options: only remarks found on Division A's PRs.
            ->where('options.remarks', [['value' => (string) $ongoing->id, 'label' => 'Ongoing']])
            // The division list itself isn't narrowed by its own filter.
            ->has('options.divisions', 2));
        $get('filter[early]=0')->assertInertia(fn (Assert $page): Assert => $page->has('procurements.data', 1)
            ->where('options.divisions', [['value' => (string) $b->id, 'label' => $b->abbreviation]]));
        $get("filter[remark]={$ongoing->id}")->assertInertia(fn (Assert $page): Assert => $page->has('procurements.data', 1));
    }

    public function test_bac_category_filter(): void
    {
        $catA = BACType::query()->create(['abbreviation' => 'CAT A', 'name' => 'Category A', 'slug' => 'cat-a', 'is_active' => true]);
        $catB = BACType::query()->create(['abbreviation' => 'CAT B', 'name' => 'Category B', 'slug' => 'cat-b', 'is_active' => true]);
        foreach (['2026-0001' => $catA, '2026-0002' => $catB] as $number => $type) {
            Procurement::factory()->create([
                'pr_number' => $number,
                'category_id' => Category::factory()->create(['bac_type_id' => $type->id])->id,
            ]);
        }

        $this->actingAs($this->user)->get('/procurements?filter[bac]='.$catB->id)
            ->assertInertia(fn (Assert $page): Assert => $page
                ->has('procurements.data', 1)
                ->where('procurements.data.0.pr_number', '2026-0002')
                ->where('procurements.data.0.bac_category', 'Category B')
                // Its own filter doesn't narrow the list of choices.
                ->has('options.bac_types', 2));
    }

    public function test_end_user_and_pr_type_are_no_longer_filters(): void
    {
        Procurement::factory()->create();
        Procurement::factory()->perItem()->create();

        $this->actingAs($this->user)->get('/procurements?filter[end_user]=999999&filter[pr_type]=perLot')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->has('procurements.data', 2)
                ->missing('options.end_users'));
    }

    public function test_pr_number_sorts_both_ways(): void
    {
        foreach (['2026-0002', '2026-0010', '2026-0001'] as $number) {
            Procurement::factory()->create(['pr_number' => $number]);
        }

        // No ?sort: v1's pr_number DESC, which is also what the header shows.
        $this->actingAs($this->user)->get('/procurements')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->where('table.sort', '-pr_number')
                ->where('procurements.data.0.pr_number', '2026-0010')
                ->where('procurements.data.2.pr_number', '2026-0001'));

        $this->actingAs($this->user)->get('/procurements?sort=pr_number')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->where('table.sort', 'pr_number')
                ->where('procurements.data.0.pr_number', '2026-0001')
                ->where('procurements.data.1.pr_number', '2026-0002')
                ->where('procurements.data.2.pr_number', '2026-0010'));

        $this->actingAs($this->user)->get('/procurements?sort=-pr_number')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->where('procurements.data.0.pr_number', '2026-0010')
                ->where('procurements.data.2.pr_number', '2026-0001'));
    }

    public function test_v1_query_string_links_still_work(): void
    {
        $this->actingAs($this->user)
            ->get('/procurements?divisionFilter=3&search=abc&perPage=25')
            ->assertRedirect('/procurements?filter%5Bdivision%5D=3&filter%5Bsearch%5D=abc&per_page=25');
    }
}
