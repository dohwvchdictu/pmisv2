import { Head, router, useForm, usePoll } from '@inertiajs/react';
import {
    ChevronDown,
    ChevronRight,
    Eye,
    Inbox,
    MoreVertical,
    PencilLine,
    X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { DataTableColumn } from '@/components/data-table';
import { DataTable } from '@/components/data-table';
import { FilterPanel } from '@/components/pmis/filter-panel';
import { PageHeader } from '@/components/pmis/page-header';
import type { PmuEditData } from '@/components/pmis/pmu/pmu-edit-dialog';
import { PmuEditDialog } from '@/components/pmis/pmu/pmu-edit-dialog';
import type { Badge, PmuRow } from '@/components/pmis/pmu-rows';
import { Pill, PmuRowsTable } from '@/components/pmis/pmu-rows';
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
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Spinner } from '@/components/ui/spinner';
import { useCan } from '@/hooks/use-can';
import { manilaNow } from '@/lib/manila';
import { showAlert } from '@/lib/pmis-alert';
import { cn } from '@/lib/utils';
import type { Paginated, TableState } from '@/types';

type Tab = 'pending' | 'received';

type NoaRow = {
    noa: string;
    date_forwarded: string | null;
    notice_of_award: string | null;
    count: number;
    // Received tab only.
    date_received?: string | null;
    remarks?: string | null;
    po_status?: Badge[];
    po_issuance?: Badge[];
};

type Details = {
    noa: string;
    date_forwarded: string | null;
    notice_of_award: string | null;
    rows: PmuRow[];
};

type Props = {
    noas: Paginated<NoaRow>;
    table: TableState;
    tab: Tab;
    counts: Record<Tab, number>;
    expanded?: PmuRow[];
    details?: Details | null;
    /** The Update modal, while the URL has ?edit=NOA number. */
    edit: PmuEditData | null;
};

/** The current query without the Update modal's param. */
function listQuery(): Record<string, string> {
    const query = Object.fromEntries(
        new URLSearchParams(window.location.search),
    );
    delete query.edit;

    return query;
}

/** Open the NOA's Update modal: ?edit=NOA, fetching only that prop. */
function openEdit(noa: string): void {
    router.get(
        window.location.pathname,
        { ...listQuery(), edit: noa },
        { only: ['edit'], preserveState: true, preserveScroll: true },
    );
}

/** Close it: drop the param (replacing the history entry). */
function closeEdit(): void {
    router.get(window.location.pathname, listQuery(), {
        only: ['edit'],
        preserveState: true,
        preserveScroll: true,
        replace: true,
    });
}

const PO_STATUS_OPTIONS = [
    { value: 'pending_entry', label: 'Pending Entry' },
    { value: 'po_prep', label: 'PO Preparation' },
    { value: 'usec', label: 'For Approval of HOPE' },
    { value: 'return_to_bac', label: 'Return to BAC' },
    { value: 'for_end_user_compliance', label: 'For End-User Compliance' },
    { value: 'forwarded_to_supply', label: 'Forwarded to Supply' },
];

const PO_ISSUANCE_OPTIONS = [
    { value: 'on_track', label: 'On Track' },
    { value: 'due_soon', label: 'Due Soon' },
    { value: 'overdue', label: 'Overdue' },
    { value: 'exceeded', label: 'Exceeded Deadline' },
];

const SELECT =
    'w-full rounded-lg border border-input bg-background text-foreground px-3 py-2 text-sm';

const ONLY = ['noas', 'table', 'tab', 'counts'];

const dash = <span className="text-muted-foreground">—</span>;

/** v1 PmuIndexPage: Pending Receipt and Received, as two tabs of one table. */
export default function PmuIndex({
    noas,
    table,
    tab,
    counts,
    expanded,
    details,
    edit,
}: Props) {
    const can = useCan();
    const canReceive = can('update_pmu');
    const [openNoa, setOpenNoa] = useState<string | null>(null);
    const [loadingNoa, setLoadingNoa] = useState(false);
    // v1 keeps the selection across pages; Pending Receipt only.
    const [selected, setSelected] = useState<string[]>([]);
    const [receiving, setReceiving] = useState(false);
    const [viewing, setViewing] = useState(false);

    // v1 refreshed the list every 10 seconds (wire:poll.10s).
    usePoll(10_000, { only: ['noas', 'counts'] });

    const changeTab = (next: Tab) => {
        if (next === tab) {
            return;
        }

        // The PO filters only exist on Received; keep just the search.
        const filter: Record<string, string> = table.filter.search
            ? { search: table.filter.search }
            : {};

        setOpenNoa(null);
        router.get(
            window.location.pathname,
            {
                filter: next === 'received' ? { ...filter, tab: next } : filter,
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

    const toggleNoa = (noa: string) => {
        if (openNoa === noa) {
            setOpenNoa(null);

            return;
        }

        setOpenNoa(noa);
        setLoadingNoa(true);
        router.reload({
            only: ['expanded'],
            data: { noa },
            onFinish: () => setLoadingNoa(false),
        });
    };

    const openDetails = (noa: string) => {
        setViewing(true);
        router.reload({ only: ['details'], data: { view: noa } });
    };

    // v1's /pmu/{id}/view URL lands here with ?view=.
    useEffect(() => {
        const view = new URLSearchParams(window.location.search).get('view');

        if (view) {
            openDetails(view);
        }
    }, []);

    const pageRows = noas.data;
    const allSelected =
        pageRows.length > 0 && pageRows.every((g) => selected.includes(g.noa));

    const columns: DataTableColumn<NoaRow>[] = [
        ...(tab === 'pending' && canReceive
            ? [
                  {
                      id: 'select',
                      header: () => (
                          <input
                              type="checkbox"
                              aria-label="Select all on this page"
                              checked={allSelected}
                              onChange={() =>
                                  setSelected((s) =>
                                      allSelected
                                          ? s.filter(
                                                (n) =>
                                                    !pageRows.some(
                                                        (g) => g.noa === n,
                                                    ),
                                            )
                                          : [
                                                ...new Set([
                                                    ...s,
                                                    ...pageRows.map(
                                                        (g) => g.noa,
                                                    ),
                                                ]),
                                            ],
                                  )
                              }
                              className="size-4 accent-emerald-600"
                          />
                      ),
                      cell: ({ row }) => (
                          <input
                              type="checkbox"
                              checked={selected.includes(row.original.noa)}
                              aria-label={`Select ${row.original.noa}`}
                              onChange={() =>
                                  setSelected((s) =>
                                      s.includes(row.original.noa)
                                          ? s.filter(
                                                (n) => n !== row.original.noa,
                                            )
                                          : [...s, row.original.noa],
                                  )
                              }
                              className="size-4 accent-emerald-600"
                          />
                      ),
                  } satisfies DataTableColumn<NoaRow>,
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
                              {(can('view_pmu') || canReceive) && (
                                  <RowMenu
                                      noa={row.original.noa}
                                      canView={can('view_pmu')}
                                      canUpdate={canReceive}
                                      onView={() =>
                                          openDetails(row.original.noa)
                                      }
                                      onUpdate={() =>
                                          openEdit(row.original.noa)
                                      }
                                  />
                              )}
                          </div>
                      ),
                  } satisfies DataTableColumn<NoaRow>,
              ]
            : []),
        {
            id: 'notice_of_award_number',
            accessorKey: 'noa',
            header: 'Notice of Award Number',
            enableSorting: true,
            cell: ({ row }) => {
                const g = row.original;
                const open = openNoa === g.noa;

                return (
                    <div className="flex items-center gap-2">
                        <Button
                            variant="ghost"
                            size="icon"
                            className="size-7 shrink-0"
                            aria-expanded={open}
                            aria-label={`${open ? 'Hide' : 'Show'} the PRs of ${g.noa}`}
                            onClick={() => toggleNoa(g.noa)}
                        >
                            {open ? (
                                <ChevronDown className="text-emerald-600 dark:text-emerald-400" />
                            ) : (
                                <ChevronRight className="text-emerald-600 dark:text-emerald-400" />
                            )}
                        </Button>
                        <span
                            className={cn(
                                'inline-flex items-center rounded-md border px-2.5 py-1 font-mono text-sm font-bold whitespace-nowrap',
                                tab === 'pending'
                                    ? 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-700 dark:bg-amber-900/30 dark:text-amber-300'
                                    : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300',
                            )}
                        >
                            {g.noa}
                        </span>
                    </div>
                );
            },
        },
        {
            id: 'count',
            header: 'PRs',
            cell: ({ row }) => {
                const g = row.original;
                const open = openNoa === g.noa;

                return (
                    <button
                        type="button"
                        onClick={() => toggleNoa(g.noa)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400"
                    >
                        {g.count} {g.count === 1 ? 'PR' : 'PRs'}
                        {open ? (
                            <ChevronDown className="size-3.5" />
                        ) : (
                            <ChevronRight className="size-3.5" />
                        )}
                    </button>
                );
            },
        },
        {
            id: 'date_forwarded',
            accessorKey: 'date_forwarded',
            header: 'Date Forwarded From BAC',
            enableSorting: true,
            cell: ({ row }) => (
                <span className="text-sm font-medium whitespace-nowrap">
                    {row.original.date_forwarded ?? dash}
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
                          <span className="text-sm font-medium whitespace-nowrap">
                              {row.original.date_received ?? dash}
                          </span>
                      ),
                  } satisfies DataTableColumn<NoaRow>,
              ]
            : []),
        {
            id: 'notice_of_award',
            accessorKey: 'notice_of_award',
            header: 'Notice of Award Date',
            enableSorting: true,
            cell: ({ row }) => (
                <span className="text-sm font-medium whitespace-nowrap">
                    {row.original.notice_of_award ?? dash}
                </span>
            ),
        },
        ...(tab === 'received'
            ? [
                  {
                      id: 'po_status',
                      header: 'PO Status',
                      cell: ({ row }) => (
                          <div className="flex flex-col items-start gap-1">
                              {(row.original.po_status ?? []).map((b) => (
                                  <Pill key={b.label} tone={b.tone}>
                                      {b.label}
                                  </Pill>
                              ))}
                          </div>
                      ),
                  } satisfies DataTableColumn<NoaRow>,
                  {
                      id: 'po_issuance',
                      header: 'PO Issuance',
                      cell: ({ row }) => (
                          <div className="flex flex-col items-start gap-1">
                              {(row.original.po_issuance ?? []).map((b) => (
                                  <Pill key={b.label} tone={b.tone}>
                                      {b.label}
                                  </Pill>
                              ))}
                          </div>
                      ),
                  } satisfies DataTableColumn<NoaRow>,
                  {
                      id: 'remarks',
                      header: 'Remarks',
                      cell: ({ row }) => (
                          <div className="max-w-xs whitespace-normal">
                              {row.original.remarks ?? dash}
                          </div>
                      ),
                  } satisfies DataTableColumn<NoaRow>,
              ]
            : []),
    ];

    const tabs: { key: Tab; label: string }[] = [
        { key: 'pending', label: 'Pending Receipt' },
        { key: 'received', label: 'Received' },
    ];

    return (
        <>
            <Head title="PMU" />
            <PageHeader fullWidth />
            <div className="space-y-5">
                <DataTable
                    // A fresh table per tab, so its columns never carry over.
                    key={tab}
                    columns={columns}
                    rows={noas}
                    state={table}
                    only={ONLY}
                    searchPlaceholder="Search NOA, PR, PO / Contract numbers..."
                    getRowId={(row) => row.noa}
                    hasTitleRow={false}
                    emptyAction={
                        tab === 'received' ? (
                            <p className="text-xs text-muted-foreground">
                                Mark pending NOAs as received to see them here
                            </p>
                        ) : undefined
                    }
                    stickyColumns={
                        tab === 'pending'
                            ? canReceive
                                ? { select: '0' }
                                : { notice_of_award_number: '0' }
                            : // Actions cell is 2rem wide + 0.5rem padding each side = 3rem.
                              { actions: '0', notice_of_award_number: '3rem' }
                    }
                    renderSubRow={(row) =>
                        openNoa === row.noa ? (
                            <div className="sticky left-0 w-[100cqw] bg-muted/40 p-4">
                                {loadingNoa || !expanded ? (
                                    <div className="flex justify-center py-6">
                                        <Spinner />
                                    </div>
                                ) : (
                                    <PmuRowsTable rows={expanded} />
                                )}
                            </div>
                        ) : null
                    }
                    toolbar={(api) => (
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
                                            'inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
                                            tab === t.key
                                                ? 'bg-emerald-600 text-white'
                                                : 'text-muted-foreground hover:bg-muted',
                                        )}
                                    >
                                        {t.key === 'pending' && (
                                            <Inbox className="size-4" />
                                        )}
                                        {t.label}
                                        <span
                                            className={cn(
                                                'rounded-full px-1.5 text-xs tabular-nums',
                                                tab === t.key
                                                    ? 'bg-white/20'
                                                    : 'bg-muted text-muted-foreground',
                                            )}
                                        >
                                            {counts[t.key].toLocaleString()}
                                        </span>
                                    </button>
                                ))}
                            </div>
                            {tab === 'received' && (
                                <FilterPanel
                                    api={api}
                                    fields={[
                                        {
                                            key: 'po_status',
                                            label: 'PO Status',
                                            type: 'select',
                                            options: PO_STATUS_OPTIONS,
                                        },
                                        {
                                            key: 'po_issuance',
                                            label: 'PO Issuance',
                                            type: 'select',
                                            options: PO_ISSUANCE_OPTIONS,
                                        },
                                    ]}
                                />
                            )}
                            {canReceive &&
                                tab === 'pending' &&
                                selected.length > 0 && (
                                    <div className="ml-auto flex items-center gap-2 text-sm">
                                        <StatusBadge tone="emerald">
                                            {selected.length} selected
                                        </StatusBadge>
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            onClick={() => setSelected([])}
                                        >
                                            Clear
                                        </Button>
                                        <Button
                                            size="sm"
                                            onClick={() => setReceiving(true)}
                                            className="bg-emerald-600 text-white hover:bg-emerald-700"
                                        >
                                            Receive
                                        </Button>
                                    </div>
                                )}
                        </>
                    )}
                />
            </div>

            {receiving && (
                <ReceiveDialog
                    noas={selected}
                    onRemove={(noa) =>
                        setSelected((s) => s.filter((n) => n !== noa))
                    }
                    onClose={() => setReceiving(false)}
                    onDone={() => {
                        setReceiving(false);
                        setSelected([]);
                    }}
                />
            )}

            {viewing && (
                <Dialog
                    open
                    onOpenChange={(open) => !open && setViewing(false)}
                >
                    <DialogContent className="max-h-[92dvh] overflow-y-auto border-t-4 border-t-emerald-600 sm:max-w-[96vw]">
                        <DialogHeader className="-mx-6 -mt-6 rounded-t-xl border-b border-emerald-100 bg-emerald-50 px-6 py-4 pr-12 dark:border-emerald-500/20 dark:bg-emerald-500/10">
                            <DialogTitle className="text-emerald-800 dark:text-emerald-200">
                                Notice of Award No. {details?.noa ?? ''}
                            </DialogTitle>
                            <DialogDescription>
                                Linked PRs / Items
                            </DialogDescription>
                        </DialogHeader>
                        {!details ? (
                            <div className="flex justify-center py-10">
                                <Spinner />
                            </div>
                        ) : (
                            <div className="space-y-4">
                                <div className="grid grid-cols-1 gap-4 rounded-lg border p-4 sm:grid-cols-3">
                                    <Info
                                        label="Notice of Award No."
                                        value={details.noa}
                                    />
                                    <Info
                                        label="Date Forwarded"
                                        value={details.date_forwarded ?? '—'}
                                    />
                                    <Info
                                        label="Notice of Award Date"
                                        value={details.notice_of_award ?? '—'}
                                    />
                                </div>
                                <PmuRowsTable
                                    rows={details.rows}
                                    showStatus={false}
                                />
                            </div>
                        )}
                    </DialogContent>
                </Dialog>
            )}

            {edit && (
                <PmuEditDialog key={edit.noa} data={edit} onClose={closeEdit} />
            )}
        </>
    );
}

function Info({ label, value }: { label: string; value: string }) {
    return (
        <div>
            <p className="text-xs font-medium text-muted-foreground">{label}</p>
            <p className="text-sm font-semibold text-foreground">{value}</p>
        </div>
    );
}

/** v1's bulk "Mark as Received" modal. */
function ReceiveDialog({
    noas,
    onRemove,
    onClose,
    onDone,
}: {
    noas: string[];
    onRemove: (noa: string) => void;
    onClose: () => void;
    onDone: () => void;
}) {
    const form = useForm({ date_received: manilaNow(), remarks: '' });

    const submit = () => {
        form.transform((d) => ({ ...d, noas }));
        form.post('/pmu/receive', {
            preserveScroll: true,
            onSuccess: onDone,
            onError: (errs) =>
                showAlert({
                    title: 'Error',
                    text: Object.values(errs).join('\n'),
                    icon: 'error',
                    toast: true,
                    position: 'top-end',
                }),
        });
    };

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="border-t-4 border-t-emerald-600 sm:max-w-lg">
                <DialogHeader className="-mx-6 -mt-6 rounded-t-xl border-b border-emerald-100 bg-emerald-50 px-6 py-4 pr-12 dark:border-emerald-500/20 dark:bg-emerald-500/10">
                    <DialogTitle className="text-emerald-800 dark:text-emerald-200">
                        Mark as Received
                    </DialogTitle>
                    <DialogDescription>
                        {noas.length} NOA(s) selected for receipt.
                    </DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                    <div>
                        <p className="mb-2 text-xs font-semibold text-muted-foreground">
                            Selected NOA Numbers
                        </p>
                        <div className="flex flex-wrap gap-2">
                            {noas.map((noa) => (
                                <span
                                    key={noa}
                                    className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
                                >
                                    {noa}
                                    <button
                                        type="button"
                                        onClick={() => onRemove(noa)}
                                        aria-label={`Remove ${noa}`}
                                    >
                                        <X className="size-3" />
                                    </button>
                                </span>
                            ))}
                        </div>
                    </div>
                    <label className="block">
                        <span className="text-sm font-medium">
                            Date Received{' '}
                            <span className="text-red-500">*</span>
                        </span>
                        <input
                            type="datetime-local"
                            value={form.data.date_received}
                            onChange={(e) =>
                                form.setData('date_received', e.target.value)
                            }
                            className={cn(SELECT, 'mt-1')}
                        />
                        {form.errors.date_received && (
                            <p className="mt-1 text-sm text-red-600">
                                {form.errors.date_received}
                            </p>
                        )}
                        <p className="mt-1 text-xs text-muted-foreground">
                            This date will be applied to all selected NOA
                            numbers.
                        </p>
                    </label>
                    <label className="block">
                        <span className="text-sm font-medium">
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
                            className={cn(SELECT, 'mt-1')}
                        />
                    </label>
                </div>
                <DialogFooter>
                    <span className="mr-auto self-center text-xs text-muted-foreground">
                        {noas.length} record(s) will be updated
                    </span>
                    <Button variant="outline" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button
                        onClick={submit}
                        disabled={form.processing || noas.length === 0}
                        className="bg-emerald-600 text-white hover:bg-emerald-700"
                    >
                        {form.processing && <Spinner />}
                        Confirm Receive
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

function RowMenu({
    noa,
    canView,
    canUpdate,
    onView,
    onUpdate,
}: {
    noa: string;
    canView: boolean;
    canUpdate: boolean;
    onView: () => void;
    onUpdate: () => void;
}) {
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button
                    variant="ghost"
                    size="icon"
                    className="size-8 text-muted-foreground hover:text-foreground data-[state=open]:bg-accent data-[state=open]:text-foreground"
                    aria-label={`Actions for ${noa}`}
                >
                    <MoreVertical />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="min-w-48">
                {canView && (
                    <DropdownMenuItem
                        onSelect={onView}
                        className="cursor-pointer gap-2.5 font-medium"
                    >
                        <Eye className="size-4 text-blue-600 dark:text-blue-400" />
                        View Details
                    </DropdownMenuItem>
                )}
                {canUpdate && (
                    // Opens the Update modal over the list (user, 2026-12-10).
                    <DropdownMenuItem
                        onSelect={onUpdate}
                        className="cursor-pointer gap-2.5 font-medium"
                    >
                        <PencilLine className="size-4 text-amber-600 dark:text-amber-400" />
                        Update
                    </DropdownMenuItem>
                )}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
