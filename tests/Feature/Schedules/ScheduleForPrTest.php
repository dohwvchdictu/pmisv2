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

        // The Edit modal checks the same permission as v1's page.
        $schedule = ScheduleForProcurement::query()->create([...$this->form, 'google_drive_link' => 'x', 'ABC' => 0]);
        $viewer = User::factory()->create();
        $viewer->givePermissionTo('view_any_'.self::PERM);
        $this->actingAs($viewer)->get("/schedule-for-procurement/{$schedule->id}/edit")->assertForbidden();
        $this->actingAs($viewer)->get("/schedule-for-procurement?edit={$schedule->id}")->assertForbidden();
        $this->actingAs($this->user)->get('/schedule-for-procurement?edit=999999')->assertNotFound();
        $this->actingAs($this->user)->get('/schedule-for-procurement?edit=abc')->assertNotFound();
    }

    public function test_v1_create_url_opens_the_new_modal_for_the_chosen_type(): void
    {
        $this->actingAs($this->user)
            ->get('/schedule-for-procurement/create?type=perItem&page=2')
            ->assertRedirect('/schedule-for-procurement?type=perItem&page=2&create=1');

        Procurement::factory()->create(['procurement_type' => 'perLot']);
        $item = Procurement::factory()->perItem()->create();
        PrItem::factory()->create(['procID' => $item->procID, 'prItemID' => $item->procID.'-1']);

        $this->actingAs($this->user)
            ->get('/schedule-for-procurement?create=1&type=perItem')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->component('schedule-for-pr/index')
                ->where('form.mode', 'create')
                ->where('form.type', 'perItem')
                ->where('form.schedule.ib_number', '')
                ->has('form.selected', 0)
                // The picker lists the chosen type: the one Per Item item.
                ->reloadOnly('picker', fn (Assert $reload): Assert => $reload->has('picker.rows', 1)));

        // The New modal checks the same permission as v1's page.
        $viewer = User::factory()->create();
        $viewer->givePermissionTo('view_any_'.self::PERM);
        $this->actingAs($viewer)->get('/schedule-for-procurement?create=1&type=perLot')->assertForbidden();
    }

    public function test_create_per_lot_saves_totals_and_links(): void
    {
        $status = BiddingStatus::query()->create(['name' => 'Posted']);
        $a = Procurement::factory()->create(['pr_number' => '2026-0001', 'abc' => 100000]);
        $b = Procurement::factory()->create(['pr_number' => '2026-0002', 'abc' => 50000.50]);

        // Saved from the modal: back to the list's page, modal closed.
        $this->actingAs($this->user)
            ->post('/schedule-for-procurement?page=2&create=1&type=perLot', [...$this->form, 'status_id' => $status->id, 'type' => 'perLot', 'ids' => [$this->rowId($a), $this->rowId($b)]])
            ->assertRedirect('/schedule-for-procurement?page=2');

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
                ->where('schedules.data.0.abc', 150000.5));
    }

    public function test_list_sorts_and_carries_last_updated(): void
    {
        ScheduleForProcurement::query()->forceCreate([
            'ib_number' => 'IB-A', 'project_name' => 'A', 'opening_of_bids' => '2026-12-20', 'next_bidding_schedule' => '2026-12-01', 'ABC' => 500,
            'created_at' => '2026-01-01', 'updated_at' => '2026-03-05',
        ]);
        ScheduleForProcurement::query()->forceCreate([
            'ib_number' => 'IB-B', 'project_name' => 'B', 'opening_of_bids' => '2026-12-10', 'next_bidding_schedule' => '2026-12-09', 'ABC' => 900,
            'created_at' => '2026-02-01', 'updated_at' => '2026-03-01',
        ]);

        $order = fn (string $sort): array => collect($this->actingAs($this->user)
            ->get('/schedule-for-procurement?sort='.$sort)
            ->viewData('page')['props']['schedules']['data'])->pluck('ib_number')->all();

        $this->assertSame(['IB-A', 'IB-B'], $order('ib_number'));
        $this->assertSame(['IB-B', 'IB-A'], $order('-ib_number'));
        $this->assertSame(['IB-B', 'IB-A'], $order('opening_of_bids'));
        $this->assertSame(['IB-A', 'IB-B'], $order('abc'));
        $this->assertSame(['IB-B', 'IB-A'], $order('-abc'));
        $this->assertSame(['IB-A', 'IB-B'], $order('next_bidding_schedule'));
        $this->assertSame(['IB-B', 'IB-A'], $order('last_updated_at'));
        // Unknown sort falls back to newest first.
        $this->assertSame(['IB-B', 'IB-A'], $order('bogus'));

        $this->actingAs($this->user)
            ->get('/schedule-for-procurement?sort=ib_number')
            ->assertInertia(fn (Assert $page): Assert => $page->where('schedules.data.0.last_updated', 'Mar 5, 2026'));
    }

    public function test_list_filters_by_bidding_status_and_framework(): void
    {
        $posted = BiddingStatus::query()->create(['name' => 'Posted']);
        $failed = BiddingStatus::query()->create(['name' => 'Failed']);
        foreach ([
            ['IB-A', 'Medicines', $posted->id, true],
            ['IB-B', 'Medicines', $failed->id, false],
            ['IB-C', 'Vehicles', $posted->id, false],
            ['IB-D', 'Vehicles', null, false],
        ] as [$ib, $project, $status, $framework]) {
            ScheduleForProcurement::query()->create([...$this->form, 'ib_number' => $ib, 'project_name' => $project, 'status_id' => $status, 'is_framework' => $framework, 'google_drive_link' => 'x', 'ABC' => 0]);
        }

        $listed = function (string $query, array $expected): void {
            $this->actingAs($this->user)
                ->get('/schedule-for-procurement?sort=ib_number&'.$query)
                ->assertInertia(fn (Assert $page): Assert => $page
                    ->where('schedules.data', fn ($rows): bool => collect($rows)->pluck('ib_number')->all() === $expected));
        };

        $listed("filter[status]={$posted->id}", ['IB-A', 'IB-C']);
        $listed('filter[framework]=1', ['IB-A']);
        $listed('filter[framework]=0', ['IB-B', 'IB-C', 'IB-D']);
        $listed("filter[status]={$posted->id}&filter[framework]=0&filter[search]=Vehicles", ['IB-C']);
        $listed("filter[status]={$posted->id}&filter[search]=Medicines", ['IB-A']);
        // Unknown values are ignored, and no chip is echoed for them.
        $listed('filter[status]=abc&filter[framework]=yes', ['IB-A', 'IB-B', 'IB-C', 'IB-D']);
        $this->actingAs($this->user)
            ->get('/schedule-for-procurement?filter[status]=abc&filter[framework]=0')
            ->assertInertia(fn (Assert $page): Assert => $page
                ->where('table.filter', ['framework' => '0'])
                ->where('options.statuses', [
                    ['value' => (string) $failed->id, 'label' => 'Failed'],
                    ['value' => (string) $posted->id, 'label' => 'Posted'],
                ]));
    }

    public function test_saving_keeps_the_list_filters(): void
    {
        $schedule = ScheduleForProcurement::query()->create([...$this->form, 'google_drive_link' => 'x', 'ABC' => 0]);

        $this->actingAs($this->user)
            ->put("/schedule-for-procurement/{$schedule->id}?filter%5Bframework%5D=1&edit={$schedule->id}", [...$this->form, 'type' => 'perLot', 'ids' => []])
            ->assertRedirect('/schedule-for-procurement?filter%5Bframework%5D=1');
    }

    public function test_v1_validation(): void
    {
        ScheduleForProcurement::query()->create([...$this->form, 'google_drive_link' => 'x', 'ABC' => 0]);

        // Errors keep the New modal open.
        $this->actingAs($this->user)
            ->from('/schedule-for-procurement?create=1&type=perLot')
            ->post('/schedule-for-procurement?create=1&type=perLot', [...$this->form, 'filepath' => 'nope', 'type' => 'perLot'])
            ->assertRedirect('/schedule-for-procurement?create=1&type=perLot')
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

        // v1's page URL opens the Edit modal on the list, keeping its query.
        $this->actingAs($this->user)
            ->get("/schedule-for-procurement/{$schedule->id}/edit?page=2")
            ->assertRedirect("/schedule-for-procurement?page=2&edit={$schedule->id}");

        $this->actingAs($this->user)
            ->get('/schedule-for-procurement')
            ->assertInertia(fn (Assert $page): Assert => $page->where('form', null)->missing('picker'));

        $this->actingAs($this->user)
            ->get("/schedule-for-procurement?page=2&edit={$schedule->id}")
            ->assertInertia(fn (Assert $page): Assert => $page
                ->component('schedule-for-pr/index')
                ->where('form.mode', 'edit')
                ->where('form.type', 'perItem')
                ->where('form.schedule.opening_of_bids', '2026-12-15')
                ->has('form.selected', 2)
                ->where('form.selected.0.pr_number', '2026-0009')
                // The Select picker loads from the list, for the schedule's type.
                ->reloadOnly('picker', fn (Assert $reload): Assert => $reload->has('picker.rows', 2)));

        // A validation error keeps the modal open.
        $this->actingAs($this->user)
            ->from("/schedule-for-procurement?page=2&edit={$schedule->id}")
            ->put("/schedule-for-procurement/{$schedule->id}?page=2&edit={$schedule->id}", [...$this->form, 'filepath' => 'nope', 'type' => 'perItem'])
            ->assertRedirect("/schedule-for-procurement?page=2&edit={$schedule->id}");

        // Saved: back to the list's page, modal (and picker search) closed.
        $this->actingAs($this->user)
            ->put("/schedule-for-procurement/{$schedule->id}?page=2&edit={$schedule->id}&picker_search=x&picker_page=2", [...$this->form, 'project_name' => 'Renamed', 'type' => 'perItem', 'ids' => [$this->rowId($two)]])
            ->assertRedirect('/schedule-for-procurement?page=2');

        $schedule->refresh();
        $this->assertSame('Renamed', $schedule->project_name);
        $this->assertSame('3000.00', (string) $schedule->getRawOriginal('ABC'));
        $this->assertDatabaseCount('schedule_procurement_items', 1);
        $this->assertDatabaseHas('schedule_procurement_items', ['itemable_UID' => $two->prItemID, 'itemable_type' => 'perItem']);
    }

    public function test_an_inactive_bidding_status_cannot_be_picked(): void
    {
        $status = BiddingStatus::query()->forceCreate(['name' => 'Old', 'is_active' => false]);

        $this->actingAs($this->user)
            ->post('/schedule-for-procurement?type=perLot', [...$this->form, 'status_id' => $status->id])
            ->assertSessionHasErrors('status_id');
    }
}
