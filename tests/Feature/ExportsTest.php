<?php

namespace Tests\Feature;

use App\Exports\UsersExport;
use App\Models\Export;
use App\Models\User;
use App\Support\QueuedExports;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use PhpOffice\PhpSpreadsheet\Cell\DataType;
use PhpOffice\PhpSpreadsheet\IOFactory;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

class ExportsTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake('local');
        resolve(PermissionRegistrar::class)->forgetCachedPermissions();

        Permission::create(['name' => 'view_any_user', 'guard_name' => 'web']);
        Role::create(['name' => 'BAC Admin', 'guard_name' => 'web'])->givePermissionTo('view_any_user');

        $this->admin = User::factory()->create(['name' => 'Admin Person']);
        $this->admin->assignRole('BAC Admin');
    }

    public function test_a_queued_export_runs_and_matches_the_table_filters(): void
    {
        User::factory()->create(['name' => 'Juan Dela Cruz', 'email' => 'juan@doh.test']);
        User::factory()->create(['name' => 'Maria Clara', 'email' => 'maria@doh.test']);
        User::factory()->create(['name' => 'Other Person', 'email' => 'other@example.test']);

        // The background-export pipeline, driven with the sample UsersExport
        // (the Users page itself has no export, as in v1).
        $query = ['filter' => ['search' => 'doh.test'], 'sort' => '-name'];
        QueuedExports::start(
            user: $this->admin,
            type: 'users',
            baseName: 'users',
            query: $query,
            rowCount: 2,
            makeExport: fn (int $exportId): UsersExport => new UsersExport($exportId, $query),
        );

        // QUEUE_CONNECTION=sync in tests: the whole job chain has already run.
        $export = Export::query()->sole();
        $this->assertSame(Export::COMPLETED, $export->status);
        $this->assertSame(2, $export->row_count);
        $this->assertSame($this->admin->id, $export->user_id);
        $this->assertNotNull($export->started_at);
        $this->assertNotNull($export->finished_at);
        Storage::disk('local')->assertExists((string) $export->file_path);

        $rows = IOFactory::load(Storage::disk('local')->path((string) $export->file_path))
            ->getActiveSheet()
            ->toArray();

        $this->assertSame(['ID', 'HRIS ID', 'Name', 'Email', 'Roles', 'Created'], $rows[0]);
        $this->assertSame('Maria Clara', $rows[1][2]);
        $this->assertSame('Juan Dela Cruz', $rows[2][2]);
        $this->assertCount(3, $rows);
    }

    public function test_status_is_for_the_owner_and_gives_the_download_when_ready(): void
    {
        $ready = $this->makeExport($this->admin, Export::COMPLETED);
        $busy = $this->makeExport($this->admin, Export::PROCESSING);

        $this->actingAs($this->admin)->getJson(route('exports.status', $ready))
            ->assertOk()
            ->assertExactJson(['status' => 'completed', 'rows' => $ready->row_count, 'download' => route('exports.download', $ready)]);
        $this->actingAs($this->admin)->getJson(route('exports.status', $busy))
            ->assertOk()
            ->assertExactJson(['status' => 'processing', 'rows' => $busy->row_count, 'download' => null]);
        $this->actingAs(User::factory()->create())->getJson(route('exports.status', $ready))->assertForbidden();
    }

    public function test_owner_can_download_a_completed_export(): void
    {
        $export = $this->makeExport($this->admin, Export::COMPLETED);

        $this->actingAs($this->admin)
            ->get(route('exports.download', $export))
            ->assertOk()
            ->assertDownload($export->file_name);
    }

    public function test_other_users_cannot_download_an_export(): void
    {
        $export = $this->makeExport($this->admin, Export::COMPLETED);

        $this->actingAs(User::factory()->create())
            ->get(route('exports.download', $export))
            ->assertForbidden();
    }

    public function test_pending_export_cannot_be_downloaded(): void
    {
        $export = $this->makeExport($this->admin, Export::PROCESSING);

        $this->actingAs($this->admin)
            ->get(route('exports.download', $export))
            ->assertNotFound();
    }

    public function test_old_exports_and_their_files_are_pruned(): void
    {
        $old = $this->makeExport($this->admin, Export::COMPLETED);
        $old->forceFill(['created_at' => now()->subDays(Export::KEEP_DAYS + 1)])->save();
        $recent = $this->makeExport($this->admin, Export::COMPLETED);

        Artisan::call('model:prune', ['--model' => [Export::class]]);

        $this->assertModelMissing($old);
        Storage::disk('local')->assertMissing((string) $old->file_path);
        $this->assertModelExists($recent);
        Storage::disk('local')->assertExists((string) $recent->file_path);
    }

    private function makeExport(User $user, string $status): Export
    {
        $path = 'exports/'.$user->id.'/'.fake()->uuid().'.xlsx';
        Storage::disk('local')->put($path, 'xlsx-bytes');

        return Export::query()->create([
            'user_id' => $user->id,
            'type' => 'users',
            'status' => $status,
            'row_count' => 1,
            'disk' => 'local',
            'file_path' => $path,
            'file_name' => 'users-test.xlsx',
        ]);
    }

    public function test_text_starting_with_equals_is_not_exported_as_a_formula(): void
    {
        User::factory()->create(['name' => '=1+1']);
        QueuedExports::start(
            user: $this->admin,
            type: 'users',
            baseName: 'users',
            query: [],
            rowCount: 2,
            makeExport: fn (int $exportId): UsersExport => new UsersExport($exportId, []),
        );
        $export = Export::query()->sole();

        $sheet = IOFactory::load(Storage::disk('local')->path((string) $export->file_path))->getActiveSheet();
        $formulas = [];
        $found = false;

        foreach ($sheet->getRowIterator() as $row) {
            foreach ($row->getCellIterator() as $cell) {
                $formulas[] = $cell->getDataType() === DataType::TYPE_FORMULA;
                $found = $found || $cell->getValue() === '=1+1';
            }
        }

        $this->assertTrue($found);
        $this->assertNotContains(true, $formulas);
    }

    public function test_a_user_cannot_queue_more_than_two_exports_at_once(): void
    {
        $this->makeExport($this->admin, Export::QUEUED);
        $this->makeExport($this->admin, Export::PROCESSING);

        $this->assertThrows(fn (): Export => QueuedExports::start($this->admin, 'users', 'users', [], 0, fn (int $id): UsersExport => new UsersExport($id, [])), ValidationException::class);
        $this->assertDatabaseCount('exports', 2);

        // Ones stuck for over an hour no longer count.
        $this->travel(2)->hours();
        QueuedExports::start($this->admin, 'users', 'users', [], 0, fn (int $id): UsersExport => new UsersExport($id, []));
        $this->assertDatabaseCount('exports', 3);
    }
}
