import { Head, router, useForm, usePoll } from '@inertiajs/react';
import {
    CheckCircle2,
    ChevronDown,
    ChevronRight,
    Clock,
    MoreVertical,
    PencilLine,
    X,
} from 'lucide-react';
import { useState } from 'react';
import type { DataTableColumn } from '@/components/data-table';
import { DataTable } from '@/components/data-table';
import { PageHeader } from '@/components/pmis/page-header';
import { StatusBadge } from '@/components/pmis/status-badge';
import type { SupplyEditData } from '@/components/pmis/supply/supply-edit-dialog';
import { SupplyEditDialog } from '@/components/pmis/supply/supply-edit-dialog';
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
    /** The Edit modal, while the URL has ?edit=supplies.id. */
    edit: SupplyEditData | null;
};

/** The current query without the Edit modal's param. */
function listQuery(): Record<string, string> {
    const query = Object.fromEntries(
        new URLSearchParams(window.location.search),
    );
    delete query.edit;

    return query;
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
        only: ['edit'],
        preserveState: true,
        preserveScroll: true,
        replace: true,
    });
}

const INPUT =
    'mt-1 w-full rounded-lg border border-input bg-background text-foreground px-3 py-2 text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500';

const ONLY = ['supplies', 'table', 'tab', 'counts'];

const dash = <span className="text-muted-foreground">—</span>;

/** v1 SupplyIndexPage: Pending Receipt and Received, as two tabs of one table. */
export default function SupplyIndex({
    supplies,
    table,
    tab,
    counts,
    expanded,
    edit,
}: Props) {
    const can = useCan();
    const canUpdate = can('update_supply');
    const [openPo, setOpenPo] = useState<string | null>(null);
    const [loadingPo, setLoadingPo] = useState(false);
    // v1 keeps the selection across pages; Pending Receipt only.
    const [selected, setSelected] = useState<Supply[]>([]);
    const [receiving, setReceiving] = useState(false);

    // v1 refreshed the lists every 15 seconds (wire:poll.15s).
    usePoll(15_000, { only: ['supplies', 'counts'] });

    const changeTab = (next: Tab) => {
        if (next === tab) {
            return;
        }

        const { tab: _tab, ...filter } = table.filter;

        setOpenPo(null);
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

    const togglePo = (po: string) => {
        if (openPo === po) {
            setOpenPo(null);

            return;
        }

        setOpenPo(po);
        setLoadingPo(true);
        router.reload({
            only: ['expanded'],
            data: { po },
            onFinish: () => setLoadingPo(false),
        });
    };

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
                              className="size-4 accent-emerald-600"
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
            cell: ({ row }) => {
                const s = row.original;
                const open = openPo === s.po_contract_number;

                return (
                    <div className="flex items-center gap-2">
                        <Button
                            variant="ghost"
                            size="icon"
                            className="size-7 shrink-0"
                            aria-expanded={open}
                            aria-label={`${open ? 'Hide' : 'Show'} the PRs of ${s.po_contract_number}`}
                            onClick={() => togglePo(s.po_contract_number)}
                        >
                            {open ? (
                                <ChevronDown className="text-emerald-600 dark:text-emerald-400" />
                            ) : (
                                <ChevronRight className="text-emerald-600 dark:text-emerald-400" />
                            )}
                        </Button>
                        <span className="inline-flex items-center rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-mono text-sm font-bold whitespace-nowrap text-emerald-700 dark:border-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">
                            {s.po_contract_number}
                        </span>
                    </div>
                );
            },
        },
        {
            id: 'forwarded_at',
            accessorKey: 'forwarded_at',
            header: 'Date Forwarded from PMU',
            enableSorting: true,
            cell: ({ row }) => (
                <span className="text-sm font-medium whitespace-nowrap">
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
                          <span className="text-sm font-medium whitespace-nowrap">
                              {row.original.date_received ?? dash}
                          </span>
                      ),
                  } satisfies DataTableColumn<Supply>,
              ]
            : []),
        {
            id: 'remarks',
            header: 'Remarks',
            cell: ({ row }) => (
                <div
                    className="max-w-xs truncate"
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
            <div className="space-y-5">
                <DataTable
                    // A fresh table per tab, so its columns never carry over.
                    key={tab}
                    columns={columns}
                    rows={supplies}
                    state={table}
                    only={ONLY}
                    searchPlaceholder="Search PO/contract number, remarks..."
                    getRowId={(row) => String(row.id)}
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
                    renderSubRow={(row) =>
                        openPo === row.po_contract_number ? (
                            <div className="sticky left-0 w-[100cqw] bg-muted/40 p-4">
                                {loadingPo || !expanded ? (
                                    <div className="flex justify-center py-6">
                                        <Spinner />
                                    </div>
                                ) : (
                                    <SupplyRowsTable rows={expanded} />
                                )}
                            </div>
                        ) : null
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
                                            'inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
                                            tab === t.key
                                                ? 'bg-emerald-600 text-white'
                                                : 'text-muted-foreground hover:bg-muted',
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
                                                    : 'bg-muted text-muted-foreground',
                                            )}
                                        >
                                            {counts[t.key].toLocaleString()}
                                        </span>
                                    </button>
                                ))}
                            </div>
                            {canUpdate && selected.length > 0 && (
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
                                        <CheckCircle2 />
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
                />
            )}
        </>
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

    const submit = () => {
        form.transform((d) => ({ ...d, ids: supplies.map((s) => s.id) }));
        form.post('/supply/receive', {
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
                        Bulk Mark as Received
                    </DialogTitle>
                    <DialogDescription>
                        {supplies.length} record(s) selected for receipt.
                    </DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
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
                        <span className="text-sm font-medium">
                            Date Received{' '}
                            <span className="text-red-500">*</span>
                        </span>
                        <input
                            type="date"
                            value={form.data.date_received}
                            onChange={(e) =>
                                form.setData('date_received', e.target.value)
                            }
                            className={INPUT}
                        />
                        {form.errors.date_received && (
                            <p className="mt-1 text-sm text-red-600">
                                {form.errors.date_received}
                            </p>
                        )}
                        <p className="mt-1 text-xs text-muted-foreground">
                            This date will be applied to all selected records.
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
                            className={INPUT}
                        />
                    </label>
                </div>
                <DialogFooter>
                    <span className="mr-auto self-center text-xs text-muted-foreground">
                        {supplies.length} record(s) will be updated
                    </span>
                    <Button variant="outline" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button
                        onClick={submit}
                        disabled={form.processing || supplies.length === 0}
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
