<?php

namespace Tests\Feature\Administrator;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

/**
 * Settings > Roles (v1 Shield RoleResource) and System Management >
 * Permissions (v1 PermissionResource).
 */
class RolesTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        resolve(PermissionRegistrar::class)->forgetCachedPermissions();

        foreach ([
            'view_any_role', 'create_role', 'update_role', 'delete_role',
            'view_any_permission', 'view_permission', 'create_permission', 'update_permission',
            'view_any_division', 'view_division', 'create_division', 'fund_fake',
            'view_any_fund::source', 'view_any_fund::source::group',
            'page_BulkEditProcurements', 'view_reports', 'view_bac_reports',
        ] as $name) {
            Permission::findOrCreate($name, 'web');
        }
    }

    /**
     * A super admin as in v1: the role plus explicitly granted permissions
     * (Shield's define_via_gate is off, so there is no Gate::before).
     */
    private function superAdmin(): User
    {
        $role = Role::findOrCreate('super_admin', 'web');
        $role->syncPermissions(Permission::all());

        $user = User::factory()->create();
        $user->assignRole($role);

        return $user;
    }

    public function test_roles_follow_v1_access_rules(): void
    {
        $this->actingAs($this->superAdmin())->get('/administrator/shield/roles')->assertOk();

        // v1 canViewAny: hasAnyRole(['super_admin', 'BAC ADMIN']). Role names are
        // compared exactly, and the database role is "BAC Admin" (a second
        // "BAC ADMIN" cannot exist: unique, case-insensitive), so in v1 only
        // super admins could open Roles - even with view_any_role.
        $bacAdmin = User::factory()->create();
        $bacAdmin->assignRole(Role::findOrCreate('BAC Admin', 'web'));
        $bacAdmin->givePermissionTo('view_any_role');
        $this->actingAs($bacAdmin)->get('/administrator/shield/roles')->assertForbidden();
    }

    public function test_the_list_and_the_permission_tabs(): void
    {
        Role::findOrCreate('BAC Encoder', 'web')->givePermissionTo('view_any_division', 'view_division');

        $this->actingAs($this->superAdmin())
            ->get('/administrator/shield/roles?sort=name')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->component('administrator/roles/index')
                ->where('roles.data.0.name', 'BAC Encoder')
                ->where('roles.data.0.permissions_count', 2)
                ->where('roles.data.0.guard_name', 'web')
                ->where('abilities', ['create' => true, 'update' => true, 'delete' => true, 'superAdmin' => true])
                // Resources: one section per Shield entity, Shield's prefix labels, v1 order.
                ->where('matrix.resources', fn ($sections): bool => collect($sections)->firstWhere('entity', 'division') === [
                    'entity' => 'division',
                    'label' => 'Division',
                    'permissions' => [
                        ['name' => 'view_division', 'label' => 'View'],
                        ['name' => 'view_any_division', 'label' => 'View Any'],
                        ['name' => 'create_division', 'label' => 'Create'],
                    ],
                ])
                // fund::source::group is not mistaken for fund::source.
                ->where('matrix.resources', fn ($sections): bool => collect($sections)->firstWhere('entity', 'fund::source::group')['label'] === 'Fund Source Group')
                ->where('matrix.pages', [['name' => 'page_BulkEditProcurements', 'label' => 'Bulk Edit Procurements']])
                ->where('matrix.custom', fn ($custom): bool => collect($custom)->pluck('name')->sort()->values()->all() === ['fund_fake', 'view_bac_reports', 'view_reports']));
    }

    public function test_create_and_edit_sync_the_checked_permissions(): void
    {
        $admin = $this->superAdmin();

        $this->actingAs($admin)
            ->post('/administrator/shield/roles', ['name' => 'Reports Viewer', 'permissions' => ['view_reports', 'view_bac_reports']])
            ->assertRedirect('/administrator/shield/roles')
            ->assertSessionHasNoErrors();

        $role = Role::findByName('Reports Viewer', 'web');
        $this->assertSame(['view_bac_reports', 'view_reports'], $role->permissions->pluck('name')->sort()->values()->all());

        $this->actingAs($admin)
            ->put("/administrator/shield/roles/{$role->id}", ['name' => 'Report Viewers', 'permissions' => ['view_reports']])
            ->assertSessionHasNoErrors();

        $role->refresh();
        $this->assertSame('Report Viewers', $role->name);
        $this->assertSame(['view_reports'], $role->permissions->pluck('name')->all());
    }

    public function test_super_admin_role_always_gets_every_permission(): void
    {
        $admin = $this->superAdmin();
        $role = Role::findByName('super_admin', 'web');
        $role->revokePermissionTo(['view_reports', 'page_BulkEditProcurements']);
        $this->assertSame(Permission::query()->count() - 2, $role->permissions()->count());

        // v1 CreateRole / EditRole: name super_admin -> all permissions.
        $this->actingAs($admin)
            ->put("/administrator/shield/roles/{$role->id}", ['name' => 'super_admin', 'permissions' => []])
            ->assertSessionHasNoErrors();

        $this->assertSame(Permission::query()->count(), $role->fresh()?->permissions()->count());
    }

    public function test_validation_and_edit_dialog(): void
    {
        $admin = $this->superAdmin();
        $existing = Role::findOrCreate('PMU Encoder', 'web');
        $existing->givePermissionTo('view_reports');

        $this->actingAs($admin)
            ->post('/administrator/shield/roles', ['name' => 'PMU Encoder'])
            ->assertSessionHasErrors(['name' => 'The Name has already been taken.']);
        $this->actingAs($admin)
            ->post('/administrator/shield/roles', ['name' => 'X', 'permissions' => ['not_a_permission']])
            ->assertSessionHasErrors('permissions.0');

        $this->actingAs($admin)
            ->get("/administrator/shield/roles/{$existing->id}/edit")
            ->assertRedirect("/administrator/shield/roles?edit={$existing->id}");
        $this->actingAs($admin)
            ->get("/administrator/shield/roles?edit={$existing->id}")
            ->assertInertia(fn (Assert $page): Assert => $page
                ->where('dialog.values', ['name' => 'PMU Encoder', 'guard_name' => 'web', 'permissions' => ['view_reports']]));
    }

    public function test_delete_needs_permission_and_keeps_super_admin(): void
    {
        $admin = $this->superAdmin();
        $role = Role::findOrCreate('Temporary', 'web');

        $this->actingAs($admin)
            ->delete("/administrator/shield/roles/{$role->id}")
            ->assertRedirect('/administrator/shield/roles');
        $this->assertNull(Role::query()->find($role->id));

        $this->actingAs($admin)
            ->delete('/administrator/shield/roles/'.Role::findByName('super_admin', 'web')->id)
            ->assertForbidden();

        $other = User::factory()->create();
        $other->assignRole(Role::findOrCreate('BAC Admin', 'web'));
        $this->actingAs($other)
            ->delete('/administrator/shield/roles/'.Role::findOrCreate('Another', 'web')->id)
            ->assertForbidden();
    }

    public function test_permissions_table_is_super_admin_only(): void
    {
        // v1 PermissionResource canViewAny: hasAnyRole(['super_admin']); the
        // permission alone is not enough.
        $holder = User::factory()->create();
        $holder->givePermissionTo('view_any_permission');
        $this->actingAs($holder)->get('/administrator/permissions')->assertForbidden();

        $admin = $this->superAdmin();
        $this->actingAs($admin)
            ->get('/administrator/permissions?filter[search]=reports')
            ->assertOk()
            ->assertInertia(fn (Assert $page): Assert => $page
                ->where('resource.slug', 'permissions')
                ->has('records.data', 2)
                ->where('records.data.0.guard_name', 'web'));

        $this->actingAs($admin)
            ->post('/administrator/permissions', ['name' => 'export_reports'])
            ->assertSessionHasNoErrors();
        $this->assertSame('web', Permission::findByName('export_reports', 'web')->guard_name);

        $this->actingAs($admin)
            ->post('/administrator/permissions', ['name' => 'view_reports'])
            ->assertSessionHasErrors(['name' => 'The Name has already been taken.']);
    }

    public function test_settings_group_lists_roles_permissions_then_audit_trail(): void
    {
        // Permissions sits with Users and Roles under Settings (user's choice;
        // v1 listed it under System Management).
        $this->actingAs($this->superAdmin())
            ->get('/administrator')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->where('adminNav', fn ($groups): bool => collect($groups[0]['items'])->doesntContain('label', 'Permissions')
                    && collect($groups[1]['items'])->pluck('label')->all() === ['Roles', 'Permissions', 'Audit Trail', 'System']));
    }
}
