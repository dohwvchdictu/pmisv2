<?php

namespace Tests\Feature\Api;

use App\Models\Category;
use App\Models\Pmu;
use App\Models\PmuPo;
use App\Models\PostProcurement;
use App\Models\Procurement;
use App\Models\Supplier;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * GET /api/spr-per-lot-prs (v1 App\Http\Controllers\Api\PerLotContractController).
 */
class PerLotContractTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        config(['services.api.token' => 'secret-token']);
        $this->withToken('secret-token');
    }

    /**
     * A PR with an award, a PMU row and a pmu_po row carrying $po.
     *
     * @param  array<string, mixed>  $procurement
     */
    private function contract(string $pr, ?string $po, array $procurement = [], ?Supplier $supplier = null): PmuPo
    {
        $procurement = Procurement::factory()->create(['pr_number' => $pr, ...$procurement]);
        PostProcurement::query()->create(['ref_id' => $procurement->procID, 'notice_of_award_number' => 'NOA-'.$pr, 'supplier_id' => $supplier?->id]);
        $pmu = Pmu::query()->create(['notice_of_award_number' => 'NOA-'.$pr]);

        return PmuPo::query()->create(['pmu_id' => $pmu->id, 'ref_id' => $procurement->procID, 'po_contract_number' => $po]);
    }

    public function test_it_lists_per_lot_contracts_in_v1_shape(): void
    {
        $category = Category::factory()->create(['category' => 'Drugs']);
        $supplier = Supplier::factory()->create(['name' => 'ACME']);
        $this->contract('2026-0002', 'PO-2', ['category_id' => $category->id, 'procurement_program_project' => 'Second'], $supplier);
        $this->contract('2026-0001', 'PO-1', ['procurement_program_project' => 'First']);

        $this->getJson('/api/spr-per-lot-prs')
            ->assertOk()
            ->assertExactJson(['data' => [
                ['pr_number' => '2026-0001', 'procurement_program_project' => 'First', 'category' => null, 'po_contract_number' => 'PO-1', 'supplier_name' => null],
                ['pr_number' => '2026-0002', 'procurement_program_project' => 'Second', 'category' => 'Drugs', 'po_contract_number' => 'PO-2', 'supplier_name' => 'ACME'],
            ]]);
    }

    public function test_it_needs_the_token(): void
    {
        $this->withToken('wrong')->getJson('/api/spr-per-lot-prs')->assertUnauthorized();
        $this->withoutToken()->getJson('/api/procurements')->assertUnauthorized();

        // No token configured: closed, even to an empty bearer.
        config(['services.api.token' => '']);
        $this->withToken('')->getJson('/api/spr-per-lot-prs')->assertUnauthorized();
    }

    public function test_it_skips_per_item_blank_po_and_deleted_rows(): void
    {
        $this->contract('2026-0001', 'PO-KEEP');
        $this->contract('2026-0002', 'PO-ITEM', ['procurement_type' => 'perItem']);
        $this->contract('2026-0003', null);
        $this->contract('2026-0004', '');
        Procurement::query()->where('procID', $this->contract('2026-0005', 'PO-DEL-PR')->ref_id)->delete();
        Pmu::query()->whereKey($this->contract('2026-0006', 'PO-DEL-PMU')->pmu_id)->delete();
        $this->contract('2026-0007', 'PO-DEL-PO')->delete();

        $this->getJson('/api/spr-per-lot-prs')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.po_contract_number', 'PO-KEEP');
    }

    public function test_a_deleted_award_leaves_the_supplier_blank(): void
    {
        $po = $this->contract('2026-0001', 'PO-1', supplier: Supplier::factory()->create());
        PostProcurement::query()->where('ref_id', $po->ref_id)->delete();

        $this->getJson('/api/spr-per-lot-prs')
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.supplier_name', null);
    }
}
