<?php

namespace Tests\Feature\Domain;

use App\Models\Procurement;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Auth;
use OwenIt\Auditing\Models\Audit;
use Tests\TestCase;

/**
 * Audit rows look like v1's (shared `audits` table): signed-in user,
 * IP/user agent/URL, and the model's tags.
 */
class AuditingTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        // config/audit.php has console => false (as v1); tests run in the console.
        config(['audit.console' => true]);
    }

    public function test_changes_are_audited_like_v1(): void
    {
        $actor = User::factory()->create();
        Auth::login($actor);

        $pr = Procurement::factory()->create(['pr_number' => '2026-0042']);
        $pr->update(['procurement_program_project' => 'Updated project']);

        $audit = Audit::query()
            ->where('auditable_type', Procurement::class)
            ->where('auditable_id', $pr->procID)
            ->where('event', 'updated')
            ->sole();

        $this->assertSame(User::class, $audit->user_type);
        $this->assertSame($actor->id, (int) $audit->user_id);
        $this->assertSame('procurement,2026-0042', $audit->tags);
        $this->assertSame('Updated project', $audit->new_values['procurement_program_project'] ?? null);
        $this->assertNotNull($audit->ip_address);
        $this->assertNotNull($audit->url);
    }

    public function test_user_audits_never_include_the_password(): void
    {
        $user = User::factory()->create();
        Auth::login($user);

        $user->update(['name' => 'Renamed', 'password' => 'new-secret-password']);

        $audit = Audit::query()->where('auditable_type', User::class)->where('event', 'updated')->latest('id')->firstOrFail();
        $this->assertArrayHasKey('name', $audit->new_values);
        $this->assertArrayNotHasKey('password', $audit->new_values);
        $this->assertArrayNotHasKey('password', $audit->old_values);
    }
}
