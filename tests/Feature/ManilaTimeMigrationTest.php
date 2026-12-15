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

    private function migration(): Migration
    {
        return require database_path('migrations/2026_12_15_100000_shift_stored_times_to_manila.php');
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

    public function test_dates_serialise_with_the_manila_offset_so_the_day_survives(): void
    {
        $pmu = Pmu::query()->create(['notice_of_award_number' => 'NOA-M', 'date_forwarded' => '2026-12-07 00:30:00', 'date_received' => '2026-12-07 00:30:00']);

        $json = $pmu->fresh()->toArray();

        // Not "2026-12-06T16:30:00Z": the front end slices the first 10 characters.
        $this->assertSame('2026-12-07T00:30:00+08:00', $json['date_received']);
        $this->assertStringStartsWith('2026-12-07', $json['date_forwarded']);
    }
}
