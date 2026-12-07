<?php

namespace Tests\Feature\Schedules;

use App\Models\BiddingStatus;
use App\Models\PrItem;
use App\Models\Procurement;
use App\Models\ScheduleForProcurement;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

/**
 * /schedule-for-procurement (v1 App\Livewire\ScheduleForPr\*).
 */
class ScheduleForPrTest extends TestCase
{
    use RefreshDatabase;

    private const string PERM = 'schedule::for::procurement';

    private User $user;

    /** @var array<string, mixed> */
    private array $form = [
        'ib_number' => 'IB-2026-001',
        'opening_of_bids' => '2026-12-15',
        'project_name' => 'Supply of medicines',
        'is_framework' => true,
        'status_id' => null,
        'action_taken' => 'Done',
        'next_bidding_schedule' => null,
        'filepath' => 'https://drive.example/folder',
    ];

    protected function setUp(): void
    {
        parent::setUp();

        resolve(PermissionRegistrar::class)->forgetCachedPermissions();
        $this->user = User::factory()->create();
        foreach (['view_any', 'view', 'create', 'edit'] as $ability) {
            $this->user->givePermissionTo(Permission::findOrCreate("{$ability}_".self::PERM, 'web'));
        }
    }

    /** The auto-increment id (these models are keyed by procID / prItemID). */
    private function rowId(Procurement|PrItem $model): int
    {
        return (int) $model->newQuery()->whereKey($model->getKey())->value('id');
    }

    public function test_pages_need_the_shield_permissions(): void
    {
        $other = User::factory()->create();
        $this->actingAs($other)->get('/schedule-for-procurement')->assertForbidden();
        $this->actingAs($other)->get('/schedule-for-procurement/create?type=perLot')->assertForbidden();
    }

    public function test_create_per_lot_saves_totals_and_links(): void
    {
        $status = BiddingStatus::query()->create(['name' => 'Posted']);
        $a = Procurement::factory()->create(['pr_number' => '2026-0001', 'abc' => 100000]);
        $b = Procurement::factory()->create(['pr_number' => '2026-0002', 'abc' => 50000.50]);

        $this->actingAs($this->user)
            ->post('/schedule-for-procurement', [...$this->form, 'status_id' => $status->id, 'type' => 'perLot', 'ids' => [$this->rowId($a), $this->rowId($b)]])
            ->assertRedirect('/schedule-for-procurement');

        $schedule = ScheduleForProcurement::query()->where('ib_number', 'IB-2026-001')->firstOrFail();
        $this->assertSame('150000.50', (string) $schedule->getRawOriginal('ABC'));
        $this->assertSame('3000.01', (string) $schedule->getRawOriginal('two_percent'));
        $this->assertSame('7500.03', (string) $schedule->getRawOriginal('five_percent'));
        $this->assertSame('45000.15', (string) $schedule->getRawOriginal('thirty_percent'));
        $this->assertSame('https://drive.example/folder', $schedule->google_drive_link);
        $this->assertDatabaseHas('schedule_procurement_items', ['schedule_for_procurement_id' => $schedule->id, 'itemable_UID' => $a->procID, 'itemable_type' => 'perLot']);
        $this->assertDatabaseHas('schedule_procurement_items', ['schedule_for_procurement_id' => $schedule->id, 'itemable_UID' => $b->procID, 'itemable_type' => 'perLot']);

        $this->actingAs($this->user)
            ->get('/schedule-for-procurement')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->where('schedules.data.0.ib_number', 'IB-2026-001')
                ->where('schedules.data.0.opening_of_bids', 'Dec 15, 2026')
                ->where('schedules.data.0.status', 'Posted')
                ->where('schedules.data.0.abc', '150,000.50'));
    }

    public function test_v1_validation(): void
    {
        ScheduleForProcurement::query()->create([...$this->form, 'google_drive_link' => 'x', 'ABC' => 0]);

        $this->actingAs($this->user)
            ->post('/schedule-for-procurement', [...$this->form, 'filepath' => 'nope', 'type' => 'perLot'])
            ->assertSessionHasErrors([
                'ib_number' => 'The IB Number has already been taken.',
                'filepath' => 'The Google Drive Link field must be a valid URL.',
            ]);
    }

    public function test_edit_relinks_items_and_recomputes_the_abc(): void
    {
        $procurement = Procurement::factory()->perItem()->create(['pr_number' => '2026-0009']);
        $one = PrItem::factory()->create(['procID' => $procurement->procID, 'prItemID' => $procurement->procID.'-1', 'amount' => 1000]);
        $two = PrItem::factory()->create(['procID' => $procurement->procID, 'prItemID' => $procurement->procID.'-2', 'amount' => 3000]);

        $this->actingAs($this->user)
            ->post('/schedule-for-procurement', [...$this->form, 'type' => 'perItem', 'ids' => [$this->rowId($one), $this->rowId($two)]]);
        $schedule = ScheduleForProcurement::query()->firstOrFail();

        $this->actingAs($this->user)
            ->get("/schedule-for-procurement/{$schedule->id}/edit?page=2")
            ->assertInertia(fn (Assert $page): Assert => $page
                ->component('schedule-for-pr/form')
                ->where('type', 'perItem')
                ->where('schedule.opening_of_bids', '2026-12-15')
                ->has('selected', 2)
                ->where('selected.0.pr_number', '2026-0009')
                ->reloadOnly('picker', fn (Assert $reload): Assert => $reload->has('picker.rows', 2)));

        $this->actingAs($this->user)
            ->put("/schedule-for-procurement/{$schedule->id}?page=2", [...$this->form, 'project_name' => 'Renamed', 'type' => 'perItem', 'ids' => [$this->rowId($two)]])
            ->assertRedirect('/schedule-for-procurement?page=2');

        $schedule->refresh();
        $this->assertSame('Renamed', $schedule->project_name);
        $this->assertSame('3000.00', (string) $schedule->getRawOriginal('ABC'));
        $this->assertDatabaseCount('schedule_procurement_items', 1);
        $this->assertDatabaseHas('schedule_procurement_items', ['itemable_UID' => $two->prItemID, 'itemable_type' => 'perItem']);
    }
}
