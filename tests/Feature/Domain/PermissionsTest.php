<?php

namespace Tests\Feature\Domain;

use App\Models\User;
use App\Support\PermissionCatalog;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\File;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

/**
 * Permission names must stay exactly as PMIS v1 (Filament Shield) created
 * them: roles are shared with v1 through the same database.
 */
class PermissionsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        resolve(PermissionRegistrar::class)->forgetCachedPermissions();
    }

    public function test_catalog_has_v1s_names_and_the_history_one(): void
    {
        $names = PermissionCatalog::names();

        $this->assertCount(172, $names);
        $this->assertCount(172, array_unique($names));
        $this->assertContains('view_any_b::a::c::approved::p::r', $names);
        $this->assertContains('edit_mode::of::procurement', $names);
        $this->assertContains('delete_any_role', $names);
        $this->assertContains('page_BulkEditProcurements', $names);
        $this->assertNotContains('edit_role', $names);
    }

    public function test_every_permission_a_policy_checks_is_in_the_catalog(): void
    {
        $checked = [];
        foreach (File::files(app_path('Policies')) as $file) {
            preg_match_all("/->can\\('([^']+)'\\)/", $file->getContents(), $m);
            $checked = [...$checked, ...$m[1]];
        }

        $this->assertNotEmpty($checked);
        $this->assertSame([], array_values(array_diff(array_unique($checked), PermissionCatalog::names())));
    }

    public function test_sync_creates_all_permissions_and_grants_them_to_super_admin(): void
    {
        $this->artisan('permissions:sync')->assertSuccessful();

        $this->assertSame(172, Permission::query()->count());
        $superAdmin = Role::findByName(PermissionCatalog::SUPER_ADMIN);
        $this->assertSame(172, $superAdmin->permissions()->count());

        // Idempotent.
        $this->artisan('permissions:sync')->expectsOutputToContain('Nothing to do')->assertSuccessful();
        $this->assertSame(172, Permission::query()->count());
    }

    public function test_sync_is_additive_only(): void
    {
        Permission::create(['name' => 'custom_v1_permission', 'guard_name' => 'web']);
        $encoder = Role::create(['name' => 'BAC Encoder', 'guard_name' => 'web']);
        $encoder->givePermissionTo(['custom_v1_permission']);

        $this->artisan('permissions:sync')->assertSuccessful();

        // Unknown permissions and other roles' grants are left untouched.
        $this->assertTrue(Permission::query()->where('name', 'custom_v1_permission')->exists());
        $this->assertSame(['custom_v1_permission'], $encoder->fresh()?->permissions->pluck('name')->all());
    }

    public function test_dry_run_writes_nothing(): void
    {
        $this->artisan('permissions:sync', ['--dry-run' => true])
            ->expectsOutputToContain('Missing: 172')
            ->assertSuccessful();

        $this->assertSame(0, Permission::query()->count());
        $this->assertFalse(Role::query()->where('name', PermissionCatalog::SUPER_ADMIN)->exists());
    }

    public function test_super_admin_has_no_implicit_bypass(): void
    {
        $this->artisan('permissions:sync')->assertSuccessful();
        $user = User::factory()->create();
        $user->assignRole(PermissionCatalog::SUPER_ADMIN);

        $this->assertTrue($user->can('view_any_procurement'));
        // Like v1 (no Gate::before): only granted permissions count.
        $this->assertFalse($user->can('some_permission_nobody_granted'));
    }
}
