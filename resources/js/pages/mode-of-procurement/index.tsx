import { Head, Link } from '@inertiajs/react';
import {
    CheckCircle2,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    ClipboardCheck,
    Filter,
    MoreVertical,
    Pencil,
    X,
    XCircle,
} from 'lucide-react';
import { useState } from 'react';
import type { DataTableApi, DataTableColumn } from '@/components/data-table';
import { DataTable } from '@/components/data-table';
import { PmisSearchableSelect } from '@/components/pmis/forms/pmis-select';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useCan } from '@/hooks/use-can';
import { cn } from '@/lib/utils';
import type { Paginated, TableState } from '@/types';

type Item = {
    prItemID: string;
    item_no: string | null;
    description: string | null;
    ib_number: string | null;
    mode: string | null;
    status: string | null;
    amount: string;
};

type Row = {
    procID: string;
    pr_number: string | null;
    procurement_program_project: string | null;
    procurement_type: 'perLot' | 'perItem';
    bac_category: string;
    ib_number: string | null;
    mode: string | null;
    status: string | null;
    cluster: string | null;
    category: string | null;
    early_procurement: boolean;
    fund_source: string;
    abc: string;
    items: Item[];
};

type Option = { value: string; label: string };

type Props = {
    procurements: Paginated<Row>;
    table: TableState;
    options: {
        bac_types: Option[];
        categories: Option[];
        ib_numbers: Option[];
        modes: Option[];
    };
};

const ITEMS_PER_PAGE = 10;

function Muted({ children }: { children: string }) {
    return (
        <span className="text-xs text-gray-500 italic dark:text-gray-400">
            {children}
        </span>
    );
}

function Ib({ value }: { value: string | null }) {
    return value ? (
        <span className="inline-flex items-center rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-1 font-mono text-xs font-semibold whitespace-nowrap text-indigo-700 dark:border-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300">
            {value}
        </span>
    ) : (
        <Muted>N/A</Muted>
    );
}

function Mode({ value }: { value: string | null }) {
    return value ? (
        <span className="inline-flex items-center rounded-lg border border-blue-300 bg-blue-100 px-3 py-1.5 text-xs font-semibold text-blue-800 dark:border-blue-700 dark:bg-blue-900/40 dark:text-blue-200">
            {value}
        </span>
    ) : (
        <Muted>No Mode</Muted>
    );
}

/** v1: green for SUCCESSFUL / COMPLETED, red for any other result. */
function Status({ value }: { value: string | null }) {
    if (!value) {
        return <Muted>Pending</Muted>;
    }
    const ok = ['SUCCESSFUL', 'COMPLETED'].includes(value.toUpperCase());

    return (
        <span
            className={cn(
                'inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold',
                ok
                    ? 'border-green-300 bg-green-100 text-green-800 dark:border-green-700 dark:bg-green-900/40 dark:text-green-200'
                    : 'border-red-300 bg-red-100 text-red-800 dark:border-red-700 dark:bg-red-900/40 dark:text-red-200',
            )}
        >
            {ok ? (
                <CheckCircle2 className="size-3" />
            ) : (
                <XCircle className="size-3" />
            )}
            {value}
        </span>
    );
}

/** v1 ModeOfProcurementIndexPage. */
export default function ModeOfProcurementIndex({
    procurements,
    table,
    options,
}: Props) {
    const can = useCan();
    const [expanded, setExpanded] = useState<string | null>(null);
    // v1 keeps the selection across pages; Per Lot PRs only.
    const [selected, setSelected] = useState<Row[]>([]);
    const listQuery =
        typeof window === 'undefined' ? '' : window.location.search;

    const isSelected = (procID: string) =>
        selected.some((r) => r.procID === procID);
    const toggle = (row: Row) =>
        setSelected((s) =>
            s.some((r) => r.procID === row.procID)
                ? s.filter((r) => r.procID !== row.procID)
                : [...s, row],
        );
    const pageLots = procurements.data.filter(
        (r) => r.procurement_type === 'perLot',
    );
    const pageAllSelected =
        pageLots.length > 0 && pageLots.every((r) => isSelected(r.procID));

    const bulkHref = `/mode-of-procurement/bulk-edit?${selected
        .map((r) => `items[]=${encodeURIComponent(r.procID)}`)
        .join('&')}`;

    const columns: DataTableColumn<Row>[] = [
        {
            id: 'select',
            header: () => (
                <input
                    type="checkbox"
                    aria-label="Select the Per Lot PRs on this page"
                    checked={pageAllSelected}
                    onChange={() =>
                        setSelected((s) =>
                            pageAllSelected
                                ? s.filter(
                                      (r) =>
                                          !pageLots.some(
                                              (p) => p.procID === r.procID,
                                          ),
                                  )
                                : [
                                      ...s,
                                      ...pageLots.filter(
                                          (p) =>
                                              !s.some(
                                                  (r) => r.procID === p.procID,
                                              ),
                                      ),
                                  ],
                        )
                    }
                    className="size-4 accent-emerald-600"
                />
            ),
            cell: ({ row }) => (
                <input
                    type="checkbox"
                    aria-label={`Select ${row.original.pr_number ?? ''}`}
                    checked={isSelected(row.original.procID)}
                    disabled={row.original.procurement_type === 'perItem'}
                    onChange={() => toggle(row.original)}
                    className="size-4 accent-emerald-600 disabled:cursor-not-allowed disabled:opacity-50"
                />
            ),
        },
        {
            id: 'actions',
            header: () => <span className="sr-only">Actions</span>,
            cell: ({ row }) => {
                const p = row.original;
                const isOpen = expanded === p.procID;

                return (
                    <div className="flex items-center justify-end gap-1">
                        {p.procurement_type === 'perItem' && (
                            <Button
                                variant="outline"
                                size="icon"
                                className="size-8"
                                aria-expanded={isOpen}
                                aria-label={
                                    isOpen ? 'Hide items' : 'Show items'
                                }
                                onClick={() =>
                                    setExpanded(isOpen ? null : p.procID)
                                }
                            >
                                {isOpen ? (
                                    <ChevronDown className="text-emerald-600" />
                                ) : (
                                    <ChevronRight className="text-emerald-600" />
                                )}
                            </Button>
                        )}
                        {can('update_mode::of::procurement') && (
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button
                                        variant="outline"
                                        size="icon"
                                        className="size-8"
                                        aria-label="Actions"
                                    >
                                        <MoreVertical />
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent
                                    align="start"
                                    className="min-w-44"
                                >
                                    <DropdownMenuItem asChild>
                                        <Link
                                            href={`/mode-of-procurement/${p.procID}/${p.procurement_type === 'perItem' ? 'update-per-item' : 'update-per-lot'}${listQuery}`}
                                            className="font-medium text-amber-600 dark:text-amber-400"
                                        >
                                            <Pencil className="size-4 text-amber-600 dark:text-amber-400" />
                                            Update
                                        </Link>
                                    </DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        )}
                    </div>
                );
            },
        },
        {
            id: 'pr_number',
            header: 'PR Number',
            cell: ({ row }) => (
                <PrChip row={row.original} canView={can('view_procurement')} />
            ),
        },
        {
            id: 'procurement_program_project',
            header: 'Procurement Program / Project',
            cell: ({ row }) => (
                <div
                    className="min-w-72 text-xs font-medium whitespace-normal text-gray-900 dark:text-gray-100"
                    title={row.original.procurement_program_project ?? ''}
                >
                    {row.original.procurement_program_project}
                </div>
            ),
        },
        {
            id: 'bac_category',
            accessorKey: 'bac_category',
            header: 'BAC Category',
        },
        {
            id: 'ib_number',
            header: 'IB Number',
            cell: ({ row }) =>
                row.original.procurement_type === 'perItem' ? (
                    <Muted>See items ↓</Muted>
                ) : (
                    <Ib value={row.original.ib_number} />
                ),
        },
        {
            id: 'mode',
            header: 'Current Mode',
            cell: ({ row }) =>
                row.original.procurement_type === 'perItem' ? (
                    <Muted>See items ↓</Muted>
                ) : (
                    <Mode value={row.original.mode} />
                ),
        },
        {
            id: 'status',
            header: 'Status',
            cell: ({ row }) =>
                row.original.procurement_type === 'perItem' ? (
                    <Muted>See items ↓</Muted>
                ) : (
                    <Status value={row.original.status} />
                ),
        },
        {
            id: 'cluster',
            header: 'Cluster / Committee',
            cell: ({ row }) => (
                <span className="block min-w-32 whitespace-normal">
                    {row.original.cluster}
                </span>
            ),
        },
        {
            id: 'category',
            header: 'Category',
            cell: ({ row }) => (
                <span className="block min-w-32 whitespace-normal">
                    {row.original.category}
                </span>
            ),
        },
        {
            id: 'early_procurement',
            header: 'Early Procurement',
            cell: ({ row }) =>
                row.original.early_procurement ? (
                    <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:border-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">
                        <CheckCircle2 className="size-4 text-emerald-600" />
                        Yes
                    </span>
                ) : (
                    <span className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 dark:border-red-700 dark:bg-red-900/30 dark:text-red-300">
                        <XCircle className="size-4 text-red-600" />
                        No
                    </span>
                ),
        },
        {
            id: 'fund_source',
            header: 'Source of Funds',
            cell: ({ row }) => (
                <span className="block min-w-28 text-xs font-medium whitespace-normal">
                    {row.original.fund_source}
                </span>
            ),
        },
        {
            id: 'abc',
            header: 'ABC Amount',
            cell: ({ row }) => (
                <div className="text-right font-bold whitespace-nowrap">
                    <span className="text-xs font-normal text-gray-500">₱</span>{' '}
                    <span className="text-emerald-700 dark:text-emerald-400">
                        {row.original.abc}
                    </span>
                </div>
            ),
        },
    ];

    return (
        <>
            <Head title="Mode of Procurement" />
            <div className="space-y-5">
                <header className="flex flex-wrap items-center justify-between gap-3">
                    <h1 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-white">
                        Mode of Procurement
                    </h1>
                    {selected.length > 0 &&
                        can('update_mode::of::procurement') && (
                            <Button
                                asChild
                                className="bg-emerald-600 text-white hover:bg-emerald-700"
                            >
                                <Link href={bulkHref}>
                                    <Pencil />
                                    Edit ({selected.length})
                                </Link>
                            </Button>
                        )}
                </header>

                {selected.length > 0 && (
                    <SelectedPanel
                        rows={selected}
                        onRemove={(procID) =>
                            setSelected((s) =>
                                s.filter((r) => r.procID !== procID),
                            )
                        }
                        onClear={() => setSelected([])}
                        canView={can('view_procurement')}
                    />
                )}

                <DataTable
                    columns={columns}
                    rows={procurements}
                    state={table}
                    only={['procurements', 'table', 'options']}
                    searchPlaceholder="Search procurements..."
                    getRowId={(row) => row.procID}
                    renderSubRow={(row) =>
                        row.procurement_type === 'perItem' &&
                        expanded === row.procID ? (
                            <ItemsPanel items={row.items} />
                        ) : null
                    }
                    toolbar={(api) => <Filters api={api} options={options} />}
                />
            </div>
        </>
    );
}

function PrChip({ row, canView }: { row: Row; canView: boolean }) {
    const chip =
        'inline-flex items-center whitespace-nowrap rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-mono text-sm font-bold text-emerald-700 dark:border-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300';

    return canView ? (
        <a
            href={`/procurements/${row.procID}/view`}
            target="_blank"
            rel="noreferrer"
            className={cn(
                chip,
                'hover:border-emerald-400 hover:bg-emerald-100',
            )}
        >
            {row.pr_number}
        </a>
    ) : (
        <span className={chip}>{row.pr_number}</span>
    );
}

/** v1's expandable filter row: BAC Category, Category, IB Number, Current Mode. */
function Filters({
    api,
    options,
}: {
    api: DataTableApi;
    options: Props['options'];
}) {
    const { state, setFilter, setFilters } = api;
    const keys = ['bac', 'category', 'ib', 'mode'] as const;
    const active = keys.filter((k) => state.filter[k]).length;
    const [open, setOpen] = useState(active > 0);
    const lists: [string, string, Option[]][] = [
        ['bac', 'BAC Category', options.bac_types],
        ['category', 'Category', options.categories],
        ['ib', 'IB Number', options.ib_numbers],
        ['mode', 'Current Mode', options.modes],
    ];

    return (
        <>
            <Button
                variant="outline"
                onClick={() => setOpen((o) => !o)}
                aria-expanded={open}
                className={cn(
                    open &&
                        'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-600 dark:bg-emerald-900/20 dark:text-emerald-300',
                )}
            >
                <Filter />
                Filters
                {active > 0 && (
                    <span className="rounded-full bg-emerald-600 px-1.5 text-xs text-white">
                        {active}
                    </span>
                )}
            </Button>
            {active > 0 && (
                <Button
                    variant="ghost"
                    onClick={() =>
                        setFilters(
                            Object.fromEntries(keys.map((k) => [k, null])),
                        )
                    }
                >
                    Clear filters
                </Button>
            )}
            {open && (
                <div className="grid basis-full grid-cols-1 gap-3 rounded-xl border border-gray-200 bg-gray-50 p-4 md:grid-cols-4 dark:border-neutral-700 dark:bg-neutral-900/50">
                    {lists.map(([key, label, list]) => (
                        <div key={key}>
                            <span className="mb-2 block text-xs font-semibold text-gray-700 dark:text-gray-400">
                                {label}
                            </span>
                            <PmisSearchableSelect
                                value={state.filter[key]}
                                options={list}
                                placeholder="All"
                                onChange={(value) =>
                                    // v1: a new BAC category narrows the category list.
                                    key === 'bac'
                                        ? setFilters({
                                              bac:
                                                  value === null
                                                      ? null
                                                      : String(value),
                                              category: null,
                                          })
                                        : setFilter(
                                              key,
                                              value === null
                                                  ? null
                                                  : String(value),
                                          )
                                }
                            />
                        </div>
                    ))}
                </div>
            )}
        </>
    );
}

/** v1's "PR(s) Selected" panel above the list. */
function SelectedPanel({
    rows,
    onRemove,
    onClear,
    canView,
}: {
    rows: Row[];
    onRemove: (procID: string) => void;
    onClear: () => void;
    canView: boolean;
}) {
    const [open, setOpen] = useState(true);
    const th =
        'px-3 py-2 text-left text-xs font-bold tracking-wider whitespace-nowrap text-emerald-700 uppercase dark:text-emerald-200';
    const td = 'px-3 py-2.5 text-sm';

    return (
        <section className="overflow-hidden rounded-lg border border-emerald-200 bg-emerald-50 dark:border-emerald-700 dark:bg-emerald-900/20">
            <div className="flex items-center justify-between px-4 py-3">
                <button
                    type="button"
                    onClick={() => setOpen((o) => !o)}
                    aria-expanded={open}
                    className="flex items-center gap-2 text-sm font-semibold text-emerald-800 dark:text-emerald-300"
                >
                    <ClipboardCheck className="size-5 text-emerald-600" />
                    {rows.length} PR(s) Selected
                    <ChevronDown
                        className={cn(
                            'size-4 transition-transform',
                            open && 'rotate-180',
                        )}
                    />
                </button>
                <button
                    type="button"
                    onClick={onClear}
                    className="text-xs font-medium text-red-600 hover:text-red-700 dark:text-red-400"
                >
                    Clear All
                </button>
            </div>
            {open && (
                <div className="max-h-96 overflow-auto border-t border-emerald-200 bg-white dark:border-emerald-700 dark:bg-neutral-800">
                    <table className="min-w-full">
                        <thead className="sticky top-0 bg-emerald-100 dark:bg-emerald-900/40">
                            <tr>
                                <th className={th}>
                                    <span className="sr-only">Remove</span>
                                </th>
                                {[
                                    'PR Number',
                                    'Procurement Program / Project',
                                    'BAC Category',
                                    'IB Number',
                                    'Current Mode',
                                    'Status',
                                    'Cluster / Committee',
                                    'Category',
                                    'Source of Funds',
                                    'ABC Amount',
                                ].map((h) => (
                                    <th key={h} className={th}>
                                        {h}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 dark:divide-neutral-700">
                            {rows.map((r) => (
                                <tr key={r.procID}>
                                    <td className={td}>
                                        <button
                                            type="button"
                                            onClick={() => onRemove(r.procID)}
                                            aria-label={`Remove ${r.pr_number ?? ''}`}
                                            className="p-1 text-red-500 hover:text-red-700"
                                        >
                                            <X className="size-4" />
                                        </button>
                                    </td>
                                    <td className={td}>
                                        <PrChip row={r} canView={canView} />
                                    </td>
                                    <td
                                        className={cn(
                                            td,
                                            'max-w-80 truncate text-xs',
                                        )}
                                        title={
                                            r.procurement_program_project ?? ''
                                        }
                                    >
                                        {r.procurement_program_project}
                                    </td>
                                    <td className={td}>{r.bac_category}</td>
                                    <td className={td}>
                                        <Ib value={r.ib_number} />
                                    </td>
                                    <td className={td}>
                                        <Mode value={r.mode} />
                                    </td>
                                    <td className={td}>
                                        <Status value={r.status} />
                                    </td>
                                    <td className={td}>{r.cluster}</td>
                                    <td className={td}>{r.category}</td>
                                    <td className={cn(td, 'text-xs')}>
                                        {r.fund_source}
                                    </td>
                                    <td
                                        className={cn(
                                            td,
                                            'text-right font-bold whitespace-nowrap',
                                        )}
                                    >
                                        ₱ {r.abc}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </section>
    );
}

/** v1's expanded Per Item table, 10 items per page. */
function ItemsPanel({ items }: { items: Item[] }) {
    const [page, setPage] = useState(1);
    const pages = Math.max(1, Math.ceil(items.length / ITEMS_PER_PAGE));
    const offset = (page - 1) * ITEMS_PER_PAGE;
    const shown = items.slice(offset, offset + ITEMS_PER_PAGE);
    const th =
        'px-4 py-2.5 text-xs font-semibold text-gray-600 dark:text-gray-300';

    return (
        <div className="sticky left-0 w-[100cqw] bg-gray-50 p-4 dark:bg-neutral-900">
            <div className="overflow-hidden rounded-lg border border-gray-300 bg-white dark:border-neutral-600 dark:bg-neutral-800">
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead className="bg-gray-100 dark:bg-neutral-900">
                            <tr>
                                <th className={cn(th, 'min-w-20 text-center')}>
                                    Item #
                                </th>
                                <th className={cn(th, 'min-w-72 text-left')}>
                                    Item Description
                                </th>
                                <th className={cn(th, 'min-w-32 text-center')}>
                                    IB Number
                                </th>
                                <th className={cn(th, 'min-w-40 text-center')}>
                                    Current Mode
                                </th>
                                <th className={cn(th, 'min-w-32 text-center')}>
                                    Status
                                </th>
                                <th className={cn(th, 'min-w-32 text-right')}>
                                    Amount
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-200 dark:divide-neutral-700">
                            {shown.length === 0 ? (
                                <tr>
                                    <td
                                        colSpan={6}
                                        className="px-4 py-10 text-center text-gray-500"
                                    >
                                        No items found
                                    </td>
                                </tr>
                            ) : (
                                shown.map((item) => (
                                    <tr
                                        key={item.prItemID}
                                        className="hover:bg-emerald-50 dark:hover:bg-neutral-700/50"
                                    >
                                        <td className="px-4 py-2.5 text-center font-medium">
                                            {item.item_no}
                                        </td>
                                        <td className="max-w-md px-4 py-2.5 whitespace-normal">
                                            {item.description}
                                        </td>
                                        <td className="px-4 py-2.5 text-center">
                                            <Ib value={item.ib_number} />
                                        </td>
                                        <td className="px-4 py-2.5 text-center">
                                            <Mode value={item.mode} />
                                        </td>
                                        <td className="px-4 py-2.5 text-center">
                                            <Status value={item.status} />
                                        </td>
                                        <td className="px-4 py-2.5 text-right font-semibold whitespace-nowrap">
                                            <span className="text-xs text-gray-500">
                                                ₱
                                            </span>{' '}
                                            {item.amount}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
                {items.length > ITEMS_PER_PAGE && (
                    <div className="flex items-center justify-between gap-3 border-t border-gray-200 px-4 py-2.5 text-xs text-gray-600 dark:border-neutral-700 dark:text-gray-300">
                        <span>
                            Showing {offset + 1} to{' '}
                            {Math.min(offset + ITEMS_PER_PAGE, items.length)} of{' '}
                            {items.length} items
                        </span>
                        <div className="flex items-center gap-1">
                            <Button
                                variant="outline"
                                size="icon"
                                className="size-7"
                                disabled={page <= 1}
                                onClick={() => setPage(page - 1)}
                                aria-label="Previous items"
                            >
                                <ChevronLeft />
                            </Button>
                            <span className="px-2">
                                {page} / {pages}
                            </span>
                            <Button
                                variant="outline"
                                size="icon"
                                className="size-7"
                                disabled={page >= pages}
                                onClick={() => setPage(page + 1)}
                                aria-label="Next items"
                            >
                                <ChevronRight />
                            </Button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
