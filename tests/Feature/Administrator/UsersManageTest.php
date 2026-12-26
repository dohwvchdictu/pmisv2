<?php

namespace Tests\Feature\Administrator;

use App\Models\User;
use App\Services\Hris\HrisClient;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Route;
use Inertia\Testing\AssertableInertia as Assert;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

/**
 * Access Control > Users, as v1's Filament UserResource: HRIS employee picker,
 * one role (super_admin only for super admins), no delete.
 */
class UsersManageTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        resolve(PermissionRegistrar::class)->forgetCachedPermissions();
        config(['hris.base_url' => 'http://hris.test/']);
        Cache::forget(HrisClient::DIRECTORY_KEY);

        foreach (['view_any_user', 'view_user', 'create_user', 'update_user'] as $name) {
            Permission::findOrCreate($name, 'web');
        }
        Role::findOrCreate('super_admin', 'web');
        Role::findOrCreate('BAC Encoder', 'web');
        Role::findOrCreate('User', 'web');
    }

    private function fakeDirectory(): void
    {
        Http::fake(['hris.test/auth/get-all-employees' => Http::response(['employeesList' => [
            ['id' => 501, 'firstName' => 'Juan', 'lastName' => 'Dela Cruz'],
            ['id' => 502, 'firstName' => 'Maria', 'lastName' => 'Clara'],
        ]])]);
    }

    /**
     * @param  list<string>  $permissions
     */
    private function admin(array $permissions = ['view_any_user', 'view_user', 'create_user', 'update_user'], bool $superAdmin = false): User
    {
        $user = User::factory()->create();
        $user->givePermissionTo($permissions);

        if ($superAdmin) {
            $user->assignRole('super_admin');
        }

        return $user;
    }

    public function test_the_list_shares_abilities_and_hides_super_admin_from_others(): void
    {
        $this->actingAs($this->admin())
            ->get('/administrator/users')
            ->assertOk()
            ->assertInertia(fn (Assert $page): Assert => $page
                ->component('administrator/users/index')
                ->where('abilities', ['create' => true, 'update' => true, 'view' => true])
                ->where('isSuperAdmin', false)
                ->where('assignableRoles', ['BAC Encoder', 'User'])
                ->missing('employees'));

        $this->actingAs($this->admin(superAdmin: true))
            ->get('/administrator/users')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->where('assignableRoles', ['BAC Encoder', 'super_admin', 'User']));
    }

    public function test_employee_options_load_on_request_from_hris(): void
    {
        $this->fakeDirectory();

        $this->actingAs($this->admin())
            ->get('/administrator/users')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->missing('employees')
                ->reloadOnly('employees', fn (Assert $reload): Assert => $reload
                    ->where('employees', [
                        ['value' => 501, 'label' => 'Juan Dela Cruz'],
                        ['value' => 502, 'label' => 'Maria Clara'],
                    ])));
    }

    public function test_create_takes_the_name_from_hris_and_assigns_one_role(): void
    {
        $this->fakeDirectory();

        $this->actingAs($this->admin())
            ->post('/administrator/users', ['hris_id' => 502, 'role' => 'BAC Encoder'])
            ->assertRedirect('/administrator/users')
            ->assertSessionHasNoErrors();

        $user = User::query()->where('hris_id', 502)->sole();
        $this->assertSame('Maria Clara', $user->name);
        $this->assertNull($user->email);
        $this->assertSame(['BAC Encoder'], $user->getRoleNames()->all());
    }

    public function test_create_validates_like_v1(): void
    {
        $this->fakeDirectory();
        User::factory()->create(['hris_id' => 501]);
        $admin = $this->admin();

        // Required fields, unique HRIS ID, and super_admin not offered to non super admins.
        $this->actingAs($admin)
            ->post('/administrator/users', [])
            ->assertSessionHasErrors(['hris_id' => 'The HRIS ID field is required.', 'role' => 'The Role field is required.']);
        $this->actingAs($admin)
            ->post('/administrator/users', ['hris_id' => 501, 'role' => 'User'])
            ->assertSessionHasErrors(['hris_id' => 'The HRIS ID has already been taken.']);
        $this->actingAs($admin)
            ->post('/administrator/users', ['hris_id' => 502, 'role' => 'super_admin'])
            ->assertSessionHasErrors('role');
        $this->actingAs($admin)
            ->post('/administrator/users', ['hris_id' => 999, 'role' => 'User'])
            ->assertSessionHasErrors(['hris_id' => 'This employee was not found in HRIS.']);
    }

    public function test_create_needs_the_create_permission(): void
    {
        $this->actingAs($this->admin(['view_any_user']))
            ->post('/administrator/users', ['hris_id' => 502, 'role' => 'User'])
            ->assertForbidden();
    }

    public function test_edit_changes_the_role(): void
    {
        $this->fakeDirectory();
        $user = User::factory()->create(['hris_id' => 501, 'name' => 'Juan Dela Cruz']);
        $user->assignRole('User');

        $this->actingAs($this->admin())
            ->put("/administrator/users/{$user->id}", ['hris_id' => 501, 'role' => 'BAC Encoder'])
            ->assertRedirect('/administrator/users')
            ->assertSessionHasNoErrors();

        $this->assertSame(['BAC Encoder'], $user->fresh()?->getRoleNames()->all());
    }

    public function test_role_only_edit_still_works_when_hris_is_down(): void
    {
        Http::fake(['hris.test/*' => Http::response('down', 503)]);
        $user = User::factory()->create(['hris_id' => 501, 'name' => 'Juan Dela Cruz']);
        $user->assignRole('User');
        $admin = $this->admin();

        $this->actingAs($admin)
            ->put("/administrator/users/{$user->id}", ['hris_id' => 501, 'role' => 'BAC Encoder'])
            ->assertSessionHasNoErrors();
        $this->assertSame('Juan Dela Cruz', $user->fresh()?->name);

    }

    public function test_edit_cannot_change_the_employee(): void
    {
        $this->fakeDirectory();
        $user = User::factory()->create(['hris_id' => 501, 'name' => 'Juan Dela Cruz']);
        $user->assignRole('User');

        $this->actingAs($this->admin())
            ->put("/administrator/users/{$user->id}", ['hris_id' => 502, 'role' => 'BAC Encoder'])
            ->assertSessionHasErrors(['hris_id' => 'The employee of an existing user cannot be changed.']);

        $user->refresh();
        $this->assertSame(501, $user->hris_id);
        $this->assertSame('Juan Dela Cruz', $user->name);
        $this->assertSame(['User'], $user->getRoleNames()->all());
    }

    public function test_the_role_can_change_for_an_employee_no_longer_in_hris(): void
    {
        $this->fakeDirectory();
        $user = User::factory()->create(['hris_id' => 999, 'name' => 'Former Employee']);

        $this->actingAs($this->admin())
            ->put("/administrator/users/{$user->id}", ['hris_id' => 999, 'role' => 'User'])
            ->assertSessionHasNoErrors();

        $this->assertSame('Former Employee', $user->fresh()?->name);
        $this->assertSame(['User'], $user->fresh()?->getRoleNames()->all());
    }

    public function test_a_user_without_an_hris_id_can_be_linked(): void
    {
        $this->fakeDirectory();
        $user = User::factory()->create(['hris_id' => null]);

        $this->actingAs($this->admin())
            ->put("/administrator/users/{$user->id}", ['hris_id' => 502, 'role' => 'User'])
            ->assertSessionHasNoErrors();

        $this->assertSame(502, $user->fresh()?->hris_id);
        $this->assertSame('Maria Clara', $user->fresh()?->name);
    }

    public function test_only_a_super_admin_can_edit_a_super_admin(): void
    {
        $this->fakeDirectory();
        $boss = User::factory()->create(['hris_id' => 501]);
        $boss->assignRole('super_admin');

        $this->actingAs($this->admin())
            ->put("/administrator/users/{$boss->id}", ['hris_id' => 501, 'role' => 'User'])
            ->assertForbidden();
        $this->assertTrue($boss->fresh()?->hasRole('super_admin'));

        $this->actingAs($this->admin(superAdmin: true))
            ->put("/administrator/users/{$boss->id}", ['hris_id' => 501, 'role' => 'super_admin'])
            ->assertSessionHasNoErrors();
    }

    public function test_edit_dialog_and_v1_urls(): void
    {
        $user = User::factory()->create(['hris_id' => 501, 'name' => 'Juan Dela Cruz']);
        $user->assignRole('BAC Encoder');
        $admin = $this->admin();

        $this->actingAs($admin)
            ->get("/administrator/users/{$user->id}/edit")
            ->assertRedirect("/administrator/users?edit={$user->id}");
        $this->actingAs($admin)
            ->get('/administrator/users/create')
            ->assertRedirect('/administrator/users?create=1');

        $this->actingAs($admin)
            ->get("/administrator/users?edit={$user->id}")
            ->assertInertia(fn (Assert $page): Assert => $page
                ->where('dialog.mode', 'edit')
                ->where('dialog.values', ['hris_id' => 501, 'name' => 'Juan Dela Cruz', 'role' => 'BAC Encoder']));
    }

    public function test_the_users_page_has_no_export(): void
    {
        // v1's Users screen had no Excel export; the v2 starter export was removed.
        $this->assertFalse(Route::has('administrator.users.export'));
    }
}
