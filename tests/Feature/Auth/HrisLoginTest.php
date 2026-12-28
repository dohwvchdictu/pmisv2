<?php

namespace Tests\Feature\Auth;

use App\Models\User;
use App\Services\Hris\HrisClient;
use App\Support\EmployeePhoto;
use App\Support\HrisSession;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use OwenIt\Auditing\Models\Audit;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

/**
 * PMISv2 sign-in mirrors PMIS v1: HRIS login, users matched on hris_id,
 * auto-created with the "User" role, name/email synced; local password only
 * for accounts without hris_id. No password or token is kept in the session.
 */
class HrisLoginTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        config(['hris.base_url' => 'http://hris.test/', 'hris.login_attempts' => 2]);
        Http::preventStrayRequests();
        Storage::fake('local');
        Cache::forget(HrisClient::COOLDOWN_KEY);
        resolve(PermissionRegistrar::class)->forgetCachedPermissions();
        Role::create(['name' => 'User', 'guard_name' => 'web']);
    }

    /**
     * @param  array<string, mixed>  $employee
     */
    private function fakeHrisLogin(array $employee = [], int $status = 200, array $body = []): void
    {
        Http::fake([
            'hris.test/auth/login' => Http::response($body !== [] ? $body : [
                'statusCode' => 200,
                'token' => 'hris-jwt',
                'roleName' => 'Employee',
                'employee' => [
                    'id' => 501,
                    'firstName' => 'Juan',
                    'lastName' => 'Dela Cruz',
                    'email' => 'juan@doh.test',
                    'photoUrl' => 'juan.jpg',
                    'office' => ['id' => 7],
                    ...$employee,
                ],
            ], $status),
            'hris.test/employee/image/*' => Http::response(str_repeat('x', 200)),
        ]);
    }

    public function test_first_hris_login_creates_the_user_with_the_default_role(): void
    {
        config(['audit.console' => true]);
        $this->fakeHrisLogin();

        $this->post(route('login.store'), ['email' => 'Juan@DOH.test', 'password' => 'secret'])
            ->assertRedirect(route('dashboard'));

        $user = User::query()->where('hris_id', 501)->sole();
        $this->assertAuthenticatedAs($user);
        $this->assertSame('Juan Dela Cruz', $user->name);
        $this->assertSame('juan@doh.test', $user->email);
        $this->assertTrue($user->hasRole('User'));
        // As v1: created without model events, so no audit row (auditing is on for this check).
        $this->assertFalse(Audit::query()->where('auditable_type', User::class)->where('auditable_id', $user->id)->where('event', 'created')->exists());
        // The local password is random and unusable.
        $this->assertFalse(Hash::check('secret', (string) $user->password));

        Http::assertSent(fn ($request): bool => $request->url() === 'http://hris.test/auth/login'
            && $request['email'] === 'juan@doh.test'
            && $request['password'] === 'secret');
    }

    public function test_existing_user_is_matched_on_hris_id_and_name_email_are_synced(): void
    {
        $user = User::factory()->create(['name' => 'Old Name', 'email' => 'old@doh.test']);
        $user->forceFill(['hris_id' => 501])->save();
        $this->fakeHrisLogin();

        $this->post(route('login.store'), ['email' => 'juan@doh.test', 'password' => 'secret'])
            ->assertRedirect(route('dashboard'));

        $this->assertAuthenticatedAs($user);
        $user->refresh();
        $this->assertSame('Juan Dela Cruz', $user->name);
        $this->assertSame('juan@doh.test', $user->email);
        $this->assertSame(1, User::query()->where('hris_id', 501)->count());
    }

    public function test_the_sync_at_sign_in_is_audited_under_the_person_signing_in(): void
    {
        config(['audit.console' => true]);
        $user = User::factory()->create(['name' => 'Juan Dela Cruz', 'email' => null]);
        $user->forceFill(['hris_id' => 501])->save();
        $this->fakeHrisLogin();

        $this->post(route('login.store'), ['email' => 'juan@doh.test', 'password' => 'secret']);

        $audit = Audit::query()->where('auditable_type', User::class)->where('auditable_id', $user->id)
            ->where('event', 'updated')->latest('id')->firstOrFail();

        $this->assertSame('juan@doh.test', $audit->getAttribute('new_values')['email'] ?? null);
        $this->assertSame($user->id, (int) $audit->getAttribute('user_id'));
    }

    public function test_hris_email_already_used_by_another_user_is_not_taken(): void
    {
        User::factory()->create(['email' => 'juan@doh.test']);
        $user = User::factory()->create(['email' => 'mine@doh.test']);
        $user->forceFill(['hris_id' => 501])->save();
        $this->fakeHrisLogin();

        $this->post(route('login.store'), ['email' => 'juan@doh.test', 'password' => 'secret']);

        $this->assertAuthenticatedAs($user);
        $this->assertSame('mine@doh.test', $user->fresh()?->email);
    }

    public function test_session_keeps_the_hris_profile_but_never_the_password_or_token(): void
    {
        $this->fakeHrisLogin();

        $this->post(route('login.store'), ['email' => 'juan@doh.test', 'password' => 'secret']);

        $session = session()->all();
        $this->assertSame(501, $session['hris']['employee']['id'] ?? null);
        $this->assertSame('Employee', session(HrisSession::ROLE_NAME));
        $this->assertNotNull(session(HrisSession::SIGNED_IN_AT));

        $flat = json_encode($session);
        $this->assertStringNotContainsString('secret', (string) $flat);
        $this->assertStringNotContainsString('hris-jwt', (string) $flat);
    }

    public function test_photo_is_cached_privately_and_served_to_its_owner(): void
    {
        $this->fakeHrisLogin();

        $this->post(route('login.store'), ['email' => 'juan@doh.test', 'password' => 'secret']);
        app()->terminate(); // photo is fetched after the response

        Storage::disk('local')->assertExists(EmployeePhoto::path(501));
        Http::assertSent(fn ($request): bool => str_contains($request->url(), 'employee/image/juan.jpg')
            && $request->hasHeader('Authorization', 'Bearer hris-jwt'));

        $this->get(route('user.photo'))->assertOk();
    }

    public function test_wrong_hris_password_is_rejected_without_creating_a_user(): void
    {
        $this->fakeHrisLogin(status: 401, body: ['statusCode' => 401, 'message' => 'Invalid credentials']);

        $this->from(route('login'))
            ->post(route('login.store'), ['email' => 'juan@doh.test', 'password' => 'wrong'])
            ->assertRedirect(route('login'))
            ->assertSessionHasErrors('email');

        $this->assertGuest();
        $this->assertSame(0, User::query()->where('hris_id', 501)->count());
    }

    public function test_hris_outage_shows_a_clear_message_after_retrying(): void
    {
        Http::fake(['hris.test/auth/login' => Http::response('Bad gateway', 502)]);

        $this->post(route('login.store'), ['email' => 'juan@doh.test', 'password' => 'secret'])
            ->assertSessionHasErrors(['email' => __('The HRIS sign-in service is unavailable. Please try again shortly.')]);

        Http::assertSentCount(2);
        $this->assertGuest();
    }

    public function test_hris_rate_limit_starts_a_cooldown_with_no_further_calls(): void
    {
        Http::fake(['hris.test/auth/login' => Http::response(['message' => 'Too many'], 429, ['Retry-After' => '30'])]);

        $this->post(route('login.store'), ['email' => 'juan@doh.test', 'password' => 'secret'])
            ->assertSessionHasErrors('email');
        $this->post(route('login.store'), ['email' => 'maria@doh.test', 'password' => 'secret'])
            ->assertSessionHasErrors('email');

        Http::assertSentCount(1);
        $this->assertTrue(Cache::has(HrisClient::COOLDOWN_KEY));
    }

    public function test_local_password_works_only_for_accounts_without_hris_id(): void
    {
        $local = User::factory()->create(['email' => 'admin@pmis.test']);

        $this->post(route('login.store'), ['email' => 'admin@pmis.test', 'password' => 'password'])
            ->assertRedirect(route('dashboard'));

        $this->assertAuthenticatedAs($local);
        Http::assertNothingSent();
        $this->assertNull(session(HrisSession::EMPLOYEE));
    }

    public function test_hris_linked_account_cannot_use_its_local_password(): void
    {
        $user = User::factory()->create(['email' => 'juan@doh.test']);
        $user->forceFill(['hris_id' => 501])->save();
        $this->fakeHrisLogin(status: 401, body: ['statusCode' => 401, 'message' => 'Invalid credentials']);

        // 'password' is this user's local password, but HRIS rejects it.
        $this->post(route('login.store'), ['email' => 'juan@doh.test', 'password' => 'password'])
            ->assertSessionHasErrors('email');

        $this->assertGuest();
        Http::assertSentCount(1);
    }

    public function test_replaced_account_features_are_gone(): void
    {
        foreach (['register', 'password.request', 'password.reset', 'verification.notice', 'security.edit', 'user-password.update'] as $name) {
            $this->assertFalse(resolve('router')->has($name), "Route [{$name}] should not exist.");
        }
    }
}
