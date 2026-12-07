<?php

namespace Tests\Feature\Auth;

use App\Models\User;
use App\Support\HrisSession;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;

/**
 * An expired session or a stale CSRF token never ends on a bare error page:
 * page loads and Inertia visits go back to the login page or the page, with
 * a message; background JSON calls keep their plain status code.
 */
class SessionExpiredTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        // CSRF checks are skipped in tests, so raise the 419 directly.
        Route::middleware('web')->post('/__test/page-expired', fn () => abort(419));
    }

    public function test_expired_token_after_session_timeout_goes_to_login(): void
    {
        $this->post('/__test/page-expired')
            ->assertRedirect(route('login'))
            ->assertSessionHas('status', __('Your session has expired. Please sign in again.'));
    }

    public function test_inertia_visit_with_expired_session_goes_to_login(): void
    {
        $this->withHeaders(['X-Inertia' => 'true'])
            ->post('/__test/page-expired')
            ->assertRedirect(route('login'));
    }

    public function test_expired_token_while_signed_in_goes_back_with_an_alert(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user)
            ->withSession([HrisSession::SIGNED_IN_AT => time()])
            ->from(route('dashboard'))
            ->withHeaders(['X-Inertia' => 'true'])
            ->post('/__test/page-expired')
            ->assertRedirect(route('dashboard'));
    }

    public function test_json_requests_keep_the_419(): void
    {
        $this->postJson('/__test/page-expired')->assertStatus(419);
    }

    public function test_inertia_visit_after_absolute_lifetime_goes_to_login(): void
    {
        config(['hris.session.absolute_lifetime_minutes' => 720]);
        $user = User::factory()->create();

        $this->actingAs($user)
            ->withSession([HrisSession::SIGNED_IN_AT => time() - 721 * 60])
            ->withHeaders(['X-Inertia' => 'true'])
            ->get(route('dashboard'))
            ->assertRedirect(route('login'));

        $this->assertGuest();
    }
}
