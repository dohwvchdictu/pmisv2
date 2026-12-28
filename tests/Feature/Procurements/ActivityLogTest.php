<?php

namespace Tests\Feature\Procurements;

use App\Actions\Procurements\CreateProcurement;
use App\Admin\Registry;
use App\Models\Audit;
use App\Models\Division;
use App\Models\ModeOfProcurement;
use App\Models\MopLot;
use App\Models\Pmu;
use App\Models\PrItem;
use App\Models\PrLotPrstage;
use App\Models\Procurement;
use App\Models\ProcurementStage;
use App\Models\User;
use App\Support\ActivityLog;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

/** Administrator > Activity Log: who may read it, and that it reads as plain words. */
class ActivityLogTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        resolve(PermissionRegistrar::class)->forgetCachedPermissions();
        // Auditing is off in the console, where tests run.
        config(['audit.console' => true]);
    }

    private function user(string ...$permissions): User
    {
        $user = User::factory()->create(['name' => 'Maria Santos']);
        foreach ($permissions as $name) {
            $user->givePermissionTo(Permission::findOrCreate($name, 'web'));
        }

        return $user;
    }

    /**
     * @param  array<string, string>  $filters
     * @return list<array<string, mixed>>
     */
    private function entries(array $filters = []): array
    {
        return array_values(ActivityLog::paginate($filters, 25, 1)->items());
    }

    /**
     * @param  array<string, mixed>  $entry
     * @return list<string>
     */
    private function words(array $entry): array
    {
        return array_map(fn (array $l): string => $l['new'] === null ? $l['text'] : "{$l['text']}: {$l['old']} > {$l['new']}", $entry['lines']);
    }

    public function test_saves_read_as_plain_words_newest_first(): void
    {
        $this->actingAs($this->user());
        $from = Division::factory()->create(['divisions' => 'Alpha Division']);
        $to = Division::factory()->create(['divisions' => 'Beta Division']);
        $pr = Procurement::factory()->perItem()->create(['pr_number' => '2026-0001', 'abc' => 50000, 'divisions_id' => $from->id]);
        $item = PrItem::factory()->create(['procID' => $pr->procID, 'prItemID' => $pr->procID.'-1', 'item_no' => '1', 'description' => 'Bond paper', 'amount' => 100]);

        $this->travel(1)->hours();
        $pr->update(['abc' => 55000, 'divisions_id' => $to->id]);
        $item->refresh()->update(['amount' => 150]);

        $this->travel(1)->hours();
        $item->delete();

        $entries = $this->entries();

        $this->assertCount(3, $entries);
        $this->assertSame(['Removed item 1: Bond paper, ₱150.00'], $this->words($entries[0]));
        $this->assertContains('ABC: ₱50,000.00 > ₱55,000.00', $this->words($entries[1]));
        $this->assertContains('Division: Alpha Division > Beta Division', $this->words($entries[1]));
        $this->assertContains('Item 1 (Bond paper) amount: ₱100.00 > ₱150.00', $this->words($entries[1]));
        $this->assertStringStartsWith('Created the PR: ', $this->words($entries[2])[0]);
        $this->assertSame(['Maria Santos', '2026-0001'], [$entries[0]['who'], $entries[0]['pr_number']]);

        $sent = (string) json_encode($entries);
        foreach (['divisions_id', 'ip_address', 'user_agent', 'auditable'] as $hidden) {
            $this->assertStringNotContainsString($hidden, $sent);
        }
    }

    public function test_the_filters_narrow_it(): void
    {
        $this->actingAs($user = $this->user());
        $division = Division::factory()->create();
        ModeOfProcurement::factory()->create(['id' => 2, 'modeofprocurements' => 'Public Bidding']);
        $first = Procurement::factory()->create(['pr_number' => '2026-0001', 'divisions_id' => $division->id]);
        $second = Procurement::factory()->create(['pr_number' => '2026-0002']);
        MopLot::query()->create(['procID' => $second->procID, 'uid' => 'MOP-2-1', 'mode_of_procurement_id' => 2, 'mode_order' => 1]);

        $numbers = fn (array $filters): array => array_column($this->entries($filters), 'pr_number');

        $this->assertSame(['2026-0001'], $numbers(['search' => '0001']));
        $this->assertSame(['2026-0001'], $numbers(['division' => (string) $division->id]));
        $this->assertSame(['2026-0002'], $numbers(['type' => 'mode']));
        $this->assertSame(['Mode of Procurement: Public Bidding'], $this->words($this->entries(['type' => 'mode'])[0]));
        $this->assertSame([], $numbers(['user' => (string) ($user->id + 1)]));
        $this->assertSame([], $numbers(['until' => '2000-01-01']));
        $this->assertSame([], $numbers(['type' => 'nonsense']));
        $this->assertNotNull($first);
    }

    public function test_a_pmu_record_names_no_single_item(): void
    {
        $pr = Procurement::factory()->perItem()->create();
        $pmu = Pmu::query()->create(['notice_of_award_number' => 'NOA-1']);
        foreach (['1', '2'] as $n) {
            PrItem::factory()->create(['procID' => $pr->procID, 'prItemID' => $pr->procID.'-'.$n, 'item_no' => $n]);
            DB::table('pmu_po')->insert(['pmu_id' => $pmu->id, 'ref_id' => $pr->procID.'-'.$n]);
        }
        Audit::query()->delete();
        $pmu->update(['received_remarks' => 'Complete']);

        $this->assertSame(['Receiving Remarks: blank > Complete'], $this->words($this->entries()[0]));
    }

    public function test_a_deleted_record_shows_its_values_going_to_blank(): void
    {
        ModeOfProcurement::factory()->create(['id' => 2, 'modeofprocurements' => 'Public Bidding']);
        $pr = Procurement::factory()->create();
        $mode = MopLot::query()->create(['procID' => $pr->procID, 'uid' => 'MOP-2-1', 'mode_of_procurement_id' => 2, 'mode_order' => 1]);
        Audit::query()->delete();
        $mode->delete();

        $this->assertSame(['Mode of Procurement: Public Bidding > blank'], $this->words($this->entries()[0]));
    }

    public function test_the_rows_pmis_adds_by_itself_are_not_changes(): void
    {
        ModeOfProcurement::factory()->create(['id' => 1]);
        ProcurementStage::factory()->create(['id' => 1]);
        $pr = Procurement::factory()->perItem()->create();
        Audit::query()->delete();

        CreateProcurement::defaultItemRows((string) $pr->procID, $pr->procID.'-1');
        MopLot::query()->create(['procID' => $pr->procID, 'uid' => 'MOP-1-1', 'mode_of_procurement_id' => 1, 'mode_order' => 1]);

        $this->assertSame(3, Audit::query()->count());
        $this->assertSame([], $this->entries());
        $this->assertSame([], $this->entries(['type' => 'mode']));
        $this->assertSame([], $this->entries(['type' => 'stages']));
    }

    public function test_the_menu_offers_it_without_the_technical_pages(): void
    {
        $labels = fn (User $user): array => array_column(array_merge([], ...array_column(Registry::navigation($user), 'items')), 'label');

        $this->assertSame(['Activity Log'], $labels($this->user(ActivityLog::PERMISSION)));
        $this->assertSame([], $labels($this->user()));
    }

    public function test_times_from_pmis_v1_are_shown_in_manila_time(): void
    {
        config(['app.v1_audits_until' => '2026-06-01 00:00:00']);
        $pr = Procurement::factory()->create();
        Audit::query()->delete();

        foreach (['2026-05-01 10:00:00', '2026-07-01 10:00:00'] as $at) {
            $this->travelTo($at);
            $pr->auditEvent = 'created';
            Audit::query()->create([
                'event' => 'created', 'auditable_type' => PrLotPrstage::class, 'auditable_id' => '999',
                'old_values' => [], 'new_values' => ['procID' => $pr->procID, 'actual_date_forwarded' => '2026-05-01 01:30:00'],
            ]);
        }

        [$after, $before] = $this->entries();

        $this->assertSame(['Date Forwarded to PMU: May 1, 2026 1:30 AM'], $this->words($after));
        $this->assertSame(['Date Forwarded to PMU: May 1, 2026 9:30 AM'], $this->words($before));
    }

    public function test_only_the_permission_opens_it(): void
    {
        $this->actingAs($this->user('view_any_administrator'))->get('/administrator/activity-log')->assertForbidden();
        $this->actingAs($this->user(ActivityLog::PERMISSION))->get('/administrator/activity-log')
            ->assertOk()
            ->assertInertia(fn (Assert $page): Assert => $page->component('administrator/activity-log')->has('activity.data', 0));
    }

    public function test_it_starts_with_the_roles_that_can_view_administrator(): void
    {
        $with = Role::findOrCreate('BAC Supervisor', 'web');
        $with->givePermissionTo(Permission::findOrCreate('view_administrator', 'web'));
        $without = Role::findOrCreate('User', 'web');

        (require database_path('migrations/2026_12_27_000000_add_view_activity_log_permission.php'))->up();

        $this->assertTrue($with->fresh()?->hasPermissionTo(ActivityLog::PERMISSION));
        $this->assertFalse($without->fresh()?->hasPermissionTo(ActivityLog::PERMISSION));
    }
}
