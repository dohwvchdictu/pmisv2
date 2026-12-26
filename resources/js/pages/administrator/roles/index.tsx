import { router, useForm, usePage } from '@inertiajs/react';
import {
    IconChevronRight as ChevronRight,
    IconPencil as Pencil,
    IconPlus as Plus,
    IconSearch as Search,
    IconTrash as Trash2,
} from '@tabler/icons-react';
import { useMemo, useState } from 'react';
import { AdminDialog } from '@/components/admin/admin-dialog';
import { AdminPage } from '@/components/admin/admin-page';
import { headline } from '@/components/admin/headline';
import {
    ROW_ACTION,
    visitDialog,
    wantsCreate,
} from '@/components/admin/dialog-routing';
import type { DataTableColumn } from '@/components/data-table';
import { DataTable } from '@/components/data-table';
import { PmisInput, PmisToggle } from '@/components/pmis/forms/pmis-fields';
import { StatusBadge } from '@/components/pmis/status-badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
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
    abilities: {
        create: boolean;
        update: boolean;
        delete: boolean;
        superAdmin: boolean;
    };
    matrix: Matrix;
    dialog: { mode: 'edit'; id: number; title: string; values: Values } | null;
};

const SUPER_ADMIN = 'super_admin';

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
    const creating = abilities.create && wantsCreate(url);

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
                <StatusBadge tone="amber" dot={false}>
                    {row.original.guard_name}
                </StatusBadge>
            ),
        },
        {
            accessorKey: 'permissions_count',
            header: 'Permissions',
            enableSorting: true,
            cell: ({ row }) => (
                <StatusBadge
                    tone="emerald"
                    dot={false}
                    className="tabular-nums"
                >
                    {row.original.permissions_count}
                </StatusBadge>
            ),
        },
        {
            accessorKey: 'updated_at',
            header: 'Updated At',
            enableSorting: true,
            cell: ({ row }) =>
                row.original.updated_at ?? (
                    <span className="text-muted-foreground">—</span>
                ),
        },
        {
            id: '__actions',
            header: '',
            cell: ({ row }) => (
                <div className="flex justify-end gap-1">
                    {abilities.update &&
                        (abilities.superAdmin ||
                            row.original.name !== SUPER_ADMIN) && (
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
                            className="size-8 text-muted-foreground hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/15 dark:hover:text-red-300"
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

    const close = () => visitDialog();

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
            <DataTable
                columns={columns}
                rows={roles}
                state={table}
                only={['roles', 'table']}
                searchPlaceholder="Search roles..."
                getRowId={(row) => String(row.id)}
                emptyAction={
                    abilities.create ? (
                        <Button onClick={() => visitDialog({ create: 1 })}>
                            <Plus className="size-4" />
                            New Role
                        </Button>
                    ) : undefined
                }
            />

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
    const [search, setSearch] = useState('');
    // Resource cards start collapsed so a permission is quick to find.
    const [open, setOpen] = useState<Set<string>>(new Set());
    const toggleOpen = (entity: string) =>
        setOpen((current) => {
            const next = new Set(current);

            if (!next.delete(entity)) {
                next.add(entity);
            }

            return next;
        });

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

    // The permission search: a section whose name matches shows all of it.
    const term = search.trim().toLowerCase();
    const matches = (p: Permission) =>
        term === '' ||
        p.label.toLowerCase().includes(term) ||
        p.name.toLowerCase().includes(term);
    const shown = {
        resources: matrix.resources
            .map((section) => ({
                ...section,
                all: section.permissions.map((p) => p.name),
                permissions: section.label.toLowerCase().includes(term)
                    ? section.permissions
                    : section.permissions.filter(matches),
            }))
            .filter((section) => section.permissions.length > 0),
        pages: matrix.pages.filter(matches),
        custom: matrix.custom.filter(matches),
    };
    const shownCount =
        tab === 'resources'
            ? shown.resources.length
            : tab === 'pages'
              ? shown.pages.length
              : shown.custom.length;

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
            className="flex cursor-pointer items-center gap-2 text-sm text-foreground/80"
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
            wide
            // Ticking a permission off and on again reorders the list.
            dirty={
                form.data.name !== initial.name ||
                [...form.data.permissions].sort().join() !==
                    [...initial.permissions].sort().join()
            }
            onClose={onClose}
        >
            <form
                id="role-form"
                onSubmit={(e) => {
                    e.preventDefault();
                    submit();
                }}
                className="space-y-4"
            >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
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
                    {/* Search and tabs are fixed; only the list below scrolls. */}
                    <div className="space-y-3">
                        <div className="relative max-w-sm">
                            <Search
                                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                                aria-hidden="true"
                            />
                            <Input
                                type="search"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                onKeyDown={(e) => {
                                    // Enter must not submit the role form.
                                    if (e.key === 'Enter') {
                                        e.preventDefault();
                                    }
                                }}
                                placeholder="Find a permission..."
                                aria-label="Find a permission"
                                className="pl-9"
                            />
                        </div>
                        <div
                            role="tablist"
                            className="flex flex-wrap gap-1 border-b"
                        >
                            {tabs.map((t) => (
                                <button
                                    key={t.key}
                                    type="button"
                                    role="tab"
                                    aria-selected={tab === t.key}
                                    onClick={() => setTab(t.key)}
                                    className={cn(
                                        '-mb-px flex items-center gap-2 border-b-2 px-3 py-1.5 text-sm font-medium transition-colors',
                                        tab === t.key
                                            ? 'border-emerald-600 text-emerald-700 dark:text-emerald-300'
                                            : 'border-transparent text-muted-foreground hover:text-foreground',
                                    )}
                                >
                                    {t.label}
                                    <span className="rounded-full bg-muted px-1.5 text-xs text-muted-foreground tabular-nums">
                                        {count(t.names)}
                                    </span>
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="pmis-scrollbar mt-4 max-h-[calc(90dvh-27rem)] min-h-48 overflow-y-auto pr-1">
                        {term !== '' && shownCount === 0 && (
                            <p className="rounded-xl border border-dashed p-5 text-center text-sm text-muted-foreground">
                                No permissions match "{search.trim()}".
                            </p>
                        )}

                        {tab === 'resources' && (
                            <>
                                {term === '' && shown.resources.length > 0 && (
                                    <div className="mb-3 flex justify-end gap-3 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                                        <button
                                            type="button"
                                            className="hover:underline"
                                            onClick={() =>
                                                setOpen(
                                                    new Set(
                                                        matrix.resources.map(
                                                            (s) => s.entity,
                                                        ),
                                                    ),
                                                )
                                            }
                                        >
                                            Expand all
                                        </button>
                                        <button
                                            type="button"
                                            className="hover:underline"
                                            onClick={() => setOpen(new Set())}
                                        >
                                            Collapse all
                                        </button>
                                    </div>
                                )}
                                <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-2">
                                    {shown.resources.map((section) => {
                                        const names = section.permissions.map(
                                            (p) => p.name,
                                        );
                                        const sectionAll =
                                            isSuperAdmin ||
                                            names.every((name) =>
                                                selected.has(name),
                                            );
                                        // Collapsed by default; a search opens what it finds.
                                        const expanded =
                                            term !== '' ||
                                            open.has(section.entity);

                                        return (
                                            <div
                                                key={section.entity}
                                                role="group"
                                                aria-label={section.label}
                                                className="rounded-xl border p-3"
                                            >
                                                <div className="flex items-center justify-between gap-2">
                                                    <button
                                                        type="button"
                                                        aria-expanded={expanded}
                                                        onClick={() =>
                                                            toggleOpen(
                                                                section.entity,
                                                            )
                                                        }
                                                        className="flex min-w-0 flex-1 items-center gap-2 text-left text-sm font-semibold text-foreground"
                                                    >
                                                        <ChevronRight
                                                            className={cn(
                                                                'size-4 shrink-0 text-muted-foreground transition-transform',
                                                                expanded &&
                                                                    'rotate-90',
                                                            )}
                                                            aria-hidden="true"
                                                        />
                                                        <span className="truncate">
                                                            {section.label}
                                                        </span>
                                                        <span className="rounded-full bg-muted px-1.5 text-xs font-normal text-muted-foreground tabular-nums">
                                                            {count(section.all)}
                                                            /
                                                            {section.all.length}
                                                        </span>
                                                    </button>
                                                    {!isSuperAdmin && (
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                toggleMany(
                                                                    names,
                                                                    !sectionAll,
                                                                )
                                                            }
                                                            className="text-xs font-medium whitespace-nowrap text-emerald-700 hover:underline dark:text-emerald-300"
                                                        >
                                                            {sectionAll
                                                                ? 'Deselect all'
                                                                : 'Select all'}
                                                        </button>
                                                    )}
                                                </div>
                                                {expanded && (
                                                    <div className="mt-3 grid grid-cols-1 gap-x-3 gap-y-1.5 sm:grid-cols-2">
                                                        {section.permissions.map(
                                                            checkbox,
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            </>
                        )}

                        {tab === 'pages' && (
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                {shown.pages.map(checkbox)}
                            </div>
                        )}

                        {tab === 'custom' && (
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                {shown.custom.map(checkbox)}
                            </div>
                        )}
                    </div>
                </div>
            </form>
        </AdminDialog>
    );
}
