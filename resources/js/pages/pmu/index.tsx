import { Head, router, useForm, usePoll } from '@inertiajs/react';
import {
    IconChevronDown as ChevronDown,
    IconChevronRight as ChevronRight,
    IconClipboardCheck as ClipboardCheck,
    IconEye as Eye,
    IconInbox as Inbox,
    IconDotsVertical as MoreVertical,
    IconEdit as PencilLine,
    IconX as X,
} from '@tabler/icons-react';
import { useEffect, useState } from 'react';
import type { DataTableColumn } from '@/components/data-table';
import { DataTable } from '@/components/data-table';
import { formatDateTime } from '@/components/pmis/cells';
import { DateInput } from '@/components/pmis/forms/date-input';
import { FilterPanel } from '@/components/pmis/filter-panel';
import { PageHeader } from '@/components/pmis/page-header';
import type {
    HistoryRow,
    ViewData,
} from '@/components/pmis/procurement/procurement-details';
import { ProcurementDetailsDialog } from '@/components/pmis/procurement/procurement-details-dialog';
import type { PmuEditData } from '@/components/pmis/pmu/pmu-edit-dialog';
import { ModalFooter, ModalHeader } from '@/components/pmis/modal-frame';
import { PmuEditDialog } from '@/components/pmis/pmu/pmu-edit-dialog';
import type { Badge, PmuRow } from '@/components/pmis/pmu-rows';
import { Pill, PmuRowsTable } from '@/components/pmis/pmu-rows';
import { useDiscardGuard } from '@/components/pmis/use-discard-guard';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Spinner } from '@/components/ui/spinner';
import { useCan } from '@/hooks/use-can';
import { manilaNow, manilaToday } from '@/lib/manila';
import { showAlert } from '@/lib/pmis-alert';
import { cn } from '@/lib/utils';
import type { Paginated, TableState } from '@/types';
import { openModal } from '@/components/pmis/modal-visit';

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
    /** The NOA's PRs / items modal (loaded on demand with ?view=NOA). */
    noaDetails?: Details | null;
    /** The Procurements View Details modal, while the URL has ?pr=procID. */
    details: ViewData | null;
    /** Its stage history, loaded on demand (?history=lot|prItemID). */
    stageHistory?: HistoryRow[];
    /** The Update modal, while the URL has ?edit=NOA number. */
    edit: PmuEditData | null;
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

/** The list's query: no Update or PR modal params. */
const listQuery = () => queryWithout('edit', 'pr', 'history');

/**
 * Open a PR's View Details modal over whatever is open: ?pr=procID is added
 * and ?edit= is kept, so the Update modal survives a reload.
 */
function openPr(procID: string): void {
    openModal({ ...queryWithout('pr', 'history'), pr: procID }, [
        'details',
        'stageHistory',
    ]);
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

/** Open the NOA's Update modal: ?edit=NOA, fetching only that prop. */
function openEdit(noa: string): void {
    openModal({ ...listQuery(), edit: noa }, ['edit']);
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
    'w-full rounded-lg border border-input bg-background text-foreground px-3 py-1.5 text-sm';

const ONLY = ['noas', 'table', 'tab', 'counts'];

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
 * "Forwarded to Supply" progress from the PO Status badges, which the server
 * sends as "{n}/{total} {label}" (PmuController::statusBadges). Null when
 * there is no count ("Not Started", "Pending Entry").
 */
function forwardProgress(
    badges: Badge[],
): { forwarded: number; total: number } | null {
    let total = 0;
    let forwarded = 0;

    for (const b of badges) {
        const m = b.label.match(/^(\d+)\/(\d+) (.+)$/);

        if (!m) {
            continue;
        }

        total = Number(m[2]);

        if (m[3] === 'Forwarded to Supply') {
            forwarded = Number(m[1]);
        }
    }

    return total > 0 ? { forwarded, total } : null;
}

/**
 * Whole days (Manila calendar) since a "M j, Y g:i A" date the server sent;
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

/** v1 PmuIndexPage: Pending Receipt and Received, as two tabs of one table. */
export default function PmuIndex({
    noas,
    table,
    tab,
    counts,
    noaDetails,
    details,
    stageHistory,
    edit,
}: Props) {
    const can = useCan();
    const canReceive = can('update_pmu');
    // v1 keeps the selection across pages; Pending Receipt only.
    const [selected, setSelected] = useState<string[]>([]);
    const [receiving, setReceiving] = useState(false);
    // The NOA whose PRs / items are open in the details modal.
    const [viewing, setViewing] = useState<string | null>(null);
    // The selection holds NOA numbers; remember their rows (seen on any
    // page) so the review list can show details.
    const [seen, setSeen] = useState<Record<string, NoaRow>>({});
    const [reviewingSelection, setReviewingSelection] = useState(false);

    useEffect(() => {
        setSeen((s) => ({
            ...s,
            ...Object.fromEntries(noas.data.map((g) => [g.noa, g])),
        }));
    }, [noas.data]);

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

    const openDetails = (noa: string) => {
        setViewing(noa);
        router.reload({ only: ['noaDetails'], data: { view: noa } });
    };

    // v1's /pmu/{id}/view URL lands here with ?view=.
    useEffect(() => {
        const view = new URLSearchParams(window.location.search).get('view');

        if (view) {
            openDetails(view);
        }
    }, []);

    // The PR's View Details modal; rendered inside whichever modal is open
    // (nested dialogs stay inside their parent's DialogContent).
    const prModal = details ? (
        <ProcurementDetailsDialog
            details={details}
            stageHistory={stageHistory}
            onClose={closePr}
        />
    ) : null;

    const pageRows = noas.data;
    const allSelected =
        pageRows.length > 0 && pageRows.every((g) => selected.includes(g.noa));

    const columns: DataTableColumn<NoaRow>[] = [
        ...(tab === 'pending' && canReceive
            ? [
                  {
                      id: 'select',
                      // Fixed width, so the pinned offset holds.
                      header: () => (
                          <div className="flex w-4">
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
                          </div>
                      ),
                      cell: ({ row }) => (
                          <div className="flex w-4">
                              <input
                                  type="checkbox"
                                  checked={selected.includes(row.original.noa)}
                                  aria-label={`Select ${row.original.noa}`}
                                  onChange={() =>
                                      setSelected((s) =>
                                          s.includes(row.original.noa)
                                              ? s.filter(
                                                    (n) =>
                                                        n !== row.original.noa,
                                                )
                                              : [...s, row.original.noa],
                                      )
                                  }
                                  className="size-4 accent-emerald-600"
                              />
                          </div>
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
            // A click opens the NOA's PRs / items in a modal (user,
            // 2026-12-14; v1 expanded the row).
            cell: ({ row }) => {
                const g = row.original;

                return (
                    <button
                        type="button"
                        onClick={() => openDetails(g.noa)}
                        title="View the PRs / items of this NOA"
                        className="inline-flex items-center rounded-md border border-border bg-muted/60 px-1.5 py-px text-sm leading-5 font-bold whitespace-nowrap text-foreground tabular-nums hover:border-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300"
                    >
                        {g.noa}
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
        ...(tab === 'pending'
            ? [
                  {
                      id: 'status',
                      header: 'Status',
                      cell: ({ row }) => {
                          const days = daysSince(row.original.date_forwarded);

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
                  } satisfies DataTableColumn<NoaRow>,
              ]
            : []),
        ...(tab === 'received'
            ? [
                  {
                      id: 'po_status',
                      header: 'PO Status',
                      cell: ({ row }) => {
                          const badges = row.original.po_status ?? [];
                          const progress = forwardProgress(badges);

                          return (
                              <div className="flex min-w-44 flex-col items-start gap-1.5">
                                  {/* Only while partly forwarded: with none or all forwarded the pill says it. */}
                                  {progress &&
                                      progress.forwarded > 0 &&
                                      progress.forwarded < progress.total && (
                                          <div
                                              className="w-full"
                                              title={`${progress.forwarded} of ${progress.total} PRs / items forwarded to Supply`}
                                          >
                                              <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                                                  <div
                                                      className="h-full rounded-full bg-teal-500"
                                                      style={{
                                                          width: `${(progress.forwarded / progress.total) * 100}%`,
                                                      }}
                                                  />
                                              </div>
                                              <span className="text-xs text-muted-foreground tabular-nums">
                                                  {progress.forwarded}/
                                                  {progress.total} forwarded
                                              </span>
                                          </div>
                                      )}
                                  <div className="flex flex-col items-start gap-1">
                                      {badges.map((b) => (
                                          <Pill key={b.label} tone={b.tone}>
                                              {b.label}
                                          </Pill>
                                      ))}
                                  </div>
                              </div>
                          );
                      },
                  } satisfies DataTableColumn<NoaRow>,
                  {
                      id: 'po_issuance',
                      header: 'PO Issuance',
                      // The most urgent label (the server lists Exceeded,
                      // then Overdue, then Due Soon); the rest sit behind "+N".
                      cell: ({ row }) => {
                          const [worst, ...rest] =
                              row.original.po_issuance ?? [];

                          return worst ? (
                              <div
                                  className="flex items-center gap-1.5"
                                  title={[worst, ...rest]
                                      .map((b) => b.label)
                                      .join(', ')}
                              >
                                  <Pill tone={worst.tone}>{worst.label}</Pill>
                                  {rest.length > 0 && (
                                      <span className="text-xs font-medium text-muted-foreground">
                                          +{rest.length}
                                      </span>
                                  )}
                              </div>
                          ) : (
                              dash
                          );
                      },
                  } satisfies DataTableColumn<NoaRow>,
                  {
                      id: 'remarks',
                      header: 'Remarks',
                      cell: ({ row }) => (
                          <div className="max-w-xs text-sm whitespace-normal">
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
            <div className="space-y-4">
                <DataTable
                    // A fresh table per tab, so its columns never carry over.
                    key={tab}
                    columns={columns}
                    rows={noas}
                    state={table}
                    only={ONLY}
                    searchPlaceholder="Search NOA, PR, PO / Contract numbers..."
                    getRowId={(row) => row.noa}
                    // Ticked Pending rows are green; a Received NOA with an
                    // overdue / exceeded PO is amber (as on the MOP list).
                    rowTone={(row) =>
                        selected.includes(row.noa)
                            ? 'selected'
                            : (row.po_issuance ?? []).some((b) =>
                                    ['red', 'orange'].includes(b.tone),
                                )
                              ? 'warning'
                              : undefined
                    }
                    hasTitleRow={false}
                    emptyAction={
                        tab === 'received' ? (
                            <p className="text-xs text-muted-foreground">
                                Mark pending NOAs as received to see them here
                            </p>
                        ) : undefined
                    }
                    // Pinned offsets: a cell is its content plus 0.5rem padding each side
                    // (checkbox column 2rem, actions column 3rem).
                    stickyColumns={
                        tab === 'pending'
                            ? canReceive
                                ? {
                                      select: '0',
                                      notice_of_award_number: '2rem',
                                  }
                                : { notice_of_award_number: '0' }
                            : { actions: '0', notice_of_award_number: '3rem' }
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
                                            'inline-flex items-center gap-2 rounded-md border px-3 py-1 text-sm font-medium transition-colors',
                                            // Pending is amber, Received emerald: solid when
                                            // selected, white with a coloured border otherwise.
                                            t.key === 'pending'
                                                ? tab === t.key
                                                    ? 'border-amber-500 bg-amber-500 text-white'
                                                    : 'border-amber-400 bg-card text-amber-700 hover:bg-amber-50 dark:text-amber-300 dark:hover:bg-amber-500/10'
                                                : tab === t.key
                                                  ? 'border-primary bg-primary text-primary-foreground'
                                                  : 'border-emerald-500 bg-card text-emerald-700 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-500/10',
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
                        </>
                    )}
                />

                {canReceive && tab === 'pending' && selected.length > 0 && (
                    <div className="sticky bottom-4 z-30 flex justify-center">
                        <div className="flex max-w-full flex-wrap items-center gap-x-3 gap-y-1.5 rounded-full border border-emerald-400 bg-card px-4 py-1.5 shadow-lg">
                            <button
                                type="button"
                                onClick={() => setReviewingSelection(true)}
                                title="Review the selected NOAs"
                                className="flex items-center gap-2 rounded-md text-sm font-semibold text-emerald-800 hover:underline dark:text-emerald-300"
                            >
                                <ClipboardCheck className="size-4 text-emerald-600" />
                                {selected.length} NOA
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
                                className="h-8 bg-primary text-primary-foreground hover:bg-primary/90"
                            >
                                <Inbox />
                                Receive ({selected.length})
                            </Button>
                        </div>
                    </div>
                )}
            </div>

            {reviewingSelection && selected.length > 0 && (
                <SelectedNoasDialog
                    noas={selected.map((n) => seen[n] ?? { noa: n })}
                    onRemove={(noa) => {
                        if (selected.length === 1) {
                            setReviewingSelection(false);
                        }

                        setSelected((s) => s.filter((n) => n !== noa));
                    }}
                    onViewPrs={openDetails}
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

            {viewing !== null && (
                <Dialog open onOpenChange={(open) => !open && setViewing(null)}>
                    <DialogContent className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-[96vw]">
                        <ModalHeader
                            title={<>Notice of Award No. {viewing}</>}
                            description="Linked PRs / Items"
                        />
                        {!noaDetails || noaDetails.noa !== viewing ? (
                            <div className="flex justify-center py-10">
                                <Spinner />
                            </div>
                        ) : (
                            <div className="pmis-brand-fields pmis-brand-buttons pmis-scrollbar min-h-0 flex-1 space-y-4 overflow-y-auto bg-pmis-page p-5">
                                <div className="grid grid-cols-1 gap-4 rounded-xl border border-border bg-card p-4 sm:grid-cols-3">
                                    <Info
                                        label="Notice of Award No."
                                        value={noaDetails.noa}
                                    />
                                    <Info
                                        label="Date Forwarded"
                                        value={noaDetails.date_forwarded ?? '—'}
                                    />
                                    <Info
                                        label="Notice of Award Date"
                                        value={
                                            noaDetails.notice_of_award ?? '—'
                                        }
                                    />
                                </div>
                                <div className="rounded-xl border border-border bg-card p-3">
                                    <PmuRowsTable
                                        rows={noaDetails.rows}
                                        showStatus={false}
                                        onOpenPr={openPr}
                                    />
                                </div>
                            </div>
                        )}
                        {!edit && prModal}
                    </DialogContent>
                </Dialog>
            )}

            {edit && (
                <PmuEditDialog
                    key={edit.noa}
                    data={edit}
                    onClose={closeEdit}
                    onOpenPr={openPr}
                    prModal={prModal}
                />
            )}

            {/* ?pr= with no other modal open (a shared link). */}
            {viewing === null && !edit && prModal}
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

/** The selected NOAs as a list; each can be removed from the selection. */
function SelectedNoasDialog({
    noas,
    onRemove,
    onViewPrs,
    onClear,
    onReceive,
    onClose,
}: {
    noas: (Partial<NoaRow> & { noa: string })[];
    onRemove: (noa: string) => void;
    /** Opens the NOA's PR details over this dialog. */
    onViewPrs: (noa: string) => void;
    onClear: () => void;
    onReceive: () => void;
    onClose: () => void;
}) {
    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="flex max-h-[85dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
                <ModalHeader
                    title={<>Selected NOAs ({noas.length})</>}
                    description="Remove a NOA to take it out of the selection."
                />
                <ul className="pmis-brand-fields pmis-brand-buttons pmis-scrollbar min-h-0 flex-1 space-y-3 overflow-y-auto bg-pmis-page p-4">
                    {noas.map((g) => (
                        <li
                            key={g.noa}
                            className="relative space-y-1.5 rounded-lg border bg-card p-3 pr-10 shadow-xs"
                        >
                            <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-700 tabular-nums dark:border-amber-700 dark:bg-amber-900/30 dark:text-amber-300">
                                    {g.noa}
                                </span>
                                {g.count !== undefined && (
                                    <button
                                        type="button"
                                        onClick={() => onViewPrs(g.noa)}
                                        title="View the PRs of this NOA"
                                        className="inline-flex items-center gap-1 text-xs font-medium text-pmis-head-foreground hover:underline"
                                    >
                                        {g.count} {g.count === 1 ? 'PR' : 'PRs'}
                                        <ChevronRight className="size-3.5" />
                                    </button>
                                )}
                            </div>
                            <p className="text-xs text-muted-foreground">
                                Forwarded: {g.date_forwarded ?? '—'} · NOA Date:{' '}
                                {g.notice_of_award ?? '—'}
                            </p>
                            <button
                                type="button"
                                onClick={() => onRemove(g.noa)}
                                aria-label={`Remove ${g.noa}`}
                                title="Remove from selection"
                                className="absolute top-2 right-2 rounded p-1 text-red-500 hover:bg-red-50 hover:text-red-700"
                            >
                                <X className="size-4" />
                            </button>
                        </li>
                    ))}
                </ul>
                <ModalFooter>
                    <Button
                        variant="outline"
                        onClick={onClear}
                        className="mr-auto text-red-600 hover:bg-red-50"
                    >
                        Clear all
                    </Button>
                    <Button variant="outline" onClick={onClose}>
                        Close
                    </Button>
                    <Button
                        onClick={onReceive}
                        className="bg-primary text-primary-foreground hover:bg-primary/90"
                    >
                        <Inbox />
                        Receive ({noas.length})
                    </Button>
                </ModalFooter>
            </DialogContent>
        </Dialog>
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
    // Review step: check the date and remarks before saving.
    const [reviewing, setReviewing] = useState(false);
    const discard = useDiscardGuard(form.isDirty, onClose, form.processing);

    const submit = () => {
        form.transform((d) => ({ ...d, noas }));
        form.post('/pmu/receive', {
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
        <Dialog open onOpenChange={(open) => !open && discard.requestClose()}>
            <DialogContent className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg">
                <ModalHeader
                    title="Mark as Received"
                    description={
                        <>{noas.length} NOA(s) selected for receipt.</>
                    }
                />
                <div className="pmis-brand-fields pmis-brand-buttons pmis-scrollbar min-h-0 flex-1 overflow-y-auto bg-pmis-page p-5">
                    {reviewing && (
                        <div className="space-y-4">
                            <p className="text-sm font-medium">
                                Please review before confirming.
                            </p>
                            <dl className="space-y-3 rounded-xl border border-border bg-card p-4 text-sm">
                                <div>
                                    <dt className="text-xs font-medium text-muted-foreground">
                                        NOA Numbers ({noas.length})
                                    </dt>
                                    <dd className="mt-1 flex flex-wrap gap-2">
                                        {noas.map((noa) => (
                                            <span
                                                key={noa}
                                                className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-foreground"
                                            >
                                                {noa}
                                            </span>
                                        ))}
                                    </dd>
                                </div>
                                <div>
                                    <dt className="text-xs font-medium text-muted-foreground">
                                        Date Received
                                    </dt>
                                    <dd className="font-semibold">
                                        {formatDateTime(
                                            form.data.date_received,
                                        )}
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
                    <div
                        className={cn(
                            'space-y-4 rounded-xl border border-border bg-card p-4',
                            reviewing && 'hidden',
                        )}
                    >
                        <div>
                            <p className="mb-2 text-xs font-semibold text-muted-foreground">
                                Selected NOA Numbers
                            </p>
                            <div className="flex flex-wrap gap-2">
                                {noas.map((noa) => (
                                    <span
                                        key={noa}
                                        className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-foreground"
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
                            <DateInput
                                type="datetime-local"
                                value={form.data.date_received}
                                onChange={(e) =>
                                    form.setData(
                                        'date_received',
                                        e.target.value,
                                    )
                                }
                                wrapperClassName="mt-1"
                                className={SELECT}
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
                </div>
                <ModalFooter>
                    <span className="mr-auto self-center text-xs text-muted-foreground">
                        {noas.length} record(s) will be updated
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
                                disabled={form.processing || noas.length === 0}
                                className="bg-primary text-primary-foreground hover:bg-primary/90"
                            >
                                {form.processing && <Spinner />}
                                Confirm Receive
                            </Button>
                        </>
                    ) : (
                        <>
                            <Button
                                variant="outline"
                                onClick={discard.requestClose}
                            >
                                Cancel
                            </Button>
                            <Button
                                onClick={() => setReviewing(true)}
                                disabled={
                                    noas.length === 0 ||
                                    !form.data.date_received
                                }
                                className="bg-primary text-primary-foreground hover:bg-primary/90"
                            >
                                Receive
                            </Button>
                        </>
                    )}
                </ModalFooter>
                {discard.dialog}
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
                    className="size-7 text-muted-foreground hover:text-foreground data-[state=open]:bg-accent data-[state=open]:text-foreground"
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
