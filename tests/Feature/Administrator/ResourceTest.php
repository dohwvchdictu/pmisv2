<?php

namespace Tests\Feature\Administrator;

use App\Admin\Registry;
use App\Models\BACType;
use App\Models\BiddingStatus;
use App\Models\Division;
use App\Models\FundSource;
use App\Models\FundSourceGroup;
use App\Models\Supplier;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

class ResourceTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        resolve(PermissionRegistrar::class)->forgetCachedPermissions();
    }

    /**
     * @param  list<string>  $permissions
     */
    private function userWith(array $permissions, ?string $role = null): User
    {
        foreach ($permissions as $name) {
            Permission::findOrCreate($name, 'web');
        }

        $user = User::factory()->create();
        $user->givePermissionTo($permissions);

        if ($role !== null) {
            Role::findOrCreate($role, 'web');
            $user->assignRole($role);
        }

        return $user;
    }

    public function test_registry_keeps_v1_slugs_and_order(): void
    {
        $this->assertSame([
            'b-a-c-types', 'categories', 'category-types', 'cluster-committees', 'divisions', 'end-users',
            'fund-source-groups', 'fund-sources', 'mode-of-procurements', 'procurement-stages', 'province-hucs',
            'remarks', 'fund-classes', 'suppliers', 'venue-specifics', 'bidding-statuses', 'permissions',
        ], array_keys(Registry::all()));
    }

    public function test_guests_are_redirected_to_login(): void
    {
        $this->get('/administrator/divisions')->assertRedirect(route('login'));
    }

    public function test_unknown_resources_are_not_found(): void
    {
        $this->actingAs($this->userWith(['view_any_division']))
            ->get('/administrator/nope')
            ->assertNotFound();
    }

    public function test_viewing_a_table_needs_its_view_any_permission(): void
    {
        $this->actingAs($this->userWith(['view_any_category']))
            ->get('/administrator/divisions')
            ->assertForbidden();
    }

    public function test_navigation_lists_only_permitted_tables_on_every_page(): void
    {
        Division::factory()->create(['is_active' => true]);
        Division::factory()->create(['is_active' => false]);

        $this->actingAs($this->userWith(['view_any_division']))
            ->get('/dashboard')
            ->assertOk()
            ->assertInertia(fn (Assert $page): Assert => $page
                ->has('adminNav', 1)
                ->has('adminNav.0.items', 1)
                ->where('adminNav.0.items.0.href', '/administrator/divisions'));
    }

    public function test_administrator_opens_the_first_permitted_table(): void
    {
        $this->actingAs($this->userWith(['view_any_administrator', 'view_any_division']))
            ->get('/administrator')
            ->assertRedirect('/administrator/divisions');
    }

    public function test_breadcrumbs_read_administrator_then_the_table(): void
    {
        $user = $this->userWith(['view_any_division']);

        $this->actingAs($user)
            ->get('/administrator/divisions')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->where('breadcrumbs', [
                    ['label' => 'Administrator', 'url' => '#'],
                    ['label' => 'Divisions', 'url' => '#'],
                ]));
    }

    public function test_super_admin_sees_settings_entries(): void
    {
        $this->actingAs($this->userWith(['view_any_user'], 'super_admin'))
            ->get('/administrator/users')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->has('adminNav', 2)
                // Permissions needs the permission too (not granted here); Roles and Audit Trail follow the super_admin role.
                ->where('adminNav.0.items', fn ($items): bool => collect($items)->pluck('label')->all() === ['Users', 'Roles'])
                ->where('adminNav.1.items', fn ($items): bool => collect($items)->pluck('label')->all() === ['Audit Trail', 'System Health']));
    }

    public function test_lists_searches_and_filters_records(): void
    {
        Division::factory()->create(['divisions' => 'Finance Division', 'is_active' => true]);
        Division::factory()->create(['divisions' => 'Legal Unit', 'is_active' => false]);

        $user = $this->userWith(['view_any_division']);

        $this->actingAs($user)
            ->get('/administrator/divisions?filter[search]=finance')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->component('administrator/resource/index')
                ->where('resource.slug', 'divisions')
                ->where('resource.abilities.create', false)
                ->where('activeFilter', true)
                ->has('records.data', 1)
                ->where('records.data.0.divisions', 'Finance Division')
                ->where('records.meta.total', 1));

        $this->actingAs($user)
            ->get('/administrator/divisions?filter[is_active]=0')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->has('records.data', 1)
                ->where('records.data.0.divisions', 'Legal Unit')
                ->where('records.data.0.is_active', false));
    }

    public function test_relation_count_column_is_listed_and_sortable(): void
    {
        $small = FundSourceGroup::query()->forceCreate(['name' => 'Small', 'slug' => 'small', 'is_active' => true]);
        $big = FundSourceGroup::query()->forceCreate(['name' => 'Big', 'slug' => 'big', 'is_active' => true]);
        foreach (['a', 'b'] as $code) {
            FundSource::query()->forceCreate(['fundsources' => "Fund {$code}", 'slug' => "fund-{$code}", 'fund_source_group_id' => $big->id, 'is_active' => true]);
        }
        FundSource::query()->forceCreate(['fundsources' => 'Fund c', 'slug' => 'fund-c', 'fund_source_group_id' => $small->id, 'is_active' => true]);

        $this->actingAs($this->userWith(['view_any_fund::source::group']))
            ->get('/administrator/fund-source-groups?sort=-fund_sources_count')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->where('records.data.0.name', 'Big')
                ->where('records.data.0.fund_sources_count', 2)
                ->where('records.data.1.fund_sources_count', 1));
    }

    public function test_select_options_flag_inactive_records_and_a_saved_one_can_stay(): void
    {
        $active = FundSourceGroup::query()->forceCreate(['name' => 'Active group', 'slug' => 'active', 'is_active' => true]);
        $old = FundSourceGroup::query()->forceCreate(['name' => 'Old group', 'slug' => 'old', 'is_active' => false]);
        $user = $this->userWith(['view_any_fund::source', 'create_fund::source', 'update_fund::source']);

        $this->actingAs($user)
            ->get('/administrator/fund-sources')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->where('options.fund_source_group_id.0.active', true)
                ->where('options.fund_source_group_id.1.active', false));

        $form = ['fundsources' => 'GAA', 'slug' => 'gaa', 'fund_source_group_id' => $old->id, 'is_active' => true];
        $this->actingAs($user)->post('/administrator/fund-sources', $form)->assertSessionHasErrors('fund_source_group_id');

        $source = FundSource::query()->forceCreate([...$form, 'fund_source_group_id' => $active->id]);
        $active->forceFill(['is_active' => false])->save();
        $url = "/administrator/fund-sources/{$source->id}";

        // The saved group stays; another inactive one cannot be picked.
        $this->actingAs($user)->put($url, [...$form, 'fund_source_group_id' => $active->id])->assertSessionHasNoErrors();
        $this->actingAs($user)->put($url, $form)->assertSessionHasErrors('fund_source_group_id');
    }

    public function test_create_generates_the_slug_and_needs_permission(): void
    {
        $this->actingAs($this->userWith(['view_any_division']))
            ->post('/administrator/divisions', ['divisions' => 'Records Section', 'is_active' => true])
            ->assertForbidden();

        $this->actingAs($this->userWith(['view_any_division', 'create_division']))
            ->post('/administrator/divisions', ['divisions' => 'Records Section', 'abbreviation' => 'RS', 'is_active' => true])
            ->assertRedirect('/administrator/divisions')
            ->assertSessionHas('inertia.flash_data.alert.title', 'Division created');

        $division = Division::query()->where('divisions', 'Records Section')->sole();
        $this->assertSame('records-section', $division->slug);
        $this->assertTrue((bool) $division->is_active);
    }

    public function test_validation_uses_v1_rules_and_labels(): void
    {
        Division::factory()->create(['divisions' => 'Taken', 'slug' => 'taken']);

        $this->actingAs($this->userWith(['view_any_division', 'create_division']))
            ->post('/administrator/divisions', ['divisions' => 'Taken', 'abbreviation' => str_repeat('x', 51), 'is_active' => true])
            ->assertSessionHasErrors([
                'slug' => 'The Slug has already been taken.',
                'abbreviation' => 'The Abbreviation field must not be greater than 50 characters.',
            ]);
    }

    public function test_update_keeps_the_slug_unique_except_for_itself(): void
    {
        $bac = BACType::query()->forceCreate(['name' => 'Goods', 'abbreviation' => 'GDS', 'slug' => null, 'is_active' => true]);

        // v1 bug fixed: the abbreviation unique rule now ignores the record itself.
        $this->actingAs($this->userWith(['view_any_b::a::c::type', 'update_b::a::c::type']))
            ->put("/administrator/b-a-c-types/{$bac->id}", ['name' => 'Goods and Services', 'abbreviation' => 'GDS', 'slug' => null, 'is_active' => false])
            ->assertRedirect('/administrator/b-a-c-types')
            ->assertSessionHasNoErrors();

        $bac->refresh();
        $this->assertSame('Goods and Services', $bac->name);
        $this->assertFalse((bool) $bac->is_active);
    }

    public function test_edit_dialog_and_v1_edit_url(): void
    {
        $supplier = Supplier::factory()->create(['name' => 'Acme Trading']);
        $user = $this->userWith(['view_any_supplier', 'update_supplier']);

        $this->actingAs($user)
            ->get("/administrator/suppliers/{$supplier->id}/edit")
            ->assertRedirect("/administrator/suppliers?edit={$supplier->id}");

        $this->actingAs($user)
            ->get("/administrator/suppliers?edit={$supplier->id}")
            ->assertInertia(fn (Assert $page): Assert => $page
                ->where('dialog.mode', 'edit')
                ->where('dialog.title', 'Acme Trading')
                ->where('dialog.values.name', 'Acme Trading')
                ->where('resource.fields.4.section', 'Contact Information'));
    }

    public function test_bidding_status_name_is_unique(): void
    {
        BiddingStatus::query()->forceCreate(['name' => 'Open']);

        $this->actingAs($this->userWith(['view_any_bidding::status', 'create_bidding::status']))
            ->post('/administrator/bidding-statuses', ['name' => 'Open'])
            ->assertSessionHasErrors('name');
    }

    public function test_bidding_status_can_be_deactivated(): void
    {
        $status = BiddingStatus::query()->forceCreate(['name' => 'Open']);
        $this->assertTrue($status->refresh()->is_active);

        $user = $this->userWith(['view_any_bidding::status', 'update_bidding::status']);

        $this->actingAs($user)
            ->put("/administrator/bidding-statuses/{$status->id}", ['name' => 'Open', 'is_active' => false])
            ->assertSessionHasNoErrors();
        $this->assertFalse($status->refresh()->is_active);

        $this->actingAs($user)
            ->get('/administrator/bidding-statuses?filter[is_active]=0')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->where('activeFilter', true)
                ->has('records.data', 1)
                ->where('records.data.0.is_active', false));
    }
}
