<?php

namespace Tests\Feature\BacApprovedPr;

use App\Models\BACApprovedPR;
use App\Models\BACType;
use App\Models\Category;
use App\Models\ClusterCommittee;
use App\Models\Division;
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

        // The New modal on the list checks the same permission.
        $viewer = User::factory()->create();
        $viewer->givePermissionTo('view_any_'.self::PERM);
        $this->actingAs($viewer)->get('/bac-approved-pr?create=1')->assertForbidden();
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
                ->where('approvedPrs.data.1.abc', 1000)
                // Options only come from approved PRs.
                ->where('options.clusters', [['value' => (string) $cluster->id, 'label' => 'FHNS']]));

        $this->actingAs($this->user)
            ->get('/bac-approved-pr?filter[search]=0001')
            ->assertInertia(fn (Assert $page): Assert => $page->has('approvedPrs.data', 1));
    }

    public function test_list_sorts_by_pr_number_and_abc(): void
    {
        $a = Procurement::factory()->create(['pr_number' => '2026-0001', 'abc' => 3000, 'date_receipt' => '2026-03-02']);
        $b = Procurement::factory()->create(['pr_number' => '2026-0002', 'abc' => 1000, 'date_receipt' => '2026-03-01']);
        BACApprovedPR::query()->create(['procID' => $a->procID, 'filepath' => 'http://docs/a.pdf'])->forceFill(['created_at' => '2026-02-01'])->save();
        BACApprovedPR::query()->create(['procID' => $b->procID, 'filepath' => 'http://docs/b.pdf'])->forceFill(['created_at' => '2026-01-01'])->save();

        $order = fn (string $sort): array => collect($this->actingAs($this->user)
            ->get('/bac-approved-pr?sort='.$sort)
            ->viewData('page')['props']['approvedPrs']['data'])->pluck('pr_number')->all();

        $this->assertSame(['2026-0001', '2026-0002'], $order('pr_number'));
        $this->assertSame(['2026-0002', '2026-0001'], $order('-pr_number'));
        $this->assertSame(['2026-0002', '2026-0001'], $order('abc'));
        $this->assertSame(['2026-0001', '2026-0002'], $order('-abc'));
        $this->assertSame(['2026-0002', '2026-0001'], $order('date_receipt'));
        $this->assertSame(['2026-0001', '2026-0002'], $order('-date_receipt'));
        // Last updated is the newest activity on the PR: touch $b so it is the latest.
        $b->forceFill(['updated_at' => now()->addDay()])->saveQuietly();
        $this->assertSame(['2026-0001', '2026-0002'], $order('last_updated_at'));
        $this->assertSame(['2026-0002', '2026-0001'], $order('-last_updated_at'));
        // Unknown sort falls back to newest first.
        $this->assertSame(['2026-0001', '2026-0002'], $order('bogus'));
    }

    public function test_list_carries_the_classification_fields(): void
    {
        $bac = BACType::query()->create(['abbreviation' => 'GDS', 'name' => 'Goods', 'slug' => 'goods', 'is_active' => true]);
        $category = Category::factory()->create(['category' => 'Office Supplies', 'bac_type_id' => $bac->id]);
        $division = Division::factory()->create(['abbreviation' => 'FAD']);
        $cluster = ClusterCommittee::factory()->create(['clustercommittee' => 'FHNS']);
        $full = Procurement::factory()->create([
            'pr_number' => '2026-0001',
            'cluster_committees_id' => $cluster->id,
            'divisions_id' => $division->id,
            'category_id' => $category->id,
        ]);
        $bare = Procurement::factory()->create([
            'pr_number' => '2026-0002',
            'cluster_committees_id' => null,
            'divisions_id' => null,
            'category_id' => null,
        ]);
        BACApprovedPR::query()->create(['procID' => $full->procID, 'filepath' => 'http://docs/full.pdf']);
        BACApprovedPR::query()->create(['procID' => $bare->procID, 'filepath' => 'http://docs/bare.pdf']);

        $rows = collect($this->actingAs($this->user)
            ->get('/bac-approved-pr?sort=pr_number')
            ->viewData('page')['props']['approvedPrs']['data']);

        $fullRow = $rows->firstWhere('pr_number', '2026-0001');
        $this->assertSame('FHNS', $fullRow['cluster']);
        $this->assertSame('FAD', $fullRow['division']);
        $this->assertSame('GDS', $fullRow['bac_category']);
        $this->assertSame('Office Supplies', $fullRow['category']);

        // A PR with no classification: nulls (the page shows a dash), BAC falls back to N/A.
        $bareRow = $rows->firstWhere('pr_number', '2026-0002');
        $this->assertNull($bareRow['cluster']);
        $this->assertNull($bareRow['division']);
        $this->assertNull($bareRow['category']);
        $this->assertSame('N/A', $bareRow['bac_category']);
    }

    public function test_create_lists_unapproved_prs_and_saves(): void
    {
        $approved = Procurement::factory()->create(['pr_number' => '2026-0001']);
        $pending = Procurement::factory()->create(['pr_number' => '2026-0002', 'procurement_program_project' => 'Gloves']);
        BACApprovedPR::query()->create(['procID' => $approved->procID, 'filepath' => 'http://docs/a.pdf']);

        // v1's page URL opens the New modal on the list.
        $this->actingAs($this->user)
            ->get('/bac-approved-pr/create?page=2')
            ->assertRedirect('/bac-approved-pr?page=2&create=1');

        $this->actingAs($this->user)
            ->get('/bac-approved-pr?create=1')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->component('bac-approved-pr/index')
                ->where('form.mode', 'create')
                ->where('form.procurements', [['value' => $pending->procID, 'label' => '2026-0002', 'project' => 'Gloves']]));

        // Errors keep the modal open.
        $this->actingAs($this->user)
            ->from('/bac-approved-pr?create=1')
            ->post('/bac-approved-pr?create=1', ['pr_number' => $pending->procID, 'filepath' => 'not a url'])
            ->assertRedirect('/bac-approved-pr?create=1')
            ->assertSessionHasErrors(['filepath' => 'The Approved PR Document URL field must be a valid URL.']);

        $this->actingAs($this->user)
            ->post('/bac-approved-pr', ['pr_number' => $approved->procID, 'filepath' => 'http://docs/b.pdf'])
            ->assertSessionHasErrors(['pr_number' => 'This PR has already been recorded.']);

        // Saved: back to the list's page, modal closed.
        $this->actingAs($this->user)
            ->post('/bac-approved-pr?page=2&create=1', ['pr_number' => $pending->procID, 'filepath' => 'http://docs/c.pdf', 'remarks' => 'Signed'])
            ->assertRedirect('/bac-approved-pr?page=2');

        $this->assertDatabaseHas('bac_approved_prs', ['procID' => $pending->procID, 'filepath' => 'http://docs/c.pdf', 'remarks' => 'Signed']);
    }

    public function test_edit_changes_only_the_url_and_remarks(): void
    {
        $procurement = Procurement::factory()->create(['pr_number' => '2026-0007']);
        BACApprovedPR::query()->create(['procID' => $procurement->procID, 'filepath' => 'http://docs/a.pdf']);
        $id = $procurement->procID;

        // v1's page URL opens the Edit modal on the list, keeping its query.
        $this->actingAs($this->user)
            ->get("/bac-approved-pr/{$id}/edit?page=2")
            ->assertRedirect("/bac-approved-pr?page=2&edit={$id}");

        $this->actingAs($this->user)
            ->get('/bac-approved-pr')
            ->assertInertia(fn (Assert $page): Assert => $page->where('form', null));

        $this->actingAs($this->user)
            ->get("/bac-approved-pr?page=2&edit={$id}")
            ->assertInertia(fn (Assert $page): Assert => $page
                ->component('bac-approved-pr/index')
                ->where('form.mode', 'edit')
                ->where('form.procID', $id)
                ->where('form.record.pr_number', '2026-0007')
                ->where('form.record.filepath', 'http://docs/a.pdf'));

        // A validation error keeps the modal open.
        $this->actingAs($this->user)
            ->from("/bac-approved-pr?page=2&edit={$id}")
            ->put("/bac-approved-pr/{$id}?page=2&edit={$id}", ['filepath' => 'not a url'])
            ->assertRedirect("/bac-approved-pr?page=2&edit={$id}")
            ->assertSessionHasErrors('filepath');

        // Saved: back to the list's page, modal closed.
        $this->actingAs($this->user)
            ->put("/bac-approved-pr/{$id}?page=2&edit={$id}", ['filepath' => 'http://docs/new.pdf', 'remarks' => 'Re-signed', 'procID' => 'other'])
            ->assertRedirect('/bac-approved-pr?page=2');

        $this->assertDatabaseHas('bac_approved_prs', ['procID' => $id, 'filepath' => 'http://docs/new.pdf', 'remarks' => 'Re-signed']);
    }

    public function test_view_opens_the_read_only_modal(): void
    {
        $procurement = Procurement::factory()->create(['pr_number' => '2026-0009', 'procurement_program_project' => 'Masks']);
        BACApprovedPR::query()->create(['procID' => $procurement->procID, 'filepath' => 'http://docs/v.pdf', 'remarks' => 'Signed']);
        $id = $procurement->procID;

        $this->actingAs($this->user)
            ->get("/bac-approved-pr/{$id}?page=3")
            ->assertRedirect("/bac-approved-pr?page=3&view={$id}");

        $this->actingAs($this->user)
            ->get("/bac-approved-pr?view={$id}")
            ->assertInertia(fn (Assert $page): Assert => $page
                ->where('form.mode', 'view')
                ->where('form.record.pr_number', '2026-0009')
                ->where('form.record.procurement_program_project', 'Masks')
                ->where('form.record.remarks', 'Signed'));

        $listOnly = User::factory()->create();
        $listOnly->givePermissionTo('view_any_'.self::PERM);
        $this->actingAs($listOnly)->get("/bac-approved-pr?view={$id}")->assertForbidden();
    }

    public function test_the_pr_number_opens_the_procurements_view_details_modal(): void
    {
        $procurement = Procurement::factory()->create(['pr_number' => '2026-0011']);
        BACApprovedPR::query()->create(['procID' => $procurement->procID, 'filepath' => 'http://docs/a.pdf']);
        $id = $procurement->procID;

        $this->actingAs($this->user)
            ->get('/bac-approved-pr')
            ->assertInertia(fn (Assert $page): Assert => $page->where('details', null)->missing('stageHistory'));

        // Same permission as the Procurements view (view_procurement).
        $this->actingAs($this->user)->get("/bac-approved-pr?pr={$id}")->assertForbidden();

        $this->user->givePermissionTo(Permission::findOrCreate('view_procurement', 'web'));
        $this->actingAs($this->user)
            ->get("/bac-approved-pr?page=2&pr={$id}&history=lot")
            ->assertInertia(fn (Assert $page): Assert => $page
                ->component('bac-approved-pr/index')
                ->where('details.procID', $id)
                ->where('details.pr_number', '2026-0011')
                ->has('details.steps')
                // The stage history loads on demand, as on the Procurements list.
                ->reloadOnly('stageHistory', fn (Assert $reload): Assert => $reload->has('stageHistory')));

        $this->actingAs($this->user)->get('/bac-approved-pr?pr=NOPE')->assertNotFound();
    }

    public function test_the_edit_modal_needs_the_edit_permission(): void
    {
        $procurement = Procurement::factory()->create();
        BACApprovedPR::query()->create(['procID' => $procurement->procID, 'filepath' => 'http://docs/a.pdf']);
        $viewer = User::factory()->create();
        $viewer->givePermissionTo('view_any_'.self::PERM);

        $this->actingAs($viewer)->get("/bac-approved-pr/{$procurement->procID}/edit")->assertForbidden();
        $this->actingAs($viewer)->get("/bac-approved-pr?edit={$procurement->procID}")->assertForbidden();
        $this->actingAs($this->user)->get('/bac-approved-pr?edit=NOPE')->assertNotFound();
    }
}
