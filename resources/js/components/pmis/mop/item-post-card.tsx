import { ArrowRight, ChevronDown, ChevronRight, Pencil } from 'lucide-react';
import { useState } from 'react';
import type { Post } from '@/components/pmis/mop-shared';
import type { CardItem } from '@/components/pmis/mop/item-card';
import { ItemColumns } from '@/components/pmis/mop/item-card';
import { PostSummary } from '@/components/pmis/mop/round-form';
import { Button } from '@/components/ui/button';
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

/** The six award fields per-item Forward to PMU needs (v1 openForwardModal()). */
const FORWARD_KEYS: (keyof Post)[] = [
    'resolution_award_number',
    'resolution_award_date',
    'notice_of_award_number',
    'notice_of_award',
    'awarded_amount',
    'supplier_id',
];

/**
 * Update per Item, tab 2: one item's award details as a card (v1's table
 * row). Collapsed by default; the header has the select checkbox (or the
 * forwarded mark) and the item; the body is the same award form as Update
 * per Lot.
 */
export function ItemPostCard({
    item,
    post,
    suppliers,
    modes,
    sent,
    selected,
    canEditMop,
    onSelect,
    onForward,
    onEdit,
}: {
    item: CardItem;
    post: Post | undefined;
    suppliers: { id: number; name: string }[];
    modes: { id: number; name: string }[];
    /** Set when the item was forwarded to PMU. */
    sent: { at: string; input: string } | undefined;
    selected: boolean;
    canEditMop: boolean;
    onSelect: (on: boolean) => void;
    /** Edit the forwarded date. */
    onForward: () => void;
    /** Open Post Bulk Edit for this item only. */
    onEdit: () => void;
}) {
    const [open, setOpen] = useState(false);
    const supplier = suppliers.find((s) => s.id === post?.supplier_id)?.name;
    const row = item.modes.at(-1);
    const modeName = modes.find(
        (m) => m.id === row?.mode_of_procurement_id,
    )?.name;

    return (
        <li
            className={cn(
                'overflow-hidden rounded-xl border bg-card shadow-md',
                sent && 'bg-blue-50/60 dark:bg-blue-900/10',
                selected
                    ? 'border-emerald-400 ring-2 ring-emerald-200 dark:ring-emerald-900/40'
                    : 'border-border',
            )}
        >
            <div className="flex items-center gap-3 px-4 py-3">
                {sent ? (
                    <div className="flex items-center gap-1">
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <span
                                    tabIndex={0}
                                    className="rounded-full bg-blue-100 p-1 text-blue-600 dark:bg-blue-900/40"
                                    aria-label={`Forwarded to PMU ${sent.at}`}
                                >
                                    <ArrowRight className="size-4" />
                                </span>
                            </TooltipTrigger>
                            <TooltipContent>
                                Forwarded to PMU: {sent.at}
                            </TooltipContent>
                        </Tooltip>
                        {canEditMop && (
                            <button
                                type="button"
                                onClick={onForward}
                                aria-label="Edit forwarded date"
                                title="Edit forwarded date"
                                className="rounded p-1 text-blue-500 hover:bg-blue-100"
                            >
                                <Pencil className="size-3.5" />
                            </button>
                        )}
                    </div>
                ) : (
                    <input
                        type="checkbox"
                        aria-label={`Select item ${item.item_no ?? ''}`}
                        checked={selected}
                        onChange={(e) => onSelect(e.target.checked)}
                        className="rounded border-border text-emerald-600"
                    />
                )}
                <button
                    type="button"
                    onClick={() => setOpen((o) => !o)}
                    aria-expanded={open}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                >
                    {open ? (
                        <ChevronDown className="size-4 shrink-0" />
                    ) : (
                        <ChevronRight className="size-4 shrink-0" />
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
                        ib={row?.ib_number ?? null}
                        modeName={modeName}
                        amount={item.amount}
                    />
                    {supplier && (
                        <span className="hidden max-w-48 shrink-0 truncate rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium lg:inline">
                            {supplier}
                        </span>
                    )}
                    {sent && (
                        <span className="shrink-0 rounded-full bg-blue-100 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
                            Forwarded
                        </span>
                    )}
                </button>
                {!sent && (
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={onEdit}
                        aria-label={`Edit item ${item.item_no ?? ''}`}
                        className="shrink-0 border-emerald-300 text-emerald-700 hover:bg-emerald-50"
                    >
                        <Pencil />
                        Edit
                    </Button>
                )}
            </div>
            {open && (
                <div className="space-y-4 border-t border-border p-4">
                    {!sent && (
                        <p className="text-xs text-muted-foreground">
                            <span className="font-semibold text-red-500">
                                *
                            </span>{' '}
                            Needed to forward to PMU. Use Edit to fill them in.
                        </p>
                    )}
                    <PostSummary
                        data={post}
                        suppliers={suppliers}
                        requiredKeys={sent ? [] : FORWARD_KEYS}
                    />
                </div>
            )}
        </li>
    );
}
