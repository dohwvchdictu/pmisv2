<?php

use App\Support\PermissionCatalog;
use Illuminate\Contracts\Database\Query\Builder;
use Illuminate\Database\Migrations\Migration;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

/**
 * Who may read a PR's History. Given once to the roles that have "Administrator:
 * View" today; after that it is ticked or unticked on the Roles page, on its own.
 */
return new class extends Migration
{
    private const string NAME = 'view_activity_log';

    public function up(): void
    {
        resolve(PermissionRegistrar::class)->forgetCachedPermissions();

        $roles = Role::query()
            ->where('name', PermissionCatalog::SUPER_ADMIN)
            ->orWhereHas('permissions', fn (Builder $q) => $q->where('name', 'view_administrator'))
            ->get();

        // An empty database gets it from permissions:sync like every other permission.
        if ($roles->isEmpty()) {
            return;
        }

        $permission = Permission::query()->firstOrCreate(['name' => self::NAME, 'guard_name' => PermissionCatalog::GUARD]);
        $roles->each(fn (Role $role): Role => $role->givePermissionTo($permission));

        resolve(PermissionRegistrar::class)->forgetCachedPermissions();
    }

    public function down(): void
    {
        Permission::query()->where('name', self::NAME)->get()->each->delete();
        resolve(PermissionRegistrar::class)->forgetCachedPermissions();
    }
};
