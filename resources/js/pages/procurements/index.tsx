import { Head, Link, router } from '@inertiajs/react';
import {
    CheckCircle2,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    CircleCheck,
    Eye,
    MoreVertical,
    Pencil,
    Plus,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { DataTableColumn } from '@/components/data-table';
import { DataTable } from '@/components/data-table';
import type { ProcurementFilterOptions } from '@/components/pmis/procurement-filters';
import { ProcurementFilters } from '@/components/pmis/procurement-filters';
import { PageHeader } from '@/components/pmis/page-header';
import {
    Amount,
    formatDate,
    FundSource,
    LastUpdated,
    Muted,
    NoRemark,
    relativeDay,
    RemarkBadge,
    StageBadge,
} from '@/components/pmis/cells';
import { StatusBadge } from '@/components/pmis/status-badge';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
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
    abc: number;
    last_updated: string | null;
    items_count: number;
    remark_summary: { remark: string | null; count: number }[];
};

type Props = {
    procurements: Paginated<ProcurementRow>;
    /** Items of the PR just expanded (partial reload with ?expand=procID). */
    expanded?: { procID: string; items: Item[] };
    table: TableState;
    options: ProcurementFilterOptions;
};

/** v1 items-per-page inside an expanded Per Item PR. */
const ITEMS_PER_PAGE = 10;

/** Per Item rows: "N items" link that toggles the items panel. */
function ItemsCount({
    count,
    open,
    onToggle,
}: {
    count: number;
    open: boolean;
    onToggle: () => void;
}) {
    return (
        <button
            type="button"
            onClick={onToggle}
            className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400"
        >
            {count} {count === 1 ? 'item' : 'items'}
            {open ? (
                <ChevronDown className="size-3.5" />
            ) : (
                <ChevronRight className="size-3.5" />
            )}
        </button>
    );
}

/** Per Item rows: how many items sit in each remark, e.g. "2 Awarded". */
function RemarkSummary({
    summary,
}: {
    summary: ProcurementRow['remark_summary'];
}) {
    if (summary.length === 0) {
        return <Muted>No items</Muted>;
    }

    return (
        <div className="flex max-w-56 flex-wrap items-center gap-1">
            {summary.map(({ remark, count }) =>
                remark === null ? (
                    <NoRemark key="none">{`${count} No Remark`}</NoRemark>
                ) : (
                    <RemarkBadge key={remark} remark={`${count} ${remark}`} />
                ),
            )}
        </div>
    );
}

export default function ProcurementsIndex({
    procurements,
    table,
    options,
    expanded: loadedItems,
}: Props) {
    const can = useCan();
    const [expanded, setExpanded] = useState<Set<string>>(new Set());
    // Items fetched so far, by procID, so re-opening a row costs nothing.
    const [itemsCache, setItemsCache] = useState<Record<string, Item[]>>({});

    useEffect(() => {
        if (loadedItems) {
            setItemsCache((prev) => ({
                ...prev,
                [loadedItems.procID]: loadedItems.items,
            }));
        }
    }, [loadedItems]);

    const toggleExpanded = (id: string) => {
        const closing = expanded.has(id);

        setExpanded((prev) => {
            const next = new Set(prev);

            if (closing) {
                next.delete(id);
            } else {
                next.add(id);
            }

            return next;
        });

        if (!closing && !itemsCache[id]) {
            router.reload({
                only: ['expanded'],
                data: { expand: id },
                async: true,
            });
        }
    };
    // v1 passes the list state to Edit / Update Status so "back" returns here.
    const listQuery =
        typeof window === 'undefined' ? '' : window.location.search;

    const columns: DataTableColumn<ProcurementRow>[] = [
        {
            id: 'actions',
            header: () => <span className="sr-only">Actions</span>,
            // Fixed width even without permissions, so the pinned offsets hold.
            cell: ({ row }) => (
                <div className="w-8">
                    <RowMenu
                        procID={row.original.procID}
                        query={listQuery}
                        can={can}
                    />
                </div>
            ),
        },
        {
            id: 'pr_number',
            accessorKey: 'pr_number',
            header: 'PR Number',
            enableSorting: true,
            // The list defaults to pr_number DESC; without this a click on the
            // already-descending header would "remove" the sort (a no-op).
            sortDescFirst: true,
            cell: ({ row }) => {
                const p = row.original;
                const isOpen = expanded.has(p.procID);
                const chip =
                    'inline-flex items-center rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-mono text-sm font-bold text-emerald-700 dark:border-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300';

                return (
                    <div className="flex items-center gap-2">
                        {p.procurement_type === 'perItem' ? (
                            <Button
                                variant="ghost"
                                size="icon"
                                className="size-7 shrink-0"
                                aria-expanded={isOpen}
                                aria-label={
                                    isOpen ? 'Hide items' : 'Show items'
                                }
                                onClick={() => toggleExpanded(p.procID)}
                            >
                                {isOpen ? (
                                    <ChevronDown className="text-emerald-600 dark:text-emerald-400" />
                                ) : (
                                    <ChevronRight className="text-emerald-600 dark:text-emerald-400" />
                                )}
                            </Button>
                        ) : (
                            <span className="size-7 shrink-0" aria-hidden />
                        )}
                        {can('view_procurement') ? (
                            <a
                                href={`/procurements/${p.procID}/view`}
                                target="_blank"
                                rel="noreferrer"
                                className={cn(
                                    chip,
                                    'whitespace-nowrap hover:border-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/50',
                                )}
                            >
                                {p.pr_number}
                            </a>
                        ) : (
                            <span className={cn(chip, 'whitespace-nowrap')}>
                                {p.pr_number}
                            </span>
                        )}
                    </div>
                );
            },
        },
        {
            id: 'procurement_program_project',
            header: 'Procurement Program / Project',
            cell: ({ row }) => (
                <div
                    className="line-clamp-2 max-w-md min-w-72 text-[13px] leading-snug font-medium whitespace-normal text-foreground"
                    title={row.original.procurement_program_project ?? ''}
                >
                    {row.original.procurement_program_project || (
                        <span className="font-normal text-muted-foreground">
                            —
                        </span>
                    )}
                </div>
            ),
        },
        {
            id: 'stage',
            header: 'Stage',
            cell: ({ row }) =>
                row.original.procurement_type === 'perItem' ? (
                    <ItemsCount
                        count={row.original.items_count}
                        open={expanded.has(row.original.procID)}
                        onToggle={() => toggleExpanded(row.original.procID)}
                    />
                ) : row.original.stage ? (
                    <StageBadge stage={row.original.stage} />
                ) : (
                    <Muted>No Stage</Muted>
                ),
        },
        {
            id: 'remark',
            header: 'Remarks',
            cell: ({ row }) =>
                row.original.procurement_type === 'perItem' ? (
                    <RemarkSummary summary={row.original.remark_summary} />
                ) : row.original.remark ? (
                    <RemarkBadge remark={row.original.remark} />
                ) : (
                    <NoRemark />
                ),
        },
        {
            id: 'date_receipt',
            accessorKey: 'date_receipt',
            header: 'Date Receipt',
            enableSorting: true,
            cell: ({ row }) => {
                const date = formatDate(row.original.date_receipt);

                return date ? (
                    <div className="leading-tight whitespace-nowrap">
                        <div className="text-sm font-medium">{date}</div>
                        <div className="text-[11px] text-muted-foreground">
                            {relativeDay(date)}
                        </div>
                    </div>
                ) : (
                    <span className="text-muted-foreground">—</span>
                );
            },
        },
        {
            id: 'classification',
            header: 'Classification',
            cell: ({ row }) => {
                const p = row.original;
                const bac =
                    p.bac_category && p.bac_category !== 'N/A'
                        ? p.bac_category
                        : null;

                return (
                    <div className="min-w-48 space-y-1 whitespace-normal">
                        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                            <span className="text-[13px] leading-snug font-medium">
                                {p.cluster || '—'}
                            </span>
                            {p.division && (
                                <span className="rounded bg-muted px-1.5 py-px text-[11px] font-medium text-muted-foreground">
                                    {p.division}
                                </span>
                            )}
                        </div>
                        {(bac || p.category) && (
                            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">
                                {bac && (
                                    <span className="rounded border px-1.5 py-px text-[11px] font-medium">
                                        {bac}
                                    </span>
                                )}
                                {p.category}
                            </div>
                        )}
                    </div>
                );
            },
        },
        {
            id: 'early_procurement',
            header: 'Early Procurement',
            cell: ({ row }) =>
                row.original.early_procurement ? (
                    <StatusBadge tone="emerald" icon={CheckCircle2}>
                        Yes
                    </StatusBadge>
                ) : (
                    <span className="pl-2.5 text-xs text-muted-foreground">
                        No
                    </span>
                ),
        },
        {
            id: 'fund_source',
            header: 'Source of Funds',
            cell: ({ row }) => <FundSource value={row.original.fund_source} />,
        },
        {
            id: 'abc',
            accessorKey: 'abc',
            header: 'ABC Amount',
            enableSorting: true,
            cell: ({ row }) => <Amount value={row.original.abc} />,
        },
        {
            id: 'last_updated_at',
            accessorKey: 'last_updated',
            header: 'Last Updated',
            enableSorting: true,
            cell: ({ row }) =>
                row.original.last_updated ? (
                    <LastUpdated value={row.original.last_updated} />
                ) : (
                    <span className="text-muted-foreground">—</span>
                ),
        },
    ];

    return (
        <>
            <Head title="Procurement" />
            {/* No title row: the breadcrumb names the page; this only widens the shell. */}
            <PageHeader fullWidth />
            <div className="space-y-5">
                <DataTable
                    columns={columns}
                    rows={procurements}
                    state={table}
                    only={['procurements', 'table', 'options']}
                    searchPlaceholder="Search PR number or program / project…"
                    getRowId={(row) => row.procID}
                    hasTitleRow={false}
                    // Actions cell is 2rem wide + 0.5rem padding each side = 3rem.
                    rightAlignedColumns={['abc']}
                    emptyAction={
                        can('create_procurement') ? (
                            <Button
                                asChild
                                size="sm"
                                className="mt-2 bg-emerald-600 text-white hover:bg-emerald-700"
                            >
                                <Link href="/procurements/create">
                                    <Plus />
                                    New Procurement
                                </Link>
                            </Button>
                        ) : undefined
                    }
                    stickyColumns={{ actions: '0', pr_number: '3rem' }}
                    renderSubRow={(row) => {
                        if (
                            row.procurement_type !== 'perItem' ||
                            !expanded.has(row.procID)
                        ) {
                            return null;
                        }

                        const items = itemsCache[row.procID];

                        return items ? (
                            <ItemsPanel items={items} />
                        ) : (
                            <div className="sticky left-0 flex w-[100cqw] items-center justify-center gap-2 border-l-2 border-emerald-500 bg-muted/40 py-6 text-sm text-muted-foreground">
                                <Spinner />
                                Loading items…
                            </div>
                        );
                    }}
                    toolbar={(api) => (
                        <ProcurementFilters
                            api={api}
                            options={options}
                            trailing={
                                can('create_procurement') ? (
                                    <Button
                                        asChild
                                        className="h-10 bg-emerald-600 text-white hover:bg-emerald-700"
                                    >
                                        <Link href="/procurements/create">
                                            <Plus />
                                            New Procurement
                                        </Link>
                                    </Button>
                                ) : undefined
                            }
                        />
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
                    variant="ghost"
                    size="icon"
                    className="size-8 text-muted-foreground hover:text-foreground data-[state=open]:bg-accent data-[state=open]:text-foreground"
                    aria-label="Row actions"
                >
                    <MoreVertical />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="min-w-48">
                {links.map((link) => (
                    <DropdownMenuItem key={link.label} asChild>
                        <Link
                            href={link.href}
                            className="cursor-pointer gap-2.5 font-medium"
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
        <div className="sticky left-0 w-[100cqw] border-l-2 border-emerald-500 bg-muted/30 px-4 py-3 shadow-[inset_0_6px_6px_-6px_rgb(0_0_0/0.12)]">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-muted-foreground">
                Items
                <span className="rounded-full bg-emerald-600/10 px-2 py-0.5 text-emerald-700 dark:text-emerald-400">
                    {items.length}
                </span>
            </div>
            <div className="overflow-hidden rounded-lg border bg-card shadow-xs">
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead className="bg-muted/40">
                            <tr className="text-xs font-medium text-muted-foreground">
                                <th className="w-20 px-4 py-2.5 text-left">
                                    Item #
                                </th>
                                <th className="min-w-72 px-4 py-2.5 text-left">
                                    Item Description
                                </th>
                                <th className="min-w-44 px-4 py-2.5 text-left">
                                    PR Stage
                                </th>
                                <th className="min-w-48 px-4 py-2.5 text-left">
                                    Remarks
                                </th>
                                <th className="min-w-36 px-4 py-2.5 text-right">
                                    Amount
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                            {shown.length === 0 ? (
                                <tr>
                                    <td
                                        colSpan={5}
                                        className="px-4 py-10 text-center text-muted-foreground"
                                    >
                                        No items found
                                    </td>
                                </tr>
                            ) : (
                                shown.map((item) => (
                                    <tr
                                        key={item.prItemID}
                                        className="transition-colors hover:bg-muted/40"
                                    >
                                        <td className="px-4 py-2.5">
                                            <span className="inline-flex min-w-7 justify-center rounded-md bg-muted px-1.5 py-0.5 font-mono text-xs font-semibold text-muted-foreground">
                                                {item.item_no}
                                            </span>
                                        </td>
                                        <td className="max-w-md px-4 py-2.5 text-sm whitespace-normal">
                                            {item.description}
                                        </td>
                                        <td className="px-4 py-2.5">
                                            {item.stage ? (
                                                <StageBadge
                                                    stage={item.stage}
                                                />
                                            ) : (
                                                <Muted>No Stage</Muted>
                                            )}
                                        </td>
                                        <td className="px-4 py-2.5">
                                            {item.remark ? (
                                                <RemarkBadge
                                                    remark={item.remark}
                                                />
                                            ) : (
                                                <NoRemark />
                                            )}
                                        </td>
                                        <td className="px-4 py-2.5 text-right font-semibold whitespace-nowrap">
                                            <span className="text-xs font-normal text-muted-foreground">
                                                ₱
                                            </span>{' '}
                                            <span className="text-emerald-700 dark:text-emerald-400">
                                                {item.amount}
                                            </span>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
                {items.length > ITEMS_PER_PAGE && (
                    <div className="flex items-center justify-between gap-3 border-t px-4 py-2.5 text-xs text-muted-foreground">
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
