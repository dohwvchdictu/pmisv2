import { router, useForm, usePage } from '@inertiajs/react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { AdminDialog } from '@/components/admin/admin-dialog';
import { AdminPage } from '@/components/admin/admin-page';
import type { DataTableColumn } from '@/components/data-table';
import { DataTable } from '@/components/data-table';
import { PmisInput, PmisToggle } from '@/components/pmis/forms/pmis-fields';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { confirmAlert } from '@/lib/pmis-alert';
import { cn } from '@/lib/utils';
import type { Paginated, TableState } from '@/types';

type RoleRow = {
    id: number;
    name: string;
    guard_name: string;
    permissions_count: number;
    updated_at: string | null;
};

type Permission = { name: string; label: string };

type Matrix = {
    resources: { entity: string; label: string; permissions: Permission[] }[];
    pages: Permission[];
    custom: Permission[];
};

type Values = { name: string; guard_name: string; permissions: string[] };

type Props = {
    roles: Paginated<RoleRow>;
    table: TableState;
    abilities: { create: boolean; update: boolean; delete: boolean };
    matrix: Matrix;
    dialog: { mode: 'edit'; id: number; title: string; values: Values } | null;
};

const SUPER_ADMIN = 'super_admin';
const ROW_ACTION =
    'size-8 text-gray-500 hover:bg-emerald-50 hover:text-emerald-700 dark:text-neutral-300 dark:hover:bg-emerald-500/15 dark:hover:text-emerald-300';

/** Shield's role names in the list: Str::headline (super_admin -> Super Admin). */
function headline(value: string): string {
    return value
        .replace(/[_-]+/g, ' ')
        .replace(/([a-z])([A-Z])/g, '$1 $2')
        .split(' ')
        .filter(Boolean)
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' ');
}

function currentQuery(): Record<string, string> {
    return Object.fromEntries(new URLSearchParams(window.location.search));
}

function visitDialog(changes: Record<string, string | number>): void {
    const { edit: _edit, create: _create, ...rest } = currentQuery();

    router.get(
        window.location.pathname,
        { ...rest, ...changes },
        {
            only: ['dialog'],
            preserveState: true,
            preserveScroll: true,
            replace: true,
        },
    );
}

/**
 * Settings > Roles (v1 Filament Shield RoleResource): the roles list and the
 * role form with Shield's permission checkboxes.
 */
export default function RolesIndex({
    roles,
    table,
    abilities,
    matrix,
    dialog,
}: Props) {
    const { url } = usePage();
    const creating =
        abilities.create &&
        new URLSearchParams(url.split('?')[1] ?? '').has('create');

    const remove = async (row: RoleRow) => {
        const confirmed = await confirmAlert({
            title: `Delete ${headline(row.name)}?`,
            text: 'Users with this role lose its permissions. This cannot be undone.',
            confirmText: 'Delete',
            danger: true,
        });

        if (confirmed) {
            router.delete(`/administrator/shield/roles/${row.id}`, {
                preserveScroll: true,
            });
        }
    };

    const columns: DataTableColumn<RoleRow>[] = [
        {
            accessorKey: 'name',
            header: 'Name',
            enableSorting: true,
            cell: ({ row }) => (
                <span className="font-medium">
                    {headline(row.original.name)}
                </span>
            ),
        },
        {
            accessorKey: 'guard_name',
            header: 'Guard Name',
            cell: ({ row }) => (
                <Badge
                    variant="secondary"
                    className="bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200"
                >
                    {row.original.guard_name}
                </Badge>
            ),
        },
        {
            accessorKey: 'permissions_count',
            header: 'Permissions',
            enableSorting: true,
            cell: ({ row }) => (
                <Badge
                    variant="secondary"
                    className="bg-emerald-50 text-emerald-700 tabular-nums dark:bg-emerald-500/15 dark:text-emerald-300"
                >
                    {row.original.permissions_count}
                </Badge>
            ),
        },
        {
            accessorKey: 'updated_at',
            header: 'Updated At',
            enableSorting: true,
            cell: ({ row }) =>
                row.original.updated_at ?? (
                    <span className="text-gray-400">—</span>
                ),
        },
        {
            id: '__actions',
            header: '',
            cell: ({ row }) => (
                <div className="flex justify-end gap-1">
                    {abilities.update && (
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
                    {abilities.delete && row.original.name !== SUPER_ADMIN && (
                        <Button
                            variant="ghost"
                            size="icon"
                            className="size-8 text-gray-500 hover:bg-red-50 hover:text-red-600 dark:text-neutral-300 dark:hover:bg-red-500/15 dark:hover:text-red-300"
                            onClick={() => void remove(row.original)}
                            aria-label="Delete"
                            title="Delete"
                        >
                            <Trash2 className="size-4" />
                        </Button>
                    )}
                </div>
            ),
        },
    ];

    const close = () => visitDialog({});

    return (
        <AdminPage
            title="Roles"
            actions={
                abilities.create && (
                    <Button onClick={() => visitDialog({ create: 1 })}>
                        <Plus className="size-4" />
                        New Role
                    </Button>
                )
            }
        >
            <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5 dark:border-neutral-600 dark:bg-neutral-700">
                <DataTable
                    columns={columns}
                    rows={roles}
                    state={table}
                    only={['roles', 'table']}
                    searchPlaceholder="Search roles..."
                    getRowId={(row) => String(row.id)}
                />
            </div>

            {creating && !dialog && (
                <RoleDialog
                    mode="create"
                    title="New Role"
                    initial={{ name: '', guard_name: 'web', permissions: [] }}
                    matrix={matrix}
                    onClose={close}
                />
            )}

            {dialog && (
                <RoleDialog
                    key={dialog.id}
                    mode="edit"
                    id={dialog.id}
                    title={`Role: ${headline(dialog.title)}`}
                    initial={dialog.values}
                    matrix={matrix}
                    onClose={close}
                />
            )}
        </AdminPage>
    );
}

type Tab = 'resources' | 'pages' | 'custom';

function RoleDialog({
    mode,
    id,
    title,
    initial,
    matrix,
    onClose,
}: {
    mode: 'create' | 'edit';
    id?: number;
    title: string;
    initial: Values;
    matrix: Matrix;
    onClose: () => void;
}) {
    const form = useForm<Values>(initial);
    const [tab, setTab] = useState<Tab>('resources');

    const all = useMemo(
        () => [
            ...matrix.resources.flatMap((s) =>
                s.permissions.map((p) => p.name),
            ),
            ...matrix.pages.map((p) => p.name),
            ...matrix.custom.map((p) => p.name),
        ],
        [matrix],
    );

    const selected = new Set(form.data.permissions);
    const isSuperAdmin = form.data.name === SUPER_ADMIN;
    const allSelected = isSuperAdmin || all.every((name) => selected.has(name));

    const setPermissions = (names: Iterable<string>) =>
        form.setData('permissions', [...new Set(names)]);

    const toggle = (name: string, on: boolean) => {
        const next = new Set(selected);

        if (on) {
            next.add(name);
        } else {
            next.delete(name);
        }

        setPermissions(next);
    };

    const toggleMany = (names: string[], on: boolean) => {
        const next = new Set(selected);
        names.forEach((name) => (on ? next.add(name) : next.delete(name)));
        setPermissions(next);
    };

    const submit = () => {
        const options = { preserveScroll: true, onSuccess: () => onClose() };

        if (mode === 'create') {
            form.post('/administrator/shield/roles', options);
        } else {
            form.put(`/administrator/shield/roles/${id}`, options);
        }
    };

    const count = (names: string[]) =>
        isSuperAdmin
            ? names.length
            : names.filter((name) => selected.has(name)).length;

    const tabs: { key: Tab; label: string; names: string[] }[] = [
        {
            key: 'resources',
            label: 'Resources',
            names: matrix.resources.flatMap((s) =>
                s.permissions.map((p) => p.name),
            ),
        },
        {
            key: 'pages',
            label: 'Pages',
            names: matrix.pages.map((p) => p.name),
        },
        {
            key: 'custom',
            label: 'Custom Permissions',
            names: matrix.custom.map((p) => p.name),
        },
    ].filter((t) => t.names.length > 0) as {
        key: Tab;
        label: string;
        names: string[];
    }[];

    const checkbox = (permission: Permission) => (
        <label
            key={permission.name}
            className="flex cursor-pointer items-center gap-2 text-sm text-gray-700 dark:text-neutral-200"
        >
            <Checkbox
                checked={isSuperAdmin || selected.has(permission.name)}
                disabled={isSuperAdmin}
                onCheckedChange={(on) => toggle(permission.name, on === true)}
                className="data-[state=checked]:border-emerald-600 data-[state=checked]:bg-emerald-600"
            />
            {permission.label}
        </label>
    );

    return (
        <AdminDialog
            title={title}
            mode={mode}
            formId="role-form"
            processing={form.processing}
            scroll
            wide
            onClose={onClose}
        >
            <form
                id="role-form"
                onSubmit={(e) => {
                    e.preventDefault();
                    submit();
                }}
                className="space-y-5"
            >
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <PmisInput
                        id="name"
                        label="Name"
                        value={form.data.name}
                        onChange={(value) => form.setData('name', value)}
                        required
                        maxLength={255}
                        error={form.errors.name}
                    />
                    <PmisInput
                        id="guard_name"
                        label="Guard Name"
                        value={form.data.guard_name}
                        readOnly
                        helpText="PMIS has one guard."
                    />
                    <PmisToggle
                        id="select_all"
                        label="Select All"
                        checked={allSelected}
                        disabled={isSuperAdmin}
                        onChange={(on) => setPermissions(on ? all : [])}
                        helpText={
                            isSuperAdmin
                                ? 'super_admin always has every permission.'
                                : 'Enables/Disables all Permissions for this role'
                        }
                        colspan="col-span-1"
                    />
                </div>

                {form.errors.permissions && (
                    <p className="text-sm text-red-600">
                        {form.errors.permissions}
                    </p>
                )}

                <div>
                    <div
                        role="tablist"
                        className="flex flex-wrap gap-1 border-b border-gray-200 dark:border-neutral-600"
                    >
                        {tabs.map((t) => (
                            <button
                                key={t.key}
                                type="button"
                                role="tab"
                                aria-selected={tab === t.key}
                                onClick={() => setTab(t.key)}
                                className={cn(
                                    '-mb-px flex items-center gap-2 border-b-2 px-3 py-2 text-sm font-medium transition-colors',
                                    tab === t.key
                                        ? 'border-emerald-600 text-emerald-700 dark:text-emerald-300'
                                        : 'border-transparent text-gray-500 hover:text-gray-800 dark:text-neutral-400 dark:hover:text-neutral-100',
                                )}
                            >
                                {t.label}
                                <span className="rounded-full bg-gray-100 px-1.5 text-xs text-gray-600 tabular-nums dark:bg-neutral-600 dark:text-neutral-200">
                                    {count(t.names)}
                                </span>
                            </button>
                        ))}
                    </div>

                    <div className="pt-4">
                        {tab === 'resources' && (
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                                {matrix.resources.map((section) => {
                                    const names = section.permissions.map(
                                        (p) => p.name,
                                    );
                                    const sectionAll =
                                        isSuperAdmin ||
                                        names.every((name) =>
                                            selected.has(name),
                                        );

                                    return (
                                        <fieldset
                                            key={section.entity}
                                            className="rounded-xl border border-gray-200 p-3 dark:border-neutral-600"
                                        >
                                            <div className="mb-2 flex items-center justify-between gap-2">
                                                <legend className="text-sm font-semibold text-gray-900 dark:text-white">
                                                    {section.label}
                                                </legend>
                                                {!isSuperAdmin && (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            toggleMany(
                                                                names,
                                                                !sectionAll,
                                                            )
                                                        }
                                                        className="text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-300"
                                                    >
                                                        {sectionAll
                                                            ? 'Deselect all'
                                                            : 'Select all'}
                                                    </button>
                                                )}
                                            </div>
                                            <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
                                                {section.permissions.map(
                                                    checkbox,
                                                )}
                                            </div>
                                        </fieldset>
                                    );
                                })}
                            </div>
                        )}

                        {tab === 'pages' && (
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                {matrix.pages.map(checkbox)}
                            </div>
                        )}

                        {tab === 'custom' && (
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                {matrix.custom.map(checkbox)}
                            </div>
                        )}
                    </div>
                </div>
            </form>
        </AdminDialog>
    );
}
