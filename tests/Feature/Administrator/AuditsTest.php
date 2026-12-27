<?php

namespace Tests\Feature\Administrator;

use App\Models\Audit;
use App\Models\Division;
use App\Models\PmuPo;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Date;
use Inertia\Testing\AssertableInertia as Assert;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

/**
 * Monitoring > Audit Trail (v1 Filament AuditResource): read-only, super admins.
 */
class AuditsTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();

        resolve(PermissionRegistrar::class)->forgetCachedPermissions();
        // A Thursday, 17:30 in Manila.
        Date::setTestNow('2026-12-03 17:30:00');

        $this->admin = User::factory()->create(['name' => 'Ana Admin']);
        $this->admin->assignRole(Role::findOrCreate('super_admin', 'web'));
    }

    protected function tearDown(): void
    {
        Date::setTestNow();

        parent::tearDown();
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    private function audit(string $event, string $at, array $attributes = []): Audit
    {
        $audit = new Audit;
        $audit->forceFill([
            'user_type' => User::class,
            'user_id' => $this->admin->id,
            'event' => $event,
            'auditable_type' => Division::class,
            'auditable_id' => '7',
            'old_values' => [],
            'new_values' => [],
            'url' => 'http://pmisv2.test/administrator/divisions',
            'ip_address' => '10.0.0.5',
            'user_agent' => 'Mozilla/5.0 Chrome/131.0.0.0 Safari/537.36',
            ...$attributes,
        ]);
        $audit->created_at = Date::parse($at);
        $audit->updated_at = Date::parse($at);
        $audit->save();

        return $audit;
    }

    public function test_only_super_admins_can_open_it(): void
    {
        // Not even a role named "Admin", which v1's rule let in.
        foreach (['BAC Admin', 'Admin'] as $role) {
            $other = User::factory()->create();
            $other->assignRole(Role::findOrCreate($role, 'web'));
            $this->actingAs($other)->get('/administrator/audits')->assertForbidden();
        }

        $this->actingAs($this->admin)
            ->get('/administrator/audits')
            ->assertOk()
            ->assertInertia(fn (Assert $page): Assert => $page
                ->component('administrator/audits/index')
                ->where('adminNav', fn ($groups): bool => collect($groups)->last()['label'] === '📈 Monitoring'
                    && collect(collect($groups)->last()['items'])->pluck('label')->all() === ['Audit Trail', 'System Health']));
    }

    public function test_rows_use_v1_formats_and_manila_time(): void
    {
        $this->audit('updated', '2026-12-03 10:57:21', ['user_id' => null]);

        $this->actingAs($this->admin)
            ->get('/administrator/audits')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->where('audits.data.0.user', 'System')
                ->where('audits.data.0.event', 'updated')
                ->where('audits.data.0.model', 'Division')
                ->where('audits.data.0.auditable_id', '7')
                ->where('audits.data.0.browser', 'Chrome')
                // Stored and shown in Manila time.
                ->where('audits.data.0.created_at', 'Dec 3, 2026 10:57 AM'));
    }

    public function test_tabs_and_their_counts(): void
    {
        $this->audit('created', '2026-12-03 01:00:00'); // today
        $this->audit('updated', '2026-12-01 01:00:00'); // this week (Monday)
        $this->audit('deleted', '2026-12-30 01:00:00'); // later this month
        $this->audit('created', '2026-11-20 01:00:00'); // last month
        $this->audit('updated', '2025-12-10 01:00:00'); // same month, last year

        $this->actingAs($this->admin)
            ->get('/administrator/audits?filter[tab]=this_month')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->where('tab', 'this_month')
                ->has('audits.data', 3)
                ->where('tabs', [
                    'all' => 5,
                    'today' => 1,
                    'this_week' => 2,
                    // v1's whereMonth() also counted December 2025; fixed to this year.
                    'this_month' => 3,
                    'created' => 2,
                    'updated' => 2,
                    'deleted' => 1,
                ]));
    }

    public function test_filters_and_search(): void
    {
        $other = User::factory()->create(['name' => 'Ben Encoder']);
        $this->audit('created', '2026-12-01 01:00:00');
        $this->audit('updated', '2026-11-15 01:00:00', ['user_id' => $other->id, 'auditable_type' => PmuPo::class, 'auditable_id' => '753']);
        $this->audit('deleted', '2026-10-01 01:00:00');

        $get = fn (string $query) => $this->actingAs($this->admin)->get('/administrator/audits?'.$query);

        $get('filter[event]=created,deleted')->assertInertia(fn (Assert $page): Assert => $page->has('audits.data', 2));
        $get('filter[model]='.urlencode(PmuPo::class))->assertInertia(fn (Assert $page): Assert => $page
            ->has('audits.data', 1)->where('audits.data.0.model', 'PmuPo'));
        $get("filter[user]={$other->id}")->assertInertia(fn (Assert $page): Assert => $page->has('audits.data', 1));
        $get('filter[from]=2026-11-01&filter[until]=2026-11-30')->assertInertia(fn (Assert $page): Assert => $page->has('audits.data', 1));
        $get('filter[search]=Ben')->assertInertia(fn (Assert $page): Assert => $page->has('audits.data', 1));
        $get('filter[search]=753')->assertInertia(fn (Assert $page): Assert => $page->has('audits.data', 1));

        $get('')->assertInertia(fn (Assert $page): Assert => $page
            ->where('options.events.0', ['value' => 'created', 'label' => 'Created'])
            ->where('options.models', [
                ['value' => Division::class, 'label' => 'Division'],
                ['value' => PmuPo::class, 'label' => 'PmuPo'],
            ])
            ->where('options.users', [
                ['value' => (string) $this->admin->id, 'label' => 'Ana Admin'],
                ['value' => (string) $other->id, 'label' => 'Ben Encoder'],
            ]));
    }

    public function test_details_show_the_field_changes(): void
    {
        $audit = $this->audit('updated', '2026-12-03 10:57:21', [
            'old_values' => ['divisions' => 'Records Unit', 'is_active' => 1],
            'new_values' => ['divisions' => 'Records Section', 'abbreviation' => 'RS'],
        ]);

        // v1's view page URL opens the details.
        $this->actingAs($this->admin)
            ->get("/administrator/audits/{$audit->id}")
            ->assertRedirect("/administrator/audits?view={$audit->id}");

        $this->actingAs($this->admin)
            ->get("/administrator/audits?view={$audit->id}")
            ->assertInertia(fn (Assert $page): Assert => $page
                ->where('dialog.user', 'Ana Admin')
                ->where('dialog.created_at', 'Dec 3, 2026 10:57:21 AM')
                ->where('dialog.browser', 'Chrome 131.0.0.0')
                ->where('dialog.ip_address', '10.0.0.5')
                ->where('dialog.changes', [
                    ['field' => 'Divisions', 'old' => 'Records Unit', 'new' => 'Records Section'],
                    ['field' => 'Is Active', 'old' => '1', 'new' => null],
                    ['field' => 'Abbreviation', 'old' => null, 'new' => 'RS'],
                ]));
    }

    public function test_v1_era_utc_values_are_shown_in_manila_time(): void
    {
        config(['app.v1_audits_until' => '2026-12-04 00:00:00']);
        $values = ['new_values' => ['date_forwarded' => '2026-12-03 01:00:00', 'po_date' => '2026-12-03']];
        $v1 = $this->audit('updated', '2026-12-03 10:00:00', $values);
        $v2 = $this->audit('updated', '2026-12-05 10:00:00', $values);

        foreach ([[$v1, '2026-12-03 09:00:00'], [$v2, '2026-12-03 01:00:00']] as [$audit, $shown]) {
            $this->actingAs($this->admin)->get("/administrator/audits?view={$audit->id}")
                ->assertInertia(fn (Assert $page): Assert => $page
                    ->where('dialog.changes.0.new', $shown)
                    ->where('dialog.changes.1.new', '2026-12-03'));
        }
    }
}
