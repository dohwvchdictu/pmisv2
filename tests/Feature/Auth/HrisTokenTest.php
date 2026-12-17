<?php

namespace Tests\Feature\Auth;

use App\Models\HrisToken;
use App\Models\User;
use App\Services\Hris\HrisClient;
use App\Services\Hris\HrisRefreshResult;
use App\Services\Hris\HrisTokenStore;
use App\Support\HrisSession;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use PHPUnit\Framework\Attributes\DataProvider;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

/**
 * HRIS refresh-token cookie: captured at login, kept encrypted in hris_sessions,
 * used by token mode, revoked on logout.
 */
class HrisTokenTest extends TestCase
{
    use RefreshDatabase;

    private const string COOKIE = 'hrisRefreshToken_pmis';

    protected function setUp(): void
    {
        parent::setUp();

        config([
            'hris.base_url' => 'http://hris.test/',
            'hris.client_id' => 'pmis',
            'hris.login_attempts' => 2,
            'hris.session.mode' => 'token',
            'hris.session.revalidate_minutes' => 15,
        ]);
        Http::preventStrayRequests();
        Storage::fake('local');
        Cache::forget(HrisClient::COOLDOWN_KEY);
        Cache::forget(HrisClient::REFRESH_COOLDOWN_KEY);
        resolve(PermissionRegistrar::class)->forgetCachedPermissions();
        Role::create(['name' => 'User', 'guard_name' => 'web']);
    }

    /** @return array<string, mixed> */
    private function loginBody(): array
    {
        return [
            'statusCode' => 200,
            'message' => 'Successfully Logged In',
            'token' => 'jwt-1',
            'roleName' => 'Employee',
            'employee' => ['id' => 501, 'firstName' => 'Juan', 'lastName' => 'Dela Cruz', 'email' => 'juan@doh.test'],
        ];
    }

    private function fakeLogin(string $setCookie = self::COOKIE.'=rt-1; Path=/api/auth; Max-Age=604800; Secure; HttpOnly; SameSite=Lax'): void
    {
        Http::fake([
            'hris.test/auth/login' => Http::response($this->loginBody(), 200, ['Set-Cookie' => $setCookie]),
            'hris.test/employee/image/*' => Http::response(str_repeat('x', 200)),
        ]);
    }

    private function signIn(): User
    {
        $this->post(route('login.store'), ['email' => 'juan@doh.test', 'password' => 'secret'])
            ->assertRedirect(route('dashboard'));

        return User::query()->where('hris_id', 501)->sole();
    }

    public function test_login_sends_the_client_header_and_stores_the_cookie_encrypted(): void
    {
        $this->fakeLogin();

        $user = $this->signIn();

        Http::assertSent(fn (Request $r): bool => str_ends_with($r->url(), 'auth/login') && $r['email'] === 'juan@doh.test' && $r->header('X-HRIS-Client') === ['pmis']);

        $row = HrisToken::query()->sole();
        $this->assertSame($user->id, $row->user_id);
        $this->assertNotSame('rt-1', $row->getRawOriginal('refresh_cookie'));
        $this->assertSame('rt-1', Crypt::decryptString($row->getRawOriginal('refresh_cookie')));
        $this->assertSame($row->token_key, session(HrisSession::TOKEN_KEY));
        // Neither the cookie nor the JWT is in the session payload.
        $this->assertStringNotContainsString('rt-1', json_encode(session()->all()));
        $this->assertStringNotContainsString('jwt-1', json_encode(session()->all()));
    }

    public function test_login_without_a_refresh_cookie_still_signs_in(): void
    {
        Http::fake([
            'hris.test/auth/login' => Http::response($this->loginBody()),
            'hris.test/employee/image/*' => Http::response(str_repeat('x', 200)),
        ]);

        $this->signIn();

        $this->assertSame(0, HrisToken::query()->count());
        $this->assertNull(session(HrisSession::TOKEN_KEY));
    }

    public function test_a_cleared_cookie_is_not_stored(): void
    {
        $this->fakeLogin(self::COOKIE.'=; Path=/api/auth; Max-Age=0');

        $this->signIn();

        $this->assertSame(0, HrisToken::query()->count());
    }

    public function test_refresh_rotates_the_stored_cookie(): void
    {
        $key = resolve(HrisTokenStore::class)->put(1, 'rt-1');
        HrisToken::query()->update(['refreshed_at' => now()->subMinutes(20)]);
        Http::fake(['hris.test/auth/refresh' => Http::response(
            ['statusCode' => 200, 'token' => 'jwt-2', 'employee' => ['id' => 501]],
            200,
            ['Set-Cookie' => self::COOKIE.'=rt-2; Path=/api/auth; HttpOnly'],
        )]);

        $result = resolve(HrisTokenStore::class)->refresh($key, 15);

        $this->assertInstanceOf(HrisRefreshResult::class, $result);
        $this->assertSame(HrisRefreshResult::OK, $result->status);
        $this->assertSame('rt-2', resolve(HrisTokenStore::class)->cookie($key));
        Http::assertSent(fn (Request $r): bool => $r->hasHeader('Cookie', self::COOKIE.'=rt-1') && $r->header('X-HRIS-Client') === ['pmis']);
    }

    public function test_a_recent_refresh_by_another_request_is_not_repeated(): void
    {
        $key = resolve(HrisTokenStore::class)->put(1, 'rt-1');

        resolve(HrisTokenStore::class)->refresh($key, 15);

        Http::assertNothingSent();
    }

    public function test_rejected_refresh_token_signs_the_user_out_without_calling_logout(): void
    {
        $user = User::factory()->create();
        $user->forceFill(['hris_id' => 501])->save();
        $key = resolve(HrisTokenStore::class)->put($user->id, 'rt-1');
        HrisToken::query()->update(['refreshed_at' => now()->subMinutes(20)]);
        Http::fake(['hris.test/auth/refresh' => Http::response(['statusCode' => 401, 'message' => 'Invalid refresh token'], 401)]);

        $this->actingAs($user)->withSession([
            HrisSession::SIGNED_IN_AT => time(),
            HrisSession::REVALIDATED_AT => time() - 16 * 60,
            HrisSession::TOKEN_KEY => $key,
        ])->get(route('dashboard'))->assertRedirect(route('login'));

        $this->assertGuest();
        $this->assertSame(0, HrisToken::query()->count());
        Http::assertNotSent(fn (Request $r): bool => str_ends_with($r->url(), 'auth/logout'));
    }

    #[DataProvider('outages')]
    public function test_refresh_outage_fails_open(int $status): void
    {
        $user = User::factory()->create();
        $user->forceFill(['hris_id' => 501])->save();
        $key = resolve(HrisTokenStore::class)->put($user->id, 'rt-1');
        HrisToken::query()->update(['refreshed_at' => now()->subMinutes(20)]);
        Http::fake(['hris.test/auth/refresh' => Http::response('down', $status)]);

        $this->actingAs($user)->withSession([
            HrisSession::SIGNED_IN_AT => time(),
            HrisSession::REVALIDATED_AT => time() - 16 * 60,
            HrisSession::TOKEN_KEY => $key,
        ])->get(route('dashboard'))->assertOk();

        $this->assertAuthenticatedAs($user);
        $this->assertSame(1, HrisToken::query()->count());
        // A refresh 429 must never block logins.
        $this->assertFalse(Cache::has(HrisClient::COOLDOWN_KEY));
    }

    /** @return array<string, array{int}> */
    public static function outages(): array
    {
        return ['503' => [503], '429' => [429], '500' => [500]];
    }

    public function test_session_without_a_stored_token_uses_the_directory_check(): void
    {
        $user = User::factory()->create();
        $user->forceFill(['hris_id' => 501])->save();
        Cache::forget(HrisClient::DIRECTORY_KEY);
        Http::fake(['hris.test/auth/get-all-employees' => Http::response(['employeesList' => [['id' => 501]]])]);

        $this->actingAs($user)->withSession([
            HrisSession::SIGNED_IN_AT => time(),
            HrisSession::REVALIDATED_AT => time() - 16 * 60,
        ])->get(route('dashboard'))->assertOk();

        Http::assertNotSent(fn (Request $r): bool => str_ends_with($r->url(), 'auth/refresh'));
    }

    public function test_logout_revokes_the_token_at_hris_once_and_still_signs_out(): void
    {
        $this->fakeLogin();
        $this->signIn();
        Http::fake(['hris.test/auth/logout' => Http::response(['statusCode' => 200, 'message' => 'Logged out'])]);

        $this->post(route('logout'))->assertRedirect();

        $this->assertGuest();
        $this->assertSame(0, HrisToken::query()->count());
        Http::assertSentCount(1);
        Http::assertSent(fn (Request $r): bool => str_ends_with($r->url(), 'auth/logout') && $r->hasHeader('Cookie', self::COOKIE.'=rt-1'));
    }

    public function test_logout_still_works_when_hris_is_down(): void
    {
        $this->fakeLogin();
        $this->signIn();
        Http::fake(['hris.test/auth/logout' => Http::response('down', 503)]);

        $this->post(route('logout'))->assertRedirect();

        $this->assertGuest();
        $this->assertSame(0, HrisToken::query()->count());
    }

    public function test_local_accounts_never_call_hris_on_logout(): void
    {
        $this->actingAs(User::factory()->create())->post(route('logout'))->assertRedirect();

        Http::assertNothingSent();
    }
}
