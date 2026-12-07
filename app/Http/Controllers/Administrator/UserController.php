<?php

namespace App\Http\Controllers\Administrator;

use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use App\Models\User;
use App\Queries\UserIndexQuery;
use App\Services\Hris\HrisClient;
use App\Support\Alert;
use App\Support\DataTable;
use App\Support\PermissionCatalog;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Spatie\Permission\Models\Role;

/**
 * PMIS v1's Filament UserResource: HRIS ID (from the employee picked),
 * Employee Name (HRIS directory) and one Role; super_admin is only offered
 * to super admins. No delete, as in v1. Create / edit / view in a modal.
 *
 *   GET  /administrator/users                list (?edit=ID, ?view=ID, ?create=1)
 *   POST /administrator/users                create   (create_user)
 *   PUT  /administrator/users/{user}         update   (update_user)
 */
class UserController extends Controller
{
    public function index(Request $request, #[CurrentUser] User $editor): Response
    {
        return Inertia::render('administrator/users/index', [
            'users' => fn () => UserResource::collection(
                DataTable::paginate(UserIndexQuery::make($request), $request),
            ),
            'table' => DataTable::state($request, UserIndexQuery::DEFAULT_SORT),
            // Role filter options: cached, skipped on partial reloads of the table.
            'roles' => fn () => Cache::remember(
                'administrator.users.role-options',
                now()->addHour(),
                fn () => Role::query()->orderBy('name')->pluck('name')->all(),
            ),
            'abilities' => [
                'create' => $editor->can('create_user'),
                'update' => $editor->can('update_user'),
                'view' => $editor->can('view_user'),
            ],
            'isSuperAdmin' => $editor->hasRole(PermissionCatalog::SUPER_ADMIN),
            'assignableRoles' => fn (): array => $this->assignableRoles($editor),
            // Loaded only when a create / edit modal asks for it (HRIS call, cached).
            'employees' => Inertia::optional(fn (): ?array => $this->employeeOptions()),
            'dialog' => fn (): ?array => $this->dialog($request, $editor),
        ]);
    }

    public function store(Request $request, HrisClient $hris, #[CurrentUser] User $editor): RedirectResponse
    {
        abort_unless($editor->can('create_user'), 403);

        $data = $this->validated($request, $hris, $editor, null);

        $user = new User;
        $user->forceFill(['hris_id' => $data['hris_id'], 'name' => $data['name']])->save();
        $user->syncRoles([$data['role']]);

        Alert::success(__('User created'));

        return to_route('administrator.users.index');
    }

    public function update(Request $request, User $user, HrisClient $hris, #[CurrentUser] User $editor): RedirectResponse
    {
        abort_unless($this->canEdit($editor, $user), 403);

        $data = $this->validated($request, $hris, $editor, $user);

        $user->forceFill(['hris_id' => $data['hris_id'], 'name' => $data['name']])->save();
        $user->syncRoles([$data['role']]);

        Alert::success(__('User saved'));

        return to_route('administrator.users.index');
    }

    /**
     * Only a super admin may change a super admin's account (v1 hid the
     * super_admin role from others, so they could not keep it on save).
     */
    private function canEdit(User $editor, User $user): bool
    {
        return $editor->can('update_user')
            && ($editor->hasRole(PermissionCatalog::SUPER_ADMIN) || ! $user->hasRole(PermissionCatalog::SUPER_ADMIN));
    }

    /**
     * v1 role select: every role, without super_admin unless the editor has it.
     *
     * @return list<string>
     */
    private function assignableRoles(User $editor): array
    {
        $roles = Role::query()->orderBy('name')->pluck('name')->all();

        if (! $editor->hasRole(PermissionCatalog::SUPER_ADMIN)) {
            $roles = array_filter($roles, fn (string $role): bool => $role !== PermissionCatalog::SUPER_ADMIN);
        }

        return array_values($roles);
    }

    /**
     * v1's employee picker: HRIS employees as "First Last", by HRIS id.
     * Null when HRIS cannot be reached.
     *
     * @return list<array{value: int|string, label: string}>|null
     */
    private function employeeOptions(): ?array
    {
        $employees = resolve(HrisClient::class)->employees();

        if ($employees === null) {
            return null;
        }

        $options = [];
        foreach ($employees as $employee) {
            if (is_array($employee) && isset($employee['id'])) {
                $options[] = ['value' => $employee['id'], 'label' => $this->employeeName($employee)];
            }
        }

        usort($options, fn (array $a, array $b): int => strcasecmp($a['label'], $b['label']));

        return $options;
    }

    /**
     * The edit / view modal (?edit=ID or ?view=ID).
     *
     * @return array{mode: 'edit'|'view', id: int, title: string, values: array{hris_id: int|null, name: string, role: string|null}}|null
     */
    private function dialog(Request $request, User $editor): ?array
    {
        foreach (['edit', 'view'] as $mode) {
            $key = $request->string($mode)->toString();

            if ($key === '') {
                continue;
            }

            $user = User::query()->with('roles:id,name')->findOrFail($key);
            $allowed = $mode === 'edit' ? $this->canEdit($editor, $user) : $editor->can('view_user');

            if (! $allowed) {
                return null;
            }

            /** @var string|null $role */
            $role = $user->roles->first()?->getAttribute('name');

            return [
                'mode' => $mode,
                'id' => (int) $user->getKey(),
                'title' => $user->name,
                'values' => ['hris_id' => $user->hris_id, 'name' => $user->name, 'role' => $role],
            ];
        }

        return null;
    }

    /**
     * v1 rules: HRIS ID required and unique; one role from the allowed list.
     * The name comes from the HRIS directory for that employee.
     *
     * @return array{hris_id: int, name: string, role: string}
     */
    private function validated(Request $request, HrisClient $hris, User $editor, ?User $user): array
    {
        /** @var array{hris_id: int|string, role: string} $data */
        $data = $request->validate([
            'hris_id' => ['required', 'integer', Rule::unique('users', 'hris_id')->ignore($user?->getKey())],
            'role' => ['required', 'string', Rule::in($this->assignableRoles($editor))],
        ], [], ['hris_id' => 'HRIS ID', 'role' => 'Role']);

        $hrisId = (int) $data['hris_id'];
        $lookup = $hris->lookupEmployee($hrisId);

        if ($lookup['employee'] !== null) {
            $name = $this->employeeName($lookup['employee']);
        } elseif (! $lookup['available'] && $user instanceof User && $user->hris_id === $hrisId) {
            // HRIS is down but the employee did not change: keep the name (role-only edit).
            $name = $user->name;
        } else {
            throw ValidationException::withMessages([
                'hris_id' => $lookup['available']
                    ? __('This employee was not found in HRIS.')
                    : __('HRIS cannot be reached right now. Please try again later.'),
            ]);
        }

        return ['hris_id' => $hrisId, 'name' => $name, 'role' => $data['role']];
    }

    /**
     * @param  array<string, mixed>  $employee
     */
    private function employeeName(array $employee): string
    {
        $first = $employee['firstName'] ?? '';
        $last = $employee['lastName'] ?? '';

        return trim((is_string($first) ? $first : '').' '.(is_string($last) ? $last : ''));
    }
}
