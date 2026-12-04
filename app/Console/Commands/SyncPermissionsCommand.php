<?php

namespace App\Console\Commands;

use App\Support\PermissionCatalog;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

/**
 * Replaces v1's `shield:generate` + `shield:super-admin`: creates any missing
 * permission rows from PermissionCatalog and grants every one of them to
 * super_admin (there is no Gate::before). Additive only: it never renames,
 * removes or revokes anything, so v1 keeps working on the shared database.
 */
#[Signature('permissions:sync {--dry-run : Report what would change without writing}')]
#[Description('Create missing PMIS permissions and grant all of them to super_admin')]
class SyncPermissionsCommand extends Command
{
    public function handle(): int
    {
        $catalog = PermissionCatalog::names();
        $guard = PermissionCatalog::GUARD;
        $existing = Permission::query()->where('guard_name', $guard)->pluck('name')->all();

        $missing = array_values(array_diff($catalog, $existing));
        $unknown = array_values(array_diff($existing, $catalog));

        $superAdmin = Role::query()->where('name', PermissionCatalog::SUPER_ADMIN)->where('guard_name', $guard)->first();
        $granted = $superAdmin ? $superAdmin->permissions()->pluck('name')->all() : [];
        $toGrant = array_values(array_diff($catalog, $granted));

        $this->components->info(sprintf(
            'Catalog: %d permissions. In database: %d. Missing: %d. super_admin lacks: %d.',
            count($catalog), count($existing), count($missing), count($toGrant),
        ));

        foreach ($missing as $name) {
            $this->components->twoColumnDetail($name, '<fg=yellow>missing</>');
        }

        foreach ($unknown as $name) {
            $this->components->twoColumnDetail($name, '<fg=gray>not in catalog (left untouched)</>');
        }

        if ($this->option('dry-run')) {
            $this->components->warn('Dry run: nothing was written.');

            return self::SUCCESS;
        }

        if ($missing === [] && $toGrant === [] && $superAdmin) {
            $this->components->info('Nothing to do.');

            return self::SUCCESS;
        }

        DB::transaction(function () use ($missing, $guard, $superAdmin, $catalog): void {
            foreach ($missing as $name) {
                Permission::query()->firstOrCreate(['name' => $name, 'guard_name' => $guard]);
            }

            $superAdmin ??= Role::query()->firstOrCreate(['name' => PermissionCatalog::SUPER_ADMIN, 'guard_name' => $guard]);
            // givePermissionTo only adds; nothing is revoked.
            $superAdmin->givePermissionTo($catalog);
        });

        resolve(PermissionRegistrar::class)->forgetCachedPermissions();
        $this->components->info('Permissions synced.');

        return self::SUCCESS;
    }
}
