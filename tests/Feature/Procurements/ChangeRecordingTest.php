<?php

namespace Tests\Feature\Procurements;

use App\Models\Audit;
use App\Models\PrItem;
use App\Models\Procurement;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** What the Activity Log needs recorded: PR items. */
class ChangeRecordingTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        // Auditing is off in the console, where tests run.
        config(['audit.console' => true]);
    }

    private function item(): PrItem
    {
        $pr = Procurement::factory()->perItem()->create();

        return PrItem::factory()->create(['procID' => $pr->procID, 'prItemID' => $pr->procID.'-1', 'item_no' => '1', 'description' => 'Paper', 'amount' => 100]);
    }

    /**
     * @return list<string>
     */
    private function events(string $model): array
    {
        return array_values(Audit::query()->where('auditable_type', $model)->orderBy('id')->pluck('event')->map(strval(...))->all());
    }

    public function test_adding_changing_and_removing_an_item_are_each_recorded(): void
    {
        $item = $this->item()->refresh();
        $item->update(['amount' => 250.5]);
        $item->delete();

        $this->assertSame(['created', 'updated', 'deleted'], $this->events(PrItem::class));

        $change = Audit::query()->where('auditable_type', PrItem::class)->where('event', 'updated')->firstOrFail();
        $this->assertSame($item->prItemID, (string) $change->auditable_id);
        $this->assertEquals('100.00', $change->old_values['amount']);
        $this->assertEquals('250.50', $change->new_values['amount']);
    }

    public function test_saving_an_item_unchanged_records_nothing(): void
    {
        $item = $this->item();
        PrItem::query()->findOrFail($item->prItemID)->update(['item_no' => 1, 'description' => 'Paper', 'amount' => 100.0]);

        $this->assertSame(['created'], $this->events(PrItem::class));
    }
}
