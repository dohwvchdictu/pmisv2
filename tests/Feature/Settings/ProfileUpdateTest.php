<?php

namespace Tests\Feature\Settings;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Route;
use Inertia\Testing\AssertableInertia as Assert;
use Laravel\Fortify\Features;
use Tests\TestCase;

/**
 * Accounts are managed in HRIS and the users table is shared with the live
 * PMIS: PMISv2 must not create, edit or delete user rows from the UI.
 */
class ProfileUpdateTest extends TestCase
{
    use RefreshDatabase;

    public function test_profile_page_shows_the_users_details_read_only(): void
    {
        $user = User::factory()->create(['name' => 'Juan Dela Cruz', 'email' => 'juan@doh.test']);

        $this->actingAs($user)
            ->get(route('profile.edit'))
            ->assertOk()
            ->assertInertia(fn (Assert $page): Assert => $page
                ->component('settings/profile')
                ->where('profile.name', 'Juan Dela Cruz')
                ->where('profile.email', 'juan@doh.test')
                ->has('profile.hris_id'),
            );
    }

    public function test_profile_cannot_be_updated(): void
    {
        $this->assertFalse(Route::has('profile.update'));

        $user = User::factory()->create(['name' => 'Original Name']);

        $this->actingAs($user)
            ->patch('/settings/profile', ['name' => 'Changed', 'email' => 'changed@example.test'])
            ->assertMethodNotAllowed();

        $this->assertSame('Original Name', $user->fresh()?->name);
    }

    public function test_account_deletion_is_not_available(): void
    {
        $this->assertFalse(Route::has('profile.destroy'));

        $user = User::factory()->create();

        $this->actingAs($user)
            ->delete('/settings/profile', ['password' => 'password'])
            ->assertMethodNotAllowed();

        $this->assertNotNull($user->fresh());
    }

    public function test_registration_is_disabled(): void
    {
        $this->assertFalse(Features::enabled(Features::registration()));
        $this->assertFalse(Route::has('register'));
        $this->assertFalse(Route::has('register.store'));

        $this->get('/register')->assertNotFound();
        $this->post('/register', [
            'name' => 'Walk In',
            'email' => 'walk-in@example.test',
            'password' => 'password',
            'password_confirmation' => 'password',
        ])->assertNotFound();

        $this->assertDatabaseMissing('users', ['email' => 'walk-in@example.test']);
    }
}
