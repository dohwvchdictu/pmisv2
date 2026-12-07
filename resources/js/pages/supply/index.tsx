import { Head, Link, router, useForm, usePoll } from '@inertiajs/react';
import {
    CheckCircle2,
    ChevronDown,
    ChevronRight,
    Clock,
    MoreVertical,
    PencilLine,
    Search,
    X,
} from 'lucide-react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { Page } from '@/components/pmis/server-pager';
import { ServerPager } from '@/components/pmis/server-pager';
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

type Supply = {
    id: number;
    po_contract_number: string;
    forwarded_at: string | null;
    date_received: string | null;
    remarks: string | null;
};

type Filters = {
    search: string;
    pending_per_page: number;
    received_per_page: number;
};

type Props = {
    pending: Page<Supply>;
    received: Page<Supply>;
    filters: Filters;
    expanded?: SupplyRow[];
};

const INPUT =
    'mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500 dark:border-neutral-600 dark:bg-neutral-700 dark:text-white';

const th =
    'px-3 py-2.5 text-left text-xs font-semibold whitespace-nowrap text-gray-600 dark:text-gray-300';
const td = 'px-3 py-2.5 text-sm';
const dash = <span className="text-gray-400">—</span>;

/** v1 SupplyIndexPage. */
export default function SupplyIndex({
    pending,
    received,
    filters,
    expanded,
}: Props) {
    const can = useCan();
    const canUpdate = can('update_supply');
    const [openPo, setOpenPo] = useState<string | null>(null);
    const [loadingPo, setLoadingPo] = useState(false);
    const [pendingOpen, setPendingOpen] = useState(false);
    const [selected, setSelected] = useState<Supply[]>([]);
    const [receiving, setReceiving] = useState(false);
    const [search, setSearch] = useState(filters.search);
    const sentSearch = useRef(filters.search);

    // v1 refreshed the lists every 15 seconds (wire:poll.15s).
    usePoll(15_000, { only: ['pending', 'received'] });

    const visit = (changes: Record<string, string | number>) =>
        router.get(
            '/supply',
            { ...filters, ...changes },
            {
                only: ['pending', 'received', 'filters'],
                preserveState: true,
                preserveScroll: true,
                replace: true,
            },
        );

    const sendSearch = useEffectEvent((value: string) => {
        sentSearch.current = value;
        visit({ search: value, pending_page: 1, received_page: 1 });
    });

    useEffect(() => {
        if (search === sentSearch.current) {
            return;
        }
        const timer = window.setTimeout(() => sendSearch(search), 350);

        return () => window.clearTimeout(timer);
    }, [search]);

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

    const expandedRow = (po: string, columns: number) =>
        openPo === po ? (
            <tr>
                <td
                    colSpan={columns}
                    className="bg-gray-50 p-4 dark:bg-neutral-900"
                >
                    {loadingPo || !expanded ? (
                        <div className="flex justify-center py-6">
                            <Spinner />
                        </div>
                    ) : (
                        <SupplyRowsTable rows={expanded} />
                    )}
                </td>
            </tr>
        ) : null;

    const ExpandButton = ({ po }: { po: string }) => (
        <button
            type="button"
            onClick={() => togglePo(po)}
            aria-expanded={openPo === po}
            aria-label={`${openPo === po ? 'Hide' : 'Show'} the PRs of ${po}`}
            className="inline-flex items-center rounded-lg border border-gray-200 p-1 text-gray-500 hover:bg-emerald-50 hover:text-emerald-700 dark:border-neutral-600 dark:text-gray-300"
        >
            {openPo === po ? (
                <ChevronDown className="size-4" />
            ) : (
                <ChevronRight className="size-4" />
            )}
        </button>
    );

    const isSelected = (s: Supply) => selected.some((x) => x.id === s.id);
    const toggle = (s: Supply) =>
        setSelected((list) =>
            list.some((x) => x.id === s.id)
                ? list.filter((x) => x.id !== s.id)
                : [...list, s],
        );
    const allPendingSelected =
        pending.data.length > 0 && pending.data.every(isSelected);
    const pendingColumns = canUpdate ? 5 : 4;

    return (
        <>
            <Head title="Supply" />
            <div className="space-y-6">
                <h1 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-white">
                    Supply
                </h1>

                {/* Pending Receipt */}
                {pending.total > 0 && (
                    <section className="overflow-hidden rounded-xl border border-orange-200 bg-white shadow-sm dark:border-orange-800/50 dark:bg-neutral-800">
                        <div className="flex flex-wrap items-center justify-between gap-3 bg-orange-50 px-5 py-3 dark:bg-orange-950/20">
                            <button
                                type="button"
                                onClick={() => setPendingOpen((o) => !o)}
                                aria-expanded={pendingOpen}
                                className="flex items-center gap-2 font-semibold text-orange-800 dark:text-orange-300"
                            >
                                {pendingOpen ? (
                                    <ChevronDown className="size-4" />
                                ) : (
                                    <ChevronRight className="size-4" />
                                )}
                                <Clock className="size-4" />
                                Pending Receipt
                                <span className="rounded-full bg-orange-500 px-2 text-xs text-white">
                                    {pending.total}
                                </span>
                            </button>
                            {canUpdate && selected.length > 0 && (
                                <div className="flex items-center gap-2 text-sm">
                                    <span className="font-medium text-gray-700 dark:text-gray-200">
                                        {selected.length} selected
                                    </span>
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
                        </div>
                        {pendingOpen && (
                            <div className="space-y-3 p-4">
                                <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-neutral-700">
                                    <table className="min-w-full divide-y divide-gray-200 dark:divide-neutral-700">
                                        <thead className="bg-gray-50 dark:bg-neutral-900">
                                            <tr>
                                                {canUpdate && (
                                                    <th
                                                        className={cn(
                                                            th,
                                                            'w-10',
                                                        )}
                                                    >
                                                        <input
                                                            type="checkbox"
                                                            aria-label="Select all on this page"
                                                            checked={
                                                                allPendingSelected
                                                            }
                                                            onChange={() =>
                                                                setSelected(
                                                                    (list) =>
                                                                        allPendingSelected
                                                                            ? list.filter(
                                                                                  (
                                                                                      x,
                                                                                  ) =>
                                                                                      !pending.data.some(
                                                                                          (
                                                                                              s,
                                                                                          ) =>
                                                                                              s.id ===
                                                                                              x.id,
                                                                                      ),
                                                                              )
                                                                            : [
                                                                                  ...list,
                                                                                  ...pending.data.filter(
                                                                                      (
                                                                                          s,
                                                                                      ) =>
                                                                                          !list.some(
                                                                                              (
                                                                                                  x,
                                                                                              ) =>
                                                                                                  x.id ===
                                                                                                  s.id,
                                                                                          ),
                                                                                  ),
                                                                              ],
                                                                )
                                                            }
                                                            className="size-4 accent-emerald-600"
                                                        />
                                                    </th>
                                                )}
                                                <th
                                                    className={cn(th, 'w-12')}
                                                />
                                                <th className={th}>
                                                    PO / Contract No.
                                                </th>
                                                <th className={th}>
                                                    Date Forwarded from PMU
                                                </th>
                                                <th className={th}>Remarks</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-100 dark:divide-neutral-700">
                                            {pending.data.flatMap((s) => [
                                                <tr
                                                    key={s.id}
                                                    className={cn(
                                                        'border-l-4 border-l-orange-400',
                                                        isSelected(s)
                                                            ? 'bg-emerald-50 dark:bg-emerald-950/20'
                                                            : 'hover:bg-orange-50/60 dark:hover:bg-orange-950/20',
                                                    )}
                                                >
                                                    {canUpdate && (
                                                        <td className={td}>
                                                            <input
                                                                type="checkbox"
                                                                checked={isSelected(
                                                                    s,
                                                                )}
                                                                aria-label={`Select ${s.po_contract_number}`}
                                                                onChange={() =>
                                                                    toggle(s)
                                                                }
                                                                className="size-4 accent-emerald-600"
                                                            />
                                                        </td>
                                                    )}
                                                    <td className={td}>
                                                        <ExpandButton
                                                            po={
                                                                s.po_contract_number
                                                            }
                                                        />
                                                    </td>
                                                    <td
                                                        className={cn(
                                                            td,
                                                            'font-semibold whitespace-nowrap text-gray-900 dark:text-white',
                                                        )}
                                                    >
                                                        {s.po_contract_number}
                                                    </td>
                                                    <td
                                                        className={cn(
                                                            td,
                                                            'whitespace-nowrap',
                                                        )}
                                                    >
                                                        {s.forwarded_at ?? dash}
                                                    </td>
                                                    <td
                                                        className={cn(
                                                            td,
                                                            'max-w-xs truncate',
                                                        )}
                                                        title={s.remarks ?? ''}
                                                    >
                                                        {s.remarks ?? dash}
                                                    </td>
                                                </tr>,
                                                expandedRow(
                                                    s.po_contract_number,
                                                    pendingColumns,
                                                ),
                                            ])}
                                        </tbody>
                                    </table>
                                </div>
                                <ServerPager
                                    page={pending}
                                    perPage={filters.pending_per_page}
                                    onPage={(p) => visit({ pending_page: p })}
                                    onPerPage={(n) =>
                                        visit({
                                            pending_per_page: n,
                                            pending_page: 1,
                                        })
                                    }
                                />
                            </div>
                        )}
                    </section>
                )}

                {/* Received */}
                <section className="space-y-3 rounded-xl border border-gray-200 bg-white p-4 shadow-sm dark:border-neutral-700 dark:bg-neutral-800">
                    <div className="relative w-full max-w-md">
                        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gray-400" />
                        <input
                            type="search"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search PO/contract number, remarks..."
                            aria-label="Search"
                            className="w-full rounded-lg border border-gray-300 py-2 pr-3 pl-9 text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500 dark:border-neutral-600 dark:bg-neutral-700 dark:text-white"
                        />
                    </div>

                    <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-neutral-700">
                        <table className="min-w-full divide-y divide-gray-200 dark:divide-neutral-700">
                            <thead className="bg-gray-50 dark:bg-neutral-900">
                                <tr>
                                    <th className={cn(th, 'w-12')} />
                                    <th className={cn(th, 'w-12')}>
                                        <span className="sr-only">Actions</span>
                                    </th>
                                    <th className={th}>PO / Contract No.</th>
                                    <th className={th}>
                                        Date Forwarded from PMU
                                    </th>
                                    <th className={th}>Date Received</th>
                                    <th className={th}>Remarks</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100 dark:divide-neutral-700">
                                {received.data.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={6}
                                            className="px-3 py-10 text-center text-sm text-gray-500"
                                        >
                                            <p className="font-medium">
                                                {filters.search !== ''
                                                    ? 'No records match your search.'
                                                    : 'No received records yet'}
                                            </p>
                                            <p className="text-xs">
                                                Mark pending items as received
                                                to see them here
                                            </p>
                                        </td>
                                    </tr>
                                ) : (
                                    received.data.flatMap((s) => [
                                        <tr
                                            key={s.id}
                                            className="hover:bg-emerald-50/50 dark:hover:bg-emerald-500/5"
                                        >
                                            <td className={td}>
                                                <ExpandButton
                                                    po={s.po_contract_number}
                                                />
                                            </td>
                                            <td className={td}>
                                                {canUpdate && (
                                                    <DropdownMenu>
                                                        <DropdownMenuTrigger
                                                            asChild
                                                        >
                                                            <Button
                                                                variant="outline"
                                                                size="icon"
                                                                className="size-8"
                                                                aria-label={`Actions for ${s.po_contract_number}`}
                                                            >
                                                                <MoreVertical />
                                                            </Button>
                                                        </DropdownMenuTrigger>
                                                        <DropdownMenuContent
                                                            align="start"
                                                            className="min-w-40"
                                                        >
                                                            <DropdownMenuItem
                                                                asChild
                                                            >
                                                                <Link
                                                                    href={`/supply/${s.id}/edit`}
                                                                    className="font-medium text-amber-600"
                                                                >
                                                                    <PencilLine className="size-4 text-amber-600" />
                                                                    Edit
                                                                </Link>
                                                            </DropdownMenuItem>
                                                        </DropdownMenuContent>
                                                    </DropdownMenu>
                                                )}
                                            </td>
                                            <td
                                                className={cn(
                                                    td,
                                                    'font-semibold whitespace-nowrap text-gray-900 dark:text-white',
                                                )}
                                            >
                                                {s.po_contract_number}
                                            </td>
                                            <td
                                                className={cn(
                                                    td,
                                                    'whitespace-nowrap',
                                                )}
                                            >
                                                {s.forwarded_at ?? dash}
                                            </td>
                                            <td
                                                className={cn(
                                                    td,
                                                    'font-medium whitespace-nowrap text-emerald-700 dark:text-emerald-300',
                                                )}
                                            >
                                                {s.date_received ?? dash}
                                            </td>
                                            <td
                                                className={cn(
                                                    td,
                                                    'max-w-xs truncate',
                                                )}
                                                title={s.remarks ?? ''}
                                            >
                                                {s.remarks ?? dash}
                                            </td>
                                        </tr>,
                                        expandedRow(s.po_contract_number, 6),
                                    ])
                                )}
                            </tbody>
                        </table>
                    </div>
                    <ServerPager
                        page={received}
                        perPage={filters.received_per_page}
                        onPage={(p) => visit({ received_page: p })}
                        onPerPage={(n) =>
                            visit({ received_per_page: n, received_page: 1 })
                        }
                    />
                </section>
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
                        <p className="mb-2 text-xs font-semibold text-gray-600 dark:text-gray-300">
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
                        <p className="mt-1 text-xs text-gray-500">
                            This date will be applied to all selected records.
                        </p>
                    </label>
                    <label className="block">
                        <span className="text-sm font-medium">
                            Remarks{' '}
                            <span className="text-gray-400">(optional)</span>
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
                    <span className="mr-auto self-center text-xs text-gray-500">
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
