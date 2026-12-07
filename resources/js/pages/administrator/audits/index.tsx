import { router, usePoll } from '@inertiajs/react';
import type { LucideIcon } from 'lucide-react';
import {
    ChevronDown,
    Clock,
    Columns3,
    Eye,
    Pencil,
    PlusCircle,
    RefreshCw,
    RotateCw,
    Trash2,
    User,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useState } from 'react';
import { AdminDialog } from '@/components/admin/admin-dialog';
import { AdminPage } from '@/components/admin/admin-page';
import type { DataTableColumn } from '@/components/data-table';
import { DataTable } from '@/components/data-table';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuCheckboxItem,
    DropdownMenuContent,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import type { Paginated, TableState } from '@/types';

type AuditRow = {
    id: number;
    user: string;
    event: string;
    model: string;
    auditable_id: string;
    browser: string;
    created_at: string | null;
};

type Option = { value: string; label: string };

type Details = {
    id: number;
    user: string;
    event: string;
    created_at: string | null;
    model: string;
    auditable_id: string;
    ip_address: string | null;
    browser: string;
    user_agent: string | null;
    url: string | null;
    changes: { field: string; old: string | null; new: string | null }[];
    old_json: string;
    new_json: string;
};

type TabKey =
    | 'all'
    | 'today'
    | 'this_week'
    | 'this_month'
    | 'created'
    | 'updated'
    | 'deleted';

type Props = {
    audits: Paginated<AuditRow>;
    table: TableState;
    tab: TabKey;
    tabs: Record<TabKey, number>;
    options: { events: Option[]; models: Option[]; users: Option[] };
    dialog: Details | null;
};

const TABS: { key: TabKey; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'today', label: 'Today' },
    { key: 'this_week', label: 'This Week' },
    { key: 'this_month', label: 'This Month' },
    { key: 'created', label: 'Created' },
    { key: 'updated', label: 'Updated' },
    { key: 'deleted', label: 'Deleted' },
];

/** v1's action badges: colour, icon and label per event. */
const EVENTS: Record<string, { className: string; icon: LucideIcon }> = {
    created: {
        className:
            'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/15 dark:text-emerald-300',
        icon: PlusCircle,
    },
    updated: {
        className:
            'bg-amber-50 text-amber-800 ring-amber-600/20 dark:bg-amber-500/15 dark:text-amber-200',
        icon: Pencil,
    },
    deleted: {
        className:
            'bg-red-50 text-red-700 ring-red-600/20 dark:bg-red-500/15 dark:text-red-300',
        icon: Trash2,
    },
    restored: {
        className:
            'bg-sky-50 text-sky-700 ring-sky-600/20 dark:bg-sky-500/15 dark:text-sky-300',
        icon: RotateCw,
    },
};

const OPTIONAL_COLUMNS = [
    { key: 'auditable_id', label: 'Record ID' },
    { key: 'browser', label: 'Browser' },
];

function EventBadge({ event }: { event: string }) {
    const style = EVENTS[event];
    const Icon = style?.icon;

    return (
        <span
            className={cn(
                'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ring-1',
                style?.className ??
                    'bg-gray-100 text-gray-700 ring-gray-500/20 dark:bg-neutral-600 dark:text-neutral-200',
            )}
        >
            {Icon && <Icon className="size-3.5" aria-hidden="true" />}
            {event}
        </span>
    );
}

function currentQuery(): Record<string, string> {
    return Object.fromEntries(new URLSearchParams(window.location.search));
}

function visitDialog(changes: Record<string, string | number>): void {
    const { view: _view, ...rest } = currentQuery();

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
 * Settings > Audit Trail (v1 Filament AuditResource): read-only list of every
 * recorded change with v1's tabs, filters and details view.
 */
export default function AuditsIndex({
    audits,
    table,
    tab,
    tabs,
    options,
    dialog,
}: Props) {
    const [hidden, setHidden] = useState<string[]>(
        OPTIONAL_COLUMNS.map((c) => c.key),
    );

    // v1 refreshed the list every 30 seconds.
    usePoll(30_000, { only: ['audits', 'tabs'] });

    const visit = (filter: Record<string, string>) =>
        router.get(
            window.location.pathname,
            {
                filter,
                sort: table.sort,
                per_page: table.per_page,
                page: 1,
            },
            {
                only: ['audits', 'table', 'tab', 'tabs'],
                preserveState: true,
                preserveScroll: true,
                replace: true,
            },
        );

    const setTab = (key: TabKey) => {
        const { tab: _tab, ...rest } = table.filter;
        visit(key === 'all' ? rest : { ...rest, tab: key });
    };

    const allColumns: (DataTableColumn<AuditRow> & { key: string })[] = [
        {
            key: 'id',
            accessorKey: 'id',
            header: 'ID',
            enableSorting: true,
        },
        {
            key: 'user',
            accessorKey: 'user',
            header: 'User',
            cell: ({ row }) => (
                <span className="inline-flex items-center gap-1.5">
                    <User
                        className="size-4 text-emerald-600 dark:text-emerald-300"
                        aria-hidden="true"
                    />
                    {row.original.user}
                </span>
            ),
        },
        {
            key: 'event',
            accessorKey: 'event',
            header: 'Action',
            enableSorting: true,
            cell: ({ row }) => <EventBadge event={row.original.event} />,
        },
        {
            key: 'auditable_type',
            accessorKey: 'model',
            id: 'auditable_type',
            header: 'Model',
            enableSorting: true,
            cell: ({ row }) => (
                <span className="block leading-tight">
                    <span className="block font-medium">
                        {row.original.model}
                    </span>
                    <span className="block text-xs text-gray-500 dark:text-neutral-400">
                        ID: {row.original.auditable_id}
                    </span>
                </span>
            ),
        },
        {
            key: 'auditable_id',
            accessorKey: 'auditable_id',
            header: 'Record ID',
            enableSorting: true,
        },
        {
            key: 'browser',
            accessorKey: 'browser',
            header: 'Browser',
        },
        {
            key: 'created_at',
            accessorKey: 'created_at',
            header: 'Date & Time',
            enableSorting: true,
            cell: ({ row }) => (
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                    <Clock
                        className="size-4 text-gray-400"
                        aria-hidden="true"
                    />
                    {row.original.created_at}
                </span>
            ),
        },
        {
            key: '__actions',
            id: '__actions',
            header: '',
            cell: ({ row }) => (
                <div className="flex justify-end">
                    <Button
                        variant="ghost"
                        size="sm"
                        className="text-gray-600 hover:bg-emerald-50 hover:text-emerald-700 dark:text-neutral-300 dark:hover:bg-emerald-500/15 dark:hover:text-emerald-300"
                        onClick={() => visitDialog({ view: row.original.id })}
                    >
                        <Eye className="size-4" />
                        View Details
                    </Button>
                </div>
            ),
        },
    ];

    const columns = allColumns.filter((c) => !hidden.includes(c.key));

    return (
        <AdminPage
            title="Audit Trail"
            actions={
                <>
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="outline">
                                <Columns3 className="size-4" />
                                Columns
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                            <DropdownMenuLabel>Show columns</DropdownMenuLabel>
                            <DropdownMenuSeparator />
                            {OPTIONAL_COLUMNS.map((column) => (
                                <DropdownMenuCheckboxItem
                                    key={column.key}
                                    checked={!hidden.includes(column.key)}
                                    onCheckedChange={(on) =>
                                        setHidden((current) =>
                                            on
                                                ? current.filter(
                                                      (k) => k !== column.key,
                                                  )
                                                : [...current, column.key],
                                        )
                                    }
                                    onSelect={(e) => e.preventDefault()}
                                >
                                    {column.label}
                                </DropdownMenuCheckboxItem>
                            ))}
                        </DropdownMenuContent>
                    </DropdownMenu>
                    <Button
                        variant="outline"
                        onClick={() =>
                            router.reload({ only: ['audits', 'tabs'] })
                        }
                    >
                        <RefreshCw className="size-4" />
                        Refresh
                    </Button>
                </>
            }
        >
            {/* v1 tabs with their counts */}
            <div
                role="tablist"
                className="flex flex-wrap gap-1 rounded-xl border border-gray-200 bg-white p-1 shadow-sm dark:border-neutral-600 dark:bg-neutral-700"
            >
                {TABS.map((t) => (
                    <button
                        key={t.key}
                        type="button"
                        role="tab"
                        aria-selected={tab === t.key}
                        onClick={() => setTab(t.key)}
                        className={cn(
                            'inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                            tab === t.key
                                ? 'bg-emerald-600 text-white'
                                : 'text-gray-600 hover:bg-gray-100 dark:text-neutral-300 dark:hover:bg-neutral-600',
                        )}
                    >
                        {t.label}
                        <span
                            className={cn(
                                'rounded-full px-1.5 text-xs tabular-nums',
                                tab === t.key
                                    ? 'bg-white/20'
                                    : 'bg-gray-100 text-gray-600 dark:bg-neutral-600 dark:text-neutral-200',
                            )}
                        >
                            {(tabs[t.key] ?? 0).toLocaleString()}
                        </span>
                    </button>
                ))}
            </div>

            <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5 dark:border-neutral-600 dark:bg-neutral-700">
                <DataTable
                    columns={columns}
                    rows={audits}
                    state={table}
                    only={['audits', 'table', 'tab', 'tabs']}
                    searchPlaceholder="Search ID, user, model..."
                    getRowId={(row) => String(row.id)}
                    toolbar={({ state, setFilter }) => (
                        <>
                            <MultiFilter
                                label="Action"
                                options={options.events}
                                value={state.filter.event}
                                onChange={(v) => setFilter('event', v)}
                            />
                            <MultiFilter
                                label="Model Type"
                                options={options.models}
                                value={state.filter.model}
                                onChange={(v) => setFilter('model', v)}
                            />
                            <MultiFilter
                                label="User"
                                options={options.users}
                                value={state.filter.user}
                                onChange={(v) => setFilter('user', v)}
                            />
                            <DateFilter
                                label="From Date"
                                value={state.filter.from}
                                onChange={(v) => setFilter('from', v)}
                            />
                            <DateFilter
                                label="Until Date"
                                value={state.filter.until}
                                onChange={(v) => setFilter('until', v)}
                            />
                        </>
                    )}
                />
            </div>

            {dialog && (
                <AuditDialog
                    key={dialog.id}
                    details={dialog}
                    onClose={() =>
                        router.get(
                            window.location.pathname,
                            (({ view: _view, ...rest }) => rest)(
                                currentQuery(),
                            ),
                            {
                                only: ['dialog'],
                                preserveState: true,
                                preserveScroll: true,
                                replace: true,
                            },
                        )
                    }
                />
            )}
        </AdminPage>
    );
}

/** v1 SelectFilter ->multiple(): the chosen values, comma-separated in the URL. */
function MultiFilter({
    label,
    options,
    value,
    onChange,
}: {
    label: string;
    options: Option[];
    value: string | undefined;
    onChange: (value: string | null) => void;
}) {
    const selected = value ? value.split(',') : [];

    const toggle = (option: string, on: boolean) => {
        const next = on
            ? [...selected, option]
            : selected.filter((v) => v !== option);
        onChange(next.length > 0 ? next.join(',') : null);
    };

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button
                    variant="outline"
                    className={cn(
                        'font-normal',
                        selected.length > 0 &&
                            'border-emerald-500 text-emerald-700 dark:text-emerald-300',
                    )}
                >
                    {label}
                    {selected.length > 0 && (
                        <span className="rounded-full bg-emerald-600 px-1.5 text-xs text-white">
                            {selected.length}
                        </span>
                    )}
                    <ChevronDown className="size-4 opacity-60" />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
                align="start"
                className="pmis-scrollbar max-h-80 overflow-y-auto"
            >
                {options.length === 0 && (
                    <p className="px-2 py-1.5 text-sm text-gray-500">
                        No options
                    </p>
                )}
                {options.map((option) => (
                    <DropdownMenuCheckboxItem
                        key={option.value}
                        checked={selected.includes(option.value)}
                        onCheckedChange={(on) => toggle(option.value, on)}
                        onSelect={(e) => e.preventDefault()}
                    >
                        {option.label}
                    </DropdownMenuCheckboxItem>
                ))}
                {selected.length > 0 && (
                    <>
                        <DropdownMenuSeparator />
                        <button
                            type="button"
                            onClick={() => onChange(null)}
                            className="w-full px-2 py-1.5 text-left text-sm text-emerald-700 hover:underline dark:text-emerald-300"
                        >
                            Clear
                        </button>
                    </>
                )}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

function DateFilter({
    label,
    value,
    onChange,
}: {
    label: string;
    value: string | undefined;
    onChange: (value: string | null) => void;
}) {
    return (
        <label className="inline-flex items-center gap-1.5 text-sm text-gray-600 dark:text-neutral-300">
            <span className="whitespace-nowrap">{label}</span>
            <input
                type="date"
                value={value ?? ''}
                onChange={(e) => onChange(e.target.value || null)}
                className="h-9 rounded-md border border-input bg-transparent px-2 text-sm dark:[color-scheme:dark]"
            />
        </label>
    );
}

function AuditDialog({
    details,
    onClose,
}: {
    details: Details;
    onClose: () => void;
}) {
    const info: { label: string; value: ReactNode; wide?: boolean }[] = [
        { label: 'User', value: details.user },
        { label: 'Action', value: <EventBadge event={details.event} /> },
        { label: 'Date & Time', value: details.created_at ?? 'N/A' },
        { label: 'Model', value: details.model },
        { label: 'Record ID', value: details.auditable_id },
        { label: 'IP Address', value: details.ip_address ?? 'N/A' },
        {
            label: 'Browser',
            value: (
                <span title={details.user_agent ?? undefined}>
                    {details.browser}
                </span>
            ),
        },
        {
            label: 'URL',
            value: <span className="break-all">{details.url ?? 'N/A'}</span>,
            wide: true,
        },
    ];

    return (
        <AdminDialog
            title={`Audit #${details.id}`}
            description="Who changed what, and when."
            mode="view"
            formId="audit-details"
            scroll
            wide
            onClose={onClose}
        >
            <div className="space-y-6">
                <section>
                    <h3 className="mb-3 border-b border-emerald-100 pb-2 text-sm font-semibold text-emerald-700 dark:border-emerald-500/20 dark:text-emerald-300">
                        Audit Information
                    </h3>
                    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-3">
                        {info.map((item) => (
                            <div
                                key={item.label}
                                className={cn(item.wide && 'sm:col-span-3')}
                            >
                                <dt className="text-xs font-medium text-gray-500 dark:text-neutral-400">
                                    {item.label}
                                </dt>
                                <dd className="mt-0.5 text-sm text-gray-900 dark:text-white">
                                    {item.value}
                                </dd>
                            </div>
                        ))}
                    </dl>
                </section>

                {details.changes.length > 0 && (
                    <section>
                        <h3 className="mb-1 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                            Field Changes
                        </h3>
                        <p className="mb-3 text-xs text-gray-500 dark:text-neutral-400">
                            Before and after values for modified fields
                        </p>
                        <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-neutral-600">
                            <table className="min-w-full divide-y divide-gray-200 text-sm dark:divide-neutral-600">
                                <thead className="bg-gray-50 dark:bg-neutral-800/60">
                                    <tr>
                                        {[
                                            'Field',
                                            'Old Value',
                                            'New Value',
                                        ].map((h) => (
                                            <th
                                                key={h}
                                                className="px-4 py-2 text-left text-xs font-semibold text-gray-600 dark:text-neutral-300"
                                            >
                                                {h}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100 dark:divide-neutral-700">
                                    {details.changes.map((change) => (
                                        <tr key={change.field}>
                                            <td className="px-4 py-2 font-medium whitespace-nowrap text-gray-900 dark:text-white">
                                                {change.field}
                                            </td>
                                            <td className="px-4 py-2">
                                                <Value
                                                    value={change.old}
                                                    className="bg-red-100 text-red-800 dark:bg-red-900/60 dark:text-red-200"
                                                />
                                            </td>
                                            <td className="px-4 py-2">
                                                <Value
                                                    value={change.new}
                                                    className="bg-green-100 text-green-800 dark:bg-green-900/60 dark:text-green-200"
                                                />
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </section>
                )}

                <details className="group rounded-xl border border-gray-200 dark:border-neutral-600">
                    <summary className="cursor-pointer px-4 py-2.5 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                        Raw Data
                        <span className="ml-2 text-xs font-normal text-gray-500 dark:text-neutral-400">
                            JSON representation of the audit data
                        </span>
                    </summary>
                    <div className="grid grid-cols-1 gap-3 border-t border-gray-200 p-4 sm:grid-cols-2 dark:border-neutral-600">
                        {[
                            ['Old Values (JSON)', details.old_json],
                            ['New Values (JSON)', details.new_json],
                        ].map(([label, json]) => (
                            <div key={label}>
                                <p className="mb-1 text-xs font-medium text-gray-500 dark:text-neutral-400">
                                    {label}
                                </p>
                                <pre className="pmis-scrollbar max-h-64 overflow-auto rounded-lg bg-gray-50 p-3 text-xs dark:bg-neutral-800">
                                    {json}
                                </pre>
                            </div>
                        ))}
                    </div>
                </details>
            </div>
        </AdminDialog>
    );
}

function Value({
    value,
    className,
}: {
    value: string | null;
    className: string;
}) {
    if (value === null) {
        return <span className="text-gray-400 italic">N/A</span>;
    }

    return (
        <span
            className={cn(
                'inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium break-all',
                className,
            )}
        >
            {value}
        </span>
    );
}
