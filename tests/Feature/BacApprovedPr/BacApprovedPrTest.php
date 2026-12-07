<?php

namespace Tests\Feature\BacApprovedPr;

use App\Models\BACApprovedPR;
use App\Models\ClusterCommittee;
use App\Models\Procurement;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

/**
 * /bac-approved-pr (v1 App\Livewire\BacApprovedPr\*).
 */
class BacApprovedPrTest extends TestCase
{
    use RefreshDatabase;

    private const string PERM = 'b::a::c::approved::p::r';

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();

        resolve(PermissionRegistrar::class)->forgetCachedPermissions();
        $this->user = User::factory()->create();
        foreach (['view_any', 'view', 'create', 'edit'] as $ability) {
            $this->user->givePermissionTo(Permission::findOrCreate("{$ability}_".self::PERM, 'web'));
        }
    }

    public function test_pages_need_the_shield_permissions(): void
    {
        $other = User::factory()->create();
        $this->actingAs($other)->get('/bac-approved-pr')->assertForbidden();
        $this->actingAs($other)->get('/bac-approved-pr/create')->assertForbidden();
    }

    public function test_list_is_newest_first_and_filters(): void
    {
        $cluster = ClusterCommittee::factory()->create(['clustercommittee' => 'FHNS']);
        $old = Procurement::factory()->create(['pr_number' => '2026-0001', 'cluster_committees_id' => $cluster->id, 'abc' => 1000]);
        $new = Procurement::factory()->create(['pr_number' => '2026-0002']);
        Procurement::factory()->create(['pr_number' => '2026-0003']); // not approved
        BACApprovedPR::query()->create(['procID' => $old->procID, 'filepath' => 'http://docs/old.pdf'])->forceFill(['created_at' => '2026-01-01'])->save();
        BACApprovedPR::query()->create(['procID' => $new->procID, 'filepath' => 'http://docs/new.pdf'])->forceFill(['created_at' => '2026-02-01'])->save();

        $this->actingAs($this->user)
            ->get('/bac-approved-pr')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->component('bac-approved-pr/index')
                ->has('approvedPrs.data', 2)
                ->where('approvedPrs.data.0.pr_number', '2026-0002')
                ->where('approvedPrs.data.1.cluster', 'FHNS')
                ->where('approvedPrs.data.1.abc', '1,000.00')
                // Options only come from approved PRs.
                ->where('options.clusters', [['value' => (string) $cluster->id, 'label' => 'FHNS']]));

        $this->actingAs($this->user)
            ->get('/bac-approved-pr?filter[search]=0001')
            ->assertInertia(fn (Assert $page): Assert => $page->has('approvedPrs.data', 1));
    }

    public function test_create_lists_unapproved_prs_and_saves(): void
    {
        $approved = Procurement::factory()->create(['pr_number' => '2026-0001']);
        $pending = Procurement::factory()->create(['pr_number' => '2026-0002', 'procurement_program_project' => 'Gloves']);
        BACApprovedPR::query()->create(['procID' => $approved->procID, 'filepath' => 'http://docs/a.pdf']);

        $this->actingAs($this->user)
            ->get('/bac-approved-pr/create')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->where('procurements', [['value' => $pending->procID, 'label' => '2026-0002', 'project' => 'Gloves']]));

        $this->actingAs($this->user)
            ->post('/bac-approved-pr', ['pr_number' => $pending->procID, 'filepath' => 'not a url'])
            ->assertSessionHasErrors(['filepath' => 'The Approved PR Document URL field must be a valid URL.']);

        $this->actingAs($this->user)
            ->post('/bac-approved-pr', ['pr_number' => $approved->procID, 'filepath' => 'http://docs/b.pdf'])
            ->assertSessionHasErrors(['pr_number' => 'This PR has already been recorded.']);

        $this->actingAs($this->user)
            ->post('/bac-approved-pr', ['pr_number' => $pending->procID, 'filepath' => 'http://docs/c.pdf', 'remarks' => 'Signed'])
            ->assertRedirect('/bac-approved-pr');

        $this->assertDatabaseHas('bac_approved_prs', ['procID' => $pending->procID, 'filepath' => 'http://docs/c.pdf', 'remarks' => 'Signed']);
    }

    public function test_edit_changes_only_the_url_and_remarks(): void
    {
        $procurement = Procurement::factory()->create(['pr_number' => '2026-0007']);
        BACApprovedPR::query()->create(['procID' => $procurement->procID, 'filepath' => 'http://docs/a.pdf']);

        $this->actingAs($this->user)
            ->get("/bac-approved-pr/{$procurement->procID}/edit?page=2")
            ->assertInertia(fn (Assert $page): Assert => $page
                ->where('record.pr_number', '2026-0007')
                ->where('backQuery', 'page=2'));

        $this->actingAs($this->user)
            ->put("/bac-approved-pr/{$procurement->procID}?page=2", ['filepath' => 'http://docs/new.pdf', 'remarks' => 'Re-signed', 'procID' => 'other'])
            ->assertRedirect('/bac-approved-pr?page=2');

        $this->assertDatabaseHas('bac_approved_prs', ['procID' => $procurement->procID, 'filepath' => 'http://docs/new.pdf', 'remarks' => 'Re-signed']);
    }
}
