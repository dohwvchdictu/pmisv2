import { Head, router } from '@inertiajs/react';
import {
    CheckCircle2,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    ClipboardCheck,
    MoreVertical,
    Pencil,
    TriangleAlert,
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
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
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
    // The "N PRs selected" list modal.
    const [viewing, setViewing] = useState(false);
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
                <DataTable
                    columns={columns}
                    pinnedRows={selected}
                    rowTone={(r) =>
                        isSelected(r.procID)
                            ? oddModeIds(selected).has(r.procID)
                                ? 'warning'
                                : 'selected'
                            : undefined
                    }
                    pinnedLabel={`Selected (${selected.length}): pinned here while you search or filter`}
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

                {selected.length > 0 && (
                    <SelectionActionBar
                        rows={selected}
                        onView={() => setViewing(true)}
                        onClear={() => {
                            setSelected([]);
                            setSelectAll(false);
                        }}
                        onEdit={
                            can('update_mode::of::procurement')
                                ? () =>
                                      openDialog(
                                          'bulk',
                                          selected.map((r) => r.procID),
                                      )
                                : undefined
                        }
                    />
                )}
            </div>

            {viewing && selected.length > 0 && (
                <SelectedListDialog
                    rows={selected}
                    canView={can('view_procurement')}
                    onRemove={(procID) => {
                        if (selected.length === 1) {
                            setViewing(false);
                            setSelectAll(false);
                        }
                        setSelected((s) =>
                            s.filter((r) => r.procID !== procID),
                        );
                    }}
                    onKeep={(ids) =>
                        setSelected((s) =>
                            s.filter((r) => ids.includes(r.procID)),
                        )
                    }
                    onClear={() => {
                        setViewing(false);
                        setSelected([]);
                        setSelectAll(false);
                    }}
                    onEdit={
                        can('update_mode::of::procurement')
                            ? () => {
                                  setViewing(false);
                                  openDialog(
                                      'bulk',
                                      selected.map((r) => r.procID),
                                  );
                              }
                            : undefined
                    }
                    onClose={() => setViewing(false)}
                />
            )}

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

/** The PRs whose mode differs from the most common one (empty when all share a mode). */
function oddModeIds(rows: Row[]): Set<string> {
    const counts = new Map<string, number>();
    for (const r of rows) {
        if (r.mode) {
            counts.set(r.mode, (counts.get(r.mode) ?? 0) + 1);
        }
    }
    const majority = [...counts].sort((x, y) => y[1] - x[1])[0]?.[0];

    return new Set(
        counts.size > 1
            ? rows
                  .filter((r) => r.mode && r.mode !== majority)
                  .map((r) => r.procID)
            : [],
    );
}

/** Why these PRs can't be Bulk Edited together by mode (null when they can). */
function modeProblem(rows: Row[]): string | null {
    const modes = new Set(rows.map((r) => r.mode).filter(Boolean));

    return modes.size > 1
        ? 'The selected PRs have different modes of procurement. Bulk Edit needs the same mode.'
        : modes.size === 0
          ? 'None of the selected PRs has a mode of procurement yet.'
          : null;
}

/** The selected PRs as a list; each can be removed from the selection. */
function SelectedListDialog({
    rows,
    canView,
    onRemove,
    onKeep,
    onClear,
    onEdit,
    onClose,
}: {
    rows: Row[];
    canView: boolean;
    onRemove: (procID: string) => void;
    onKeep: (procIDs: string[]) => void;
    onClear: () => void;
    /** Opens Bulk Edit (needs the update permission). */
    onEdit?: () => void;
    onClose: () => void;
}) {
    const odd = oddModeIds(rows);
    const reason = modeProblem(rows);

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="flex max-h-[85dvh] flex-col gap-0 overflow-hidden border-t-4 border-t-emerald-600 p-0 sm:max-w-3xl">
                <DialogHeader className="shrink-0 border-b border-emerald-100 bg-emerald-50 px-6 py-4 pr-12 dark:border-emerald-500/20 dark:bg-emerald-500/10">
                    <DialogTitle className="text-emerald-800 dark:text-emerald-200">
                        Selected PRs ({rows.length})
                    </DialogTitle>
                    <DialogDescription>
                        Remove a PR to take it out of the selection.
                    </DialogDescription>
                </DialogHeader>
                <div
                    className={cn(
                        'shrink-0 border-b',
                        reason ? 'bg-amber-50 dark:bg-amber-900/20' : 'bg-card',
                    )}
                >
                    <div className="pt-3">
                        <SelectionSummary rows={rows} onKeep={onKeep} />
                    </div>
                </div>
                <ul className="pmis-scrollbar min-h-0 flex-1 space-y-3 overflow-y-auto bg-muted/30 p-5">
                    {rows.map((r) => (
                        <li
                            key={r.procID}
                            className={cn(
                                'relative space-y-1.5 rounded-lg border bg-card p-3 pr-10 shadow-xs',
                                odd.has(r.procID)
                                    ? 'border-amber-400 bg-amber-50/60 ring-1 ring-amber-200 dark:bg-amber-900/10'
                                    : 'border-border',
                            )}
                        >
                            <div className="flex items-center justify-between gap-2">
                                <PrChip row={r} canView={canView} />
                                <Amount value={r.abc} />
                            </div>
                            <p
                                className="line-clamp-2 text-xs leading-snug font-medium"
                                title={r.procurement_program_project ?? ''}
                            >
                                {r.procurement_program_project}
                            </p>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                <Mode value={r.mode} />
                                <Status value={r.status} />
                                {odd.has(r.procID) && (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-500/20 dark:text-amber-200">
                                        <TriangleAlert className="size-3" />
                                        Different mode
                                    </span>
                                )}
                            </div>
                            <button
                                type="button"
                                onClick={() => onRemove(r.procID)}
                                aria-label={`Remove ${r.pr_number ?? ''}`}
                                title="Remove from selection"
                                className="absolute top-2 right-2 rounded p-1 text-red-500 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-500/10 dark:hover:text-red-300"
                            >
                                <X className="size-4" />
                            </button>
                        </li>
                    ))}
                </ul>
                <DialogFooter className="shrink-0 border-t border-border p-3">
                    <Button
                        variant="outline"
                        onClick={onClear}
                        className="mr-auto text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
                    >
                        Clear all
                    </Button>
                    <Button variant="secondary" onClick={onClose}>
                        Close
                    </Button>
                    {onEdit && (
                        <Button
                            onClick={onEdit}
                            disabled={!!reason}
                            title={reason ?? undefined}
                            className="bg-emerald-600 text-white hover:bg-emerald-700"
                        >
                            <Pencil />
                            Edit ({rows.length})
                        </Button>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

/**
 * The floating bar at the bottom of the screen: it stays in view while the
 * list scrolls, with the selection's count and total, Clear and Edit.
 */
function SelectionActionBar({
    rows,
    onView,
    onClear,
    onEdit,
}: {
    rows: Row[];
    /** Opens the list of the selected PRs. */
    onView: () => void;
    onClear: () => void;
    /** Opens Bulk Edit (needs the update permission). */
    onEdit?: () => void;
}) {
    const reason = modeProblem(rows);
    const total = rows.reduce((sum, r) => sum + (r.abc ?? 0), 0);

    return (
        <div className="sticky bottom-4 z-30 flex justify-center">
            <div
                className={cn(
                    'flex max-w-full flex-wrap items-center gap-x-4 gap-y-2 rounded-full border bg-card px-5 py-2.5 shadow-lg',
                    reason ? 'border-amber-400' : 'border-emerald-400',
                )}
            >
                <button
                    type="button"
                    onClick={onView}
                    title="View the selected PRs"
                    className="flex items-center gap-2 rounded-md text-sm font-semibold text-emerald-800 hover:underline dark:text-emerald-300"
                >
                    <ClipboardCheck className="size-5 text-emerald-600" />
                    {rows.length} PR{rows.length === 1 ? '' : 's'} selected
                    <ChevronDown className="size-4" />
                </button>
                <span className="text-xs text-muted-foreground">
                    ₱
                    {total.toLocaleString('en-US', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                    })}
                </span>
                {reason && (
                    <span className="flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-300">
                        <TriangleAlert className="size-4" />
                        Different modes
                    </span>
                )}
                <button
                    type="button"
                    onClick={onClear}
                    className="text-xs font-medium text-red-600 hover:text-red-700 dark:text-red-400"
                >
                    Clear
                </button>
                {onEdit && (
                    <Button
                        onClick={onEdit}
                        disabled={!!reason}
                        title={reason ?? undefined}
                        className="h-9 bg-emerald-600 text-white hover:bg-emerald-700"
                    >
                        <Pencil />
                        Edit ({rows.length})
                    </Button>
                )}
            </div>
        </div>
    );
}

/**
 * What the selection holds: a chip per mode and status, and, when the modes
 * differ, why Bulk Edit won't open with the buttons to fix it.
 */
function SelectionSummary({
    rows,
    onKeep,
}: {
    rows: Row[];
    /** Narrow the selection to these PRs (the "Keep …" buttons). */
    onKeep: (procIDs: string[]) => void;
}) {
    // Bulk Edit needs one mode (the modal checks the schedule data too).
    const byMode = new Map<string, Row[]>();
    for (const r of rows) {
        if (r.mode) {
            byMode.set(r.mode, [...(byMode.get(r.mode) ?? []), r]);
        }
    }
    // The most common mode is the one Bulk Edit would keep; PRs with another mode are the odd ones out.
    const majority = [...byMode].sort(
        (x, y) => y[1].length - x[1].length,
    )[0]?.[0];
    const odd = (r: Row) => !!r.mode && byMode.size > 1 && r.mode !== majority;
    const oddRows = rows.filter(odd);
    const byStatus = new Map<string, number>();
    for (const r of rows) {
        const key = r.status || 'Pending';
        byStatus.set(key, (byStatus.get(key) ?? 0) + 1);
    }
    const chip =
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium';
    const reason = modeProblem(rows);

    return (
        <>
            <div className="flex flex-wrap items-center gap-1.5 px-4 pb-3">
                {[...byMode].map(([mode, list]) => (
                    <span
                        key={mode}
                        className={cn(
                            chip,
                            byMode.size > 1 && mode !== majority
                                ? 'border-amber-300 bg-amber-100 text-amber-800 dark:border-amber-700 dark:bg-amber-500/20 dark:text-amber-200'
                                : 'border-emerald-300 bg-card text-emerald-800 dark:text-emerald-300',
                        )}
                    >
                        {mode}
                        <span className="font-bold tabular-nums">
                            {list.length}
                        </span>
                    </span>
                ))}
                {rows.some((r) => !r.mode) && (
                    <span
                        className={cn(
                            chip,
                            'border-border bg-card text-muted-foreground',
                        )}
                    >
                        No Mode
                        <span className="font-bold tabular-nums">
                            {rows.filter((r) => !r.mode).length}
                        </span>
                    </span>
                )}
                <span className="mx-1 h-4 w-px bg-border" aria-hidden />
                {[...byStatus].map(([status, n]) => (
                    <span
                        key={status}
                        className={cn(
                            chip,
                            'border-border bg-muted text-muted-foreground',
                        )}
                    >
                        {status}
                        <span className="font-bold tabular-nums">{n}</span>
                    </span>
                ))}
            </div>
            {reason && (
                <div className="flex flex-wrap items-center gap-2 border-t border-amber-200 px-4 py-2 text-xs text-amber-800 dark:border-amber-800 dark:text-amber-200">
                    <TriangleAlert className="size-4 shrink-0" />
                    <span>{reason}</span>
                    {[...byMode].map(([mode, list]) => (
                        <button
                            key={mode}
                            type="button"
                            onClick={() => onKeep(list.map((r) => r.procID))}
                            className="rounded-full border border-amber-300 bg-card px-2.5 py-0.5 font-medium text-amber-800 hover:bg-amber-100 dark:text-amber-200"
                        >
                            Keep {mode} ×{list.length}
                        </button>
                    ))}
                    {oddRows.length > 0 && (
                        <button
                            type="button"
                            onClick={() =>
                                onKeep(
                                    rows
                                        .filter((r) => !odd(r))
                                        .map((r) => r.procID),
                                )
                            }
                            className="rounded-full border border-red-300 bg-card px-2.5 py-0.5 font-medium text-red-700 hover:bg-red-50 dark:text-red-300"
                        >
                            Remove mismatched ({oddRows.length})
                        </button>
                    )}
                </div>
            )}
        </>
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
                                        className="hover:bg-emerald-50 dark:hover:bg-emerald-500/10"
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
