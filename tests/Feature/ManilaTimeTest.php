<?php

use App\Models\ProcurementStage;
use App\Rules\ReasonableDate;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

beforeEach(fn () => ProcurementStage::factory()->create(['id' => 7]));

function manilaMigration(): Migration
{
    return require database_path('migrations/2026_12_25_000000_convert_utc_datetimes_to_manila_time.php');
}

it('runs the app and the database on Manila time', function (): void {
    expect(config('app.timezone'))->toBe('Asia/Manila')
        // Not "SYSTEM": the app sets it, whatever the server's own zone is.
        ->and(DB::selectOne('SELECT @@session.time_zone AS z')->z)->toBe('+08:00');
});

it('adds 8 hours to the columns v1 stored in UTC, and only those', function (): void {
    DB::table('pmus')->insert(['notice_of_award_number' => 'NOA-1', 'date_forwarded' => '2026-12-04 23:30:00', 'date_received' => null]);
    DB::table('pr_lot_prstage')->insert(['procID' => 'P1', 'pr_stage_id' => 7, 'actual_date_forwarded' => '2026-12-04 23:30:00', 'created_at' => '2026-12-05 07:30:00']);
    $pmu = DB::table('pmus')->value('id');
    DB::table('pmu_po')->insert(['pmu_id' => $pmu, 'ref_id' => 'P1', 'po_contract_number' => 'PO-1', 'forwarded_to_supply_at' => '2026-12-05 07:30:00']);
    DB::table('supplies')->insert(['po_contract_number' => 'PO-1', 'date_forwarded' => '2026-12-04']);
    $supply = DB::table('supplies')->value('id');
    DB::table('supply_po')->insert(['supply_id' => $supply, 'ref_id' => 'P1', 'date_received_from_end_user' => '2026-12-22 09:30:00']);

    manilaMigration()->up();

    expect(DB::table('pmus')->value('date_forwarded'))->toBe('2026-12-05 07:30:00')
        ->and(DB::table('pmus')->value('date_received'))->toBeNull()
        ->and(DB::table('pr_lot_prstage')->value('actual_date_forwarded'))->toBe('2026-12-05 07:30:00')
        ->and(DB::table('pr_lot_prstage')->value('created_at'))->toBe('2026-12-05 07:30:00')
        ->and(DB::table('supply_po')->value('date_received_from_end_user'))->toBe('2026-12-22 09:30:00')
        ->and(DB::table('supplies')->value('date_forwarded'))->toBe('2026-12-05');

    manilaMigration()->down();

    expect(DB::table('pmus')->value('date_forwarded'))->toBe('2026-12-04 23:30:00');
});

it('changes nothing when the timestamps still read as UTC', function (): void {
    DB::table('pr_lot_prstage')->insert(array_fill(0, 100, [
        'procID' => 'P1', 'pr_stage_id' => 7, 'actual_date_forwarded' => '2026-12-05 01:00:00', 'created_at' => '2026-12-05 01:00:00',
    ]));

    expect(fn () => manilaMigration()->up())->toThrow(RuntimeException::class, 'nothing was changed')
        ->and(DB::table('pr_lot_prstage')->value('actual_date_forwarded'))->toBe('2026-12-05 01:00:00');
});

it('rejects a mistyped year', function (?string $value, bool $passes): void {
    expect(ReasonableDate::passes($value))->toBe($passes);
})->with([
    ['2026-02-11', true],
    ['2026-02-11T09:30', true],
    [null, true],
    ['', true],
    ['John Cruz', true],
    ['0026-02-11', false],
    ['0206-02-24', false],
    ['2925-10-14', false],
    ['20267-01-01', false],
    ['1999-12-31', false],
]);

it('sets mistyped v1 years to 2026, except placeholders and records saved from 2027', function (): void {
    $add = fn (string $ib, string $opening, ?string $next, string $saved) => DB::table('schedule_for_pr')->insert([
        'ib_number' => $ib, 'project_name' => 'P', 'ABC' => 1, 'opening_of_bids' => $opening, 'next_bidding_schedule' => $next, 'updated_at' => $saved,
    ]);
    $add('A', '0206-04-07', '0001-01-01', '2026-05-01 09:00:00');
    $add('B', '2925-10-14', '2026-02-11', '2026-05-01 09:00:00');
    $add('C', '0027-01-05', null, '2027-01-05 09:00:00');

    (require database_path('migrations/2026_12_25_000001_correct_mistyped_years_from_v1.php'))->up();

    expect(DB::table('schedule_for_pr')->orderBy('ib_number')->pluck('opening_of_bids')->all())
        ->toBe(['2026-04-07', '2026-10-14', '0027-01-05'])
        ->and(DB::table('schedule_for_pr')->orderBy('ib_number')->pluck('next_bidding_schedule')->all())
        ->toBe(['0001-01-01', '2026-02-11', null]);
});
