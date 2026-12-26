<?php

namespace Tests\Feature\Api;

use App\Models\Category;
use App\Models\Division;
use App\Models\Procurement;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * GET /api/procurements and /api/procurements/{procID}
 * (v1 App\Http\Controllers\Api\ProcurementController + ProcurementResource).
 */
class ProcurementApiTest extends TestCase
{
    use RefreshDatabase;

    private const array KEYS = [
        'id', 'procID', 'pr_number', 'procurement_type', 'procurement_program_project', 'date_receipt',
        'dtrack_no', 'unicode', 'division', 'cluster_committees_id', 'category', 'category_type', 'bac_type',
        'venue_specific', 'venue_province_huc', 'category_venue', 'approved_ppmp', 'app_updated',
        'immediate_date_needed', 'date_needed', 'end_user', 'early_procurement', 'fund_source',
        'expense_class', 'abc', 'abc_50k',
    ];

    protected function setUp(): void
    {
        parent::setUp();

        config(['services.api.token' => 'secret-token']);
        $this->withToken('secret-token');
    }

    public function test_index_lists_every_live_pr_in_v1_shape(): void
    {
        $division = Division::factory()->create(['divisions' => 'Finance']);
        $category = Category::factory()->create(['category' => 'Drugs']);
        $pr = Procurement::factory()->create(['divisions_id' => $division->id, 'category_id' => $category->id, 'abc' => '1500.50']);
        Procurement::factory()->create()->delete();

        $response = $this->getJson('/api/procurements')->assertOk()->assertJsonCount(1, 'data');

        $this->assertSame(self::KEYS, array_keys($response->json('data.0')));
        $response
            ->assertJsonPath('data.0.procID', $pr->procID)
            ->assertJsonPath('data.0.division', ['id' => $division->id, 'divisions' => 'Finance'])
            ->assertJsonPath('data.0.category', ['id' => $category->id, 'category' => 'Drugs'])
            // Relations that are not set come back as null, as in v1.
            ->assertJsonPath('data.0.end_user', null)
            ->assertJsonPath('data.0.venue_specific', null)
            ->assertJsonPath('data.0.abc', 1500.5);
    }

    public function test_show_finds_a_pr_by_proc_id(): void
    {
        $pr = Procurement::factory()->create();

        $this->getJson('/api/procurements/'.$pr->procID)
            ->assertOk()
            ->assertJsonPath('data.procID', $pr->procID)
            ->assertJsonPath('data.pr_number', $pr->pr_number);
    }

    public function test_show_is_404_for_unknown_and_deleted_prs(): void
    {
        $deleted = Procurement::factory()->create();
        $deleted->delete();

        $this->getJson('/api/procurements/NOPE')->assertNotFound();
        $this->getJson('/api/procurements/'.$deleted->procID)->assertNotFound();
    }

    public function test_calls_without_the_token_do_not_use_up_the_limit(): void
    {
        $this->withToken('wrong');
        foreach (range(1, 301) as $call) {
            $this->getJson('/api/procurements')->assertUnauthorized();
        }

        $this->withToken('secret-token')->getJson('/api/procurements')->assertOk();
    }

    public function test_it_is_read_only(): void
    {
        $pr = Procurement::factory()->create();

        // v1 answered these with an empty 200 (empty stubs); here the catch-all
        // route in routes/web.php makes them a 404.
        $this->postJson('/api/procurements', [])->assertNotFound();
        $this->putJson('/api/procurements/'.$pr->procID, [])->assertNotFound();
        $this->deleteJson('/api/procurements/'.$pr->procID)->assertNotFound();
        $this->assertNotSoftDeleted($pr);
    }
}
