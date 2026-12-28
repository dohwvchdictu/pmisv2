<?php

namespace Tests\Feature\Administrator;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

class UsersIndexTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();

        resolve(PermissionRegistrar::class)->forgetCachedPermissions();

        Permission::create(['name' => 'view_any_user', 'guard_name' => 'web']);
        $role = Role::create(['name' => 'BAC Admin', 'guard_name' => 'web']);
        $role->givePermissionTo('view_any_user');
        Role::create(['name' => 'PMU Encoder', 'guard_name' => 'web']);

        $this->admin = User::factory()->create(['name' => 'Admin Person', 'email' => 'admin@example.test']);
        $this->admin->assignRole('BAC Admin');
    }

    public function test_guests_are_redirected_to_login(): void
    {
        $this->get(route('administrator.users.index'))->assertRedirect(route('login'));
    }

    public function test_users_without_permission_are_forbidden(): void
    {
        $this->actingAs(User::factory()->create())
            ->get(route('administrator.users.index'))
            ->assertForbidden();
    }

    public function test_lists_users_with_roles_and_table_state(): void
    {
        $this->actingAs($this->admin)
            ->get(route('administrator.users.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page): Assert => $page
                ->component('administrator/users/index')
                ->has('users.data', 1)
                ->where('users.data.0.name', 'Admin Person')
                ->where('users.data.0.roles', ['BAC Admin'])
                ->missing('users.data.0.password')
                ->where('users.meta.total', 1)
                ->where('table.sort', 'name')
                ->where('table.per_page', 25)
                ->where('roles', ['BAC Admin', 'PMU Encoder']),
            );
    }

    public function test_search_filters_by_name_or_email_in_sql(): void
    {
        User::factory()->create(['name' => 'Juan Dela Cruz', 'email' => 'juan@example.test']);
        User::factory()->create(['name' => 'Maria Clara', 'email' => 'mc@doh.test']);

        $this->actingAs($this->admin)
            ->get(route('administrator.users.index', ['filter' => ['search' => 'doh.test']]))
            ->assertInertia(fn (Assert $page): Assert => $page
                ->has('users.data', 1)
                ->where('users.data.0.name', 'Maria Clara')
                ->where('table.filter', ['search' => 'doh.test']),
            );
    }

    public function test_search_treats_like_wildcards_literally(): void
    {
        User::factory()->create(['name' => 'Plain Name']);

        $this->actingAs($this->admin)
            ->get(route('administrator.users.index', ['filter' => ['search' => '%']]))
            ->assertInertia(fn (Assert $page): Assert => $page->has('users.data', 0));
    }

    public function test_filters_by_role(): void
    {
        User::factory()->create(['name' => 'Encoder One'])->assignRole('PMU Encoder');
        User::factory()->create(['name' => 'No Role']);

        $this->actingAs($this->admin)
            ->get(route('administrator.users.index', ['filter' => ['role' => 'PMU Encoder']]))
            ->assertInertia(fn (Assert $page): Assert => $page
                ->has('users.data', 1)
                ->where('users.data.0.name', 'Encoder One'),
            );
    }

    public function test_sorts_descending_and_paginates(): void
    {
        foreach (['Ana', 'Ben', 'Cris'] as $name) {
            User::factory()->create(['name' => $name]);
        }

        $this->actingAs($this->admin)
            ->get(route('administrator.users.index', ['sort' => '-name', 'per_page' => 10, 'page' => 1]))
            ->assertInertia(fn (Assert $page): Assert => $page
                ->where('users.data.0.name', 'Cris')
                ->where('users.meta.per_page', 10)
                ->where('users.meta.total', 4)
                ->where('table.sort', '-name'),
            );
    }

    public function test_unknown_sort_is_rejected(): void
    {
        $this->actingAs($this->admin)
            ->get(route('administrator.users.index', ['sort' => 'password']))
            ->assertStatus(400);
    }

    public function test_picked_page_size_is_remembered_in_a_cookie(): void
    {
        $get = fn (string $cookie, array $query = []) => $this->actingAs($this->admin)
            ->withUnencryptedCookie('rows_per_page', $cookie)
            ->get(route('administrator.users.index', $query));

        $get('10')->assertInertia(fn (Assert $page): Assert => $page->where('table.per_page', 10));
        // The address wins; an unknown value falls back to the cookie, then 25.
        $get('10', ['per_page' => 50])->assertInertia(fn (Assert $page): Assert => $page->where('table.per_page', 50));
        $get('10', ['per_page' => 7])->assertInertia(fn (Assert $page): Assert => $page->where('table.per_page', 10));
        $get('7')->assertInertia(fn (Assert $page): Assert => $page->where('table.per_page', 25));
    }

    public function test_per_page_outside_the_allowed_options_falls_back_to_default(): void
    {
        $this->actingAs($this->admin)
            ->get(route('administrator.users.index', ['per_page' => 100000]))
            ->assertInertia(fn (Assert $page): Assert => $page
                ->where('users.meta.per_page', 25)
                ->where('table.per_page', 25),
            );
    }

    public function test_partial_reload_returns_only_the_requested_props(): void
    {
        $this->actingAs($this->admin)
            ->get(route('administrator.users.index'))
            ->assertInertia(fn (Assert $page): Assert => $page
                ->reloadOnly(['users', 'table'], fn (Assert $reload): Assert => $reload
                    ->has('users')
                    ->has('table')
                    ->missing('roles'),
                ),
            );
    }
}
