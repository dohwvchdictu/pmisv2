<?php

namespace Tests\Feature\Domain;

use App\Models\ModeOfProcurement;
use App\Models\MopLot;
use App\Models\PrItem;
use App\Models\PrItemRemark;
use App\Models\PrLotPrstage;
use App\Models\PrLotRemark;
use App\Models\Procurement;
use App\Models\ProcurementStage;
use App\Models\Remarks;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Business rules that live on the Procurement model, ported unchanged from v1.
 */
class ProcurementModelTest extends TestCase
{
    use RefreshDatabase;

    public function test_pr_numbers_are_sequential_per_year(): void
    {
        $year = now()->year;

        $this->assertSame("{$year}-0001", Procurement::generatePrNumber());
        $this->assertSame("{$year}-0002", Procurement::generatePrNumber());
        $this->assertSame(2, DB::table('pr_counters')->where('year', $year)->value('last_number'));
    }

    public function test_early_procurement_numbers_use_next_years_counter(): void
    {
        $next = now()->year + 1;
        DB::table('pr_counters')->insert(['year' => $next, 'last_number' => 41]);

        $this->assertSame("{$next}-0042", Procurement::generatePrNumber(isAdvance: true));
        $this->assertSame(sprintf('%d-0001', now()->year), Procurement::generatePrNumber());
    }

    public function test_untouched_per_lot_pr_can_convert_to_per_item(): void
    {
        ModeOfProcurement::factory()->create(['id' => 1]);
        $stage1 = ProcurementStage::factory()->create(['id' => 1]);
        $pr = Procurement::factory()->create();
        PrLotPrstage::query()->create(['procID' => $pr->procID, 'pr_stage_id' => $stage1->id]);
        MopLot::query()->create(['procID' => $pr->procID, 'uid' => 'MOP-1-1', 'mode_of_procurement_id' => 1, 'mode_order' => 1]);

        $this->assertTrue($pr->canConvertToPerItem());
    }

    public function test_conversion_is_blocked_once_the_pr_has_moved(): void
    {
        ProcurementStage::factory()->create(['id' => 1]);
        $stage3 = ProcurementStage::factory()->create(['id' => 3]);

        $moved = Procurement::factory()->create();
        PrLotPrstage::query()->create(['procID' => $moved->procID, 'pr_stage_id' => $stage3->id]);
        $this->assertFalse($moved->canConvertToPerItem());

        ModeOfProcurement::factory()->create(['id' => 2]);
        $modeChanged = Procurement::factory()->create();
        MopLot::query()->create(['procID' => $modeChanged->procID, 'uid' => 'MOP-2-1', 'mode_of_procurement_id' => 2, 'mode_order' => 1]);
        $this->assertFalse($modeChanged->canConvertToPerItem());

        $this->assertFalse(Procurement::factory()->perItem()->create()->canConvertToPerItem());
    }

    public function test_filter_by_remark_checks_the_current_remark_for_the_prs_type(): void
    {
        $pending = Remarks::factory()->create();
        $other = Remarks::factory()->create();

        $lot = Procurement::factory()->create();
        PrLotRemark::query()->create(['procID' => $lot->procID, 'remarks_id' => $pending->id, 'remark_history' => now()->subDay()]);

        $item = PrItem::factory()->create();
        PrItemRemark::query()->create(['procID' => $item->procID, 'prItemID' => $item->prItemID, 'remarks_id' => $pending->id, 'remark_history' => now()]);

        // A converted PR keeps old lot remarks as history; its type decides.
        $converted = Procurement::factory()->perItem()->create();
        PrLotRemark::query()->create(['procID' => $converted->procID, 'remarks_id' => $pending->id, 'remark_history' => now()]);

        // Past remarks don't count, per lot or per item.
        $movedOn = Procurement::factory()->create();
        PrLotRemark::query()->create(['procID' => $movedOn->procID, 'remarks_id' => $pending->id, 'remark_history' => now()->subDay()]);
        PrLotRemark::query()->create(['procID' => $movedOn->procID, 'remarks_id' => $other->id, 'remark_history' => now()]);
        $movedItem = PrItem::factory()->create();
        PrItemRemark::query()->create(['procID' => $movedItem->procID, 'prItemID' => $movedItem->prItemID, 'remarks_id' => $pending->id, 'remark_history' => now()->subDay()]);
        PrItemRemark::query()->create(['procID' => $movedItem->procID, 'prItemID' => $movedItem->prItemID, 'remarks_id' => $other->id, 'remark_history' => now()]);

        $matches = Procurement::query()->filterByRemark($pending->id)->pluck('procID')->all();
        sort($matches);
        $expected = [$lot->procID, $item->procID];
        sort($expected);

        $this->assertSame($expected, $matches);
        $this->assertEqualsCanonicalizing(
            [$movedOn->procID, $movedItem->procID],
            Procurement::query()->filterByRemark($other->id)->pluck('procID')->all(),
        );
    }

    public function test_procurement_uses_procid_as_its_key(): void
    {
        $pr = Procurement::factory()->create();

        $this->assertSame($pr->procID, $pr->getKey());
        $this->assertSame('procID', $pr->getRouteKeyName());
        $this->assertTrue(Procurement::query()->whereKey($pr->procID)->exists());
    }
}
