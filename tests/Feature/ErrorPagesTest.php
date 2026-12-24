<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Route;
use Inertia\Testing\AssertableInertia as Assert;
use RuntimeException;
use Tests\TestCase;

/**
 * The branded error pages and the failed-save redirect (bootstrap/app.php):
 * only with APP_DEBUG off.
 */
class ErrorPagesTest extends TestCase
{
    use RefreshDatabase;

    public function test_unknown_url_shows_the_404_page_to_a_signed_in_user(): void
    {
        config(['app.debug' => false]);

        $this->actingAs(User::factory()->create())->get('/no/such/page')
            ->assertNotFound()
            ->assertInertia(fn (Assert $page): Assert => $page->component('error')->where('status', 404)->where('auth.user.name', fn (mixed $v): bool => $v !== null));
    }

    public function test_unknown_url_shows_the_404_page_to_a_guest(): void
    {
        config(['app.debug' => false]);

        $this->get('/no/such/page')->assertNotFound()
            ->assertInertia(fn (Assert $page): Assert => $page->component('error')->where('status', 404));
    }

    public function test_missing_permission_shows_the_403_page(): void
    {
        config(['app.debug' => false]);

        $this->actingAs(User::factory()->create())->get('/mode-of-procurement/bulk-edit?items[]=x')
            ->assertForbidden()
            ->assertInertia(fn (Assert $page): Assert => $page->component('error')->where('status', 403));
    }

    public function test_with_debug_on_the_default_error_is_kept(): void
    {
        config(['app.debug' => true]);

        $this->actingAs(User::factory()->create())->get('/no/such/page')->assertNotFound()->assertDontSeeHtml('&quot;component&quot;:&quot;error&quot;');
    }

    public function test_json_requests_keep_json_errors(): void
    {
        config(['app.debug' => false]);

        $this->getJson('/no/such/page')->assertNotFound()->assertJsonStructure(['message']);
    }

    public function test_a_server_error_while_saving_returns_to_the_form_with_an_error(): void
    {
        config(['app.debug' => false]);
        Route::middleware('web')->put('/boom', fn (): never => throw new RuntimeException('boom'));

        $this->actingAs(User::factory()->create())
            ->from('/dashboard?edit=1')
            ->put('/boom', [], ['X-Inertia' => 'true'])
            ->assertStatus(303)
            ->assertRedirect('/dashboard?edit=1')
            ->assertSessionHasErrors('server');

        $this->assertSame('Not saved', session('inertia.flash_data')['alert']['title'] ?? null);
    }

    public function test_a_server_error_on_a_page_load_still_shows_the_error_page(): void
    {
        config(['app.debug' => false]);
        Route::middleware('web')->get('/boom', fn (): never => throw new RuntimeException('boom'));

        $this->actingAs(User::factory()->create())->get('/boom')
            ->assertStatus(500)
            ->assertInertia(fn (Assert $page): Assert => $page->component('error')->where('status', 500));
    }
}
