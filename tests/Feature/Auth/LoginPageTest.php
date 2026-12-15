<?php

namespace Tests\Feature\Auth;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/**
 * "/" is the login page (as in DDMS); signing in does a full-page Inertia
 * location visit so the "Welcome back" animation can play.
 */
class LoginPageTest extends TestCase
{
    use RefreshDatabase;

    public function test_home_page_is_the_login_page_for_guests(): void
    {
        $this->assertSame(url('/'), route('login'));

        $this->get('/')
            ->assertOk()
            ->assertInertia(fn (Assert $page): Assert => $page->component('auth/login'));
    }

    public function test_old_login_address_redirects_to_home(): void
    {
        $this->get('/login')->assertRedirect('/');
    }

    public function test_signed_in_users_are_sent_to_the_dashboard(): void
    {
        $this->actingAs(User::factory()->create())
            ->get('/')
            ->assertRedirect(route('dashboard'));
    }

    public function test_guests_are_sent_to_the_login_page(): void
    {
        $this->get(route('dashboard'))->assertRedirect(route('login'));
    }

    public function test_session_messages_are_shown_on_the_login_page(): void
    {
        $this->withSession(['status' => 'Your session has expired.', 'error' => 'Account removed.'])
            ->get('/')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->where('status', 'Your session has expired.')
                ->where('error', 'Account removed.'),
            );
    }

    public function test_inertia_sign_in_answers_with_a_full_page_location_visit(): void
    {
        $user = User::factory()->create(['email' => 'admin@pmis.test']);

        $this->post('/login', ['email' => 'admin@pmis.test', 'password' => 'password'], [
            'X-Inertia' => 'true',
            'X-Requested-With' => 'XMLHttpRequest',
        ])->assertStatus(409)
            ->assertHeader('X-Inertia-Location', route('dashboard'));

        $this->assertAuthenticatedAs($user);
    }

    public function test_logout_returns_to_the_login_page(): void
    {
        $this->actingAs(User::factory()->create())
            ->post(route('logout'))
            ->assertRedirect('/');

        $this->assertGuest();
    }
}
