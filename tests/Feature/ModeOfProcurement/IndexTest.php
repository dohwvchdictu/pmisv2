<?php

namespace Tests\Feature\ModeOfProcurement;

use App\Models\Category;
use App\Models\ModeOfProcurement;
use App\Models\PrItem;
use App\Models\Procurement;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

/**
 * /mode-of-procurement (v1 ModeOfProcurementIndexPage).
 */
class IndexTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();

        resolve(PermissionRegistrar::class)->forgetCachedPermissions();
        $this->user = User::factory()->create();
        $this->user->givePermissionTo(Permission::findOrCreate('view_any_mode::of::procurement', 'web'));

        DB::table('bac_types')->insert([
            ['id' => 1, 'name' => 'Regional BAC', 'abbreviation' => 'RBAC'],
            ['id' => 2, 'name' => 'Sub BAC', 'abbreviation' => 'SBAC'],
        ]);
        foreach ([1 => 'Public Bidding Prep', 2 => 'Public Bidding', 7 => 'Small Value Procurement'] as $id => $name) {
            ModeOfProcurement::factory()->create(['id' => $id, 'modeofprocurements' => $name]);
        }
    }

    /** A Per Lot PR that went from SVP to bidding, with the bidding's IB number and result. */
    private function lot(string $pr, string $created, int $bac = 1): Procurement
    {
        Date::setTestNow($created);
        $p = Procurement::factory()->create(['pr_number' => $pr, 'category_id' => Category::factory()->create(['bac_type_id' => $bac])->id, 'abc' => 1500]);
        Date::setTestNow();
        DB::table('mop_lot')->insert([
            ['procID' => $p->procID, 'uid' => 'MOP-7-1', 'mode_of_procurement_id' => 7, 'mode_order' => 1],
            ['procID' => $p->procID, 'uid' => 'MOP-2-2', 'mode_of_procurement_id' => 2, 'mode_order' => 2],
        ]);
        DB::table('bid_schedules')->insert([
            ['ref_id' => $p->procID, 'mop_uid' => 'MOP-2-2', 'ib_number' => 'IB-'.$pr, 'bidding_result' => 'Failed'],
            // An older mode's schedule: not the current IB number.
            ['ref_id' => $p->procID, 'mop_uid' => 'MOP-7-1', 'ib_number' => 'OLD-'.$pr, 'bidding_result' => null],
        ]);

        return $p;
    }

    public function test_it_needs_view_any(): void
    {
        $this->actingAs(User::factory()->create())->get('/mode-of-procurement')->assertForbidden();
    }

    public function test_rows_show_the_current_mode_ib_and_status(): void
    {
        $this->lot('2026-0001', '2026-01-01 00:00:00');
        Date::setTestNow('2026-02-01 00:00:00');
        $items = Procurement::factory()->perItem()->create(['pr_number' => '2026-0002']);
        Date::setTestNow();
        $item = PrItem::factory()->create(['procID' => $items->procID, 'prItemID' => $items->procID.'-1', 'item_no' => '1', 'amount' => 900]);
        DB::table('mop_item')->insert(['procID' => $items->procID, 'prItemID' => $item->prItemID, 'uid' => 'MOP-2-1', 'mode_of_procurement_id' => 2, 'mode_order' => 1]);
        DB::table('bid_schedules')->insert(['ref_id' => $item->prItemID, 'mop_uid' => 'MOP-2-1', 'ib_number' => 'IB-ITEM', 'bidding_result' => 'Successful']);

        $this->actingAs($this->user)
            ->get('/mode-of-procurement')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->component('mode-of-procurement/index')
                // Newest first.
                ->where('procurements.data.0.pr_number', '2026-0002')
                ->where('procurements.data.0.procurement_type', 'perItem')
                ->where('procurements.data.0.items.0.ib_number', 'IB-ITEM')
                ->where('procurements.data.0.items.0.mode', 'Public Bidding')
                ->where('procurements.data.0.items.0.status', 'Successful')
                ->where('procurements.data.0.items.0.amount', '900.00')
                ->where('procurements.data.1.pr_number', '2026-0001')
                ->where('procurements.data.1.bac_category', 'RBAC')
                ->where('procurements.data.1.ib_number', 'IB-2026-0001')
                ->where('procurements.data.1.mode', 'Public Bidding')
                ->where('procurements.data.1.status', 'Failed')
                ->where('procurements.data.1.abc', '1,500.00'));
    }

    public function test_filters_use_the_current_mode(): void
    {
        $this->lot('2026-0001', '2026-01-01 00:00:00');
        $this->lot('2026-0002', '2026-01-02 00:00:00', bac: 2);

        $get = fn (string $q) => $this->actingAs($this->user)->get('/mode-of-procurement?'.$q);

        $get('filter[ib]=IB-2026-0001')->assertInertia(fn (Assert $page): Assert => $page->where('procurements.meta.total', 1)->where('procurements.data.0.pr_number', '2026-0001'));
        // An older mode's IB number doesn't match.
        $get('filter[ib]=OLD-2026-0001')->assertInertia(fn (Assert $page): Assert => $page->where('procurements.meta.total', 0));
        $get('filter[search]=IB-2026-0002')->assertInertia(fn (Assert $page): Assert => $page->where('procurements.meta.total', 1));
        $get('filter[mode]=2')->assertInertia(fn (Assert $page): Assert => $page->where('procurements.meta.total', 2));
        $get('filter[mode]=7')->assertInertia(fn (Assert $page): Assert => $page->where('procurements.meta.total', 0));
        $get('filter[bac]=2')->assertInertia(fn (Assert $page): Assert => $page
            ->where('procurements.meta.total', 1)
            ->has('options.categories', 1));
        // v1 query-string names still work.
        $get('ibNumberFilter=IB-2026-0001')->assertRedirect('/mode-of-procurement?filter%5Bib%5D=IB-2026-0001');
    }
}
