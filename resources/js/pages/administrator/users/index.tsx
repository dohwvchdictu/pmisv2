import { router, useForm, usePage } from '@inertiajs/react';
import { Eye, Pencil, Plus } from 'lucide-react';
import { useEffect } from 'react';
import { AdminDialog } from '@/components/admin/admin-dialog';
import { AdminPage } from '@/components/admin/admin-page';
import type { DataTableColumn } from '@/components/data-table';
import { DataTable } from '@/components/data-table';
import { PmisInput } from '@/components/pmis/forms/pmis-fields';
import type { SelectOption } from '@/components/pmis/forms/pmis-select';
import { PmisSelect } from '@/components/pmis/forms/pmis-select';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import type { Paginated, TableState } from '@/types';

type UserRow = {
    id: number;
    hris_id: number | null;
    name: string;
    roles: string[];
};

type Values = { hris_id: number | null; name: string; role: string | null };

type Props = {
    users: Paginated<UserRow>;
    table: TableState;
    roles: string[];
    abilities: { create: boolean; update: boolean; view: boolean };
    isSuperAdmin: boolean;
    assignableRoles: string[];
    /** HRIS employees; undefined until a modal asks, null when HRIS is down. */
    employees?: SelectOption[] | null;
    dialog: {
        mode: 'edit' | 'view';
        id: number;
        title: string;
        values: Values;
    } | null;
};

const ALL_ROLES = '__all__';
const SUPER_ADMIN = 'super_admin';
const ROW_ACTION =
    'size-8 text-gray-500 hover:bg-emerald-50 hover:text-emerald-700 dark:text-neutral-300 dark:hover:bg-emerald-500/15 dark:hover:text-emerald-300';

function currentQuery(): Record<string, string> {
    return Object.fromEntries(new URLSearchParams(window.location.search));
}

function withoutDialog(query: Record<string, string>): Record<string, string> {
    const { edit: _edit, view: _view, create: _create, ...rest } = query;

    return rest;
}

function visitDialog(changes: Record<string, string | number>): void {
    router.get(
        window.location.pathname,
        { ...withoutDialog(currentQuery()), ...changes },
        {
            only: ['dialog'],
            preserveState: true,
            preserveScroll: true,
            replace: true,
        },
    );
}

/**
 * Settings > Users (v1 Filament UserResource): HRIS ID, Name and Roles;
 * create / edit / view in a modal with v1's three fields.
 */
export default function UsersIndex({
    users,
    table,
    roles,
    abilities,
    isSuperAdmin,
    assignableRoles,
    employees,
    dialog,
}: Props) {
    // ?create=1 (also v1's /users/create URL, which redirects here).
    const { url } = usePage();
    const creating =
        abilities.create &&
        new URLSearchParams(url.split('?')[1] ?? '').has('create');

    // A super admin's account can only be changed by a super admin (as in v1,
    // where the super_admin role was hidden from everyone else).
    const canEditRow = (row: UserRow) =>
        abilities.update && (isSuperAdmin || !row.roles.includes(SUPER_ADMIN));

    const columns: DataTableColumn<UserRow>[] = [
        {
            accessorKey: 'hris_id',
            header: 'HRIS ID',
            cell: ({ row }) =>
                row.original.hris_id ?? (
                    <span className="text-gray-400">—</span>
                ),
        },
        {
            accessorKey: 'name',
            header: 'Name',
            enableSorting: true,
            cell: ({ row }) => (
                <span className="font-medium">{row.original.name}</span>
            ),
        },
        {
            id: 'roles',
            header: 'Roles',
            cell: ({ row }) => (
                <div className="flex flex-wrap gap-1">
                    {row.original.roles.map((role) => (
                        <Badge
                            key={role}
                            variant="secondary"
                            className="bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                        >
                            {role}
                        </Badge>
                    ))}
                </div>
            ),
        },
        {
            id: '__actions',
            header: '',
            cell: ({ row }) => (
                <div className="flex justify-end gap-1">
                    {abilities.view && (
                        <Button
                            variant="ghost"
                            size="icon"
                            className={ROW_ACTION}
                            onClick={() =>
                                visitDialog({ view: row.original.id })
                            }
                            aria-label="View"
                            title="View"
                        >
                            <Eye className="size-4" />
                        </Button>
                    )}
                    {canEditRow(row.original) && (
                        <Button
                            variant="ghost"
                            size="icon"
                            className={ROW_ACTION}
                            onClick={() =>
                                visitDialog({ edit: row.original.id })
                            }
                            aria-label="Edit"
                            title="Edit"
                        >
                            <Pencil className="size-4" />
                        </Button>
                    )}
                </div>
            ),
        },
    ];

    const close = () => visitDialog({});

    return (
        <AdminPage
            title="Users"
            actions={
                abilities.create && (
                    <Button onClick={() => visitDialog({ create: 1 })}>
                        <Plus className="size-4" />
                        New User
                    </Button>
                )
            }
        >
            <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5 dark:border-neutral-600 dark:bg-neutral-700">
                <DataTable
                    columns={columns}
                    rows={users}
                    state={table}
                    only={['users', 'table']}
                    searchPlaceholder="Search name or email..."
                    getRowId={(row) => String(row.id)}
                    toolbar={({ state, setFilter }) => (
                        <Select
                            value={state.filter.role ?? ALL_ROLES}
                            onValueChange={(value) =>
                                setFilter(
                                    'role',
                                    value === ALL_ROLES ? null : value,
                                )
                            }
                        >
                            <SelectTrigger
                                className="w-[200px]"
                                aria-label="Role filter"
                            >
                                <SelectValue placeholder="All roles" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value={ALL_ROLES}>
                                    All roles
                                </SelectItem>
                                {roles.map((role) => (
                                    <SelectItem key={role} value={role}>
                                        {role}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    )}
                />
            </div>

            {creating && !dialog && (
                <UserDialog
                    mode="create"
                    title="New User"
                    initial={{ hris_id: null, name: '', role: null }}
                    assignableRoles={assignableRoles}
                    employees={employees}
                    onClose={close}
                />
            )}

            {dialog && (
                <UserDialog
                    key={`${dialog.mode}-${dialog.id}`}
                    mode={dialog.mode}
                    id={dialog.id}
                    title={`User: ${dialog.title}`}
                    initial={dialog.values}
                    assignableRoles={assignableRoles}
                    employees={employees}
                    onClose={close}
                />
            )}
        </AdminPage>
    );
}

function UserDialog({
    mode,
    id,
    title,
    initial,
    assignableRoles,
    employees,
    onClose,
}: {
    mode: 'create' | 'edit' | 'view';
    id?: number;
    title: string;
    initial: Values;
    assignableRoles: string[];
    employees: Props['employees'];
    onClose: () => void;
}) {
    const readOnly = mode === 'view';
    const form = useForm<{ hris_id: number | null; role: string | null }>({
        hris_id: initial.hris_id,
        role: initial.role,
    });

    // v1 loaded the HRIS employee list for the picker; fetch it once per page.
    useEffect(() => {
        if (!readOnly && employees === undefined) {
            router.reload({ only: ['employees'] });
        }
    }, [readOnly, employees]);

    // Keep the current employee selectable even if HRIS no longer lists them.
    const employeeOptions: SelectOption[] = [...(employees ?? [])];
    if (
        initial.hris_id !== null &&
        !employeeOptions.some(
            (o) => String(o.value) === String(initial.hris_id),
        )
    ) {
        employeeOptions.unshift({
            value: initial.hris_id,
            label: initial.name,
        });
    }

    // The viewed user's own role is shown even when it is not assignable.
    const roleOptions: SelectOption[] = [
        ...new Set([
            ...assignableRoles,
            ...(readOnly && initial.role ? [initial.role] : []),
        ]),
    ].map((role) => ({ value: role, label: role }));

    const submit = () => {
        const options = { preserveScroll: true, onSuccess: () => onClose() };

        if (mode === 'create') {
            form.post('/administrator/users', options);
        } else {
            form.put(`/administrator/users/${id}`, options);
        }
    };

    const hrisDown = !readOnly && employees === null;

    return (
        <AdminDialog
            title={title}
            mode={mode}
            formId="user-form"
            autoFocus={false}
            processing={form.processing}
            onClose={onClose}
        >
            <form
                id="user-form"
                onSubmit={(e) => {
                    e.preventDefault();
                    submit();
                }}
                className="space-y-4"
            >
                {hrisDown && (
                    <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                        HRIS cannot be reached right now, so the employee list
                        is unavailable. You can still change the role.
                    </p>
                )}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <PmisSelect
                        id="employee"
                        label="Employee Name"
                        value={form.data.hris_id}
                        onChange={(value) =>
                            form.setData(
                                'hris_id',
                                value === null || value === ''
                                    ? null
                                    : Number(value),
                            )
                        }
                        options={employeeOptions}
                        required
                        viewOnly={readOnly}
                        colspan="sm:col-span-2"
                        error={form.errors.hris_id}
                    />
                    <PmisInput
                        id="hris_id"
                        label="HRIS ID"
                        value={form.data.hris_id ?? ''}
                        required
                        readOnly
                        viewOnly={readOnly}
                        helpText={
                            readOnly
                                ? undefined
                                : 'Filled in from the employee.'
                        }
                    />
                    <PmisSelect
                        id="role"
                        label="Role"
                        value={form.data.role}
                        onChange={(value) =>
                            form.setData(
                                'role',
                                value === null || value === ''
                                    ? null
                                    : String(value),
                            )
                        }
                        options={roleOptions}
                        required
                        viewOnly={readOnly}
                        colspan="sm:col-span-3"
                        error={form.errors.role}
                    />
                </div>

                {!readOnly && employees === undefined && (
                    <p className="text-xs text-gray-500 dark:text-neutral-400">
                        Loading employees from HRIS…
                    </p>
                )}
            </form>
        </AdminDialog>
    );
}
