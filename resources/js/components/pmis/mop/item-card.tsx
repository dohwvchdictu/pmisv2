import {
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    History,
    X,
} from 'lucide-react';
import { useState } from 'react';
import { FORM_INPUT } from '@/components/pmis/mop-shared';
import type { ModeOption } from '@/components/pmis/mop/round-form';
import { HistoryItem, RoundFields } from '@/components/pmis/mop/round-form';
import { Button } from '@/components/ui/button';
import type { MopRow, ScheduleField } from '@/lib/mop-rules';
import { itemHasSchedule, postRequiredFields } from '@/lib/mop-rules';
import { cn } from '@/lib/utils';

export type CardItem = {
    prItemID: string;
    item_no: string | null;
    description: string | null;
    amount: number;
    /** Oldest first; the last one is the item's current mode. */
    modes: MopRow[];
};

const peso = (n: number) =>
    `₱${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** The IB Number, Current Mode and Amount cells of the index's per-item table. */
export function ItemColumns({
    ib,
    modeName,
    amount,
}: {
    ib: string | null;
    modeName: string | undefined;
    amount: number;
}) {
    return (
        <>
            <span className="hidden shrink-0 sm:inline-flex">
                {ib ? (
                    <span className="inline-flex items-center rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-1 font-mono text-xs font-semibold whitespace-nowrap text-indigo-700 dark:border-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300">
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
                <span className="text-sm font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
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
 * shows the item and its current mode; the body (opened by clicking the
 * header) is the same form-card layout as Update per Lot. The rules that
 * decide what is enabled come from the dialog, exactly as v1's row had them.
 */
export function ItemCard({
    item,
    abc,
    modes,
    selected,
    showHistory,
    hasPostData,
    canEditMop,
    showRequired,
    onSelect,
    onHistory,
    onRemove,
    onEdit,
    onChange,
}: {
    item: CardItem;
    abc: number | null;
    modes: ModeOption[];
    selected: boolean;
    showHistory: boolean;
    hasPostData: boolean;
    canEditMop: boolean;
    /** Mark the fields Post Procurement needs (while that step is locked). */
    showRequired: boolean;
    onSelect: (on: boolean) => void;
    onHistory: () => void;
    onRemove: (uid: string) => void;
    onEdit: (uid: string) => void;
    onChange: (uid: string, patch: Partial<MopRow>) => void;
}) {
    const [open, setOpen] = useState(false);
    const row = item.modes.at(-1);
    if (!row) {
        return null;
    }

    const mode = row.mode_of_procurement_id;
    const saved = row.id !== null;
    const history = item.modes.slice(0, -1).reverse();
    // v1: the item's inputs lock once it has award details; the mode once it
    // has a schedule or is Pending.
    const disableInputs = hasPostData && !canEditMop;
    const disableSelect = itemHasSchedule(row) || mode === 1;
    // The initial mode (1, for BAC decision) has no fields: only Add.
    const isInitial = mode === 1 && saved;
    // Mode 1 has nothing to expand: its Add button sits in the header row.
    const expandable = !isInitial;
    const showBody = !isInitial && open;
    const required: ScheduleField[] | undefined = showRequired
        ? postRequiredFields(mode, abc)
        : undefined;
    const modeName = modes.find((m) => m.id === mode)?.name;

    return (
        <li
            className={cn(
                'overflow-hidden rounded-xl border bg-card shadow-md',
                selected
                    ? 'border-emerald-400 ring-2 ring-emerald-200 dark:ring-emerald-900/40'
                    : 'border-border',
            )}
        >
            <div className="flex items-center gap-3 px-4 py-3">
                <input
                    type="checkbox"
                    aria-label={`Select item ${item.item_no ?? ''}`}
                    checked={selected}
                    onChange={(e) => onSelect(e.target.checked)}
                    className="rounded border-border text-emerald-600"
                />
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
                    <span className="shrink-0 font-mono text-sm font-bold text-emerald-700 dark:text-emerald-300">
                        #{item.item_no}
                    </span>
                    <span
                        className="min-w-0 flex-1 truncate text-sm"
                        title={item.description ?? ''}
                    >
                        {item.description}
                    </span>
                    <ItemColumns
                        ib={row.ib_number}
                        modeName={modeName}
                        amount={item.amount}
                    />
                    {row.bidding_result && (
                        <span
                            className={cn(
                                'shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold',
                                row.bidding_result === 'SUCCESSFUL'
                                    ? 'bg-emerald-100 text-emerald-700'
                                    : 'bg-red-100 text-red-700',
                            )}
                        >
                            {row.bidding_result}
                        </span>
                    )}
                </button>
                {!saved && item.modes.length > 1 && (
                    <button
                        type="button"
                        onClick={() => onRemove(row.uid)}
                        aria-label="Remove this unsaved mode"
                        title="Remove"
                        className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg text-red-500 hover:bg-red-50"
                    >
                        <X className="size-4" />
                    </button>
                )}
            </div>

            {showBody && (
                <div className="border-t border-border">
                    {!isInitial && (
                        <>
                            <div className="border-b-2 border-emerald-500 bg-gradient-to-r from-emerald-50 to-emerald-100 px-4 py-4 dark:border-emerald-600 dark:from-emerald-900/30 dark:to-emerald-900/20">
                                <div className="mb-1 flex items-center justify-between gap-4">
                                    <label
                                        htmlFor={`mode-${row.uid}`}
                                        className="text-xs font-semibold tracking-wide text-emerald-800 uppercase dark:text-emerald-300"
                                    >
                                        Mode of Procurement
                                    </label>
                                    {history.length > 0 && (
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={onHistory}
                                            aria-expanded={showHistory}
                                        >
                                            <History />
                                            History ({history.length})
                                            {showHistory ? (
                                                <ChevronDown />
                                            ) : (
                                                <ChevronRight />
                                            )}
                                        </Button>
                                    )}
                                </div>
                                <select
                                    id={`mode-${row.uid}`}
                                    value={mode ?? ''}
                                    disabled={disableSelect}
                                    onChange={(e) =>
                                        onChange(row.uid, {
                                            mode_of_procurement_id:
                                                e.target.value === ''
                                                    ? null
                                                    : Number(e.target.value),
                                        })
                                    }
                                    className={cn(
                                        FORM_INPUT,
                                        'border-emerald-300 bg-card text-base font-semibold shadow-xs',
                                    )}
                                >
                                    <option value="">Select Mode...</option>
                                    {modes.map((m) => (
                                        <option key={m.id} value={m.id}>
                                            {m.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div className="space-y-5 p-4">
                                {saved && (required?.length ?? 0) > 0 && (
                                    <p className="text-xs text-muted-foreground">
                                        <span className="font-semibold text-red-500">
                                            *
                                        </span>{' '}
                                        Needed to unlock Post Procurement (one
                                        item is enough). Not required to save:
                                        fill in what you have now.
                                    </p>
                                )}
                                <RoundFields
                                    hideSelect
                                    requiredKeys={required}
                                    row={row}
                                    abc={abc}
                                    modes={modes}
                                    disableSelect={disableSelect}
                                    disableInputs={disableInputs}
                                    lockResult={false}
                                    onChange={(field, value) =>
                                        onChange(row.uid, { [field]: value })
                                    }
                                />
                            </div>
                        </>
                    )}

                    {showHistory && history.length > 0 && (
                        <ol className="relative mx-4 mb-4 space-y-3 border-l-2 border-amber-300 pl-5 dark:border-amber-700">
                            {history.map((h) => (
                                <HistoryItem
                                    key={h.uid}
                                    row={h}
                                    modeName={
                                        modes.find(
                                            (m) =>
                                                m.id ===
                                                h.mode_of_procurement_id,
                                        )?.name ?? 'Unknown Mode'
                                    }
                                    abc={abc}
                                    modes={modes}
                                    canEdit={
                                        h.mode_of_procurement_id !== 1 &&
                                        canEditMop
                                    }
                                    onEdit={() => onEdit(h.uid)}
                                />
                            ))}
                        </ol>
                    )}
                </div>
            )}
        </li>
    );
}
