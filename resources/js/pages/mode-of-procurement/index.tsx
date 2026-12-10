import { Head, router } from '@inertiajs/react';
import {
    CheckCircle2,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    ClipboardCheck,
    MoreVertical,
    Pencil,
    X,
    XCircle,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { DataTableColumn } from '@/components/data-table';
import { DataTable } from '@/components/data-table';
import {
    Amount,
    formatDate,
    FundSource,
    LastUpdated,
    Muted,
    relativeDay,
} from '@/components/pmis/cells';
import { FilterPanel } from '@/components/pmis/filter-panel';
import type { BulkEditData } from '@/components/pmis/mop/bulk-edit-dialog';
import { BulkEditDialog } from '@/components/pmis/mop/bulk-edit-dialog';
import type { ItemUpdateData } from '@/components/pmis/mop/item-update-dialog';
import { ItemUpdateDialog } from '@/components/pmis/mop/item-update-dialog';
import type { LotUpdateData } from '@/components/pmis/mop/lot-update-dialog';
import { LotUpdateDialog } from '@/components/pmis/mop/lot-update-dialog';
import { SingleItemUpdateDialog } from '@/components/pmis/mop/single-item-update-dialog';
import { PageHeader } from '@/components/pmis/page-header';
import type {
    HistoryRow,
    ViewData,
} from '@/components/pmis/procurement/procurement-details';
import { ProcurementDetailsDialog } from '@/components/pmis/procurement/procurement-details-dialog';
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
    division: string | null;
    category: string | null;
    date_receipt: string | null;
    last_updated: string | null;
    early_procurement: boolean;
    fund_source: string;
    abc: number;
    items_count: number;
};

type Option = { value: string; label: string };

type Props = {
    procurements: Paginated<Row>;
    /** Items of the PR just expanded (partial reload with ?expand=procID). */
    expanded?: { procID: string; items: Item[] };
    table: TableState;
    options: {
        bac_types: Option[];
        categories: Option[];
        ib_numbers: Option[];
        modes: Option[];
    };
    /** The Procurements View Details modal, while the URL has ?pr=procID. */
    details: ViewData | null;
    /** Its stage history, loaded on demand (?history=lot|prItemID). */
    stageHistory?: HistoryRow[];
    /** The Update modal, while the URL has ?update=procID (the PR's type decides which). */
    update: LotUpdateData | ItemUpdateData | null;
    /** The Bulk Edit modal for the picked PRs, while the URL has ?bulk[]=procID. */
    bulk: BulkEditData | null;
};

/** URL param that opens a modal over the list, and the prop it fills (docs/modal-pattern.md). */
const DIALOGS = {
    // The PR number: the Procurements View Details modal.
    pr: 'details',
    // The row menu's Update.
    update: 'update',
    // "Edit (N)": Bulk Edit per Lot for the picked PRs (?bulk[]=procID…).
    bulk: 'bulk',
} as const;
type DialogParam = keyof typeof DIALOGS;

/** The current query without any modal params (bulk[] included). */
function listQuery(): Record<string, string> {
    const modal = [...Object.keys(DIALOGS), 'history'];
    const query: Record<string, string> = {};
    for (const [key, value] of new URLSearchParams(window.location.search)) {
        if (!modal.includes(key.replace(/\[.*$/, ''))) {
            query[key] = value;
        }
    }

    return query;
}

/** Open a modal: the URL gets ?{param}=procID (or bulk[]=…) and only its prop is fetched. */
function openDialog(param: DialogParam, procID: string | string[]): void {
    router.get(
        window.location.pathname,
        { ...listQuery(), [param]: procID },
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

/** v1's expanded Per Item table: 10 per page by default. */
const ITEMS_PER_PAGE = 10;
const ITEMS_PER_PAGE_OPTIONS = [5, 10, 25, 50];

function Ib({ value }: { value: string | null }) {
    return value ? (
        <span className="inline-flex items-center rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-1 font-mono text-xs font-semibold whitespace-nowrap text-indigo-700 dark:border-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300">
            {value}
        </span>
    ) : (
        <Muted>N/A</Muted>
    );
}

/** The current mode as plain text (user, 2026-12-10; was a blue badge). */
function Mode({ value }: { value: string | null }) {
    return value ? (
        <span className="text-sm text-foreground">{value}</span>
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
        <StatusBadge
            tone={ok ? 'emerald' : 'red'}
            icon={ok ? CheckCircle2 : XCircle}
        >
            {value}
        </StatusBadge>
    );
}

/** v1 ModeOfProcurementIndexPage. */
export default function ModeOfProcurementIndex({
    procurements,
    table,
    options,
    expanded: loadedItems,
    details,
    stageHistory,
    update,
    bulk,
}: Props) {
    const can = useCan();
    const [expanded, setExpanded] = useState<string | null>(null);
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

    const toggleExpanded = (procID: string) => {
        if (expanded === procID) {
            setExpanded(null);

            return;
        }

        setExpanded(procID);

        if (!itemsCache[procID]) {
            router.reload({
                only: ['expanded'],
                data: { expand: procID },
                async: true,
            });
        }
    };
    // v1 keeps the selection across pages; Per Lot PRs only.
    const [selected, setSelected] = useState<Row[]>([]);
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
    // v1 selectAll: ticking replaces the selection with this page's Per Lot
    // PRs, unticking clears the whole selection, and the box goes back to
    // unticked whenever the page, filters, search or per-page change.
    const [selectAll, setSelectAll] = useState(false);
    useEffect(() => setSelectAll(false), [procurements]);
    // v1 itemsPerPage: one value for every expanded Per Item PR.
    const [itemsPerPage, setItemsPerPage] = useState(ITEMS_PER_PAGE);

    const columns: DataTableColumn<Row>[] = [
        {
            id: 'select',
            header: () => (
                <input
                    type="checkbox"
                    aria-label="Select the Per Lot PRs on this page"
                    checked={selectAll}
                    onChange={() => {
                        setSelected(selectAll ? [] : pageLots);
                        setSelectAll(!selectAll);
                    }}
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
            cell: ({ row }) => (
                <div className="w-8">
                    {can('update_mode::of::procurement') && (
                        <RowMenu
                            onUpdate={() =>
                                openDialog('update', row.original.procID)
                            }
                        />
                    )}
                </div>
            ),
        },
        {
            id: 'pr_number',
            accessorKey: 'pr_number',
            header: 'PR Number',
            enableSorting: true,
            cell: ({ row }) => {
                const p = row.original;
                const isOpen = expanded === p.procID;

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
                        <PrChip row={p} canView={can('view_procurement')} />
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
            <Head title="Mode of Procurement" />
            <PageHeader fullWidth />
            <div className="space-y-5">
                {selected.length > 0 && (
                    <SelectedPanel
                        rows={selected}
                        onRemove={(procID) =>
                            setSelected((s) =>
                                s.filter((r) => r.procID !== procID),
                            )
                        }
                        onClear={() => {
                            setSelected([]);
                            setSelectAll(false);
                        }}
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
                    hasTitleRow={false}
                    rightAlignedColumns={['abc']}
                    renderSubRow={(row) => {
                        if (
                            row.procurement_type !== 'perItem' ||
                            expanded !== row.procID
                        ) {
                            return null;
                        }

                        const items = itemsCache[row.procID];

                        return items ? (
                            <ItemsPanel
                                items={items}
                                perPage={itemsPerPage}
                                onPerPage={setItemsPerPage}
                            />
                        ) : (
                            <div className="sticky left-0 flex w-[100cqw] items-center justify-center gap-2 border-l-2 border-emerald-500 bg-muted/40 py-6 text-sm text-muted-foreground">
                                <Spinner />
                                Loading items…
                            </div>
                        );
                    }}
                    toolbar={(api) => (
                        <FilterPanel
                            api={api}
                            // Bulk edit appears once PRs are ticked.
                            trailing={
                                selected.length > 0 &&
                                can('update_mode::of::procurement') ? (
                                    <Button
                                        onClick={() =>
                                            openDialog(
                                                'bulk',
                                                selected.map((r) => r.procID),
                                            )
                                        }
                                        className="h-10 bg-emerald-600 text-white hover:bg-emerald-700"
                                    >
                                        <Pencil />
                                        Edit ({selected.length})
                                    </Button>
                                ) : undefined
                            }
                            fields={[
                                {
                                    key: 'bac',
                                    label: 'BAC Category',
                                    type: 'select',
                                    options: options.bac_types,
                                    // v1: a new BAC category narrows the category list.
                                    resets: ['category'],
                                },
                                {
                                    key: 'category',
                                    label: 'Category',
                                    type: 'select',
                                    options: options.categories,
                                },
                                {
                                    key: 'ib',
                                    label: 'IB Number',
                                    type: 'select',
                                    options: options.ib_numbers,
                                },
                                {
                                    key: 'mode',
                                    label: 'Current Mode',
                                    type: 'select',
                                    options: options.modes,
                                },
                            ]}
                        />
                    )}
                />
            </div>

            {details && (
                <ProcurementDetailsDialog
                    details={details}
                    stageHistory={stageHistory}
                    onClose={() => closeDialog('pr')}
                />
            )}

            {update?.type === 'perLot' && (
                <LotUpdateDialog
                    // Keyed by the PR only: a save re-sends `update` and must
                    // not remount the modal (it stays on its tab).
                    key={update.procurement.procID}
                    data={update}
                    onClose={() => closeDialog('update')}
                />
            )}

            {bulk && (
                <BulkEditDialog
                    key={bulk.ids.join(',')}
                    data={bulk}
                    onClose={() => closeDialog('bulk')}
                />
            )}

            {update?.type === 'perItem' && update.items.length === 1 && (
                <SingleItemUpdateDialog
                    key={update.procurement.procID}
                    data={update}
                    onClose={() => closeDialog('update')}
                />
            )}

            {update?.type === 'perItem' && update.items.length !== 1 && (
                <ItemUpdateDialog
                    key={update.procurement.procID}
                    data={update}
                    onClose={() => closeDialog('update')}
                />
            )}
        </>
    );
}

/** The row menu: Update opens the Update per Lot / per Item modal over the list. */
function RowMenu({ onUpdate }: { onUpdate: () => void }) {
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
                <DropdownMenuItem
                    onSelect={onUpdate}
                    className="cursor-pointer gap-2.5 font-medium"
                >
                    <Pencil className="size-4 text-amber-600 dark:text-amber-400" />
                    Update
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

function PrChip({ row, canView }: { row: Row; canView: boolean }) {
    const chip =
        'inline-flex items-center whitespace-nowrap rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-mono text-sm font-bold text-emerald-700 dark:border-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300';

    return canView ? (
        // A click opens the Procurements View Details modal over this list
        // (user, 2026-12-10; v1 opened the View page in a new tab);
        // Ctrl/Cmd/middle-click still open the link in a new tab.
        <a
            href={`/mode-of-procurement?pr=${encodeURIComponent(row.procID)}`}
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
                openDialog('pr', row.procID);
            }}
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
                <div className="max-h-96 overflow-auto border-t border-emerald-200 bg-card dark:border-emerald-700">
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
                        <tbody className="divide-y divide-border">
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
                                        <Amount value={r.abc} />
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

/**
 * v1's expanded Per Item table. As in v1, the per-page choice (5/10/25/50,
 * default 10) is shared by every expanded PR, and the footer with it shows
 * only while the PR has more items than that.
 */
function ItemsPanel({
    items,
    perPage,
    onPerPage,
}: {
    items: Item[];
    perPage: number;
    onPerPage: (perPage: number) => void;
}) {
    const [page, setPage] = useState(1);
    const pages = Math.max(1, Math.ceil(items.length / perPage));
    const current = Math.min(page, pages);
    const offset = (current - 1) * perPage;
    const shown = items.slice(offset, offset + perPage);
    const th = 'px-4 py-2.5 text-xs font-semibold text-muted-foreground';

    return (
        <div className="sticky left-0 w-[100cqw] bg-muted/40 p-4">
            <div className="overflow-hidden rounded-lg border border-input bg-card">
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead className="bg-muted">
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
                        <tbody className="divide-y divide-border">
                            {shown.length === 0 ? (
                                <tr>
                                    <td
                                        colSpan={6}
                                        className="px-4 py-10 text-center text-muted-foreground"
                                    >
                                        No items found
                                    </td>
                                </tr>
                            ) : (
                                shown.map((item) => (
                                    <tr
                                        key={item.prItemID}
                                        className="hover:bg-emerald-50"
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
                                            <span className="text-xs text-muted-foreground">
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
                {items.length > perPage && (
                    <div className="flex items-center justify-between gap-3 border-t px-4 py-2.5 text-xs text-muted-foreground">
                        <label className="flex items-center gap-2">
                            Show
                            <select
                                value={perPage}
                                onChange={(e) => {
                                    onPerPage(Number(e.target.value));
                                    setPage(1);
                                }}
                                className="rounded-md border border-input bg-background px-2 py-1 text-xs text-foreground"
                            >
                                {ITEMS_PER_PAGE_OPTIONS.map((n) => (
                                    <option key={n} value={n}>
                                        {n}
                                    </option>
                                ))}
                            </select>
                            per page
                        </label>
                        <span>
                            Showing {offset + 1} to{' '}
                            {Math.min(offset + perPage, items.length)} of{' '}
                            {items.length} items
                        </span>
                        <div className="flex items-center gap-1">
                            <Button
                                variant="outline"
                                size="icon"
                                className="size-7"
                                disabled={current <= 1}
                                onClick={() => setPage(current - 1)}
                                aria-label="Previous items"
                            >
                                <ChevronLeft />
                            </Button>
                            <span className="px-2">
                                {current} / {pages}
                            </span>
                            <Button
                                variant="outline"
                                size="icon"
                                className="size-7"
                                disabled={current >= pages}
                                onClick={() => setPage(current + 1)}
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
