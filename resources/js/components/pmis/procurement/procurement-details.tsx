import { StatusBadge } from '@/components/pmis/status-badge';
import { EmptyState } from '@/components/pmis/empty-state';
import { router } from '@inertiajs/react';
import type { Icon as TablerIcon } from '@tabler/icons-react';
import {
    IconBuilding as Building2,
    IconCheck as Check,
    IconCalendarClock as CalendarClock,
    IconChevronDown as ChevronDown,
    IconChevronLeft as ChevronLeft,
    IconChevronRight as ChevronRight,
    IconCircleCheck as CircleCheck,
    IconClipboardList as ClipboardList,
    IconClock as Clock,
    IconExternalLink as ExternalLink,
    IconFileText as FileText,
    IconHistory as History,
    IconMapPin as MapPin,
    IconPackageExport as PackageCheck,
    IconSearch as Search,
    IconTruck as Truck,
    IconWallet as Wallet,
    IconCircleX as XCircle,
} from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { useState } from 'react';
import SearchInput from '@/components/pmis/search-input';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Spinner } from '@/components/ui/spinner';
import { useCan } from '@/hooks/use-can';
import { cn } from '@/lib/utils';
import { ModalHeader } from '@/components/pmis/modal-frame';
import { THEAD } from '@/components/pmis/list-ui';
import { SectionTile } from '@/components/pmis/section-tile';

type Schedule = Record<string, string | null>;

type ModeRow = Schedule & {
    uid: string | null;
    mode_of_procurement_id: number | null;
    mode: string | null;
    mode_order: number | null;
};

type ItemRow = ModeRow & {
    prItemID: string;
    item_no: string | null;
    description: string | null;
    amount: string;
    stage: string | null;
    remark: string | null;
    last_updated: string | null;
};

type Award = {
    ref_id: string;
    resolution_award_number: string | null;
    resolution_award_date: string | null;
    notice_of_award_number: string | null;
    notice_of_award: string | null;
    awarded_amount: string | null;
    philgeps_notice_of_award_no: string | null;
    philgeps_posting_of_award: string | null;
    supplier_id: number | null;
};

type Po = {
    po_date: string | null;
    po_contract_number: string | null;
    po_contract_number_link: string | null;
    ntp_link: string | null;
    contract_amount: string | null;
    contract_signing_date: string | null;
    notice_to_proceed_date: string | null;
};

export type ViewData = {
    procID: string;
    pr_number: string | null;
    procurement_type: 'perLot' | 'perItem';
    project: string | null;
    stage: string | null;
    remark: string | null;
    last_updated: string | null;
    pr_file: string | null;
    details: Record<string, string | boolean | null>;
    items: ItemRow[];
    mop_lots: ModeRow[];
    post: Award | null;
    post_items: Record<string, Award>;
    pmu: (Po & { supplier: string | null }) | null;
    pmu_items: Record<string, Po>;
    supplier_names: Record<string, string>;
    steps: { mop: boolean; post: boolean; pmu: boolean; supply: boolean };
};

export type HistoryRow = { stage: string; user: string; date: string };

/** v1: Small Value Procurement modes; competitive bidding modes show observers. */
const SVP_MODES = new Set([
    7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24,
]);
const OBSERVER_MODES = new Set([2, 3, 4, 5, 6]);

const BID_FIELDS: [string, string][] = [
    ['bidding_number', 'Bidding #'],
    ['ib_number', 'IB No.'],
    ['philgeps_posting_ref_no', 'PhilGEPS Posting Ref #'],
    ['ads_post_ib', 'Ads/Post IB'],
    ['pre_proc_conference', 'Pre-Proc Conference'],
];
const OBSERVER_FIELDS: [string, string][] = [
    ['list_invited_observers', 'List of Invited Observers'],
    ['obsrvr_prebid_conf', 'Observer Pre-Bid Conf'],
    ['obsrvr_eligibility', 'Observer Eligibility'],
    ['obsrvr_sub_open_of_bid', 'Observer Sub/Open of Bid'],
    ['obsrvr_bid', 'Observer Bid'],
    ['obsrvr_post_qual', 'Observer Post Qual'],
];
const BID_DATES: [string, string][] = [
    ['pre_bid_conf', 'Pre-Bid Conference'],
    ['eligibility_check', 'Eligibility Check'],
    ['sub_open_bids', 'Sub/Open of Bids'],
    ['bid_evaluation_date', 'Bid Evaluation Date'],
    ['post_qualification_date', 'Post Qualification Date'],
    ['resolution_number_mop', 'Resolution #'],
];
const SVP_FIELDS: [string, string][] = [
    ['philgeps_posting_ref_no', 'PhilGEPS Posting Ref #'],
    ['ads_post_ib', 'Ads/Post IB'],
    ['resolution_number_mop', 'Resolution #'],
    ['rfq_no', 'RFQ No.'],
    ['canvass_date', 'Canvass Date'],
    ['date_returned_of_canvass', 'Returned of Canvass'],
    ['abstract_of_canvass_date', 'Abstract of Canvass'],
];

const STEPS = [
    { n: 1, label: 'Details' },
    { n: 2, label: 'Mode of Procurement' },
    { n: 3, label: 'Post Procurement' },
    { n: 4, label: 'PMU' },
    { n: 5, label: 'Supply' },
] as const;

/** v1 header badge colours (solid) and list pill colours (soft). */
function remarkTone(remark: string, solid: boolean): string {
    if (remark.includes('Ongoing')) {
        return solid
            ? 'bg-yellow-600 text-white'
            : 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400';
    }
    if (remark.includes('Awarded')) {
        return solid
            ? 'bg-green-600 text-white'
            : 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400';
    }
    if (remark.includes('Cancelled')) {
        return solid
            ? 'bg-red-600 text-white'
            : 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400';
    }

    return solid
        ? 'bg-slate-600 text-white'
        : 'bg-muted text-foreground dark:text-muted-foreground/60';
}

function RemarkIcon({ remark }: { remark: string }) {
    const Icon = remark.includes('Ongoing')
        ? Clock
        : remark.includes('Awarded')
          ? CircleCheck
          : remark.includes('Cancelled')
            ? XCircle
            : null;

    return Icon ? <Icon className="size-3.5" /> : null;
}

/**
 * v1 ProcurementViewPage: the PR and its progress, in five steps. Shown in the
 * procurement list's View modal (?view=procID) and on the view page. The
 * stage history reloads `stageHistory` on whichever page hosts it.
 *
 * `inModal`: the PR card and the steps become the modal's fixed header and
 * only the step content scrolls (the host gives a flex column of fixed height).
 */
export function ProcurementDetails({
    procurement,
    stageHistory,
    inModal = false,
}: {
    procurement: ViewData;
    stageHistory?: HistoryRow[];
    inModal?: boolean;
}) {
    const can = useCan();
    const p = procurement;
    const isPerItem = p.procurement_type === 'perItem';
    const [tab, setTab] = useState(1);
    const [history, setHistory] = useState<{
        title: string;
        item: string | null;
        loading: boolean;
    } | null>(null);

    const enabled = (n: number) =>
        n === 1 ||
        (n === 2 && p.steps.mop) ||
        (n === 3 && p.steps.post) ||
        (n === 4 && p.steps.pmu) ||
        (n === 5 && p.steps.supply);

    /** v1 viewStageHistory(): loaded on demand (?history=lot|{prItemID}). */
    const openHistory = (prItemID: string | null) => {
        const item = prItemID
            ? p.items.find((i) => i.prItemID === prItemID)
            : undefined;
        const label = item
            ? `Item #${item.item_no ?? 'N/A'}${item.description ? ` — ${item.description.length > 55 ? `${item.description.slice(0, 55)}...` : item.description}` : ''}`
            : null;

        setHistory({ title: 'Stage History', item: label, loading: true });
        router.reload({
            only: ['stageHistory'],
            data: { history: prItemID ?? 'lot' },
            onFinish: () =>
                setHistory((h) => (h ? { ...h, loading: false } : h)),
        });
    };

    // Header: PR number, stage, remark, last update, project.
    const statusChips = (
        <>
            {!isPerItem && p.stage && (
                <button
                    type="button"
                    onClick={() => openHistory(null)}
                    title="View stage history"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-sm font-semibold text-blue-700 transition-colors hover:bg-blue-100 dark:border-blue-700/60 dark:bg-blue-900/30 dark:text-blue-300 dark:hover:bg-blue-900/50"
                >
                    <ClipboardList className="size-4" />
                    {p.stage}
                    <History className="size-3.5 opacity-60" />
                </button>
            )}
            {!isPerItem && p.remark && (
                <span
                    className={cn(
                        'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold',
                        remarkTone(p.remark, false),
                    )}
                >
                    <RemarkIcon remark={p.remark} />
                    {p.remark}
                </span>
            )}
        </>
    );
    const updated = (
        <>
            {p.last_updated && (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <CalendarClock className="size-4" />
                    Updated {p.last_updated}
                </span>
            )}
        </>
    );
    const prLink = (
        <>
            {can('view_procurement') && p.pr_file && (
                <Button asChild variant="outline" title="View PR">
                    <a
                        href={p.pr_file}
                        target="_blank"
                        rel="noopener noreferrer"
                    >
                        <ExternalLink />
                        View PR
                    </a>
                </Button>
            )}
        </>
    );
    const project = p.project ?? 'No project description available';

    // Over a list: the shared green title bar, then the project.
    const header = inModal ? (
        <>
            <ModalHeader
                title="Procurement Details"
                aside={
                    <>
                        {statusChips}
                        {updated}
                    </>
                }
                description={
                    <>
                        PR No.{' '}
                        <span className="font-semibold text-foreground">
                            {p.pr_number ?? 'N/A'}
                        </span>{' '}
                        · {isPerItem ? 'Per Item' : 'Per Lot'} · ABC ₱
                        {p.details.abc ?? 'N/A'}
                    </>
                }
            />
            <div className="pmis-brand-buttons border-b bg-card px-5 py-3">
                <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                        <p className="text-xs font-medium text-muted-foreground">
                            Procurement Program / Project
                        </p>
                        <p
                            className="line-clamp-2 text-base leading-snug font-semibold text-foreground"
                            title={p.project ?? undefined}
                        >
                            {project}
                        </p>
                    </div>
                    {prLink}
                </div>
            </div>
        </>
    ) : (
        <div className="pmis-brand-buttons overflow-hidden rounded-xl border bg-card shadow-xs">
            <div className="h-1 bg-pmis-mid" />
            <div className="space-y-4 p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-muted/60 px-3 py-1.5 text-sm font-bold text-foreground tabular-nums">
                            <FileText className="size-4" />
                            PR #{p.pr_number ?? 'N/A'}
                        </span>
                        {statusChips}
                    </div>
                    {updated}
                </div>
                <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase dark:text-muted-foreground/60">
                            Procurement Program / Project
                        </p>
                        <h1 className="mt-1 text-lg leading-snug font-semibold text-foreground md:text-xl">
                            {project}
                        </h1>
                    </div>
                    {prLink}
                </div>
            </div>
        </div>
    );

    const steps = (
        <ol
            className={cn(
                'flex flex-wrap items-center gap-y-3 bg-card',
                inModal ? 'px-5 py-3' : 'rounded-xl border px-5 py-4 shadow-xs',
            )}
        >
            {STEPS.map((step, i) => {
                const isOn = enabled(step.n);
                const done = i < STEPS.length - 1 && enabled(step.n + 1);

                return (
                    <li key={step.n} className="flex flex-1 items-center">
                        <button
                            type="button"
                            disabled={!isOn}
                            onClick={() => setTab(step.n)}
                            aria-current={tab === step.n ? 'step' : undefined}
                            className="flex items-center gap-2 disabled:cursor-not-allowed"
                        >
                            <span
                                className={cn(
                                    'flex size-8 items-center justify-center rounded-full text-sm font-semibold shadow-sm transition',
                                    tab === step.n
                                        ? 'bg-pmis-mid text-white ring-4 ring-pmis-head dark:bg-[#2f6e5b]'
                                        : isOn
                                          ? 'bg-pmis-head text-pmis-head-foreground hover:bg-[#cfe0cc] dark:hover:bg-[#285c4d]'
                                          : 'bg-muted text-muted-foreground/60',
                                )}
                            >
                                {done && tab !== step.n ? (
                                    <Check className="size-4" />
                                ) : (
                                    step.n
                                )}
                            </span>
                            <span
                                className={cn(
                                    'text-sm font-semibold whitespace-nowrap',
                                    isOn
                                        ? 'text-foreground'
                                        : 'text-muted-foreground/60',
                                )}
                            >
                                {step.label}
                            </span>
                        </button>
                        {i < STEPS.length - 1 && (
                            <div
                                className={cn(
                                    'mx-3 h-px flex-1',
                                    done ? 'bg-[#50a684]' : 'bg-border',
                                )}
                            />
                        )}
                    </li>
                );
            })}
        </ol>
    );

    const content = (
        <>
            {tab === 1 && <DetailsTab p={p} onHistory={openHistory} />}
            {tab === 2 &&
                (isPerItem ? <ItemModes p={p} /> : <LotModes p={p} />)}
            {tab === 3 &&
                (isPerItem ? <ItemAwards p={p} /> : <LotAward p={p} />)}
            {tab === 4 && (isPerItem ? <ItemPmu p={p} /> : <LotPmu p={p} />)}
            {tab === 5 && (
                <Card>
                    <SectionTitle icon={Truck} title="Supply Information" />
                    <div className="flex flex-col items-center py-6 text-center">
                        <PackageCheck className="size-12 text-pmis-mid dark:text-pmis-akapulko" />
                        <p className="mt-2 text-sm font-medium text-foreground/80">
                            Forwarded to Supply
                        </p>
                        <p className="text-sm text-muted-foreground">
                            This procurement has been forwarded to the Supply
                            office.
                        </p>
                    </div>
                </Card>
            )}
        </>
    );

    return (
        <>
            {inModal ? (
                <>
                    <div className="shrink-0 border-b shadow-xs">
                        {header}
                        {steps}
                    </div>
                    <div className="pmis-scrollbar min-h-0 flex-1 overflow-y-auto bg-pmis-page p-4">
                        <div className="pmis-brand-fields pmis-brand-buttons space-y-5">
                            {content}
                        </div>
                    </div>
                </>
            ) : (
                <div className="space-y-5 pb-6">
                    {header}
                    {steps}
                    <div className="pmis-brand-fields pmis-brand-buttons space-y-5">
                        {content}
                    </div>
                </div>
            )}

            {history && (
                <StageHistoryDialog
                    title={history.title}
                    item={history.item}
                    rows={history.loading ? null : (stageHistory ?? [])}
                    onClose={() => setHistory(null)}
                />
            )}
        </>
    );
}

function Card({
    children,
    className,
}: {
    children: ReactNode;
    className?: string;
}) {
    return (
        <div
            className={cn('rounded-xl border bg-card p-4 shadow-xs', className)}
        >
            {children}
        </div>
    );
}

function SectionTitle({
    icon,
    title,
    className,
}: {
    icon: TablerIcon;
    title: string;
    className?: string;
}) {
    return (
        <h4
            className={cn(
                'mb-4 flex items-center gap-2 text-sm font-semibold text-pmis-head-foreground',
                className,
            )}
        >
            <SectionTile icon={icon} />
            {title}
        </h4>
    );
}

function Field({
    label,
    value,
    className,
}: {
    label: string;
    value: ReactNode;
    className?: string;
}) {
    return (
        <div className={className}>
            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                {label}
            </p>
            <p className="mt-1 text-sm font-medium break-words whitespace-pre-line text-foreground">
                {value}
            </p>
        </div>
    );
}

/** A field v1 shows only when it has a value. */
const has = (value: unknown) =>
    value !== null && value !== undefined && value !== '' && value !== false;

function EmptyCard({ text }: { text: string }) {
    return (
        <Card className="py-0">
            <EmptyState title={text} />
        </Card>
    );
}

/** Client-side paging for the per-item cards (v1: 5/10/20/50/All). */
function usePaged<T>(rows: T[], initial = 10) {
    const [page, setPage] = useState(1);
    const [perPage, setPerPage] = useState(initial);
    const size = perPage === 0 ? Math.max(rows.length, 1) : perPage;
    const pages = Math.max(1, Math.ceil(rows.length / size));
    const current = Math.min(page, pages);
    const offset = (current - 1) * size;

    return {
        shown: rows.slice(offset, offset + size),
        offset,
        size,
        page: current,
        pages,
        perPage,
        setPage,
        setPerPage: (n: number) => {
            setPerPage(n);
            setPage(1);
        },
    };
}

function Toolbar({
    search,
    onSearch,
    placeholder,
    total,
    paged,
    allOption = true,
}: {
    search: string;
    onSearch: (value: string) => void;
    placeholder: string;
    total: number;
    paged: ReturnType<typeof usePaged>;
    allOption?: boolean;
}) {
    return (
        <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full max-w-sm">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground/60" />
                <input
                    type="text"
                    value={search}
                    onChange={(e) => {
                        onSearch(e.target.value);
                        paged.setPage(1);
                    }}
                    placeholder={placeholder}
                    aria-label="Search items"
                    className="w-full rounded-lg border border-input bg-background py-1.5 pr-3 pl-9 text-sm text-foreground"
                />
            </div>
            <span className="text-xs text-muted-foreground">
                Showing {total > 0 ? paged.offset + 1 : 0} to{' '}
                {Math.min(paged.offset + paged.size, total)} of {total} items
            </span>
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
                Items per page:
                <select
                    value={paged.perPage}
                    onChange={(e) => paged.setPerPage(Number(e.target.value))}
                    className="rounded-lg border border-input bg-background px-2 py-1"
                >
                    {[5, 10, 20, 50].map((n) => (
                        <option key={n} value={n}>
                            {n}
                        </option>
                    ))}
                    {allOption ? (
                        <option value={0}>All</option>
                    ) : (
                        <option value={100}>100</option>
                    )}
                </select>
            </label>
        </div>
    );
}

function Pager({ paged }: { paged: ReturnType<typeof usePaged> }) {
    if (paged.pages <= 1) {
        return null;
    }

    return (
        <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
            <Button
                variant="outline"
                size="icon"
                className="size-8"
                disabled={paged.page <= 1}
                onClick={() => paged.setPage(paged.page - 1)}
                aria-label="Previous page"
            >
                <ChevronLeft />
            </Button>
            Page {paged.page} of {paged.pages}
            <Button
                variant="outline"
                size="icon"
                className="size-8"
                disabled={paged.page >= paged.pages}
                onClick={() => paged.setPage(paged.page + 1)}
                aria-label="Next page"
            >
                <ChevronRight />
            </Button>
        </div>
    );
}

/* ── Step 1: Details ─────────────────────────────────────────────── */

function DetailsTab({
    p,
    onHistory,
}: {
    p: ViewData;
    onHistory: (prItemID: string) => void;
}) {
    const d = p.details;
    const [showTable, setShowTable] = useState(true);
    const [search, setSearch] = useState('');
    const needle = search.toLowerCase();
    // v1 lists the rows newest first (its items table reverses the list).
    const rows = [...p.items]
        .reverse()
        .filter(
            (i) =>
                needle === '' ||
                (i.description ?? '').toLowerCase().includes(needle) ||
                (i.item_no ?? '').toLowerCase().includes(needle),
        );
    const paged = usePaged(rows);

    const yesNo = (v: unknown) =>
        v ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-pmis-head-border bg-pmis-head px-2.5 py-0.5 text-xs font-semibold text-pmis-head-foreground">
                <CircleCheck className="size-3.5" />
                Yes
            </span>
        ) : (
            <span className="inline-flex items-center rounded-full border border-dashed px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                No
            </span>
        );

    return (
        <div className="space-y-5">
            {p.procurement_type === 'perItem' && (
                <Card className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <h3 className="flex items-center gap-2 font-semibold text-pmis-head-foreground">
                                Item List
                                <span className="rounded-full bg-pmis-head px-2 py-0.5 text-xs font-semibold text-pmis-head-foreground">
                                    {p.items.length}
                                </span>
                            </h3>
                            <p className="text-xs text-muted-foreground">
                                Procurement items and details
                            </p>
                        </div>
                        <div className="flex items-center gap-2">
                            <SearchInput
                                value={search}
                                onChange={(value) => {
                                    setSearch(value);
                                    paged.setPage(1);
                                }}
                                placeholder="Search items..."
                                label="Search items"
                                className="w-64"
                            />
                            <Button
                                variant="ghost"
                                className="h-8"
                                onClick={() => setShowTable((s) => !s)}
                            >
                                <ChevronDown
                                    className={cn(
                                        'transition-transform',
                                        !showTable && '-rotate-90',
                                    )}
                                />
                                {showTable ? 'Hide' : 'Show'}
                            </Button>
                        </div>
                    </div>
                    {showTable && (
                        <>
                            <div className="overflow-x-auto rounded-lg border">
                                <table className="min-w-full divide-y divide-border text-sm">
                                    <thead
                                        className={cn(
                                            THEAD,
                                            'text-xs font-medium',
                                        )}
                                    >
                                        <tr>
                                            <th className="w-20 px-3 py-2 text-left">
                                                Item #
                                            </th>
                                            <th className="min-w-80 px-3 py-2 text-left">
                                                Description
                                            </th>
                                            <th className="px-3 py-2 text-right">
                                                Amount
                                            </th>
                                            <th className="px-3 py-2 text-left">
                                                Stage
                                            </th>
                                            <th className="px-3 py-2 text-left">
                                                Remark
                                            </th>
                                            <th className="px-3 py-2 text-left">
                                                Last Updated
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-border">
                                        {paged.shown.length === 0 ? (
                                            <tr>
                                                <td colSpan={6} className="p-0">
                                                    <EmptyState
                                                        compact
                                                        title="No items found"
                                                    />
                                                </td>
                                            </tr>
                                        ) : (
                                            paged.shown.map((item, i) => (
                                                <tr
                                                    key={`${item.prItemID}-${item.uid ?? i}`}
                                                    className="transition-colors hover:bg-pmis-hover"
                                                >
                                                    <td className="px-3 py-2">
                                                        <span className="inline-flex min-w-7 justify-center rounded-md bg-muted px-1.5 py-0.5 text-xs font-semibold text-muted-foreground tabular-nums">
                                                            {item.item_no}
                                                        </span>
                                                    </td>
                                                    <td className="max-w-md px-3 py-2">
                                                        {item.description}
                                                    </td>
                                                    <td className="px-3 py-2 text-right font-semibold whitespace-nowrap text-foreground tabular-nums">
                                                        <span className="mr-1 text-xs font-normal text-muted-foreground">
                                                            ₱
                                                        </span>
                                                        {item.amount}
                                                    </td>
                                                    <td className="px-3 py-2">
                                                        {item.stage ? (
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    onHistory(
                                                                        item.prItemID,
                                                                    )
                                                                }
                                                                title="View stage history"
                                                                className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-left text-xs font-semibold whitespace-normal text-blue-700 transition-colors hover:bg-blue-100 dark:border-blue-700/60 dark:bg-blue-900/30 dark:text-blue-300 dark:hover:bg-blue-900/50"
                                                            >
                                                                <ClipboardList className="size-3.5" />
                                                                {item.stage}
                                                            </button>
                                                        ) : (
                                                            '—'
                                                        )}
                                                    </td>
                                                    <td className="px-3 py-2">
                                                        {item.remark ? (
                                                            <span
                                                                className={cn(
                                                                    'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold',
                                                                    remarkTone(
                                                                        item.remark,
                                                                        false,
                                                                    ),
                                                                )}
                                                            >
                                                                <RemarkIcon
                                                                    remark={
                                                                        item.remark
                                                                    }
                                                                />
                                                                {item.remark}
                                                            </span>
                                                        ) : (
                                                            '—'
                                                        )}
                                                    </td>
                                                    <td className="px-3 py-2 text-xs whitespace-nowrap text-muted-foreground">
                                                        {item.last_updated ??
                                                            '—'}
                                                    </td>
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            </div>
                            {rows.length > 0 && (
                                <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
                                    <label className="flex items-center gap-2">
                                        Show:
                                        <select
                                            value={paged.perPage}
                                            onChange={(e) =>
                                                paged.setPerPage(
                                                    Number(e.target.value),
                                                )
                                            }
                                            className="rounded-lg border border-input bg-background px-2 py-1"
                                        >
                                            {[5, 10, 20, 50, 100].map((n) => (
                                                <option key={n} value={n}>
                                                    {n}
                                                </option>
                                            ))}
                                        </select>
                                        per page
                                    </label>
                                    <span>
                                        Showing {paged.offset + 1} to{' '}
                                        {Math.min(
                                            paged.offset + paged.size,
                                            rows.length,
                                        )}{' '}
                                        of {rows.length} items
                                    </span>
                                    <Pager paged={paged} />
                                </div>
                            )}
                        </>
                    )}
                </Card>
            )}

            <div className="grid gap-4 lg:grid-cols-2">
                <Card>
                    <SectionTitle
                        icon={Building2}
                        title="Category and Division Information"
                    />
                    <div className="grid grid-cols-2 gap-3">
                        {has(d.date_receipt) && (
                            <Field
                                label="Date Receipt"
                                value={d.date_receipt}
                            />
                        )}
                        {has(d.category) && (
                            <Field label="Category" value={d.category} />
                        )}
                        {has(d.category_type) && (
                            <Field
                                label="Category Type"
                                value={d.category_type}
                            />
                        )}
                        {has(d.rbac_sbac) && (
                            <Field label="RBAC / SBAC" value={d.rbac_sbac} />
                        )}
                        {has(d.dtrack_no) && (
                            <Field label="DTRACK #" value={d.dtrack_no} />
                        )}
                        {has(d.unicode) && (
                            <Field label="UniCode" value={d.unicode} />
                        )}
                        {has(d.division) && (
                            <Field
                                label="Division"
                                value={d.division}
                                className="col-span-2"
                            />
                        )}
                        {has(d.cluster) && (
                            <Field
                                label="Cluster / Committee"
                                value={d.cluster}
                            />
                        )}
                    </div>
                </Card>

                <Card>
                    <SectionTitle icon={MapPin} title="Venue Information" />
                    <div className="grid grid-cols-2 gap-3">
                        {has(d.venue_specific) && (
                            <Field
                                label="Venue | Specific"
                                value={d.venue_specific}
                                className="col-span-2"
                            />
                        )}
                        {has(d.venue_province) && (
                            <Field
                                label="Venue | Province/HUC"
                                value={d.venue_province}
                            />
                        )}
                        {has(d.category_venue) && (
                            <Field
                                label="Category / Venue"
                                value={d.category_venue}
                                className="col-span-2"
                            />
                        )}
                        <Field
                            label="Approved PPMP"
                            value={yesNo(d.approved_ppmp)}
                        />
                        <Field
                            label="APP Updated"
                            value={yesNo(d.app_updated)}
                        />
                    </div>
                </Card>

                <Card>
                    <SectionTitle
                        icon={CalendarClock}
                        title="Timeline and End User"
                    />
                    <div className="grid grid-cols-2 gap-3">
                        {has(d.immediate_date_needed) && (
                            <Field
                                label="Immediate Date Needed"
                                value={d.immediate_date_needed}
                            />
                        )}
                        {has(d.date_needed) && (
                            <Field label="Date Needed" value={d.date_needed} />
                        )}
                        {has(d.end_user) && (
                            <Field label="PMO/End-User" value={d.end_user} />
                        )}
                        <Field
                            label="Early Procurement"
                            value={yesNo(d.early_procurement)}
                        />
                    </div>
                </Card>

                <Card>
                    <SectionTitle icon={Wallet} title="Budget Information" />
                    <div className="grid grid-cols-2 gap-3">
                        {has(d.fund_source) && (
                            <Field
                                label="Source of Funds"
                                value={d.fund_source}
                            />
                        )}
                        {has(d.expense_class) && (
                            <Field
                                label="Expense Class"
                                value={d.expense_class}
                            />
                        )}
                        {has(d.abc) && (
                            <Field
                                label="ABC Amount"
                                value={
                                    <span className="text-base font-semibold text-foreground tabular-nums">
                                        ₱{d.abc}
                                    </span>
                                }
                            />
                        )}
                        <Field label="ABC ⇔ 50k" value={d.abc_50k} />
                    </div>
                </Card>
            </div>
        </div>
    );
}

/* ── Step 2: Mode of Procurement ─────────────────────────────────── */

/** One mode's schedule (bidding fields, or SVP fields for modes 7-24). */
function ModeDetails({ row }: { row: ModeRow }) {
    const id = row.mode_of_procurement_id ?? 0;
    const isSvp = SVP_MODES.has(id);
    const fields = isSvp
        ? SVP_FIELDS
        : id === 1
          ? []
          : [
                ...BID_FIELDS,
                ...(OBSERVER_MODES.has(id) ? OBSERVER_FIELDS : []),
                ...BID_DATES,
            ];
    const shown = fields.filter(([key]) => has(row[key]));

    // v1 shows the block only when some field (or the bidding result) is set.
    if (shown.length === 0) {
        return null;
    }

    return (
        <div>
            <p className="mb-3 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                Mode Information
            </p>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
                {shown.map(([key, label]) => (
                    <Field key={key} label={label} value={row[key]} />
                ))}
            </div>
        </div>
    );
}

function ModeHeader({
    name,
    result,
    children,
}: {
    name: string | null;
    result: string | null;
    children?: ReactNode;
}) {
    return (
        <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
                <h3 className="text-sm font-semibold text-pmis-head-foreground">
                    {name ?? 'N/A'}
                </h3>
                {result && (
                    <span className="rounded-full bg-pmis-head px-2.5 py-0.5 text-xs font-semibold text-pmis-head-foreground">
                        {result}
                    </span>
                )}
            </div>
            {children}
        </div>
    );
}

/** The amber icon-only History button, with the count of earlier modes. */
function HistoryToggle({
    count,
    onClick,
}: {
    count: number;
    onClick: () => void;
}) {
    const title = `History (${count} earlier mode${count === 1 ? '' : 's'})`;

    return (
        <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={onClick}
            title={title}
            aria-label={title}
            className="relative size-8 shrink-0 border-amber-300 bg-card text-amber-700 hover:bg-amber-50 dark:text-amber-300"
        >
            <History />
            <span className="absolute -top-1.5 -right-1.5 min-w-4 rounded-full bg-amber-500 px-1 text-xs leading-4 font-semibold text-white tabular-nums">
                {count}
            </span>
        </Button>
    );
}

function ModeHistoryItem({ row }: { row: ModeRow }) {
    const [open, setOpen] = useState(false);
    const expandable = row.mode_of_procurement_id !== 1;

    return (
        <li className="relative">
            <span className="absolute top-4 -left-[1.62rem] size-3 rounded-full border border-amber-400 bg-background" />
            <div className="overflow-hidden rounded-lg border border-amber-200 bg-amber-50 dark:border-amber-800 dark:bg-amber-900/10">
                <button
                    type="button"
                    disabled={!expandable}
                    onClick={() => setOpen((o) => !o)}
                    aria-expanded={expandable ? open : undefined}
                    className="flex w-full min-w-0 items-center gap-2 px-3 py-2.5 text-left disabled:cursor-default"
                >
                    {expandable &&
                        (open ? (
                            <ChevronDown className="size-4 shrink-0" />
                        ) : (
                            <ChevronRight className="size-4 shrink-0" />
                        ))}
                    <span className="truncate text-sm font-medium">
                        {row.mode ?? 'Unknown Mode'}
                    </span>
                    {row.bidding_number && (
                        <span className="text-xs text-muted-foreground">
                            Bidding #{row.bidding_number}
                        </span>
                    )}
                    {row.bidding_result && (
                        <StatusBadge
                            tone={
                                row.bidding_result === 'SUCCESSFUL'
                                    ? 'emerald'
                                    : 'red'
                            }
                            className="shrink-0"
                        >
                            {row.bidding_result}
                        </StatusBadge>
                    )}
                </button>
                {open && expandable && (
                    <div className="border-t border-amber-200 bg-card p-4 dark:border-amber-800">
                        <ModeDetails row={row} />
                    </div>
                )}
            </div>
        </li>
    );
}

/** Earlier modes (newest first) in a modal, as in the Mode of Procurement module. */
function ModeHistoryDialog({
    title,
    description,
    rows,
    onClose,
}: {
    title: string;
    description: string;
    rows: ModeRow[];
    onClose: () => void;
}) {
    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="flex max-h-[85dvh] flex-col gap-0 overflow-hidden border-t-2 border-t-amber-400 p-0 sm:max-w-3xl">
                <ModalHeader
                    tone="amber"
                    title={title}
                    description={description}
                    descriptionClassName="truncate"
                />
                <div className="pmis-scrollbar min-h-0 flex-1 overflow-y-auto p-4">
                    <ol className="relative ml-2 space-y-3 border-l-2 border-amber-300 pl-5 dark:border-amber-700">
                        {rows.map((row) => (
                            <ModeHistoryItem
                                key={row.uid ?? row.mode_order}
                                row={row}
                            />
                        ))}
                    </ol>
                </div>
            </DialogContent>
        </Dialog>
    );
}

function LotModes({ p }: { p: ViewData }) {
    const [open, setOpen] = useState(false);
    const [current, ...older] = p.mop_lots;

    if (!current) {
        return <EmptyCard text="No mode of procurement data available" />;
    }

    return (
        <Card className="space-y-4">
            <ModeHeader
                name={current.mode}
                result={current.bidding_result ?? null}
            >
                {older.length > 0 && (
                    <HistoryToggle
                        count={older.length}
                        onClick={() => setOpen(true)}
                    />
                )}
            </ModeHeader>
            <ModeDetails row={current} />
            {open && older.length > 0 && (
                <ModeHistoryDialog
                    title="Mode of Procurement History"
                    description={`PR Number: ${p.pr_number ?? 'N/A'}`}
                    rows={older}
                    onClose={() => setOpen(false)}
                />
            )}
        </Card>
    );
}

function ItemModes({ p }: { p: ViewData }) {
    const [search, setSearch] = useState('');
    const [open, setOpen] = useState<Record<string, boolean>>({});

    // Items with a mode other than the default, grouped (newest mode first).
    const groups = new Map<string, ItemRow[]>();
    for (const row of p.items) {
        if (row.mode_of_procurement_id && row.mode_of_procurement_id !== 1) {
            groups.set(row.prItemID, [
                ...(groups.get(row.prItemID) ?? []),
                row,
            ]);
        }
    }
    const list = [...groups.values()].filter(
        (g) =>
            search === '' ||
            (g[0]?.description ?? '')
                .toLowerCase()
                .includes(search.toLowerCase()),
    );
    const paged = usePaged(list);

    if (groups.size === 0) {
        return <EmptyCard text="No mode of procurement data available" />;
    }

    return (
        <div className="space-y-3">
            <Card>
                <Toolbar
                    search={search}
                    onSearch={setSearch}
                    placeholder="Search by item name..."
                    total={list.length}
                    paged={paged}
                />
            </Card>
            {paged.shown.length === 0 && (
                <EmptyCard text={`No items found matching "${search}"`} />
            )}
            {paged.shown.map((group) => {
                const [current, ...older] = group;
                if (!current) {
                    return null;
                }
                const isOpen = open[current.prItemID] ?? false;

                return (
                    <Card key={current.prItemID} className="space-y-3">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="flex items-start gap-3">
                                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-pmis-head text-sm font-bold text-pmis-head-foreground">
                                    {current.item_no}
                                </span>
                                <div>
                                    <h3 className="text-sm font-semibold text-foreground">
                                        {current.description}
                                    </h3>
                                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                                        <span className="rounded-full bg-blue-50 px-2.5 py-0.5 font-medium text-blue-700 dark:bg-blue-900/30 dark:text-blue-300">
                                            {current.mode ?? 'N/A'}
                                        </span>
                                        {current.bidding_result && (
                                            <span className="rounded-full bg-pmis-head px-2.5 py-0.5 font-semibold text-pmis-head-foreground">
                                                {current.bidding_result}
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </div>
                            {older.length > 0 && (
                                <HistoryToggle
                                    count={older.length}
                                    onClick={() =>
                                        setOpen((o) => ({
                                            ...o,
                                            [current.prItemID]: true,
                                        }))
                                    }
                                />
                            )}
                        </div>
                        <ModeDetails row={current} />
                        {isOpen && older.length > 0 && (
                            <ModeHistoryDialog
                                title="Mode of Procurement History"
                                description={`Item ${current.item_no ?? ''}: ${current.description ?? ''}`}
                                rows={older}
                                onClose={() =>
                                    setOpen((o) => ({
                                        ...o,
                                        [current.prItemID]: false,
                                    }))
                                }
                            />
                        )}
                    </Card>
                );
            })}
            <Pager paged={paged} />
        </div>
    );
}

/* ── Step 3: Post Procurement ────────────────────────────────────── */

function AwardFields({ award }: { award: Award }) {
    const fields: [keyof Award, string][] = [
        ['resolution_award_number', 'Resolution Award #'],
        ['resolution_award_date', 'Resolution Award Date'],
        ['notice_of_award_number', 'Notice of Award Number'],
        ['notice_of_award', 'Notice of Award Date'],
    ];
    const hasPhilgeps =
        has(award.philgeps_notice_of_award_no) ||
        has(award.philgeps_posting_of_award);

    return (
        <div className="space-y-4">
            <div>
                <SectionTitle icon={CircleCheck} title="Award Information" />
                <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                    {fields
                        .filter(([key]) => has(award[key]))
                        .map(([key, label]) => (
                            <Field key={key} label={label} value={award[key]} />
                        ))}
                    {has(award.awarded_amount) && (
                        <Field
                            label="Awarded Amount"
                            value={`₱${award.awarded_amount}`}
                        />
                    )}
                </div>
            </div>
            {hasPhilgeps && (
                <div>
                    <SectionTitle
                        icon={FileText}
                        title="PhilGEPS Information"
                    />
                    <div className="grid grid-cols-2 gap-3">
                        {has(award.philgeps_notice_of_award_no) && (
                            <Field
                                label="PhilGEPS | Notice of Award No."
                                value={award.philgeps_notice_of_award_no}
                            />
                        )}
                        {has(award.philgeps_posting_of_award) && (
                            <Field
                                label="PhilGEPS | Posting of Award"
                                value={award.philgeps_posting_of_award}
                            />
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}

function LotAward({ p }: { p: ViewData }) {
    if (!p.post) {
        return <EmptyCard text="No post-procurement data available" />;
    }

    return (
        <Card className="space-y-4">
            <div>
                <h3 className="text-lg font-semibold text-pmis-head-foreground">
                    Post-Procurement Details
                </h3>
                <p className="text-sm text-muted-foreground">
                    Award and contract information
                </p>
            </div>
            <AwardFields award={p.post} />
        </Card>
    );
}

/** The first row of each item (v1 groups the item rows by prItemID). */
function firstRows(items: ItemRow[]): Map<string, ItemRow> {
    const map = new Map<string, ItemRow>();
    for (const row of items) {
        if (!map.has(row.prItemID)) {
            map.set(row.prItemID, row);
        }
    }

    return map;
}

function ItemAwards({ p }: { p: ViewData }) {
    const [search, setSearch] = useState('');
    const rows = [...firstRows(p.items).values()].filter((i) =>
        Object.values(p.post_items[i.prItemID] ?? {}).some(has),
    );
    const list = rows.filter(
        (i) =>
            search === '' ||
            (i.description ?? '').toLowerCase().includes(search.toLowerCase()),
    );
    const paged = usePaged(list);

    if (rows.length === 0) {
        return <EmptyCard text="No post-procurement data available" />;
    }

    return (
        <div className="space-y-3">
            <Card>
                <Toolbar
                    search={search}
                    onSearch={setSearch}
                    placeholder="Search by item name..."
                    total={list.length}
                    paged={paged}
                />
            </Card>
            {paged.shown.length === 0 && (
                <EmptyCard text={`No items found matching "${search}"`} />
            )}
            {paged.shown.map((item) => {
                const award = p.post_items[item.prItemID];

                return award ? (
                    <Card key={item.prItemID} className="space-y-3">
                        <ItemHeading item={item} />
                        <AwardFields award={award} />
                    </Card>
                ) : null;
            })}
            <Pager paged={paged} />
        </div>
    );
}

function ItemHeading({ item, amount }: { item: ItemRow; amount?: boolean }) {
    return (
        <div className="flex items-start gap-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-pmis-head text-sm font-bold text-pmis-head-foreground">
                {item.item_no}
            </span>
            <div>
                <h3 className="text-sm font-semibold text-foreground">
                    {item.description ?? 'No description'}
                </h3>
                {amount && (
                    <p className="text-xs text-muted-foreground">
                        Amount: ₱{item.amount}
                    </p>
                )}
            </div>
        </div>
    );
}

/* ── Step 4: PMU ─────────────────────────────────────────────────── */

function PoDetails({ po }: { po: Po }) {
    return (
        <div>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <SectionTitle
                    icon={FileText}
                    title="PO / Contract Details"
                    className="mb-0"
                />
                <div className="flex gap-2">
                    {po.po_contract_number_link && (
                        <Button asChild variant="outline" size="sm">
                            <a
                                href={po.po_contract_number_link}
                                target="_blank"
                                rel="noopener noreferrer"
                            >
                                <ExternalLink />
                                Show PO
                            </a>
                        </Button>
                    )}
                    {po.ntp_link && (
                        <Button asChild variant="outline" size="sm">
                            <a
                                href={po.ntp_link}
                                target="_blank"
                                rel="noopener noreferrer"
                            >
                                <ExternalLink />
                                Show NTP
                            </a>
                        </Button>
                    )}
                </div>
            </div>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                <Field label="PO Date" value={po.po_date ?? '—'} />
                <Field
                    label="PO / Contract Number"
                    value={po.po_contract_number ?? '—'}
                />
                <Field
                    label="Contract Amount"
                    value={po.contract_amount ?? '—'}
                />
                <Field
                    label="Contract Signing Date"
                    value={po.contract_signing_date ?? '—'}
                />
                <Field
                    label="Notice to Proceed Date"
                    value={po.notice_to_proceed_date ?? '—'}
                />
            </div>
        </div>
    );
}

function LotPmu({ p }: { p: ViewData }) {
    if (!p.post?.supplier_id) {
        return <EmptyCard text="No supplier information available" />;
    }

    return (
        <Card className="space-y-5">
            <div>
                <SectionTitle icon={Building2} title="Supplier Information" />
                {p.supplier_names[String(p.post.supplier_id)] ? (
                    <Field
                        label="Supplier Name"
                        value={p.supplier_names[String(p.post.supplier_id)]}
                    />
                ) : (
                    <p className="text-sm text-muted-foreground">
                        Supplier not found
                    </p>
                )}
            </div>
            {p.pmu && <PoDetails po={p.pmu} />}
        </Card>
    );
}

function ItemPmu({ p }: { p: ViewData }) {
    const [search, setSearch] = useState('');
    const items = firstRows(p.items);
    const withSupplier = Object.values(p.post_items).filter(
        (a) => a.supplier_id,
    );
    const needle = search.toLowerCase();
    const list = withSupplier.filter((a) => {
        const item = items.get(a.ref_id);

        return (
            needle === '' ||
            (item !== undefined &&
                ((item.description ?? '').toLowerCase().includes(needle) ||
                    (item.item_no ?? '').toLowerCase().includes(needle)))
        );
    });
    const paged = usePaged(list);

    if (withSupplier.length === 0) {
        return <EmptyCard text="No supplier information available" />;
    }

    return (
        <div className="space-y-3">
            <Card>
                <Toolbar
                    search={search}
                    onSearch={setSearch}
                    placeholder="Search items..."
                    total={list.length}
                    paged={paged}
                    allOption={false}
                />
            </Card>
            {paged.shown.length === 0 && (
                <EmptyCard text={`No items found matching "${search}"`} />
            )}
            {paged.shown.map((award) => {
                const item = items.get(award.ref_id);
                const po = p.pmu_items[award.ref_id];
                const supplier = p.supplier_names[String(award.supplier_id)];

                return item ? (
                    <Card key={award.ref_id} className="space-y-4">
                        <ItemHeading item={item} amount />
                        <div>
                            <SectionTitle
                                icon={Building2}
                                title="Supplier Information"
                            />
                            {supplier ? (
                                <Field label="Supplier Name" value={supplier} />
                            ) : (
                                <p className="text-sm text-muted-foreground">
                                    Supplier information not available
                                </p>
                            )}
                        </div>
                        {po && <PoDetails po={po} />}
                    </Card>
                ) : null;
            })}
            <Pager paged={paged} />
        </div>
    );
}

/* ── Stage history modal ─────────────────────────────────────────── */

function StageHistoryDialog({
    title,
    item,
    rows,
    onClose,
}: {
    title: string;
    item: string | null;
    rows: HistoryRow[] | null;
    onClose: () => void;
}) {
    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-h-[85dvh] grid-rows-[auto_minmax(0,1fr)] overflow-hidden sm:max-w-lg">
                <ModalHeader
                    padded
                    title={title}
                    description={item ?? 'Stage changes of this procurement.'}
                />

                <div className="pmis-scrollbar -mx-5 min-h-0 overflow-y-auto px-5">
                    {rows === null ? (
                        <div className="flex justify-center py-10">
                            <Spinner />
                        </div>
                    ) : rows.length === 0 ? (
                        <div className="py-6 text-center">
                            <h3 className="font-semibold text-foreground">
                                No Stage History
                            </h3>
                            <p className="text-sm text-muted-foreground">
                                No stage transitions have been recorded yet.
                            </p>
                        </div>
                    ) : (
                        <>
                            <ol className="relative space-y-3 border-s-2 border-pmis-head-border ps-6">
                                {rows.map((row, i) => (
                                    <li
                                        key={`${row.date}-${i}`}
                                        className="relative"
                                    >
                                        <span
                                            className={cn(
                                                'absolute -start-[1.95rem] top-1 size-3.5 rounded-full border-2 border-white',
                                                i === 0
                                                    ? 'bg-pmis-mid dark:bg-pmis-akapulko'
                                                    : 'bg-border',
                                            )}
                                        />
                                        <div
                                            className={cn(
                                                'rounded-lg border p-3',
                                                i === 0
                                                    ? 'border-pmis-head-border bg-pmis-head'
                                                    : 'border-border bg-card',
                                            )}
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-sm font-semibold text-foreground">
                                                    {row.stage}
                                                </span>
                                                {i === 0 && (
                                                    <span className="rounded-full bg-pmis-mid px-2 py-0.5 text-xs font-bold text-white">
                                                        CURRENT
                                                    </span>
                                                )}
                                            </div>
                                            <p className="mt-1 text-xs text-muted-foreground">
                                                {row.user} · {row.date}
                                            </p>
                                        </div>
                                    </li>
                                ))}
                            </ol>
                            <p className="text-center text-xs text-muted-foreground">
                                Most recent first · {rows.length}{' '}
                                {rows.length === 1
                                    ? 'transition'
                                    : 'transitions'}{' '}
                                recorded
                            </p>
                        </>
                    )}
                </div>
            </DialogContent>
        </Dialog>
    );
}
