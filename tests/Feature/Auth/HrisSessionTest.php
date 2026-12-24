<?php

namespace Tests\Feature\Auth;

use App\Models\User;
use App\Services\Hris\HrisClient;
use App\Support\HrisSession;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * Session mode: absolute lifetime + periodic HRIS directory re-check that
 * fails open when HRIS is unreachable.
 */
class HrisSessionTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();

        config([
            'hris.base_url' => 'http://hris.test/',
            'hris.session.absolute_lifetime_minutes' => 720,
            'hris.session.revalidate_minutes' => 15,
        ]);
        Http::preventStrayRequests();
        Cache::forget(HrisClient::DIRECTORY_KEY);

        $this->user = User::factory()->create();
        $this->user->forceFill(['hris_id' => 501])->save();
    }

    /**
     * @param  array<string, mixed>  $session
     */
    private function visitDashboard(array $session): TestResponse
    {
        return $this->actingAs($this->user)->withSession($session)->get(route('dashboard'));
    }

    public function test_session_ends_after_the_absolute_lifetime(): void
    {
        $this->visitDashboard([
            HrisSession::SIGNED_IN_AT => time() - 721 * 60,
            HrisSession::REVALIDATED_AT => time(),
        ])->assertRedirect(route('login'))
            ->assertSessionHas('status', __('Your session has expired. Please sign in again.'));

        $this->assertGuest();
    }

    public function test_recent_check_skips_the_directory(): void
    {
        $this->visitDashboard([
            HrisSession::SIGNED_IN_AT => time(),
            HrisSession::REVALIDATED_AT => time() - 60,
        ])->assertOk();

        Http::assertNothingSent();
    }

    public function test_employee_removed_from_hris_is_signed_out(): void
    {
        Http::fake(['hris.test/auth/get-all-employees' => Http::response(['employeesList' => [['id' => 999]]])]);

        $this->visitDashboard([
            HrisSession::SIGNED_IN_AT => time(),
            HrisSession::REVALIDATED_AT => time() - 16 * 60,
        ])->assertRedirect(route('login'));

        $this->assertGuest();
    }

    public function test_listed_employee_stays_signed_in_and_profile_is_refreshed(): void
    {
        Http::fake(['hris.test/auth/get-all-employees' => Http::response([
            'employeesList' => [['id' => 501, 'office' => ['id' => 9]]],
        ])]);

        $this->visitDashboard([
            HrisSession::SIGNED_IN_AT => time(),
            HrisSession::REVALIDATED_AT => time() - 16 * 60,
        ])->assertOk();

        $this->assertAuthenticatedAs($this->user);
        $this->assertSame(9, session(HrisSession::EMPLOYEE)['office']['id'] ?? null);
    }

    public function test_hris_outage_fails_open(): void
    {
        Http::fake(['hris.test/auth/get-all-employees' => Http::response('down', 503)]);

        $this->visitDashboard([
            HrisSession::SIGNED_IN_AT => time(),
            HrisSession::REVALIDATED_AT => time() - 16 * 60,
        ])->assertOk();

        $this->assertAuthenticatedAs($this->user);
        $this->assertFalse(Cache::has(HrisClient::DIRECTORY_KEY), 'A failed directory fetch must not be cached.');
    }

    public function test_local_accounts_are_not_checked_against_hris(): void
    {
        $local = User::factory()->create();

        $this->actingAs($local)->withSession([
            HrisSession::SIGNED_IN_AT => time(),
            HrisSession::REVALIDATED_AT => time() - 60 * 60,
        ])->get(route('dashboard'))->assertOk();

        Http::assertNothingSent();
    }

    public function test_an_empty_directory_signs_nobody_out(): void
    {
        Http::fake(['hris.test/auth/get-all-employees' => Http::response(['employeesList' => []])]);

        $this->visitDashboard([
            HrisSession::SIGNED_IN_AT => time(),
            HrisSession::REVALIDATED_AT => time() - 16 * 60,
        ])->assertOk();

        $this->assertAuthenticated();
        $this->assertNull(Cache::get(HrisClient::DIRECTORY_KEY));
    }
}
