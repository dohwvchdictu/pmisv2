import { StatusBadge } from '@/components/pmis/status-badge';
import {
    IconChevronDown as ChevronDown,
    IconChevronLeft as ChevronLeft,
    IconChevronRight as ChevronRight,
    IconExternalLink as ExternalLink,
    IconPencil as Pencil,
    IconPlus as Plus,
} from '@tabler/icons-react';
import { useState } from 'react';
import type { ModeOption } from '@/components/pmis/mop/round-form';
import { HistoryButton, RoundSummary } from '@/components/pmis/mop/round-form';
import { Button } from '@/components/ui/button';
import type { MopRow } from '@/lib/mop-rules';
import {
    hasValue,
    itemPostEligible,
    postRequiredFields,
} from '@/lib/mop-rules';
import { cn } from '@/lib/utils';

export type CardItem = {
    prItemID: string;
    item_no: string | null;
    description: string | null;
    amount: number;
    /** Oldest first; the last one is the item's current mode. */
    modes: MopRow[];
};

/** Where an item stands in Update per Item (UI only: the chips and filter). */
export type ItemStatus = 'noMode' | 'inProgress' | 'ready';

export const STATUS_LABELS: Record<ItemStatus, string> = {
    noMode: 'Needs mode',
    inProgress: 'In progress',
    ready: 'Ready for Post',
};

export const STATUS_CHIP: Record<ItemStatus, string> = {
    noMode: 'bg-muted text-muted-foreground',
    inProgress:
        'bg-amber-50 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300',
    ready: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300',
};

/**
 * The item's status from its current mode row: no mode yet (or For BAC
 * decision), schedule in progress, or ready for Post Procurement. Forwarded
 * shows on the Post Procurement tab only (user, 2026-12-11).
 */
export function itemStatus(
    row: MopRow | undefined,
    /** Overrides "ready for Post" (Per Lot: postAvailable, which also checks the ABC side). */
    ready?: boolean,
): ItemStatus {
    const mode = row?.mode_of_procurement_id ?? null;
    if (!row || mode === null || mode === 1) {
        return 'noMode';
    }

    return (ready ?? itemPostEligible(row)) ? 'ready' : 'inProgress';
}

/** How many of the fields Post Procurement needs are filled. */
export function requiredProgress(
    row: MopRow,
    abc: number | null,
): { done: number; total: number } {
    const fields = postRequiredFields(row.mode_of_procurement_id, abc);

    return {
        done: fields.filter((f) => hasValue(row[f])).length,
        total: fields.length,
    };
}

/** The status chip on an item card. */
export function StatusChip({
    status,
    row,
    abc,
}: {
    status: ItemStatus;
    row: MopRow | undefined;
    abc: number | null;
}) {
    const progress =
        status === 'inProgress' && row ? requiredProgress(row, abc) : null;

    return (
        <span
            className={cn(
                'inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap',
                STATUS_CHIP[status],
            )}
            title={
                progress
                    ? 'Fields needed for Post Procurement that are filled in'
                    : undefined
            }
        >
            <span
                className="size-1.5 shrink-0 rounded-full bg-current"
                aria-hidden="true"
            />
            {progress && progress.total > 0
                ? `${progress.done}/${progress.total} required`
                : STATUS_LABELS[status]}
        </span>
    );
}

const peso = (n: number) =>
    `₱${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * The IB Number, Current Mode and Amount cells of an item card's header.
 * `showIb={false}` drops the IB Number (Mode of Procurement tab; user, 2026-12-11).
 */
export function ItemColumns({
    ib,
    modeName,
    amount,
    showIb = true,
}: {
    ib: string | null;
    modeName: string | undefined;
    amount: number;
    showIb?: boolean;
}) {
    return (
        <>
            <span className={cn('hidden shrink-0', showIb && 'sm:inline-flex')}>
                {ib ? (
                    <span className="inline-flex items-center rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-indigo-700 tabular-nums dark:border-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300">
                        {ib}
                    </span>
                ) : (
                    <span className="text-xs text-muted-foreground">N/A</span>
                )}
            </span>
            <span className="shrink-0 text-sm text-foreground">
                {modeName ?? (
                    <span className="text-muted-foreground">No Mode</span>
                )}
            </span>
            <span className="hidden shrink-0 text-right whitespace-nowrap sm:block">
                <span className="mr-1 text-xs text-muted-foreground">₱</span>
                <span className="text-sm font-semibold text-foreground tabular-nums">
                    {peso(amount).slice(1)}
                </span>
            </span>
        </>
    );
}

/** Fewest items per page offered; the footer shows once there are more items than this. */
const MIN_PER_PAGE = 5;

/**
 * The footer of the index's expanded per-item table: "Show N per page",
 * "Showing x to y of z items" and previous / next. Shown when the PR has more
 * than 5 items, so the page size can always be changed.
 */
export function ItemsFooter({
    total,
    perPage,
    page,
    onPage,
    onPerPage,
}: {
    total: number;
    perPage: number;
    page: number;
    onPage: (page: number) => void;
    onPerPage: (perPage: number) => void;
}) {
    if (total <= MIN_PER_PAGE) {
        return null;
    }
    const pages = Math.max(1, Math.ceil(total / perPage));
    const offset = (page - 1) * perPage;

    return (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-2.5 text-xs text-muted-foreground">
            <label className="flex items-center gap-2">
                Show
                <select
                    value={perPage}
                    onChange={(e) => onPerPage(Number(e.target.value))}
                    className="rounded-md border border-input bg-background px-2 py-1 text-xs text-foreground"
                >
                    {[5, 10, 25, 50].map((n) => (
                        <option key={n} value={n}>
                            {n}
                        </option>
                    ))}
                </select>
                per page
            </label>
            <span>
                Showing {offset + 1} to {Math.min(offset + perPage, total)} of{' '}
                {total} items
            </span>
            <div className="flex items-center gap-1">
                <Button
                    variant="outline"
                    size="icon"
                    className="size-7"
                    disabled={page <= 1}
                    onClick={() => onPage(page - 1)}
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
                    onClick={() => onPage(page + 1)}
                    aria-label="Next items"
                >
                    <ChevronRight />
                </Button>
            </div>
        </div>
    );
}

/**
 * Update per Item, tab 1: one item as a card (v1's table row). The header
 * shows the item, its status and its Edit button; the body (opened by
 * clicking the header) is the current mode's schedule, read-only. Every
 * change goes through the dialog's Bulk Edit (user, 2026-12-11).
 */
export function ItemCard({
    item,
    abc,
    modes,
    selected,
    dimmed = false,
    label,
    noun = 'item',
    link,
    ready,
    plain = false,
    canAdd,
    onOpenEdit,
    onOpenAdd,
    onSelect,
    onHistory,
}: {
    item: CardItem;
    abc: number | null;
    modes: ModeOption[];
    selected: boolean;
    /** Can't be bulk edited with the current selection (still selectable). */
    dimmed?: boolean;
    /** Shown instead of "#item_no" (e.g. a PR number in Bulk Edit per Lot). */
    label?: string;
    /** "item" or "PR", for the accessible names. */
    noun?: string;
    /** Opens in a new tab from an icon after the header (e.g. the PR's View page). */
    link?: string;
    /** Overrides "Ready for Post" (see itemStatus). */
    ready?: boolean;
    /** Display only: no checkbox, no Edit / Add button. */
    plain?: boolean;
    /** For BAC decision (mode 1) with a new mode allowed: the card offers Add. */
    canAdd: boolean;
    /** Open Bulk Edit for this item only. */
    onOpenEdit: () => void;
    /** Open Bulk Edit's Add Mode of Procurement form for this item only. */
    onOpenAdd: () => void;
    onSelect: (on: boolean) => void;
    /** Open the item's history modal (shown when it has earlier modes). */
    onHistory: () => void;
}) {
    const [open, setOpen] = useState(false);
    const row = item.modes.at(-1);
    if (!row) {
        return null;
    }

    const mode = row.mode_of_procurement_id;
    const saved = row.id !== null;
    const historyCount = item.modes.length - 1;
    // The initial mode (1, for BAC decision) has no fields: only Add.
    const isInitial = mode === 1 && saved;
    // Mode 1 has nothing to expand: its Add button sits in the header row.
    const expandable = !isInitial;
    const showBody = !isInitial && open;
    const required = postRequiredFields(mode, abc);
    const modeName = modes.find((m) => m.id === mode)?.name;
    const title = label ?? `#${item.item_no ?? ''}`;

    return (
        <li
            className={cn(
                'overflow-hidden rounded-xl border bg-card shadow-xs transition-opacity',
                selected
                    ? 'border-emerald-400 ring-2 ring-emerald-200 dark:ring-emerald-900/40'
                    : 'border-border',
                dimmed && 'opacity-50 hover:opacity-100',
            )}
        >
            <div className="flex items-center gap-3 px-4 py-3">
                {!plain && (
                    <input
                        type="checkbox"
                        aria-label={`Select ${noun} ${title}`}
                        checked={selected}
                        onChange={(e) => onSelect(e.target.checked)}
                        className="rounded border-border text-emerald-600"
                    />
                )}
                <button
                    type="button"
                    disabled={!expandable}
                    onClick={() => setOpen((o) => !o)}
                    aria-expanded={expandable ? open : undefined}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left disabled:cursor-default"
                >
                    {expandable ? (
                        open ? (
                            <ChevronDown className="size-4 shrink-0" />
                        ) : (
                            <ChevronRight className="size-4 shrink-0" />
                        )
                    ) : (
                        <span className="size-4 shrink-0" />
                    )}
                    <span className="shrink-0 text-sm font-bold text-foreground tabular-nums">
                        {title}
                    </span>
                    <span
                        className="min-w-0 flex-1 truncate text-sm"
                        title={item.description ?? ''}
                    >
                        {item.description}
                    </span>
                    <ItemColumns
                        showIb={false}
                        ib={row.ib_number}
                        modeName={modeName}
                        amount={item.amount}
                    />
                    <StatusChip
                        status={itemStatus(row, ready)}
                        row={row}
                        abc={abc}
                    />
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
                {link && (
                    <a
                        href={link}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`View ${title} in Procurements (new tab)`}
                        title="View in Procurements (new tab)"
                        className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-emerald-700"
                    >
                        <ExternalLink className="size-4" />
                    </a>
                )}
                {historyCount > 0 ? (
                    <HistoryButton
                        count={historyCount}
                        label={`History of ${noun} ${title}`}
                        onClick={onHistory}
                    />
                ) : (
                    <span className="size-8 shrink-0" aria-hidden />
                )}
                {plain ? null : isInitial && canAdd ? (
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={onOpenAdd}
                        className="shrink-0 border-emerald-300 text-emerald-700 hover:bg-emerald-50"
                    >
                        <Plus />
                        Add Mode of Procurement
                    </Button>
                ) : (
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={onOpenEdit}
                        aria-label={`Edit ${noun} ${title}`}
                        className="shrink-0 border-emerald-300 text-emerald-700 hover:bg-emerald-50"
                    >
                        <Pencil />
                        Edit
                    </Button>
                )}
            </div>

            {showBody && (
                <div className="border-t border-border">
                    {!isInitial && (
                        <>
                            <div className="border-b border-emerald-500 bg-gradient-to-r from-emerald-50 to-emerald-100 px-4 py-4 dark:border-emerald-600 dark:from-emerald-900/30 dark:to-emerald-900/20">
                                <div className="flex items-center justify-between gap-4">
                                    <div className="min-w-0">
                                        <span className="block text-xs font-semibold tracking-wide text-emerald-800 uppercase dark:text-emerald-300">
                                            Mode of Procurement
                                        </span>
                                        <span className="block truncate text-base font-semibold text-foreground">
                                            {modeName ?? 'No Mode'}
                                        </span>
                                    </div>
                                </div>
                            </div>
                            <div className="space-y-3 p-4">
                                {required.length > 0 && (
                                    <p className="text-xs text-muted-foreground">
                                        <span className="font-semibold text-red-500">
                                            *
                                        </span>{' '}
                                        Needed to unlock Post Procurement. Use
                                        Edit to fill them in.
                                    </p>
                                )}
                                <RoundSummary
                                    row={row}
                                    abc={abc}
                                    requiredKeys={required}
                                />
                            </div>
                        </>
                    )}
                </div>
            )}
        </li>
    );
}
