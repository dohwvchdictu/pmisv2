<?php

namespace App\Http\Controllers\Administrator;

use App\Admin\Registry;
use App\Admin\RoleMatrix;
use App\Http\Controllers\Controller;
use App\Models\User;
use App\Support\Alert;
use App\Support\DataTable;
use App\Support\PermissionCatalog;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Cache;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;

/**
 * Settings > Roles: v1's Filament Shield RoleResource at /administrator/shield/roles.
 *
 *   list    Name, Guard Name, Permissions (count), Updated At; Edit, Delete
 *   form    Name, Guard Name, Select All, and tabs Resources / Pages / Custom Permissions
 *
 * Who can open it: v1 RoleResource::canViewAny() (Registry::canViewRoles()).
 * Create / edit / delete: Shield's RolePolicy (create_role, update_role, delete_role).
 * v1's rule kept: a role named super_admin always gets every permission.
 */
class RoleController extends Controller
{
    private const string ROLE_OPTIONS_CACHE = 'administrator.users.role-options';

    public function index(Request $request, #[CurrentUser] User $user): Response
    {
        abort_unless(Registry::canViewRoles($user), 403);

        $query = Role::query()->withCount('permissions');

        $search = trim($request->string('filter.search')->toString());
        if ($search !== '') {
            $query->where('name', 'like', '%'.str_replace(['\\', '%', '_'], ['\\\\', '\%', '\_'], $search).'%');
        }

        $sort = $request->string('sort')->toString();
        $column = ltrim($sort, '-');
        $query->orderBy(
            in_array($column, ['name', 'permissions_count', 'updated_at'], true) ? $column : 'name',
            str_starts_with($sort, '-') ? 'desc' : 'asc',
        )->orderBy('id');

        $roles = $query->paginate(DataTable::perPage($request), ['*'], 'page', max(1, $request->integer('page', 1)))
            ->withQueryString()
            ->through(fn (Role $role): array => [
                'id' => (int) $role->getKey(),
                'name' => (string) $role->getAttribute('name'),
                'guard_name' => (string) $role->getAttribute('guard_name'),
                'permissions_count' => (int) $role->getAttribute('permissions_count'),
                'updated_at' => $role->updated_at?->format('M j, Y g:i A'),
            ]);

        return Inertia::render('administrator/roles/index', [
            'roles' => JsonResource::collection($roles),
            'table' => DataTable::state($request, 'name'),
            'abilities' => [
                'create' => $user->can('create_role'),
                'update' => $user->can('update_role'),
                'delete' => $user->can('delete_role'),
                'superAdmin' => $user->isSuperAdmin(),
            ],
            'matrix' => RoleMatrix::build(...),
            'dialog' => fn (): ?array => $this->dialog($request, $user),
        ]);
    }

    public function store(Request $request, #[CurrentUser] User $user): RedirectResponse
    {
        abort_unless(Registry::canViewRoles($user) && $user->can('create_role'), 403);

        $this->save(new Role, $request);

        Alert::success(__('Role created'));

        return to_route('administrator.roles.index');
    }

    public function update(Request $request, Role $role, #[CurrentUser] User $user): RedirectResponse
    {
        abort_unless(Registry::canViewRoles($user) && $user->can('update_role'), 403);
        // v2 safeguard: the super_admin role belongs to super admins alone.
        abort_if($this->isSuperAdminRole($role) && ! $user->isSuperAdmin(), 403);

        $this->save($role, $request);

        Alert::success(__('Role saved'));

        return to_route('administrator.roles.index');
    }

    public function destroy(Role $role, #[CurrentUser] User $user): RedirectResponse
    {
        abort_unless(Registry::canViewRoles($user) && $user->can('delete_role'), 403);

        // v2 safeguard: deleting super_admin would lock everyone out of the admin.
        abort_if($this->isSuperAdminRole($role), 403);

        $role->delete();
        Cache::forget(self::ROLE_OPTIONS_CACHE);

        Alert::success(__('Role deleted'));

        return to_route('administrator.roles.index');
    }

    private function isSuperAdminRole(Role $role): bool
    {
        return $role->getAttribute('name') === PermissionCatalog::SUPER_ADMIN;
    }

    /**
     * The edit modal (?edit=ID).
     *
     * @return array{mode: 'edit', id: int, title: string, values: array{name: string, guard_name: string, permissions: list<string>}}|null
     */
    private function dialog(Request $request, User $user): ?array
    {
        $key = $request->string('edit')->toString();

        if ($key === '' || ! $user->can('update_role')) {
            return null;
        }

        $role = Role::query()->with('permissions:id,name')->findOrFail($key);

        if ($this->isSuperAdminRole($role) && ! $user->isSuperAdmin()) {
            return null;
        }

        return [
            'mode' => 'edit',
            'id' => (int) $role->getKey(),
            'title' => (string) $role->getAttribute('name'),
            'values' => [
                'name' => (string) $role->getAttribute('name'),
                'guard_name' => (string) $role->getAttribute('guard_name'),
                'permissions' => array_values($role->permissions->pluck('name')->map(fn (mixed $name): string => (string) $name)->all()),
            ],
        ];
    }

    /**
     * Shield's rules: name required, unique, max 255. The guard is always
     * "web" (the only guard PMIS has). Checked permissions are synced; a role
     * named super_admin gets them all (v1 CreateRole / EditRole).
     */
    private function save(Role $role, Request $request): void
    {
        // The code finds super admins by this name, so nobody may rename it.
        $keepName = $this->isSuperAdminRole($role) ? [Rule::in([PermissionCatalog::SUPER_ADMIN])] : [];

        /** @var array{name: string, permissions?: list<string>} $data */
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255', Rule::unique('roles', 'name')->ignore($role->getKey()), ...$keepName],
            'permissions' => ['array'],
            'permissions.*' => ['string', Rule::exists('permissions', 'name')->where('guard_name', PermissionCatalog::GUARD)],
        ], ['name.in' => 'The super_admin role cannot be renamed.'], ['name' => 'Name']);

        $permissions = $data['name'] === PermissionCatalog::SUPER_ADMIN
            ? Permission::query()->where('guard_name', PermissionCatalog::GUARD)->pluck('name')->all()
            : $data['permissions'] ?? [];

        $role->forceFill(['name' => $data['name'], 'guard_name' => PermissionCatalog::GUARD])->save();
        $role->syncPermissions($permissions);

        Cache::forget(self::ROLE_OPTIONS_CACHE);
    }
}
