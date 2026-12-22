import { Head, router, useForm, usePoll } from '@inertiajs/react';
import {
    CheckCircle2,
    ChevronDown,
    ClipboardCheck,
    Clock,
    MoreVertical,
    PencilLine,
    X,
} from 'lucide-react';
import { useState } from 'react';
import type { DataTableColumn } from '@/components/data-table';
import { DataTable } from '@/components/data-table';
import { PageHeader } from '@/components/pmis/page-header';
import type {
    HistoryRow,
    ViewData,
} from '@/components/pmis/procurement/procurement-details';
import { ProcurementDetailsDialog } from '@/components/pmis/procurement/procurement-details-dialog';
import type { SupplyEditData } from '@/components/pmis/supply/supply-edit-dialog';
import { SupplyEditDialog } from '@/components/pmis/supply/supply-edit-dialog';
import { Pill } from '@/components/pmis/pmu-rows';
import type { SupplyRow } from '@/components/pmis/supply-rows';
import { SupplyRowsTable } from '@/components/pmis/supply-rows';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Spinner } from '@/components/ui/spinner';
import { useCan } from '@/hooks/use-can';
import { manilaToday } from '@/lib/manila';
import { showAlert } from '@/lib/pmis-alert';
import { cn } from '@/lib/utils';
import type { Paginated, TableState } from '@/types';

type Supply = {
    id: number;
    po_contract_number: string;
    forwarded_at: string | null;
    date_received: string | null;
    remarks: string | null;
};

type Tab = 'pending' | 'received';

type Props = {
    supplies: Paginated<Supply>;
    table: TableState;
    tab: Tab;
    counts: Record<Tab, number>;
    expanded?: SupplyRow[];
    /** The Procurements View Details modal, while the URL has ?pr=procID. */
    details: ViewData | null;
    /** Its stage history, loaded on demand (?history=lot|prItemID). */
    stageHistory?: HistoryRow[];
    /** The Edit modal, while the URL has ?edit=supplies.id. */
    edit: SupplyEditData | null;
};

/** The current query without the given modal params. */
function queryWithout(...drop: string[]): Record<string, string> {
    const query = Object.fromEntries(
        new URLSearchParams(window.location.search),
    );

    for (const key of drop) {
        delete query[key];
    }

    return query;
}

/** The list's query: no Edit or PR modal params. */
const listQuery = () => queryWithout('edit', 'pr', 'history');

/**
 * Open a PR's View Details modal over whatever is open: ?pr=procID is added
 * and ?edit= is kept, so the Edit modal survives a reload.
 */
function openPr(procID: string): void {
    router.get(
        window.location.pathname,
        { ...queryWithout('pr', 'history'), pr: procID },
        {
            only: ['details', 'stageHistory'],
            preserveState: true,
            preserveScroll: true,
        },
    );
}

/** Close it: drop ?pr= and ?history= only (replacing the history entry). */
function closePr(): void {
    router.get(window.location.pathname, queryWithout('pr', 'history'), {
        only: ['details', 'stageHistory'],
        preserveState: true,
        preserveScroll: true,
        replace: true,
    });
}

/** Open a record's Edit modal: ?edit=id, fetching only that prop. */
function openEdit(id: number): void {
    router.get(
        window.location.pathname,
        { ...listQuery(), edit: id },
        { only: ['edit'], preserveState: true, preserveScroll: true },
    );
}

/** Close it: drop the param (replacing the history entry). */
function closeEdit(): void {
    router.get(window.location.pathname, listQuery(), {
        only: ['edit', 'details', 'stageHistory'],
        preserveState: true,
        preserveScroll: true,
        replace: true,
    });
}

const INPUT =
    'mt-1 w-full rounded-lg border border-input bg-background text-foreground px-3 py-1.5 text-[13px] focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500';

const ONLY = ['supplies', 'table', 'tab', 'counts'];

const dash = <span className="text-muted-foreground">—</span>;

const MONTHS = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
];

/**
 * Whole days (Manila calendar) since a "M d, Y g:i A" date the server sent;
 * null when it can't be read.
 */
function daysSince(value: string | null): number | null {
    const m = value?.match(/^([A-Za-z]{3}) (\d{1,2}), (\d{4})/);
    const month = m ? MONTHS.indexOf(m[1] ?? '') : -1;

    if (!m || month < 0) {
        return null;
    }

    const [y = 0, mo = 1, d = 1] = manilaToday().split('-').map(Number);
    const diff =
        Date.UTC(y, mo - 1, d) - Date.UTC(Number(m[3]), month, Number(m[2]));

    return Math.max(0, Math.round(diff / 86_400_000));
}

/** v1 SupplyIndexPage: Pending Receipt and Received, as two tabs of one table. */
export default function SupplyIndex({
    supplies,
    table,
    tab,
    counts,
    expanded,
    details,
    stageHistory,
    edit,
}: Props) {
    const can = useCan();
    const canUpdate = can('update_supply');
    const [openPo, setOpenPo] = useState<string | null>(null);
    const [loadingPo, setLoadingPo] = useState(false);
    // v1 keeps the selection across pages; Pending Receipt only.
    const [selected, setSelected] = useState<Supply[]>([]);
    const [receiving, setReceiving] = useState(false);
    const [reviewingSelection, setReviewingSelection] = useState(false);

    // v1 refreshed the lists every 15 seconds (wire:poll.15s).
    usePoll(15_000, { only: ['supplies', 'counts'] });

    const changeTab = (next: Tab) => {
        if (next === tab) {
            return;
        }

        const { tab: _tab, ...filter } = table.filter;

        // Ticks belong to the Pending tab only; don't bring them back later.
        setSelected([]);
        router.get(
            window.location.pathname,
            {
                // Received is the default, but Pending must say so.
                filter: next === 'pending' ? { ...filter, tab: next } : filter,
                per_page: table.per_page,
                page: 1,
            },
            {
                only: ONLY,
                preserveState: true,
                preserveScroll: true,
                replace: true,
            },
        );
    };

    // A click on a PO / Contract No. opens its PRs / items in a modal (user,
    // 2026-12-14; v1 expanded the row).
    const openPoModal = (po: string) => {
        setOpenPo(po);
        setLoadingPo(true);
        router.reload({
            only: ['expanded'],
            data: { po },
            onFinish: () => setLoadingPo(false),
        });
    };

    // The PR's View Details modal; rendered inside whichever modal is open
    // (nested dialogs stay inside their parent's DialogContent).
    const prModal = details ? (
        <ProcurementDetailsDialog
            details={details}
            stageHistory={stageHistory}
            onClose={closePr}
        />
    ) : null;

    const isSelected = (s: Supply) => selected.some((x) => x.id === s.id);
    const toggle = (s: Supply) =>
        setSelected((list) =>
            list.some((x) => x.id === s.id)
                ? list.filter((x) => x.id !== s.id)
                : [...list, s],
        );
    const pageRows = supplies.data;
    const allSelected = pageRows.length > 0 && pageRows.every(isSelected);

    const columns: DataTableColumn<Supply>[] = [
        ...(tab === 'pending' && canUpdate
            ? [
                  {
                      id: 'select',
                      header: () => (
                          <input
                              type="checkbox"
                              aria-label="Select all on this page"
                              checked={allSelected}
                              onChange={() =>
                                  setSelected((list) =>
                                      allSelected
                                          ? list.filter(
                                                (x) =>
                                                    !pageRows.some(
                                                        (s) => s.id === x.id,
                                                    ),
                                            )
                                          : [
                                                ...list,
                                                ...pageRows.filter(
                                                    (s) =>
                                                        !list.some(
                                                            (x) =>
                                                                x.id === s.id,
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
                              checked={isSelected(row.original)}
                              aria-label={`Select ${row.original.po_contract_number}`}
                              onChange={() => toggle(row.original)}
                              className="size-3.5 accent-emerald-600"
                          />
                      ),
                  } satisfies DataTableColumn<Supply>,
              ]
            : []),
        // Received only; the Pending tab has nothing to act on per row.
        ...(tab === 'received'
            ? [
                  {
                      id: 'actions',
                      header: () => <span className="sr-only">Actions</span>,
                      // Fixed width even without permissions, so the pinned offsets hold.
                      cell: ({ row }) => (
                          <div className="w-8">
                              {canUpdate && (
                                  <RowMenu
                                      po={row.original.po_contract_number}
                                      onEdit={() => openEdit(row.original.id)}
                                  />
                              )}
                          </div>
                      ),
                  } satisfies DataTableColumn<Supply>,
              ]
            : []),
        {
            id: 'po_contract_number',
            accessorKey: 'po_contract_number',
            header: 'PO / Contract No.',
            enableSorting: true,
            cell: ({ row }) => (
                <button
                    type="button"
                    onClick={() => openPoModal(row.original.po_contract_number)}
                    title="View the PRs / items of this PO / Contract"
                    className="inline-flex items-center rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-px font-mono text-[11px] leading-4 font-bold whitespace-nowrap text-emerald-700 hover:border-emerald-400 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
                >
                    {row.original.po_contract_number}
                </button>
            ),
        },
        {
            id: 'forwarded_at',
            accessorKey: 'forwarded_at',
            header: 'Date Forwarded from PMU',
            enableSorting: true,
            cell: ({ row }) => (
                <span className="text-xs font-medium whitespace-nowrap">
                    {row.original.forwarded_at ?? dash}
                </span>
            ),
        },
        ...(tab === 'received'
            ? [
                  {
                      id: 'date_received',
                      accessorKey: 'date_received',
                      header: 'Date Received',
                      enableSorting: true,
                      cell: ({ row }) => (
                          <span className="text-xs font-medium whitespace-nowrap">
                              {row.original.date_received ?? dash}
                          </span>
                      ),
                  } satisfies DataTableColumn<Supply>,
              ]
            : []),
        ...(tab === 'pending'
            ? [
                  {
                      id: 'status',
                      header: 'Status',
                      cell: ({ row }) => {
                          const days = daysSince(row.original.forwarded_at);

                          return (
                              <div className="flex flex-col items-start gap-1">
                                  <Pill tone="amber">Awaiting receipt</Pill>
                                  {days !== null && (
                                      <span className="text-xs text-muted-foreground">
                                          {days === 0
                                              ? 'Forwarded today'
                                              : `${days} ${days === 1 ? 'day' : 'days'} since forwarded`}
                                      </span>
                                  )}
                              </div>
                          );
                      },
                  } satisfies DataTableColumn<Supply>,
              ]
            : []),
        {
            id: 'remarks',
            header: 'Remarks',
            cell: ({ row }) => (
                <div
                    className="max-w-xs truncate text-xs"
                    title={row.original.remarks ?? ''}
                >
                    {row.original.remarks ?? dash}
                </div>
            ),
        },
    ];

    const tabs: { key: Tab; label: string }[] = [
        { key: 'pending', label: 'Pending Receipt' },
        { key: 'received', label: 'Received' },
    ];

    return (
        <>
            <Head title="Supply" />
            <PageHeader fullWidth />
            <div className="space-y-4">
                <DataTable
                    // A fresh table per tab, so its columns never carry over.
                    key={tab}
                    columns={columns}
                    rows={supplies}
                    state={table}
                    only={ONLY}
                    searchPlaceholder="Search PO/contract number, remarks..."
                    getRowId={(row) => String(row.id)}
                    // Ticked Pending rows are green (no overdue data here).
                    rowTone={(row) =>
                        tab === 'pending' && isSelected(row)
                            ? 'selected'
                            : undefined
                    }
                    hasTitleRow={false}
                    emptyAction={
                        tab === 'pending' ? undefined : (
                            <p className="text-xs text-muted-foreground">
                                Mark pending items as received to see them here
                            </p>
                        )
                    }
                    stickyColumns={
                        tab === 'pending'
                            ? canUpdate
                                ? { select: '0' }
                                : { po_contract_number: '0' }
                            : // Actions cell is 2rem wide + 0.5rem padding each side = 3rem.
                              { actions: '0', po_contract_number: '3rem' }
                    }
                    toolbar={() => (
                        <>
                            <div
                                role="tablist"
                                className="flex gap-1 rounded-lg border bg-muted/40 p-0.5"
                            >
                                {tabs.map((t) => (
                                    <button
                                        key={t.key}
                                        type="button"
                                        role="tab"
                                        aria-selected={tab === t.key}
                                        onClick={() => changeTab(t.key)}
                                        className={cn(
                                            'inline-flex items-center gap-2 rounded-md border px-3 py-1 text-[13px] font-medium transition-colors',
                                            // Pending is amber, Received emerald: solid when
                                            // selected, white with a coloured border otherwise.
                                            t.key === 'pending'
                                                ? tab === t.key
                                                    ? 'border-amber-500 bg-amber-500 text-white'
                                                    : 'border-amber-400 bg-card text-amber-700 hover:bg-amber-50 dark:text-amber-300 dark:hover:bg-amber-500/10'
                                                : tab === t.key
                                                  ? 'border-emerald-600 bg-emerald-600 text-white'
                                                  : 'border-emerald-500 bg-card text-emerald-700 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-500/10',
                                        )}
                                    >
                                        {t.key === 'pending' && (
                                            <Clock className="size-4" />
                                        )}
                                        {t.label}
                                        <span
                                            className={cn(
                                                'rounded-full px-1.5 text-xs tabular-nums',
                                                tab === t.key
                                                    ? 'bg-white/20'
                                                    : t.key === 'pending'
                                                      ? 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300'
                                                      : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
                                            )}
                                        >
                                            {counts[t.key].toLocaleString()}
                                        </span>
                                    </button>
                                ))}
                            </div>
                        </>
                    )}
                />

                {canUpdate && tab === 'pending' && selected.length > 0 && (
                    <div className="sticky bottom-4 z-30 flex justify-center">
                        <div className="flex max-w-full flex-wrap items-center gap-x-3 gap-y-1.5 rounded-full border border-emerald-400 bg-card px-4 py-1.5 shadow-lg">
                            <button
                                type="button"
                                onClick={() => setReviewingSelection(true)}
                                title="Review the selected PO / Contracts"
                                className="flex items-center gap-2 rounded-md text-[13px] font-semibold text-emerald-800 hover:underline dark:text-emerald-300"
                            >
                                <ClipboardCheck className="size-4 text-emerald-600" />
                                {selected.length} PO / Contract
                                {selected.length === 1 ? '' : 's'} selected
                                <ChevronDown className="size-3.5" />
                            </button>
                            <button
                                type="button"
                                onClick={() => setSelected([])}
                                className="text-xs font-medium text-red-600 hover:text-red-700 dark:text-red-400"
                            >
                                Clear
                            </button>
                            <Button
                                onClick={() => setReceiving(true)}
                                className="h-8 bg-emerald-600 text-white hover:bg-emerald-700"
                            >
                                <CheckCircle2 />
                                Receive ({selected.length})
                            </Button>
                        </div>
                    </div>
                )}
            </div>

            {openPo !== null && (
                <Dialog open onOpenChange={(open) => !open && setOpenPo(null)}>
                    <DialogContent className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden border-t-2 border-t-emerald-600 p-0 sm:max-w-[96vw]">
                        <DialogHeader className="shrink-0 border-b border-emerald-100 bg-emerald-50 px-5 py-3 pr-12 text-left dark:border-emerald-500/20 dark:bg-emerald-500/10">
                            <DialogTitle className="text-emerald-800 dark:text-emerald-200">
                                PO / Contract No. {openPo}
                            </DialogTitle>
                            <DialogDescription>
                                Linked PRs / Items
                            </DialogDescription>
                        </DialogHeader>
                        {loadingPo || !expanded ? (
                            <div className="flex justify-center py-10">
                                <Spinner />
                            </div>
                        ) : (
                            <div className="pmis-scrollbar min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
                                <SupplyRowsTable
                                    rows={expanded}
                                    onOpenPr={openPr}
                                />
                            </div>
                        )}
                        {!edit && prModal}
                    </DialogContent>
                </Dialog>
            )}

            {reviewingSelection && selected.length > 0 && (
                <SelectedSuppliesDialog
                    supplies={selected}
                    onRemove={(id) => {
                        if (selected.length === 1) {
                            setReviewingSelection(false);
                        }

                        setSelected((list) => list.filter((x) => x.id !== id));
                    }}
                    onClear={() => {
                        setReviewingSelection(false);
                        setSelected([]);
                    }}
                    onReceive={() => {
                        setReviewingSelection(false);
                        setReceiving(true);
                    }}
                    onClose={() => setReviewingSelection(false)}
                />
            )}

            {receiving && (
                <ReceiveDialog
                    supplies={selected}
                    onRemove={(id) =>
                        setSelected((list) => list.filter((x) => x.id !== id))
                    }
                    onClose={() => setReceiving(false)}
                    onDone={() => {
                        setReceiving(false);
                        setSelected([]);
                    }}
                />
            )}

            {edit && (
                <SupplyEditDialog
                    key={edit.supply.id}
                    data={edit}
                    onClose={closeEdit}
                    onOpenPr={openPr}
                    prModal={prModal}
                />
            )}

            {/* ?pr= with no other modal open (a shared link). */}
            {openPo === null && !edit && prModal}
        </>
    );
}

/** The selected POs / Contracts as a list; each can be removed from the selection. */
function SelectedSuppliesDialog({
    supplies,
    onRemove,
    onClear,
    onReceive,
    onClose,
}: {
    supplies: Supply[];
    onRemove: (id: number) => void;
    onClear: () => void;
    onReceive: () => void;
    onClose: () => void;
}) {
    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="flex max-h-[85dvh] flex-col gap-0 overflow-hidden border-t-2 border-t-emerald-600 p-0 sm:max-w-2xl">
                <DialogHeader className="shrink-0 border-b border-emerald-100 bg-emerald-50 px-5 py-3 pr-12 text-left dark:border-emerald-500/20 dark:bg-emerald-500/10">
                    <DialogTitle className="text-emerald-800 dark:text-emerald-200">
                        Selected PO / Contracts ({supplies.length})
                    </DialogTitle>
                    <DialogDescription>
                        Remove a PO / Contract to take it out of the selection.
                    </DialogDescription>
                </DialogHeader>
                <ul className="pmis-scrollbar min-h-0 flex-1 space-y-3 overflow-y-auto bg-muted/30 p-4">
                    {supplies.map((s) => (
                        <li
                            key={s.id}
                            className="relative space-y-1.5 rounded-lg border bg-card p-3 pr-10 shadow-xs"
                        >
                            <span className="inline-flex items-center rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-xs font-bold text-emerald-700 dark:border-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">
                                {s.po_contract_number}
                            </span>
                            <p className="text-xs text-muted-foreground">
                                Forwarded: {s.forwarded_at ?? '—'}
                            </p>
                            <button
                                type="button"
                                onClick={() => onRemove(s.id)}
                                aria-label={`Remove ${s.po_contract_number}`}
                                title="Remove from selection"
                                className="absolute top-2 right-2 rounded p-1 text-red-500 hover:bg-red-50 hover:text-red-700"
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
                        className="mr-auto text-red-600 hover:bg-red-50"
                    >
                        Clear all
                    </Button>
                    <Button variant="secondary" onClick={onClose}>
                        Close
                    </Button>
                    <Button
                        onClick={onReceive}
                        className="bg-emerald-600 text-white hover:bg-emerald-700"
                    >
                        <CheckCircle2 />
                        Receive ({supplies.length})
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

/** v1's "Bulk Mark as Received" modal. */
function ReceiveDialog({
    supplies,
    onRemove,
    onClose,
    onDone,
}: {
    supplies: Supply[];
    onRemove: (id: number) => void;
    onClose: () => void;
    onDone: () => void;
}) {
    const form = useForm({ date_received: manilaToday(), remarks: '' });
    // Review step: check the date and remarks before saving.
    const [reviewing, setReviewing] = useState(false);

    const submit = () => {
        form.transform((d) => ({ ...d, ids: supplies.map((s) => s.id) }));
        form.post('/supply/receive', {
            preserveScroll: true,
            onSuccess: onDone,
            onError: (errs) => {
                // Back to the form, where the field error shows.
                setReviewing(false);
                showAlert({
                    title: 'Error',
                    text: Object.values(errs).join('\n'),
                    icon: 'error',
                    toast: true,
                    position: 'top-end',
                });
            },
        });
    };

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden border-t-2 border-t-emerald-600 p-0 sm:max-w-lg">
                <DialogHeader className="shrink-0 border-b border-emerald-100 bg-emerald-50 px-5 py-3 pr-12 text-left dark:border-emerald-500/20 dark:bg-emerald-500/10">
                    <DialogTitle className="text-emerald-800 dark:text-emerald-200">
                        Bulk Mark as Received
                    </DialogTitle>
                    <DialogDescription>
                        {supplies.length} record(s) selected for receipt.
                    </DialogDescription>
                </DialogHeader>
                <div className="pmis-scrollbar min-h-0 flex-1 overflow-y-auto p-5">
                    {reviewing && (
                        <div className="space-y-4">
                            <p className="text-[13px] font-medium">
                                Please review before confirming.
                            </p>
                            <dl className="space-y-3 rounded-lg border p-4 text-[13px]">
                                <div>
                                    <dt className="text-xs font-medium text-muted-foreground">
                                        PO / Contract Nos. ({supplies.length})
                                    </dt>
                                    <dd className="mt-1 flex flex-wrap gap-2">
                                        {supplies.map((s) => (
                                            <span
                                                key={s.id}
                                                className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
                                            >
                                                {s.po_contract_number}
                                            </span>
                                        ))}
                                    </dd>
                                </div>
                                <div>
                                    <dt className="text-xs font-medium text-muted-foreground">
                                        Date Received
                                    </dt>
                                    <dd className="font-semibold">
                                        {form.data.date_received}
                                    </dd>
                                </div>
                                <div>
                                    <dt className="text-xs font-medium text-muted-foreground">
                                        Remarks
                                    </dt>
                                    <dd className="whitespace-pre-wrap">
                                        {form.data.remarks.trim() || dash}
                                    </dd>
                                </div>
                            </dl>
                        </div>
                    )}
                    <div className={cn('space-y-4', reviewing && 'hidden')}>
                        <div>
                            <p className="mb-2 text-xs font-semibold text-muted-foreground">
                                Selected PO / Contract Nos.
                            </p>
                            <div className="flex flex-wrap gap-2">
                                {supplies.map((s) => (
                                    <span
                                        key={s.id}
                                        className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
                                    >
                                        {s.po_contract_number}
                                        <button
                                            type="button"
                                            onClick={() => onRemove(s.id)}
                                            aria-label={`Remove ${s.po_contract_number}`}
                                        >
                                            <X className="size-3" />
                                        </button>
                                    </span>
                                ))}
                            </div>
                        </div>
                        <label className="block">
                            <span className="text-[13px] font-medium">
                                Date Received{' '}
                                <span className="text-red-500">*</span>
                            </span>
                            <input
                                type="date"
                                value={form.data.date_received}
                                onChange={(e) =>
                                    form.setData(
                                        'date_received',
                                        e.target.value,
                                    )
                                }
                                className={INPUT}
                            />
                            {form.errors.date_received && (
                                <p className="mt-1 text-[13px] text-red-600">
                                    {form.errors.date_received}
                                </p>
                            )}
                            <p className="mt-1 text-xs text-muted-foreground">
                                This date will be applied to all selected
                                records.
                            </p>
                        </label>
                        <label className="block">
                            <span className="text-[13px] font-medium">
                                Remarks{' '}
                                <span className="text-muted-foreground">
                                    (optional)
                                </span>
                            </span>
                            <textarea
                                rows={3}
                                value={form.data.remarks}
                                onChange={(e) =>
                                    form.setData('remarks', e.target.value)
                                }
                                placeholder="Add notes about document receipt..."
                                className={INPUT}
                            />
                        </label>
                    </div>
                </div>
                <DialogFooter className="shrink-0 border-t border-border p-3">
                    <span className="mr-auto self-center text-xs text-muted-foreground">
                        {supplies.length} record(s) will be updated
                    </span>
                    {reviewing ? (
                        <>
                            <Button
                                variant="outline"
                                onClick={() => setReviewing(false)}
                                disabled={form.processing}
                            >
                                Go Back &amp; Edit
                            </Button>
                            <Button
                                onClick={submit}
                                disabled={
                                    form.processing || supplies.length === 0
                                }
                                className="bg-emerald-600 text-white hover:bg-emerald-700"
                            >
                                {form.processing && <Spinner />}
                                Confirm Receive
                            </Button>
                        </>
                    ) : (
                        <>
                            <Button variant="outline" onClick={onClose}>
                                Cancel
                            </Button>
                            <Button
                                onClick={() => setReviewing(true)}
                                disabled={
                                    supplies.length === 0 ||
                                    !form.data.date_received
                                }
                                className="bg-emerald-600 text-white hover:bg-emerald-700"
                            >
                                Receive
                            </Button>
                        </>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

function RowMenu({ po, onEdit }: { po: string; onEdit: () => void }) {
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button
                    variant="ghost"
                    size="icon"
                    className="size-8 text-muted-foreground hover:text-foreground data-[state=open]:bg-accent data-[state=open]:text-foreground"
                    aria-label={`Actions for ${po}`}
                >
                    <MoreVertical />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="min-w-48">
                {/* Opens the Edit modal over the list (user, 2026-12-10). */}
                <DropdownMenuItem
                    onSelect={onEdit}
                    className="cursor-pointer gap-2.5 font-medium"
                >
                    <PencilLine className="size-4 text-amber-600 dark:text-amber-400" />
                    Edit
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
