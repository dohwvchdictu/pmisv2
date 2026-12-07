import { Head, Link, router, useForm, usePoll } from '@inertiajs/react';
import {
    ChevronDown,
    ChevronRight,
    Eye,
    Filter,
    Inbox,
    MoreVertical,
    PencilLine,
    Search,
    X,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { Badge, PmuRow } from '@/components/pmis/pmu-rows';
import { Pill, PmuRowsTable } from '@/components/pmis/pmu-rows';
import type { Page } from '@/components/pmis/server-pager';
import { ServerPager } from '@/components/pmis/server-pager';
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

type Noa = {
    noa: string;
    date_forwarded: string | null;
    notice_of_award: string | null;
    count: number;
};

type ReceivedNoa = Noa & {
    date_received: string | null;
    remarks: string | null;
    po_status: Badge[];
    po_issuance: Badge[];
};

type Filters = {
    search: string;
    po_status: string;
    po_issuance: string;
    sort: string;
    dir: string;
    pending_per_page: number;
    received_per_page: number;
};

type Details = {
    noa: string;
    date_forwarded: string | null;
    notice_of_award: string | null;
    rows: PmuRow[];
};

type Props = {
    pending: Page<Noa>;
    received: Page<ReceivedNoa>;
    filters: Filters;
    expanded?: PmuRow[];
    details?: Details | null;
};

const PO_STATUS_OPTIONS = [
    ['', 'All'],
    ['pending_entry', 'Pending Entry'],
    ['po_prep', 'PO Preparation'],
    ['usec', 'For Approval of HOPE'],
    ['return_to_bac', 'Return to BAC'],
    ['for_end_user_compliance', 'For End-User Compliance'],
    ['forwarded_to_supply', 'Forwarded to Supply'],
];

const PO_ISSUANCE_OPTIONS = [
    ['', 'All'],
    ['on_track', 'On Track'],
    ['due_soon', 'Due Soon'],
    ['overdue', 'Overdue'],
    ['exceeded', 'Exceeded Deadline'],
];

const SELECT =
    'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm dark:border-neutral-600 dark:bg-neutral-700 dark:text-white';

/** v1 PmuIndexPage. */
export default function PmuIndex({
    pending,
    received,
    filters,
    expanded,
    details,
}: Props) {
    const can = useCan();
    const [openNoa, setOpenNoa] = useState<string | null>(null);
    const [loadingNoa, setLoadingNoa] = useState(false);
    const [pendingOpen, setPendingOpen] = useState(false);
    const [selected, setSelected] = useState<string[]>([]);
    const [receiving, setReceiving] = useState(false);
    const [viewing, setViewing] = useState(false);
    const [showFilters, setShowFilters] = useState(false);
    const [search, setSearch] = useState(filters.search);
    const sentSearch = useRef(filters.search);

    // v1 refreshed the list every 10 seconds (wire:poll.10s).
    usePoll(10_000, { only: ['pending', 'received'] });

    const visit = (changes: Record<string, string | number>) =>
        router.get(
            '/pmu',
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

    const activeFilters =
        (filters.po_status ? 1 : 0) +
        (filters.po_issuance ? 1 : 0) +
        (filters.sort !== 'date_received' || filters.dir !== 'desc' ? 1 : 0);

    const expandedRow = (noa: string, columns: number) =>
        openNoa === noa ? (
            <tr>
                <td
                    colSpan={columns}
                    className="bg-gray-50 p-4 dark:bg-neutral-900"
                >
                    {loadingNoa || !expanded ? (
                        <div className="flex justify-center py-6">
                            <Spinner />
                        </div>
                    ) : (
                        <PmuRowsTable rows={expanded} />
                    )}
                </td>
            </tr>
        ) : null;

    const ExpandButton = ({ noa, count }: { noa: string; count: number }) => (
        <button
            type="button"
            onClick={() => toggleNoa(noa)}
            aria-expanded={openNoa === noa}
            aria-label={`${openNoa === noa ? 'Hide' : 'Show'} the PRs of ${noa}`}
            className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 dark:border-neutral-600 dark:text-emerald-400"
        >
            {openNoa === noa ? (
                <ChevronDown className="size-3.5" />
            ) : (
                <ChevronRight className="size-3.5" />
            )}
            {count}
        </button>
    );

    const th =
        'px-3 py-2.5 text-left text-xs font-semibold whitespace-nowrap text-gray-600 dark:text-gray-300';
    const td = 'px-3 py-2.5 text-sm';
    const allPendingSelected =
        pending.data.length > 0 &&
        pending.data.every((g) => selected.includes(g.noa));

    return (
        <>
            <Head title="PMU" />
            <div className="space-y-6">
                <h1 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-white">
                    PMU
                </h1>

                {/* Pending Receipt */}
                {pending.total > 0 && (
                    <section className="overflow-hidden rounded-xl border border-amber-200 bg-white shadow-sm dark:border-amber-800/50 dark:bg-neutral-800">
                        <div className="flex flex-wrap items-center justify-between gap-3 bg-amber-50 px-5 py-3 dark:bg-amber-900/10">
                            <button
                                type="button"
                                onClick={() => setPendingOpen((o) => !o)}
                                aria-expanded={pendingOpen}
                                className="flex items-center gap-2 font-semibold text-amber-800 dark:text-amber-300"
                            >
                                {pendingOpen ? (
                                    <ChevronDown className="size-4" />
                                ) : (
                                    <ChevronRight className="size-4" />
                                )}
                                <Inbox className="size-4" />
                                Pending Receipt
                                <span className="rounded-full bg-amber-500 px-2 text-xs text-white">
                                    {pending.total}
                                </span>
                            </button>
                            {can('update_pmu') && selected.length > 0 && (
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
                                                {can('update_pmu') && (
                                                    <th
                                                        className={cn(
                                                            th,
                                                            'w-10',
                                                        )}
                                                    >
                                                        <input
                                                            type="checkbox"
                                                            aria-label="Select all"
                                                            checked={
                                                                allPendingSelected
                                                            }
                                                            onChange={() =>
                                                                setSelected(
                                                                    (s) =>
                                                                        allPendingSelected
                                                                            ? s.filter(
                                                                                  (
                                                                                      n,
                                                                                  ) =>
                                                                                      !pending.data.some(
                                                                                          (
                                                                                              g,
                                                                                          ) =>
                                                                                              g.noa ===
                                                                                              n,
                                                                                      ),
                                                                              )
                                                                            : [
                                                                                  ...new Set(
                                                                                      [
                                                                                          ...s,
                                                                                          ...pending.data.map(
                                                                                              (
                                                                                                  g,
                                                                                              ) =>
                                                                                                  g.noa,
                                                                                          ),
                                                                                      ],
                                                                                  ),
                                                                              ],
                                                                )
                                                            }
                                                            className="size-4 accent-emerald-600"
                                                        />
                                                    </th>
                                                )}
                                                <th
                                                    className={cn(th, 'w-16')}
                                                />
                                                <th className={th}>
                                                    Notice of Award Number
                                                </th>
                                                <th className={th}>
                                                    Date Forwarded From BAC
                                                </th>
                                                <th className={th}>
                                                    Notice of Award Date
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-100 dark:divide-neutral-700">
                                            {pending.data.flatMap((g) => [
                                                <PendingRow
                                                    key={g.noa}
                                                    g={g}
                                                    canReceive={can(
                                                        'update_pmu',
                                                    )}
                                                    selected={selected}
                                                    setSelected={setSelected}
                                                    td={td}
                                                >
                                                    <ExpandButton
                                                        noa={g.noa}
                                                        count={g.count}
                                                    />
                                                </PendingRow>,
                                                expandedRow(
                                                    g.noa,
                                                    can('update_pmu') ? 5 : 4,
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

                {/* Received NOAs */}
                <section className="space-y-3 rounded-xl border border-gray-200 bg-white p-4 shadow-sm dark:border-neutral-700 dark:bg-neutral-800">
                    <div className="flex flex-wrap items-center gap-2">
                        <div className="relative w-full max-w-md">
                            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gray-400" />
                            <input
                                type="search"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Search NOA, PR, PO / Contract numbers..."
                                aria-label="Search"
                                className="w-full rounded-lg border border-gray-300 py-2 pr-3 pl-9 text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500 dark:border-neutral-600 dark:bg-neutral-700 dark:text-white"
                            />
                        </div>
                        <Button
                            variant="outline"
                            onClick={() => setShowFilters((s) => !s)}
                            aria-expanded={showFilters}
                        >
                            <Filter />
                            Filters
                            {activeFilters > 0 && (
                                <span className="rounded-full bg-emerald-600 px-1.5 text-xs text-white">
                                    {activeFilters}
                                </span>
                            )}
                        </Button>
                    </div>
                    {showFilters && (
                        <div className="grid grid-cols-1 gap-3 rounded-xl border border-gray-200 bg-gray-50 p-4 md:grid-cols-5 dark:border-neutral-700 dark:bg-neutral-900/50">
                            <FilterSelect
                                label="Sort By"
                                value={filters.sort}
                                options={[
                                    ['date_received', 'Date Received'],
                                    ['notice_of_award_number', 'NOA Number'],
                                ]}
                                onChange={(v) =>
                                    visit({ sort: v, received_page: 1 })
                                }
                            />
                            <FilterSelect
                                label="Sort Direction"
                                value={filters.dir}
                                options={[
                                    ['desc', 'Newest First'],
                                    ['asc', 'Oldest First'],
                                ]}
                                onChange={(v) =>
                                    visit({ dir: v, received_page: 1 })
                                }
                            />
                            <FilterSelect
                                label="PO Status"
                                value={filters.po_status}
                                options={PO_STATUS_OPTIONS}
                                onChange={(v) =>
                                    visit({ po_status: v, received_page: 1 })
                                }
                            />
                            <FilterSelect
                                label="PO Issuance"
                                value={filters.po_issuance}
                                options={PO_ISSUANCE_OPTIONS}
                                onChange={(v) =>
                                    visit({ po_issuance: v, received_page: 1 })
                                }
                            />
                            {(activeFilters > 0 || filters.search !== '') && (
                                <div className="flex items-end">
                                    <Button
                                        variant="ghost"
                                        onClick={() => {
                                            setSearch('');
                                            sentSearch.current = '';
                                            visit({
                                                search: '',
                                                po_status: '',
                                                po_issuance: '',
                                                sort: 'date_received',
                                                dir: 'desc',
                                                received_page: 1,
                                            });
                                        }}
                                    >
                                        Clear Filters
                                    </Button>
                                </div>
                            )}
                        </div>
                    )}

                    <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-neutral-700">
                        <table className="min-w-full divide-y divide-gray-200 dark:divide-neutral-700">
                            <thead className="bg-gray-50 dark:bg-neutral-900">
                                <tr>
                                    <th className={cn(th, 'w-16')} />
                                    <th className={cn(th, 'w-12')}>
                                        <span className="sr-only">Actions</span>
                                    </th>
                                    <th className={th}>
                                        Notice of Award Number
                                    </th>
                                    <th className={th}>
                                        Date Forwarded From BAC
                                    </th>
                                    <th className={th}>Date Received</th>
                                    <th className={th}>Notice of Award Date</th>
                                    <th className={th}>PO Status</th>
                                    <th className={th}>PO Issuance</th>
                                    <th className={th}>Remarks</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100 dark:divide-neutral-700">
                                {received.data.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={9}
                                            className="px-3 py-10 text-center text-sm text-gray-500"
                                        >
                                            <p className="font-medium">
                                                No received NOAs yet
                                            </p>
                                            <p className="text-xs">
                                                Mark pending NOAs as received to
                                                see them here
                                            </p>
                                        </td>
                                    </tr>
                                ) : (
                                    received.data.flatMap((g) => [
                                        <tr
                                            key={g.noa}
                                            className="hover:bg-emerald-50/50 dark:hover:bg-emerald-500/5"
                                        >
                                            <td className={td}>
                                                <ExpandButton
                                                    noa={g.noa}
                                                    count={g.count}
                                                />
                                            </td>
                                            <td className={td}>
                                                {(can('view_pmu') ||
                                                    can('update_pmu')) && (
                                                    <DropdownMenu>
                                                        <DropdownMenuTrigger
                                                            asChild
                                                        >
                                                            <Button
                                                                variant="outline"
                                                                size="icon"
                                                                className="size-8"
                                                                aria-label={`Actions for ${g.noa}`}
                                                            >
                                                                <MoreVertical />
                                                            </Button>
                                                        </DropdownMenuTrigger>
                                                        <DropdownMenuContent
                                                            align="start"
                                                            className="min-w-40"
                                                        >
                                                            {can(
                                                                'view_pmu',
                                                            ) && (
                                                                <DropdownMenuItem
                                                                    onSelect={() =>
                                                                        openDetails(
                                                                            g.noa,
                                                                        )
                                                                    }
                                                                    className="font-medium text-blue-600"
                                                                >
                                                                    <Eye className="size-4 text-blue-600" />
                                                                    View Details
                                                                </DropdownMenuItem>
                                                            )}
                                                            {can(
                                                                'update_pmu',
                                                            ) && (
                                                                <DropdownMenuItem
                                                                    asChild
                                                                >
                                                                    <Link
                                                                        href={`/pmu/${encodeURIComponent(g.noa)}/edit`}
                                                                        className="font-medium text-amber-600"
                                                                    >
                                                                        <PencilLine className="size-4 text-amber-600" />
                                                                        Update
                                                                    </Link>
                                                                </DropdownMenuItem>
                                                            )}
                                                        </DropdownMenuContent>
                                                    </DropdownMenu>
                                                )}
                                            </td>
                                            <td
                                                className={cn(
                                                    td,
                                                    'font-semibold whitespace-nowrap text-emerald-700 dark:text-emerald-400',
                                                )}
                                            >
                                                {g.noa}
                                            </td>
                                            <td
                                                className={cn(
                                                    td,
                                                    'whitespace-nowrap',
                                                )}
                                            >
                                                {g.date_forwarded ?? '—'}
                                            </td>
                                            <td
                                                className={cn(
                                                    td,
                                                    'whitespace-nowrap',
                                                )}
                                            >
                                                {g.date_received ?? '—'}
                                            </td>
                                            <td
                                                className={cn(
                                                    td,
                                                    'whitespace-nowrap',
                                                )}
                                            >
                                                {g.notice_of_award ?? '—'}
                                            </td>
                                            <td className={td}>
                                                <div className="flex flex-col items-start gap-1">
                                                    {g.po_status.map((b) => (
                                                        <Pill
                                                            key={b.label}
                                                            tone={b.tone}
                                                        >
                                                            {b.label}
                                                        </Pill>
                                                    ))}
                                                </div>
                                            </td>
                                            <td className={td}>
                                                <div className="flex flex-col items-start gap-1">
                                                    {g.po_issuance.map((b) => (
                                                        <Pill
                                                            key={b.label}
                                                            tone={b.tone}
                                                        >
                                                            {b.label}
                                                        </Pill>
                                                    ))}
                                                </div>
                                            </td>
                                            <td className={cn(td, 'max-w-xs')}>
                                                {g.remarks ?? (
                                                    <span className="text-gray-400">
                                                        —
                                                    </span>
                                                )}
                                            </td>
                                        </tr>,
                                        expandedRow(g.noa, 9),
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
                                <div className="grid grid-cols-1 gap-4 rounded-lg border border-gray-200 p-4 sm:grid-cols-3 dark:border-neutral-700">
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
        </>
    );
}

function PendingRow({
    g,
    canReceive,
    selected,
    setSelected,
    td,
    children,
}: {
    g: Noa;
    canReceive: boolean;
    selected: string[];
    setSelected: (fn: (s: string[]) => string[]) => void;
    td: string;
    children: ReactNode;
}) {
    const checked = selected.includes(g.noa);

    return (
        <tr className="hover:bg-amber-50/50 dark:hover:bg-amber-500/5">
            {canReceive && (
                <td className={td}>
                    <input
                        type="checkbox"
                        checked={checked}
                        aria-label={`Select ${g.noa}`}
                        onChange={() =>
                            setSelected((s) =>
                                checked
                                    ? s.filter((n) => n !== g.noa)
                                    : [...s, g.noa],
                            )
                        }
                        className="size-4 accent-emerald-600"
                    />
                </td>
            )}
            <td className={td}>{children}</td>
            <td
                className={cn(
                    td,
                    'font-semibold whitespace-nowrap text-amber-700 dark:text-amber-400',
                )}
            >
                {g.noa}
            </td>
            <td className={cn(td, 'whitespace-nowrap')}>
                {g.date_forwarded ?? '—'}
            </td>
            <td className={cn(td, 'whitespace-nowrap')}>
                {g.notice_of_award ?? '—'}
            </td>
        </tr>
    );
}

function Info({ label, value }: { label: string; value: string }) {
    return (
        <div>
            <p className="text-xs font-medium text-gray-500">{label}</p>
            <p className="text-sm font-semibold text-gray-900 dark:text-white">
                {value}
            </p>
        </div>
    );
}

function FilterSelect({
    label,
    value,
    options,
    onChange,
}: {
    label: string;
    value: string;
    options: string[][];
    onChange: (value: string) => void;
}) {
    return (
        <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-gray-700 dark:text-gray-400">
                {label}
            </span>
            <select
                value={value}
                onChange={(e) => onChange(e.target.value)}
                className={SELECT}
            >
                {options.map(([v, l]) => (
                    <option key={v} value={v}>
                        {l}
                    </option>
                ))}
            </select>
        </label>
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
                        <p className="mb-2 text-xs font-semibold text-gray-600">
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
                        <p className="mt-1 text-xs text-gray-500">
                            This date will be applied to all selected NOA
                            numbers.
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
                            className={cn(SELECT, 'mt-1')}
                        />
                    </label>
                </div>
                <DialogFooter>
                    <span className="mr-auto self-center text-xs text-gray-500">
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
