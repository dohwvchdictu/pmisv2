<?php

namespace Tests\Feature\Settings;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Route;
use Laravel\Fortify\Features;
use Tests\TestCase;

/**
 * Accounts are managed in HRIS and the users table is shared with the live
 * PMIS: PMISv2 must not create, edit or delete user rows from the UI.
 */
class ProfileUpdateTest extends TestCase
{
    use RefreshDatabase;

    public function test_there_is_no_profile_page(): void
    {
        $this->assertFalse(Route::has('profile.edit'));

        $this->actingAs(User::factory()->create())
            ->get('/settings/profile')
            ->assertNotFound();
    }

    public function test_profile_cannot_be_updated(): void
    {
        $this->assertFalse(Route::has('profile.update'));

        $user = User::factory()->create(['name' => 'Original Name']);

        $this->actingAs($user)
            ->patch('/settings/profile', ['name' => 'Changed', 'email' => 'changed@example.test'])
            ->assertNotFound();

        $this->assertSame('Original Name', $user->fresh()?->name);
    }

    public function test_account_deletion_is_not_available(): void
    {
        $this->assertFalse(Route::has('profile.destroy'));

        $user = User::factory()->create();

        $this->actingAs($user)
            ->delete('/settings/profile', ['password' => 'password'])
            ->assertNotFound();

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
