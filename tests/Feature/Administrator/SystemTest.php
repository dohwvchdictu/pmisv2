<?php

namespace Tests\Feature\Administrator;

use App\Models\User;
use App\Services\Hris\HrisClient;
use App\Support\BlockedLogins;
use App\Support\DatabaseCache;
use App\Support\SystemStatus;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Inertia\Testing\AssertableInertia as Assert;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

/** /administrator/system, and who may touch the super_admin role. */
class SystemTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();

        resolve(PermissionRegistrar::class)->forgetCachedPermissions();
        Cache::flush();
        $this->admin = User::factory()->create();
        $this->admin->assignRole(Role::findOrCreate('super_admin', 'web'));
    }

    private function bacAdmin(): User
    {
        $user = User::factory()->create();
        $role = Role::findOrCreate('BAC ADMIN', 'web');
        foreach (['update_role', 'delete_role'] as $name) {
            $role->givePermissionTo(Permission::findOrCreate($name, 'web'));
        }
        $user->assignRole($role);

        return $user;
    }

    public function test_only_a_super_admin_may_open_it_or_unlock(): void
    {
        $user = $this->bacAdmin();

        $this->actingAs($user)->get('/administrator/system')->assertForbidden();
        $this->actingAs($user)->delete('/administrator/system/blocked-logins/abc')->assertForbidden();
        $this->actingAs($user)->delete('/administrator/system/hris-block')->assertForbidden();
        $this->actingAs($this->admin)->get('/administrator/system')->assertOk()
            ->assertInertia(fn (Assert $page): Assert => $page->component('administrator/system')->has('services', 3)->where('failed.total', 0));
    }

    public function test_a_blocked_sign_in_is_listed_and_can_be_unlocked(): void
    {
        // HRIS refuses every password, so the sixth try hits the limit.
        Http::fake(['*' => Http::response(['message' => 'Invalid email or password.'], 401)]);
        $attempt = fn () => $this->post('/login', ['email' => 'Juan@doh.gov.ph', 'password' => 'wrong']);

        for ($i = 0; $i < 5; $i++) {
            $attempt();
        }
        $attempt()->assertTooManyRequests();
        $this->assertSame('juan@doh.gov.ph', BlockedLogins::all()[0]['email']);

        $this->actingAs($this->admin)->delete('/administrator/system/blocked-logins/'.BlockedLogins::all()[0]['id'])->assertRedirect();
        $this->assertSame([], BlockedLogins::all());
        $this->post('/logout');

        $this->assertNotSame(429, $attempt()->getStatusCode());
    }

    public function test_an_hris_pause_can_be_ended(): void
    {
        Cache::put(HrisClient::COOLDOWN_KEY, true, 600);

        $this->actingAs($this->admin)->delete('/administrator/system/hris-block')->assertRedirect();

        $this->assertFalse(Cache::has(HrisClient::COOLDOWN_KEY));
    }

    public function test_heartbeats_show_as_working(): void
    {
        SystemStatus::beat(SystemStatus::QUEUE_HEARTBEAT);

        $services = SystemStatus::services();

        $this->assertTrue($services[0]['ok']);
        $this->assertFalse($services[1]['ok']);
    }

    public function test_expired_cache_rows_are_pruned(): void
    {
        DB::table('cache')->insert([['key' => 'old', 'value' => 's:1:"a";', 'expiration' => 1], ['key' => 'new', 'value' => 's:1:"a";', 'expiration' => 4102444800]]);

        DatabaseCache::pruneExpired();

        $this->assertSame(['new'], DB::table('cache')->pluck('key')->all());
    }

    public function test_only_a_super_admin_touches_the_super_admin_role_and_nobody_renames_it(): void
    {
        $role = Role::findByName('super_admin', 'web');
        $url = '/administrator/shield/roles/'.$role->getKey();

        $this->actingAs($this->bacAdmin())->put($url, ['name' => 'super_admin', 'permissions' => []])->assertForbidden();
        $this->actingAs($this->bacAdmin())->delete($url)->assertNotFound(); // no delete route

        $this->admin->givePermissionTo(Permission::findOrCreate('update_role', 'web'));
        $this->actingAs($this->admin)->put($url, ['name' => 'owner', 'permissions' => []])
            ->assertSessionHasErrors(['name' => 'The super_admin role cannot be renamed.']);
        $this->assertSame('super_admin', $role->refresh()->getAttribute('name'));
    }
}
