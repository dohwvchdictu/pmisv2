<?php

namespace Tests\Feature;

use App\Models\Pmu;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

/**
 * The one-time shift of stored UTC times to Manila time (+8 hours).
 */
class ManilaTimeMigrationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        // The migration's guard looks at MySQL's own default timezone. CI's MySQL is UTC, a
        // developer's may be +08:00; fix it here so the tests do not depend on either.
        config(['database.manila_shift_server_offset_minutes' => 480]);
    }

    private function migration(): Migration
    {
        return require database_path('migrations/2026_12_15_100000_shift_stored_times_to_manila.php');
    }

    public function test_it_refuses_a_database_with_data_when_the_server_is_not_on_manila_time(): void
    {
        DB::table('manila_time_migration')->delete();
        Pmu::query()->create(['notice_of_award_number' => 'NOA-M', 'date_forwarded' => '2026-12-01 01:30:00']);
        config(['database.manila_shift_server_offset_minutes' => 0]);

        try {
            $this->migration()->up();
            $this->fail('The migration should have refused to run on a UTC server.');
        } catch (\RuntimeException $e) {
            $this->assertStringContainsString("MySQL's default timezone is 0 minutes from UTC", $e->getMessage());
        }

        $this->assertSame('2026-12-01 01:30:00', $this->forwardedAt(), 'nothing was shifted');
        $this->assertSame(0, DB::table('manila_time_migration')->count(), 'and no marker was written');
    }

    public function test_an_empty_database_runs_on_any_server_timezone(): void
    {
        // Fresh and test databases hold no times: nothing to shift, so the guard does not apply.
        DB::table('manila_time_migration')->delete();
        config(['database.manila_shift_server_offset_minutes' => 0]);

        $this->migration()->up();

        $this->assertSame(1, DB::table('manila_time_migration')->count());
    }

    private function forwardedAt(): ?string
    {
        return DB::table('pmus')->where('notice_of_award_number', 'NOA-M')->value('date_forwarded');
    }

    public function test_it_shifts_every_stored_time_eight_hours_once(): void
    {
        // The fresh test database already ran the migration (on empty tables): start over.
        DB::table('manila_time_migration')->delete();
        Pmu::query()->create(['notice_of_award_number' => 'NOA-M', 'date_forwarded' => '2026-12-01 01:30:00', 'date_received' => null]);
        DB::table('pmus')->where('notice_of_award_number', 'NOA-M')->update(['created_at' => '2026-12-01 16:30:00', 'updated_at' => '2026-12-01 18:00:00']);

        $this->migration()->up();

        $row = DB::table('pmus')->where('notice_of_award_number', 'NOA-M')->first();
        $this->assertSame('2026-12-01 09:30:00', $row->date_forwarded);
        $this->assertSame('2026-12-02 00:30:00', $row->created_at, 'crosses midnight into the next day');
        $this->assertSame('2026-12-02 02:00:00', $row->updated_at);
        $this->assertNull($row->date_received, 'NULL stays NULL');
        $this->assertSame(1, DB::table('manila_time_migration')->count());

        // A second run must not shift again.
        $this->migration()->up();
        $this->assertSame('2026-12-01 09:30:00', $this->forwardedAt());
    }

    public function test_down_reverses_the_shift(): void
    {
        DB::table('manila_time_migration')->delete();
        Pmu::query()->create(['notice_of_award_number' => 'NOA-M', 'date_forwarded' => '2026-12-01 01:30:00']);

        $migration = $this->migration();
        $migration->up();
        $this->assertSame('2026-12-01 09:30:00', $this->forwardedAt());

        $migration->down();
        $this->assertSame('2026-12-01 01:30:00', $this->forwardedAt());
        $this->assertFalse(Schema::hasTable('manila_time_migration'));
    }

    public function test_supply_forward_date_moves_only_when_it_was_the_utc_day_of_the_forward(): void
    {
        DB::table('manila_time_migration')->delete();
        // Forwarded 07:12 Manila on Apr 21 = 23:12 UTC on Apr 20 (as v1 stored it).
        DB::table('pmu_po')->insert(['ref_id' => 'R1', 'po_contract_number' => 'PO-UTC', 'forwarded_to_supply_at' => '2026-04-20 23:12:00', 'created_at' => '2026-04-20 23:12:00']);
        // Same moment, but the supply row has an unrelated date (a v1 data quirk): leave it.
        DB::table('pmu_po')->insert(['ref_id' => 'R2', 'po_contract_number' => 'PO-QUIRK', 'forwarded_to_supply_at' => '2026-04-20 23:12:00', 'created_at' => '2026-04-20 23:12:00']);
        // Forwarded 10:00 UTC = 18:00 Manila, the same day either way: nothing to move.
        DB::table('pmu_po')->insert(['ref_id' => 'R3', 'po_contract_number' => 'PO-SAME', 'forwarded_to_supply_at' => '2026-04-20 10:00:00', 'created_at' => '2026-04-20 10:00:00']);
        foreach (['PO-UTC' => '2026-04-20', 'PO-QUIRK' => '2026-03-10', 'PO-SAME' => '2026-04-20'] as $po => $date) {
            DB::table('supplies')->insert(['po_contract_number' => $po, 'date_forwarded' => $date, 'created_at' => '2026-04-20 23:12:00']);
        }
        $date = fn (string $po) => DB::table('supplies')->where('po_contract_number', $po)->value('date_forwarded');

        $migration = $this->migration();
        $migration->up();

        $this->assertSame('2026-04-21', $date('PO-UTC'), 'the UTC-day leftover moves to the Manila day');
        $this->assertSame('2026-03-10', $date('PO-QUIRK'), 'an unrelated date is left alone');
        $this->assertSame('2026-04-20', $date('PO-SAME'), 'same day in both zones');

        $migration->down();

        $this->assertSame('2026-04-20', $date('PO-UTC'), 'rollback restores the UTC day');
        $this->assertSame('2026-03-10', $date('PO-QUIRK'));
        $this->assertSame('2026-04-20', $date('PO-SAME'));
        $this->assertSame('2026-04-20 23:12:00', DB::table('pmu_po')->where('ref_id', 'R1')->value('forwarded_to_supply_at'));
    }

    public function test_dates_serialise_with_the_manila_offset_so_the_day_survives(): void
    {
        // Independent of the environment's APP_TIMEZONE (CI used to set UTC): this test is about Manila.
        $previous = date_default_timezone_get();
        date_default_timezone_set('Asia/Manila');

        try {
            $pmu = Pmu::query()->create(['notice_of_award_number' => 'NOA-M', 'date_forwarded' => '2026-12-07 00:30:00', 'date_received' => '2026-12-07 00:30:00']);

            $json = $pmu->fresh()->toArray();
        } finally {
            date_default_timezone_set($previous);
        }

        // Not "2026-12-06T16:30:00Z": the front end slices the first 10 characters.
        $this->assertSame('2026-12-07T00:30:00+08:00', $json['date_received']);
        $this->assertStringStartsWith('2026-12-07', $json['date_forwarded']);
    }
}
