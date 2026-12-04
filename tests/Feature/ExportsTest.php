<?php

namespace Tests\Feature;

use App\Models\Export;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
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

    public function test_users_export_runs_in_the_queue_and_matches_the_table_filters(): void
    {
        User::factory()->create(['name' => 'Juan Dela Cruz', 'email' => 'juan@doh.test']);
        User::factory()->create(['name' => 'Maria Clara', 'email' => 'maria@doh.test']);
        User::factory()->create(['name' => 'Other Person', 'email' => 'other@example.test']);

        $this->actingAs($this->admin)
            ->post(route('administrator.users.export'), [
                'filter' => ['search' => 'doh.test'],
                'sort' => '-name',
            ])
            ->assertRedirect(route('exports.index'));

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

    public function test_export_requires_permission(): void
    {
        $this->actingAs(User::factory()->create())
            ->post(route('administrator.users.export'))
            ->assertForbidden();

        $this->assertSame(0, Export::query()->count());
    }

    public function test_export_with_an_unknown_sort_is_rejected(): void
    {
        $this->actingAs($this->admin)
            ->post(route('administrator.users.export'), ['sort' => 'password'])
            ->assertStatus(400);

        $this->assertSame(0, Export::query()->count());
    }

    public function test_exports_page_lists_only_the_users_own_exports(): void
    {
        $mine = $this->makeExport($this->admin, Export::COMPLETED);
        $this->makeExport(User::factory()->create(), Export::COMPLETED);

        $this->actingAs($this->admin)
            ->get(route('exports.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page): Assert => $page
                ->component('exports/index')
                ->has('exports', 1)
                ->where('exports.0.id', $mine->id)
                ->where('exports.0.status', 'completed'),
            );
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
}
