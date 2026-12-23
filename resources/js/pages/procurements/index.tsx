import { EmptyState } from '@/components/pmis/empty-state';
import { Head, Link, router } from '@inertiajs/react';
import {
    IconChevronDown as ChevronDown,
    IconChevronLeft as ChevronLeft,
    IconChevronRight as ChevronRight,
    IconCircleCheck as CircleCheck,
    IconEye as Eye,
    IconDotsVertical as MoreVertical,
    IconPencil as Pencil,
    IconPlus as Plus,
} from '@tabler/icons-react';
import { useEffect, useState } from 'react';
import type { DataTableColumn } from '@/components/data-table';
import { DataTable } from '@/components/data-table';
import {
    ColumnsMenu,
    useHiddenColumns,
} from '@/components/pmis/column-visibility';
import type { ProcurementFilterOptions } from '@/components/pmis/procurement-filters';
import { ProcurementFilters } from '@/components/pmis/procurement-filters';
import { PageHeader } from '@/components/pmis/page-header';
import type {
    HistoryRow,
    ViewData,
} from '@/components/pmis/procurement/procurement-details';
import { ProcurementDetailsDialog } from '@/components/pmis/procurement/procurement-details-dialog';
import type { ProcurementFormData } from '@/components/pmis/procurement/procurement-form';
import { ProcurementFormBody } from '@/components/pmis/procurement/procurement-form';
import type { BulkStatusDialogData } from '@/components/pmis/procurement/bulk-status-dialog';
import { BulkStatusDialog } from '@/components/pmis/procurement/bulk-status-dialog';
import { SelectionBar } from '@/components/pmis/procurement/selection-bar';
import type { StatusDialogData } from '@/components/pmis/procurement/status-dialog';
import { StatusDialog } from '@/components/pmis/procurement/status-dialog';
import {
    Amount,
    formatDate,
    FundSource,
    Ib,
    LastUpdated,
    Muted,
    NoRemarkText,
    relativeDay,
    RemarkText,
    StageText,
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
    /** IB number of the item's current mode (Mode of Procurement). */
    ib_number: string | null;
    stage: string | null;
    remark: string | null;
    amount: string;
};

type ProcurementRow = {
    procID: string;
    pr_number: string | null;
    /** IB number of the current mode (Per Lot); a Per Item PR's are on its items. */
    ib_number: string | null;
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
    /** The Update Status modal, while the URL has ?status=procID. */
    status: StatusDialogData | null;
    /** The bulk Update Status modal, while the URL has ?bulkStatus[]=procID. */
    bulkStatus: BulkStatusDialogData | null;
    /** The Edit modal, while the URL has ?edit=procID. */
    form: ProcurementFormData | null;
    /** The View modal, while the URL has ?view=procID. */
    details: ViewData | null;
    /** Its stage history, loaded on demand (?history=lot|prItemID). */
    stageHistory?: HistoryRow[];
};

/** URL param that opens a modal or panel over the list, and the prop it fills. */
const DIALOGS = {
    status: 'status',
    // "Update Status (N)": bulk Update Status per Lot for the picked PRs (?bulkStatus[]=procID…).
    bulkStatus: 'bulkStatus',
    view: 'details',
    edit: 'form',
    create: 'form',
} as const;
type DialogParam = keyof typeof DIALOGS;

/** The current query without any modal params (array params like bulkStatus[] included). */
function listQuery(): Record<string, string> {
    const modal = [...Object.keys(DIALOGS), 'history', 'early'];
    const query: Record<string, string> = {};
    for (const [key, value] of new URLSearchParams(window.location.search)) {
        if (!modal.includes(key.replace(/\[.*$/, ''))) {
            query[key] = value;
        }
    }

    return query;
}

/** Open a modal: the URL gets ?{param}=id (or ?{param}[]=…) and only its prop is fetched. */
function openDialog(param: DialogParam, id: string | string[]): void {
    router.get(
        window.location.pathname,
        { ...listQuery(), [param]: id },
        { only: [DIALOGS[param]], preserveState: true, preserveScroll: true },
    );
}

/** Close it: drop the param (replacing the history entry). */
function closeDialog(param: DialogParam): void {
    router.get(window.location.pathname, listQuery(), {
        only: [DIALOGS[param]],
        preserveState: true,
        preserveScroll: true,
        replace: true,
    });
}

/**
 * Columns the user may hide, in table order; the row controls, PR Number and
 * Procurement Program / Project always show.
 */
const HIDEABLE_COLUMNS = [
    { id: 'ib_number', label: 'IB Number' },
    { id: 'stage', label: 'Stage' },
    { id: 'remark', label: 'Remarks' },
    { id: 'classification', label: 'Classification' },
    { id: 'fund_source', label: 'Source of Funds' },
    { id: 'abc', label: 'ABC Amount' },
    { id: 'date_receipt', label: 'Date Receipt' },
    { id: 'last_updated_at', label: 'Last Updated' },
];

/** Hidden until the user picks their own columns. */
const HIDDEN_BY_DEFAULT = ['abc', 'date_receipt', 'last_updated_at'];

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
            className="inline-flex items-center gap-0.5 text-sm font-medium text-emerald-700 hover:underline dark:text-emerald-400"
        >
            {count} {count === 1 ? 'item' : 'items'}
            {open ? (
                <ChevronDown className="size-3" />
            ) : (
                <ChevronRight className="size-3" />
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
        <div className="flex max-w-56 flex-col items-start leading-tight">
            {summary.map(({ remark, count }) =>
                remark === null ? (
                    <NoRemarkText key="none">{`${count} No Remark`}</NoRemarkText>
                ) : (
                    <RemarkText key={remark} remark={`${count} ${remark}`} />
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
    status,
    bulkStatus,
    details,
    stageHistory,
    form,
}: Props) {
    const can = useCan();
    const canBulk = can('update_procurement');
    const columnVisibility = useHiddenColumns(
        'procurementsHiddenColumns',
        HIDDEN_BY_DEFAULT,
    );
    // Selection for bulk Update Status: Per Lot PRs only, kept across pages.
    // (Per Item PRs bulk edit their items inside their own Update Status modal.)
    const [selected, setSelected] = useState<ProcurementRow[]>([]);
    const isSelected = (procID: string) =>
        selected.some((r) => r.procID === procID);
    const toggle = (row: ProcurementRow) =>
        setSelected((s) =>
            s.some((r) => r.procID === row.procID)
                ? s.filter((r) => r.procID !== row.procID)
                : [...s, row],
        );
    const pageRows = procurements.data.filter(
        (r) => r.procurement_type === 'perLot',
    );
    // Ticking selects this page's Per Lot PRs; unticking clears the whole
    // selection; the box resets whenever the page, filters or search change.
    const [selectAll, setSelectAll] = useState(false);
    useEffect(() => setSelectAll(false), [procurements]);
    // A selected PR that shows up in fresh results replaces its saved copy.
    useEffect(() => {
        setSelected((s) => {
            const next = s.map(
                (r) =>
                    procurements.data.find((x) => x.procID === r.procID) ?? r,
            );

            return next.some((r, i) => r !== s[i]) ? next : s;
        });
    }, [procurements]);
    const clearSelection = () => {
        setSelected([]);
        setSelectAll(false);
    };
    const [expanded, setExpanded] = useState<Set<string>>(new Set());
    // Items fetched so far, by procID, so re-opening a row costs nothing.
    const [itemsCache, setItemsCache] = useState<Record<string, Item[]>>({});

    // The items shown depend on the remark filter: start over when it changes.
    useEffect(() => {
        setExpanded(new Set());
        setItemsCache({});
    }, [table.filter.remark]);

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

    const columns: DataTableColumn<ProcurementRow>[] = [
        {
            // Row controls in one narrow column: expand (Per Item), bulk-select, menu.
            id: 'actions',
            header: () => (
                <div
                    className={cn(
                        'flex items-center gap-1',
                        canBulk ? 'w-20' : 'w-15',
                    )}
                >
                    <span className="size-7 shrink-0" aria-hidden />
                    {canBulk && (
                        <input
                            type="checkbox"
                            aria-label="Select the Per Lot PRs on this page"
                            checked={selectAll}
                            onChange={() => {
                                setSelected(selectAll ? [] : pageRows);
                                setSelectAll(!selectAll);
                            }}
                            className="block size-4 accent-emerald-600"
                        />
                    )}
                    <span className="sr-only">Actions</span>
                </div>
            ),
            // Fixed width even without permissions, so the pinned offsets hold.
            cell: ({ row }) => (
                <div
                    className={cn(
                        'flex items-center gap-1',
                        canBulk ? 'w-20' : 'w-15',
                    )}
                >
                    {row.original.procurement_type === 'perItem' ? (
                        <Button
                            variant="ghost"
                            size="icon"
                            className="size-7 shrink-0"
                            aria-expanded={expanded.has(row.original.procID)}
                            aria-label={
                                expanded.has(row.original.procID)
                                    ? 'Hide items'
                                    : 'Show items'
                            }
                            onClick={() => toggleExpanded(row.original.procID)}
                        >
                            {expanded.has(row.original.procID) ? (
                                <ChevronDown className="text-emerald-600 dark:text-emerald-400" />
                            ) : (
                                <ChevronRight className="text-emerald-600 dark:text-emerald-400" />
                            )}
                        </Button>
                    ) : (
                        <span className="size-7 shrink-0" aria-hidden />
                    )}
                    {canBulk && (
                        <input
                            type="checkbox"
                            aria-label={`Select ${row.original.pr_number ?? ''}`}
                            checked={isSelected(row.original.procID)}
                            disabled={
                                row.original.procurement_type === 'perItem'
                            }
                            onChange={() => toggle(row.original)}
                            className="size-4 shrink-0 accent-emerald-600 disabled:cursor-not-allowed disabled:opacity-50"
                        />
                    )}
                    <RowMenu procID={row.original.procID} can={can} />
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
                const chip =
                    'inline-flex items-center rounded-md border border-border bg-muted/60 px-1.5 py-px tabular-nums text-sm leading-5 font-bold text-foreground';

                return (
                    <div>
                        {can('view_procurement') ? (
                            // A click opens the View modal here; Ctrl/Cmd/middle-click
                            // still open the link in a new tab.
                            <a
                                href={`/procurements?view=${encodeURIComponent(p.procID)}`}
                                onClick={(e) => {
                                    if (
                                        e.button !== 0 ||
                                        e.ctrlKey ||
                                        e.metaKey ||
                                        e.shiftKey ||
                                        e.altKey
                                    ) {
                                        return;
                                    }
                                    e.preventDefault();
                                    openDialog('view', p.procID);
                                }}
                                className={cn(
                                    chip,
                                    'whitespace-nowrap hover:border-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300',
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
            id: 'ib_number',
            header: 'IB Number',
            // A Per Item PR's IB numbers are on its items.
            cell: ({ row }) =>
                row.original.procurement_type === 'perItem' ? (
                    <Muted>See items</Muted>
                ) : (
                    <Ib value={row.original.ib_number} />
                ),
        },
        {
            id: 'procurement_program_project',
            header: 'Procurement Program / Project',
            cell: ({ row }) => (
                <div
                    className="line-clamp-2 max-w-md min-w-64 text-sm leading-snug font-medium whitespace-normal text-foreground"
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
                    <StageText stage={row.original.stage} />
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
                    <RemarkText remark={row.original.remark} />
                ) : (
                    <NoRemarkText />
                ),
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
                    <div className="min-w-40 space-y-0.5 whitespace-normal">
                        <div className="flex flex-wrap items-center gap-x-1 gap-y-0.5">
                            <span className="text-sm leading-snug font-medium">
                                {p.cluster || '—'}
                            </span>
                            {p.division && (
                                <span className="text-xs text-muted-foreground">
                                    <span aria-hidden="true">&middot; </span>
                                    {p.division}
                                </span>
                            )}
                            {p.early_procurement && (
                                <StatusBadge tone="emerald">Early</StatusBadge>
                            )}
                        </div>
                        {(bac || p.category) && (
                            <div className="flex flex-wrap items-center gap-x-1 gap-y-0.5 text-xs text-muted-foreground">
                                {bac && (
                                    <span className="font-medium">{bac}</span>
                                )}
                                {bac && p.category && (
                                    <span aria-hidden="true">&middot;</span>
                                )}
                                {p.category}
                            </div>
                        )}
                    </div>
                );
            },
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
            id: 'date_receipt',
            accessorKey: 'date_receipt',
            header: 'Date Receipt',
            enableSorting: true,
            cell: ({ row }) => {
                const date = formatDate(row.original.date_receipt);

                return date ? (
                    <div className="leading-tight whitespace-nowrap">
                        <div className="text-sm font-medium">{date}</div>
                        <div className="text-xs text-muted-foreground">
                            {relativeDay(date)}
                        </div>
                    </div>
                ) : (
                    <span className="text-muted-foreground">—</span>
                );
            },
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
            <div className="space-y-4">
                <DataTable
                    columns={columns.filter(
                        (c) => !columnVisibility.isHidden(c.id ?? ''),
                    )}
                    pinnedRows={selected}
                    rowTone={(r) =>
                        isSelected(r.procID) ? 'selected' : undefined
                    }
                    pinnedLabel={`Selected (${selected.length}): pinned here while you search or filter`}
                    rows={procurements}
                    state={table}
                    only={['procurements', 'table', 'options']}
                    searchPlaceholder="Search PR number or program / project…"
                    getRowId={(row) => row.procID}
                    hasTitleRow={false}
                    rightAlignedColumns={['abc']}
                    emptyAction={
                        can('create_procurement') ? (
                            <Button
                                size="sm"
                                onClick={() => openDialog('create', '1')}
                                className="mt-2 bg-primary text-primary-foreground hover:bg-primary/90"
                            >
                                <Plus />
                                New Procurement
                            </Button>
                        ) : undefined
                    }
                    // Pinned cell width plus 0.5rem padding each side: with the
                    // checkbox 5rem + 1rem, without it 3.75rem + 1rem.
                    stickyColumns={
                        canBulk
                            ? {
                                  actions: '0',
                                  pr_number: '6rem',
                              }
                            : { actions: '0', pr_number: '4.75rem' }
                    }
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
                            <div className="sticky left-0 flex w-[100cqw] items-center justify-center gap-2 border-l-2 border-emerald-500 bg-muted/40 py-5 text-sm text-muted-foreground">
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
                                <div className="flex items-center gap-2">
                                    <ColumnsMenu
                                        columns={HIDEABLE_COLUMNS}
                                        visibility={columnVisibility}
                                    />
                                    {can('create_procurement') && (
                                        <Button
                                            onClick={() =>
                                                openDialog('create', '1')
                                            }
                                            className="h-8 bg-primary text-primary-foreground hover:bg-primary/90"
                                        >
                                            <Plus />
                                            New Procurement
                                        </Button>
                                    )}
                                </div>
                            }
                        />
                    )}
                />

                {canBulk && selected.length > 0 && (
                    <SelectionBar
                        count={selected.length}
                        total={selected.reduce(
                            (sum, r) => sum + (r.abc ?? 0),
                            0,
                        )}
                        onClear={clearSelection}
                        onUpdateStatus={() =>
                            openDialog(
                                'bulkStatus',
                                selected.map((r) => r.procID),
                            )
                        }
                    />
                )}
            </div>

            {bulkStatus && (
                <BulkStatusDialog
                    key={bulkStatus.procurements.map((p) => p.procID).join(',')}
                    data={bulkStatus}
                    onClose={() => closeDialog('bulkStatus')}
                    onSaved={clearSelection}
                />
            )}

            {status && (
                <StatusDialog
                    key={status.procurement.procID}
                    data={status}
                    onClose={() => closeDialog('status')}
                />
            )}

            {form && (
                <ProcurementFormBody
                    key={form.procID ?? 'new'}
                    data={form}
                    // The list's query rides along: saving returns to the same page.
                    submitUrl={
                        form.mode === 'edit'
                            ? `/procurements/${form.procID}${window.location.search}`
                            : `/procurements${window.location.search}`
                    }
                    inModal
                    onCancel={() =>
                        closeDialog(form.mode === 'edit' ? 'edit' : 'create')
                    }
                />
            )}

            {details && (
                <ProcurementDetailsDialog
                    details={details}
                    stageHistory={stageHistory}
                    onClose={() => closeDialog('view')}
                />
            )}
        </>
    );
}

function RowMenu({
    procID,
    can,
}: {
    procID: string;
    can: (permission: string) => boolean;
}) {
    // A link (still a page) or an action (opens a modal over the list).
    const links: {
        label: string;
        icon: typeof Eye;
        tone: string;
        href?: string;
        onSelect?: () => void;
    }[] = [
        // v1 shows Edit to edit_procurement; the page itself needs update_procurement.
        can('view_procurement') && {
            onSelect: () => openDialog('view', procID),
            label: 'View Details',
            icon: Eye,
            tone: 'text-blue-600 dark:text-blue-400',
        },
        can('edit_procurement') && {
            onSelect: () => openDialog('edit', procID),
            label: 'Edit',
            icon: Pencil,
            tone: 'text-amber-600 dark:text-amber-400',
        },
        can('update_procurement') && {
            onSelect: () => openDialog('status', procID),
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
                    className="size-7 text-muted-foreground hover:text-foreground data-[state=open]:bg-accent data-[state=open]:text-foreground"
                    aria-label="Row actions"
                >
                    <MoreVertical />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="min-w-48">
                {links.map((link) =>
                    link.href ? (
                        <DropdownMenuItem key={link.label} asChild>
                            <Link
                                href={link.href}
                                className="cursor-pointer gap-2.5 font-medium"
                            >
                                <link.icon
                                    className={cn('size-4', link.tone)}
                                />
                                {link.label}
                            </Link>
                        </DropdownMenuItem>
                    ) : (
                        <DropdownMenuItem
                            key={link.label}
                            onSelect={link.onSelect}
                            className="cursor-pointer gap-2.5 font-medium"
                        >
                            <link.icon className={cn('size-4', link.tone)} />
                            {link.label}
                        </DropdownMenuItem>
                    ),
                )}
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
                                <th className="w-20 px-3 py-2 text-left">
                                    Item #
                                </th>
                                <th className="min-w-64 px-3 py-2 text-left">
                                    Item Description
                                </th>
                                <th className="min-w-32 px-3 py-2 text-left">
                                    IB No.
                                </th>
                                <th className="min-w-44 px-3 py-2 text-left">
                                    PR Stage
                                </th>
                                <th className="min-w-48 px-3 py-2 text-left">
                                    Remarks
                                </th>
                                <th className="min-w-36 px-3 py-2 text-right">
                                    Amount
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                            {shown.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="p-0">
                                        <EmptyState
                                            compact
                                            title="No items found"
                                        />
                                    </td>
                                </tr>
                            ) : (
                                shown.map((item) => (
                                    <tr
                                        key={item.prItemID}
                                        className="transition-colors hover:bg-muted/40"
                                    >
                                        <td className="px-3 py-2">
                                            <span className="inline-flex min-w-7 justify-center rounded-md bg-muted px-1 py-px text-sm leading-5 font-semibold text-muted-foreground tabular-nums">
                                                {item.item_no}
                                            </span>
                                        </td>
                                        <td className="max-w-md px-3 py-2 text-sm whitespace-normal">
                                            {item.description}
                                        </td>
                                        <td className="px-3 py-2">
                                            <Ib value={item.ib_number} />
                                        </td>
                                        <td className="px-3 py-2">
                                            {item.stage ? (
                                                <StageText stage={item.stage} />
                                            ) : (
                                                <Muted>No Stage</Muted>
                                            )}
                                        </td>
                                        <td className="px-3 py-2">
                                            {item.remark ? (
                                                <RemarkText
                                                    remark={item.remark}
                                                />
                                            ) : (
                                                <NoRemarkText />
                                            )}
                                        </td>
                                        <td className="px-3 py-2 text-right font-semibold whitespace-nowrap">
                                            <span className="text-xs font-normal text-muted-foreground">
                                                ₱
                                            </span>{' '}
                                            <span className="text-foreground">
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
