<?php

namespace Tests\Feature;

use App\Models\User;
use App\Support\Alert;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Facades\Route;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/**
 * Server side of the PMIS v1 layout shell: shared props the layout reads,
 * v1-style alerts, and the Administrator link target.
 */
class LayoutTest extends TestCase
{
    use RefreshDatabase;

    public function test_pages_share_the_v1_breadcrumb_trail_and_sidebar_state(): void
    {
        $this->actingAs(User::factory()->create())
            ->get(route('dashboard'))
            ->assertInertia(fn (Assert $page): Assert => $page
                ->where('breadcrumbs', [['label' => 'Dashboard', 'url' => '#']])
                ->where('sidebarOpen', true),
            );
    }

    public function test_collapsed_sidebar_is_remembered_by_cookie(): void
    {
        $this->actingAs(User::factory()->create())
            ->withUnencryptedCookie('sidebar_state', 'false')
            ->get(route('dashboard'))
            ->assertInertia(fn (Assert $page): Assert => $page->where('sidebarOpen', false));
    }

    public function test_alerts_are_flashed_like_v1_livewire_alerts(): void
    {
        Route::middleware('web')->post('/_test/alert', function (): RedirectResponse {
            Alert::success('Saved!', 'Procurement saved.');

            return back();
        });

        $this->actingAs(User::factory()->create())
            ->from(route('dashboard'))
            ->post('/_test/alert')
            ->assertRedirect(route('dashboard'));

        $this->assertSame([
            'title' => 'Saved!',
            'text' => 'Procurement saved.',
            'icon' => 'success',
            'toast' => true,
            'position' => 'top-end',
        ], session('inertia.flash_data')['alert'] ?? null);
    }

    public function test_administrator_link_leads_to_the_admin_area(): void
    {
        $this->actingAs(User::factory()->create())
            ->get('/administrator')
            ->assertOk()
            ->assertInertia(fn (Assert $page): Assert => $page->component('administrator/overview'));
    }
}
