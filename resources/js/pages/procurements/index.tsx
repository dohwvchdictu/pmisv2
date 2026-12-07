import { Head, Link } from '@inertiajs/react';
import {
    CheckCircle2,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    CircleCheck,
    Clock,
    Eye,
    MoreVertical,
    Pencil,
    Plus,
    XCircle,
} from 'lucide-react';
import { useState } from 'react';
import type { DataTableColumn } from '@/components/data-table';
import { DataTable } from '@/components/data-table';
import type { ProcurementFilterOptions } from '@/components/pmis/procurement-filters';
import { ProcurementFilters } from '@/components/pmis/procurement-filters';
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
    stage: string | null;
    remark: string | null;
    amount: string;
};

type ProcurementRow = {
    procID: string;
    pr_number: string | null;
    procurement_program_project: string | null;
    procurement_type: 'perLot' | 'perItem';
    stage: string | null;
    remark: string | null;
    date_receipt: string | null;
    bac_category: string;
    division: string | null;
    cluster: string | null;
    category: string | null;
    early_procurement: boolean;
    fund_source: string;
    abc: string;
    last_updated: string | null;
    items: Item[];
};

type Props = {
    procurements: Paginated<ProcurementRow>;
    table: TableState;
    options: ProcurementFilterOptions;
};

/** v1 items-per-page inside an expanded Per Item PR. */
const ITEMS_PER_PAGE = 10;

/** v1 remark colours: Ongoing yellow, Awarded green, Cancelled red. */
function RemarkBadge({ remark }: { remark: string }) {
    const tone = remark.includes('Ongoing')
        ? 'border-yellow-300 bg-yellow-100 text-yellow-800 dark:border-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-200'
        : remark.includes('Awarded')
          ? 'border-green-300 bg-green-100 text-green-800 dark:border-green-700 dark:bg-green-900/40 dark:text-green-200'
          : remark.includes('Cancelled')
            ? 'border-red-300 bg-red-100 text-red-800 dark:border-red-700 dark:bg-red-900/40 dark:text-red-200'
            : 'border-gray-300 bg-gray-100 text-gray-800 dark:border-neutral-600 dark:bg-neutral-700 dark:text-white';
    const Icon = remark.includes('Ongoing')
        ? Clock
        : remark.includes('Awarded')
          ? CircleCheck
          : remark.includes('Cancelled')
            ? XCircle
            : null;

    return (
        <span
            className={cn(
                'inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold',
                tone,
            )}
        >
            {Icon && <Icon className="size-3" />}
            {remark}
        </span>
    );
}

function Muted({ children }: { children: string }) {
    return (
        <span className="text-xs text-gray-500 italic dark:text-gray-400">
            {children}
        </span>
    );
}

export default function ProcurementsIndex({
    procurements,
    table,
    options,
}: Props) {
    const can = useCan();
    const [expanded, setExpanded] = useState<string | null>(null);
    // v1 passes the list state to Edit / Update Status so "back" returns here.
    const listQuery =
        typeof window === 'undefined' ? '' : window.location.search;

    const columns: DataTableColumn<ProcurementRow>[] = [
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
                        <RowMenu
                            procID={p.procID}
                            query={listQuery}
                            can={can}
                        />
                    </div>
                );
            },
        },
        {
            id: 'pr_number',
            accessorKey: 'pr_number',
            header: 'PR Number',
            enableSorting: true,
            cell: ({ row }) => {
                const chip =
                    'inline-flex items-center rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-mono text-sm font-bold text-emerald-700 dark:border-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300';

                return can('view_procurement') ? (
                    <a
                        href={`/procurements/${row.original.procID}/view`}
                        target="_blank"
                        rel="noreferrer"
                        className={cn(
                            chip,
                            'whitespace-nowrap hover:border-emerald-400 hover:bg-emerald-100',
                        )}
                    >
                        {row.original.pr_number}
                    </a>
                ) : (
                    <span className={cn(chip, 'whitespace-nowrap')}>
                        {row.original.pr_number}
                    </span>
                );
            },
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
            id: 'stage',
            header: 'Stage',
            cell: ({ row }) =>
                row.original.procurement_type === 'perItem' ? (
                    <Muted>See items ↓</Muted>
                ) : row.original.stage ? (
                    <span className="block min-w-36 text-sm whitespace-normal">
                        {row.original.stage}
                    </span>
                ) : (
                    <Muted>No Stage</Muted>
                ),
        },
        {
            id: 'remark',
            header: 'Remarks',
            cell: ({ row }) =>
                row.original.procurement_type === 'perItem' ? (
                    <Muted>See items ↓</Muted>
                ) : row.original.remark ? (
                    <RemarkBadge remark={row.original.remark} />
                ) : (
                    <Muted>No Remark</Muted>
                ),
        },
        {
            id: 'date_receipt',
            accessorKey: 'date_receipt',
            header: 'Date Receipt',
            enableSorting: true,
            cell: ({ row }) => (
                <span className="font-medium whitespace-nowrap">
                    {row.original.date_receipt}
                </span>
            ),
        },
        {
            id: 'bac_category',
            accessorKey: 'bac_category',
            header: 'BAC Category',
        },
        { id: 'division', accessorKey: 'division', header: 'Division' },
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
            accessorKey: 'abc',
            header: 'ABC Amount',
            enableSorting: true,
            cell: ({ row }) => (
                <div className="text-right font-bold whitespace-nowrap">
                    <span className="text-xs font-normal text-gray-500">₱</span>{' '}
                    <span className="text-emerald-700 dark:text-emerald-400">
                        {row.original.abc}
                    </span>
                </div>
            ),
        },
        {
            id: 'last_updated_at',
            accessorKey: 'last_updated',
            header: 'Last Updated',
            enableSorting: true,
            cell: ({ row }) =>
                row.original.last_updated ? (
                    <span className="text-xs font-medium whitespace-nowrap">
                        {row.original.last_updated}
                    </span>
                ) : (
                    <span className="text-gray-400 italic">—</span>
                ),
        },
    ];

    return (
        <>
            <Head title="Procurement" />
            <div className="space-y-5">
                <header className="flex flex-wrap items-center justify-between gap-3">
                    <h1 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-white">
                        Procurements
                    </h1>
                    {can('create_procurement') && (
                        <Button
                            asChild
                            className="bg-emerald-600 text-white hover:bg-emerald-700"
                        >
                            <Link href="/procurements/create">
                                <Plus />
                                New Procurement
                            </Link>
                        </Button>
                    )}
                </header>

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
                    toolbar={(api) => (
                        <ProcurementFilters api={api} options={options} />
                    )}
                />
            </div>
        </>
    );
}

function RowMenu({
    procID,
    query,
    can,
}: {
    procID: string;
    query: string;
    can: (permission: string) => boolean;
}) {
    const links = [
        // v1 shows Edit to edit_procurement; the page itself needs update_procurement.
        can('view_procurement') && {
            href: `/procurements/${procID}/view`,
            label: 'View Details',
            icon: Eye,
            tone: 'text-blue-600 dark:text-blue-400',
        },
        can('edit_procurement') && {
            href: `/procurements/${procID}/edit${query}`,
            label: 'Edit',
            icon: Pencil,
            tone: 'text-amber-600 dark:text-amber-400',
        },
        can('update_procurement') && {
            href: `/procurements/${procID}/update_status${query}`,
            label: 'Update Status',
            icon: CircleCheck,
            tone: 'text-purple-600 dark:text-purple-400',
        },
    ].filter((link) => link !== false);

    if (links.length === 0) {
        return null;
    }

    return (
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
            <DropdownMenuContent align="start" className="min-w-44">
                {links.map((link) => (
                    <DropdownMenuItem key={link.label} asChild>
                        <Link
                            href={link.href}
                            className={cn('font-medium', link.tone)}
                        >
                            <link.icon className={cn('size-4', link.tone)} />
                            {link.label}
                        </Link>
                    </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

/** v1's expanded Per Item table, 10 items per page. */
function ItemsPanel({ items }: { items: Item[] }) {
    const [page, setPage] = useState(1);
    const pages = Math.max(1, Math.ceil(items.length / ITEMS_PER_PAGE));
    const offset = (page - 1) * ITEMS_PER_PAGE;
    const shown = items.slice(offset, offset + ITEMS_PER_PAGE);

    return (
        // Pinned to the visible width while the wide list scrolls sideways.
        <div className="sticky left-0 w-[100cqw] bg-gray-50 p-4 dark:bg-neutral-900">
            <div className="overflow-hidden rounded-lg border border-gray-300 bg-white dark:border-neutral-600 dark:bg-neutral-800">
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead className="bg-gray-100 dark:bg-neutral-900">
                            <tr className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                                <th className="min-w-20 px-4 py-2.5 text-center">
                                    Item #
                                </th>
                                <th className="min-w-72 px-4 py-2.5 text-left">
                                    Item Description
                                </th>
                                <th className="min-w-44 px-4 py-2.5 text-center">
                                    PR Stage
                                </th>
                                <th className="min-w-48 px-4 py-2.5 text-center">
                                    Remarks
                                </th>
                                <th className="min-w-36 px-4 py-2.5 text-right">
                                    Amount
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-200 dark:divide-neutral-700">
                            {shown.length === 0 ? (
                                <tr>
                                    <td
                                        colSpan={5}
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
                                            {item.stage ? (
                                                <span className="inline-flex rounded-full bg-blue-100 px-2.5 py-1 text-xs font-medium whitespace-normal text-blue-800 dark:bg-blue-900 dark:text-blue-200">
                                                    {item.stage}
                                                </span>
                                            ) : (
                                                <Muted>No Stage</Muted>
                                            )}
                                        </td>
                                        <td className="px-4 py-2.5 text-center">
                                            {item.remark ? (
                                                <RemarkBadge
                                                    remark={item.remark}
                                                />
                                            ) : (
                                                <Muted>No Remark</Muted>
                                            )}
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
