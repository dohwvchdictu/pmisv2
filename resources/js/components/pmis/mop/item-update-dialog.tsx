import { pickable } from '@/lib/pickable';
import { ModalFooter, ModalHeader } from '@/components/pmis/modal-frame';
import { EmptyState } from '@/components/pmis/empty-state';
import { router } from '@inertiajs/react';
import type { Page as InertiaPage } from '@inertiajs/core';
import {
    IconArrowRight as ArrowRight,
    IconCheck as Check,
    IconLock as Lock,
    IconPencil as Pencil,
    IconPlus as Plus,
    IconSearch as Search,
    IconX as X,
    IconSearchOff,
} from '@tabler/icons-react';
import { useMemo, useState } from 'react';
import type {
    ConfirmAsk,
    MopProcurement,
    Post,
} from '@/components/pmis/mop-shared';
import {
    useConfirm,
    FIELDS,
    FORM_INPUT,
    Header,
    ForwardManyDialog,
    POST_FIELDS,
    Stepper,
    toast,
} from '@/components/pmis/mop-shared';
import type { ItemStatus } from '@/components/pmis/mop/item-card';
import {
    ItemCard,
    ItemsFooter,
    itemStatus,
    STATUS_LABELS,
} from '@/components/pmis/mop/item-card';
import { ItemPostCard } from '@/components/pmis/mop/item-post-card';
import type { EditTarget } from '@/components/pmis/mop/round-form';
import {
    FieldSections,
    HistoryDialog,
    EditTargets,
    HistoryListDialog,
    PostBulkDialog,
} from '@/components/pmis/mop/round-form';
import {
    sameValues,
    useDiscardGuard,
} from '@/components/pmis/use-discard-guard';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Spinner } from '@/components/ui/spinner';
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from '@/components/ui/tooltip';
import { useCan } from '@/hooks/use-can';
import type { MopRow, ScheduleField } from '@/lib/mop-rules';
import {
    ABC_THRESHOLD,
    canAddItemMode,
    hasSchedule,
    hasValue,
    isBidding,
    isDirectContracting,
    isSvp,
    itemPostEligible,
    postRequiredFields,
    newRow,
    postAvailable,
} from '@/lib/mop-rules';
import { showAlert } from '@/lib/pmis-alert';
import { cn } from '@/lib/utils';

export type Item = {
    prItemID: string;
    item_no: string | null;
    description: string | null;
    amount: number;
    /** Oldest first; the last one is the item's current mode. */
    modes: MopRow[];
};

/** The list's `update` prop for a Per Item PR (App\Support\Mop\ItemData::page()). */
export type ItemUpdateData = {
    type: 'perItem';
    procurement: MopProcurement;
    items: Item[];
    posts: Record<string, Post>;
    /** Items with a saved post_procurements row. */
    withPost: string[];
    /** Items whose seven award fields are saved (v1 canForwardToPmu). */
    canForward: string[];
    forwarded: Record<string, { at: string; input: string }>;
    /** Items whose NOA number is locked for this user (forwarded to PMU). */
    noaLocked: string[];
    now: string;
    modes: { id: number; name: string; active?: boolean }[];
    suppliers: { id: number; name: string; active?: boolean }[];
};

type Props = ItemUpdateData;

/** v1's toast titles for each kind of server error. */
/**
 * v1's questions before an action (confirmBulkEditSave, confirmPostBulkEditSave,
 * confirmForwardToPmu), shown as nested dialogs (user, 2026-12-10: follow v1).
 */
export const ASK: Record<'bulk' | 'postBulk' | 'forward', ConfirmAsk> = {
    bulk: {
        title: 'Save Changes?',
        text: 'Save changes to selected items?',
        confirmText: 'Yes, Save',
    },
    postBulk: {
        title: 'Save Changes?',
        text: 'Save post-procurement changes to selected items?',
        confirmText: 'Yes, Save',
    },
    forward: {
        title: 'Forward to PMU?',
        text: 'Forward selected items to PMU with the entered date?',
        confirmText: 'Yes, Forward',
        tone: 'blue',
    },
};

const TITLES: Record<string, { title: string; icon: 'error' | 'warning' }> = {
    permission: { title: 'Permission Required', icon: 'error' },
    bulk_selection: { title: 'Bulk Edit Validation Failed', icon: 'error' },
    bulk_clear: { title: 'Cannot Clear Existing Data', icon: 'error' },
    bulk_none: { title: 'No Changes', icon: 'warning' },
    post_abc: { title: 'Validation Failed', icon: 'warning' },
    post_bulk: { title: 'Bulk Edit Validation Failed', icon: 'error' },
    post_bulk_none: { title: 'No Changes', icon: 'warning' },
    items: { title: 'Cannot Forward to PMU', icon: 'error' },
    // v1's try/catch around the forward (App\Support\Mop\SaveFailure).
    forward_failed: { title: 'Forward Failed', icon: 'error' },
    schedule: { title: 'Schedule Validation Failed', icon: 'error' },
};

export const failed = (errors: Record<string, string>) => {
    const keys = Object.keys(errors);
    const known = keys.map((k) => TITLES[k]).find(Boolean);
    const { title, icon } = known ?? {
        title: keys.some((k) => k.startsWith('posts.'))
            ? 'Post-Procurement Validation Failed'
            : 'Validation Failed',
        icon: 'error' as const,
    };
    const messages = Object.values(errors);
    // v1 formatValidationErrors(): several errors as "• " lines (one field's
    // errors arrive already formatted by the server).
    toast(
        title,
        messages.length > 1
            ? `\n• ${messages.join('\n• ')}`
            : messages.join(''),
        icon,
    );
};

const current = (item: Item): MopRow => item.modes.at(-1) ?? newRow(1);

/** An item as the top card of the Edit modals. */
const toTarget = (i: Item): EditTarget => ({
    key: i.prItemID,
    label: `#${i.item_no ?? ''}`,
    description: i.description,
    amount: i.amount,
});

/** The item search shows when a PR has more items than this. */
export const SEARCH_FROM = 10;

/** The search matches the item number or description, any case. */
const matches = (item: Item, needle: string) =>
    !needle ||
    `${item.item_no ?? ''} ${item.description ?? ''}`
        .toLowerCase()
        .includes(needle);

/** The item search box of both tabs (shown above SEARCH_FROM items). */
export function ItemSearch({
    value,
    onChange,
    placeholder = 'Search item no. or description',
}: {
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
}) {
    return (
        <div className="relative max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
                type="text"
                value={value}
                onChange={(e) => onChange(e.target.value)}
                placeholder={placeholder}
                aria-label="Search items"
                className="h-8 pr-8 pl-8"
            />
            {value && (
                <button
                    type="button"
                    onClick={() => onChange('')}
                    aria-label="Clear search"
                    className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:bg-muted"
                >
                    <X className="size-3.5" />
                </button>
            )}
        </div>
    );
}

/** The bidding fields the Bulk Edit modal edits (v1 updateBiddingFields()). */
const BULK_BIDDING = FIELDS.filter((f) => f.show !== 'svp').map((f) => f.key);

/** The SVP fields it edits; PhilGEPS and Ads/Post IB from ₱200,000. */
const bulkSvp = (mode: number | null, abc: number | null): ScheduleField[] =>
    isDirectContracting(mode)
        ? [
              'rfq_no',
              'canvass_date',
              'date_returned_of_canvass',
              'abstract_of_canvass_date',
          ]
        : [
              'rfq_no',
              'canvass_date',
              'date_returned_of_canvass',
              'abstract_of_canvass_date',
              'resolution_number_mop',
              ...((abc ?? 0) >= ABC_THRESHOLD
                  ? ([
                        'philgeps_posting_ref_no',
                        'ads_post_ib',
                    ] as ScheduleField[])
                  : []),
          ];

const bulkFields = (mode: number | null, abc: number | null): ScheduleField[] =>
    isBidding(mode) ? BULK_BIDDING : isSvp(mode) ? bulkSvp(mode, abc) : [];

type Bulk = {
    /** The items the dialog edits: the selection, or one card's Edit. */
    items: string[];
    mode: number | null;
    values: Partial<Record<ScheduleField, string>>;
    addForm: boolean;
};

/** v1 initializeBulkEditFields(): each field's common value, else blank. */
function bulkValues(
    rows: MopRow[],
    mode: number | null,
    abc: number | null,
): Bulk['values'] {
    return Object.fromEntries(
        bulkFields(mode, abc).map((f) => {
            const values = new Set(rows.map((r) => r[f] ?? ''));

            return [f, values.size === 1 ? [...values][0] : ''];
        }),
    );
}

/**
 * v1 ModeOfProcurementPerItemPage, as a modal over the Mode of Procurement
 * list (?update=procID; user, 2026-12-10). Saves return to the list with the
 * modal still open, so `data` is always the saved state.
 */
export function ItemUpdateDialog({
    data: props,
    onClose,
}: {
    data: ItemUpdateData;
    onClose: () => void;
}) {
    const { procurement, modes, suppliers } = props;
    const can = useCan();
    const canEditMop = can('edit_mode::of::procurement');
    const base = `/mode-of-procurement/${procurement.procID}/update-per-item`;

    const [items, setItems] = useState<Item[]>(props.items);
    const [posts, setPosts] = useState<Record<string, Post>>(props.posts);
    const [saved, setSaved] = useState<Props>(props);
    // Opens on Post Procurement only when EVERY item is ready for it.
    const [tab, setTab] = useState<1 | 2>(() =>
        props.items.length > 0 &&
        props.items.every((i) => postAvailable([current(i)], procurement.abc))
            ? 2
            : 1,
    );
    const [history, setHistory] = useState<string | null>(null);
    const [editing, setEditing] = useState<{
        item: string;
        uid: string;
    } | null>(null);
    const [selected, setSelected] = useState<string[]>([]);
    const [selectedPost, setSelectedPost] = useState<string[]>([]);
    const [bulk, setBulk] = useState<Bulk | null>(null);
    const [postBulk, setPostBulk] = useState<Post | null>(null);
    const [postBulkIds, setPostBulkIds] = useState<string[]>([]);
    const [forward, setForward] = useState<{
        items: string[];
        at: string;
    } | null>(null);
    const [busy, setBusy] = useState(false);
    const [page, setPage] = useState(1);
    const [perPage, setPerPage] = useState(10);
    /** The summary strip's filter (tab 1); null shows every item. */
    const [filter, setFilter] = useState<ItemStatus | null>(null);
    /** The search box (tab 1, PRs with more than SEARCH_FROM items). */
    const [query, setQuery] = useState('');

    const withPost = useMemo(() => new Set(saved.withPost), [saved.withPost]);
    // Post Procurement unlocks, and Add Mode of Procurement shows, from the
    // SAVED state (v1 wire:model.defer: nothing reacts until it is saved).
    const isPostAvailable = postAvailable(
        saved.items.flatMap((i) => i.modes),
        procurement.abc,
    );
    const eligible = items.filter((i) => itemPostEligible(current(i)));
    /** v1 hasPostDataForItem(): award details loaded for an eligible item. */
    const hasPostData = (item: Item) =>
        itemPostEligible(current(item)) &&
        Object.values(saved.posts[item.prItemID] ?? {}).some((v) =>
            hasValue(v),
        );
    const refresh = (next: InertiaPage) => {
        // The list re-renders after a save; the modal's data is its `update` prop.
        const p = (next.props as unknown as { update: Props }).update;
        setSaved(p);
        setItems(p.items);
        setPosts(p.posts);

        return p;
    };

    const send = (
        method: 'put' | 'post',
        url: string,
        data: Record<string, unknown>,
        onDone?: (p: Props) => void,
    ) =>
        router[method](url, data as never, {
            preserveScroll: true,
            onStart: () => setBusy(true),
            onFinish: () => setBusy(false),
            onSuccess: (next) => onDone?.(refresh(next)),
            onError: failed,
        });

    const saveModes = (
        list: Item[],
        editingUid: string | null,
        onDone?: () => void,
    ) =>
        send(
            'put',
            `${base}/modes`,
            {
                items: list.map((i) => ({
                    prItemID: i.prItemID,
                    modes: i.modes,
                })),
                editing_uid: editingUid,
            },
            () => onDone?.(),
        );

    const goTo = (t: 1 | 2) => {
        if (t === 2 && !isPostAvailable) {
            toast(
                'Cannot Access Post Tab',
                'Please complete the Mode of Procurement details first. A SUCCESSFUL bidding result or complete SVP data is required.',
                'warning',
            );

            return;
        }
        setSelected([]);
        setSelectedPost([]);
        setTab(t);
    };

    // ---- Bulk Edit (tab 1) -------------------------------------------------

    const rowsOf = (ids: string[]) =>
        items.filter((i) => ids.includes(i.prItemID)).map(current);

    /** v1 validateBulkEditSelection(): why these rows can't be bulk edited. */
    const bulkErrors = (selectedRows: MopRow[]): string[] => {
        const errors: string[] = [];
        const used = [
            ...new Set(
                selectedRows
                    .map((r) => r.mode_of_procurement_id)
                    .filter((m): m is number => m !== null),
            ),
        ];
        if (used.length > 1) {
            errors.push(
                `Items have different modes: ${used.map((m) => modes.find((x) => x.id === m)?.name ?? 'Unknown').join(', ')}. Bulk edit requires all selected items to have the same mode of procurement.`,
            );
        }
        if (used.length === 0) {
            errors.push(
                'No valid mode selected. Please ensure all selected items have a mode of procurement.',
            );
        }
        if (used.length === 1) {
            const fields = isBidding(used[0])
                ? BULK_BIDDING
                : isSvp(used[0])
                  ? bulkSvp(used[0] ?? null, 0)
                  : [];
            const signatures = new Set(
                selectedRows.map((r) =>
                    JSON.stringify(fields.map((f) => r[f] ?? null)),
                ),
            );
            if (signatures.size > 1) {
                errors.push(
                    'Selected items have different schedule data. Bulk edit requires all selected items to have identical schedule data.',
                );
            }
        }

        return errors;
    };

    /** Bulk Edit for the selection, or for one card's Edit button. */
    const openBulk = (ids: string[] = selected) => {
        const selectedRows = rowsOf(ids);
        if (ids.length === 0) {
            toast(
                'No Items Selected',
                'Please select at least one item to edit.',
                'warning',
            );

            return;
        }
        const errors = bulkErrors(selectedRows);
        const used = [
            ...new Set(
                selectedRows
                    .map((r) => r.mode_of_procurement_id)
                    .filter((m): m is number => m !== null),
            ),
        ];
        if (errors.length > 0) {
            toast('Bulk Edit Validation Failed', errors.join(' '));

            return;
        }
        const mode = used[0] ?? 1;
        setBulk({
            items: ids,
            mode,
            values: bulkValues(selectedRows, mode, procurement.abc),
            addForm: false,
        });
    };

    /** A card's Add Mode of Procurement: Bulk Edit's add form for that item. */
    const openAdd = (id: string) =>
        setBulk({ items: [id], mode: null, values: {}, addForm: true });

    const applyBulk = () => {
        if (!bulk) {
            return;
        }
        const ids = bulk.items;
        const reopen = (p: Props) => {
            const rows = p.items
                .filter((i) => ids.includes(i.prItemID))
                .map(current);
            const mode = rows[0]?.mode_of_procurement_id ?? bulk.mode;
            setBulk({
                items: ids,
                mode,
                values: bulkValues(rows, mode, procurement.abc),
                addForm: false,
            });
        };

        // One item's Edit saves like v1's row save (/modes), so a field
        // can be cleared; only several items together use Bulk Edit, which
        // copies filled fields only (user, 2026-12-14).
        if (ids.length === 1 && !bulk.addForm) {
            const target = items.find((i) => i.prItemID === ids[0]);
            if (target) {
                send(
                    'put',
                    `${base}/modes`,
                    {
                        items: items.map((i) => ({
                            prItemID: i.prItemID,
                            modes:
                                i.prItemID === target.prItemID
                                    ? i.modes.map((m, n) =>
                                          n === i.modes.length - 1
                                              ? {
                                                    ...m,
                                                    mode_of_procurement_id:
                                                        bulk.mode,
                                                    ...bulk.values,
                                                }
                                              : m,
                                      )
                                    : i.modes,
                        })),
                        editing_uid: null,
                    },
                    reopen,
                );

                return;
            }
        }

        send(
            'put',
            `${base}/bulk`,
            {
                items: ids,
                mode_of_procurement_id: bulk.mode,
                add_mode: bulk.addForm,
                ...bulk.values,
            },
            reopen,
        );
    };

    // ---- Post tab ----------------------------------------------------------

    /** Post Bulk Edit for the selection, or for one card's Edit button. */
    const openPostBulk = (ids: string[] = selectedPost) => {
        if (ids.length === 0) {
            toast(
                'No Items Selected',
                'Please select at least one item to edit.',
                'warning',
            );

            return;
        }
        // v1 validatePostBulkEditSelection(): the saved details are identical.
        const keys = POST_FIELDS.map((f) => f.key).filter(
            (k) => k !== 'date_receipt_of_supplier_noa',
        );
        const signatures = new Set(
            ids.map((id) =>
                JSON.stringify(keys.map((k) => saved.posts[id]?.[k] ?? null)),
            ),
        );
        if (signatures.size > 1) {
            toast(
                'Bulk Edit Validation Failed',
                'Selected items have different post procurement field values. Bulk edit requires all selected items to have identical field values.',
            );

            return;
        }
        const first = saved.posts[ids[0] ?? ''];
        if (first) {
            setPostBulkIds(ids);
            setPostBulk({ ...first });
        }
    };

    const applyPostBulk = () => {
        if (!postBulk) {
            return;
        }
        send(
            'put',
            `${base}/post/bulk`,
            { items: postBulkIds, ...postBulk },
            (p) => {
                const first = p.posts[postBulkIds[0] ?? ''];
                if (first) {
                    setPostBulk({ ...first });
                }
            },
        );
    };

    const openForward = (ids: string[]) => {
        if (ids.length === 0) {
            toast(
                'No Items Selected',
                'Please select at least one item to forward to PMU.',
                'warning',
            );

            return;
        }
        // v1 openForwardModal(): six award fields per item.
        const missing = ids.filter((id) => {
            const p = saved.posts[id];

            return !(
                p &&
                (
                    [
                        'resolution_award_number',
                        'resolution_award_date',
                        'notice_of_award_number',
                        'notice_of_award',
                        'awarded_amount',
                        'supplier_id',
                    ] as const
                ).every((k) => hasValue(p[k]))
            );
        });
        if (missing.length > 0) {
            const list = missing
                .map(
                    (id) =>
                        `Item #${items.find((i) => i.prItemID === id)?.item_no ?? id}`,
                )
                .join(', ');
            showAlert({
                title: 'Cannot Forward to PMU',
                text: `The following item(s) are missing required post-procurement fields (Resolution Award Number/Date, Notice of Award Number/Date, Awarded Amount, or Supplier): ${list}. Please complete all fields before forwarding.`,
                icon: 'error',
                toast: true,
                position: 'top-end',
            });

            return;
        }
        const done = ids.filter((id) => saved.forwarded[id]);
        if (done.length === ids.length) {
            showAlert({
                title: 'Already Forwarded',
                text: 'All selected items are already forwarded to PMU. Proceeding will update the forwarded date.',
                icon: 'warning',
                toast: true,
                position: 'top-end',
            });
        }
        const dates = [
            ...new Set(done.map((id) => saved.forwarded[id]?.input ?? '')),
        ];
        setForward({
            items: ids,
            at: dates.length === 1 && dates[0] ? dates[0] : saved.now,
        });
    };

    // ---- Paging (by item, as v1) -------------------------------------------

    const statusOf = (item: Item) => itemStatus(item.modes.at(-1));
    // Search by item number or description, then the status filter; the
    // strip counts what the search found.
    const needle = query.trim().toLowerCase();
    const searched = items.filter((i) => matches(i, needle));
    const counts = searched.reduce(
        (c, i) => ({ ...c, [statusOf(i)]: c[statusOf(i)] + 1 }),
        { noMode: 0, inProgress: 0, ready: 0 } as Record<ItemStatus, number>,
    );
    const listed = filter
        ? searched.filter((i) => statusOf(i) === filter)
        : searched;
    const lastPage = Math.max(1, Math.ceil(listed.length / perPage));
    const pageNo = Math.min(page, lastPage);
    const visible = listed.slice((pageNo - 1) * perPage, pageNo * perPage);

    // Selection guidance (tab 1): the items Bulk Edit accepts together with
    // the current selection, by the same checks as its Edit button.
    const selectionErrors =
        selected.length > 0 ? bulkErrors(rowsOf(selected)) : [];
    const selectionOk = selected.length > 0 && selectionErrors.length === 0;
    const matching = selectionOk
        ? listed
              .map((i) => i.prItemID)
              .filter(
                  (id) =>
                      selected.includes(id) ||
                      bulkErrors(rowsOf([...selected, id])).length === 0,
              )
        : [];
    const allListedSelected = listed.every((i) =>
        selected.includes(i.prItemID),
    );

    const historyItem = history
        ? items.find((i) => i.prItemID === history)
        : undefined;
    const editingItem = editing
        ? items.find((i) => i.prItemID === editing.item)
        : undefined;
    const editingRow = editingItem?.modes.find((r) => r.uid === editing?.uid);

    // No "Discard changes?" check: nothing here is edited inline, every change
    // is saved by its own Edit / History / Forward dialog (user, 2026-12-11).
    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden border-t-2 border-t-emerald-600 p-0 sm:max-w-6xl">
                <div className="shrink-0 border-b shadow-xs">
                    <Header procurement={procurement} type="Per Item" />

                    <Stepper
                        flat
                        tab={tab}
                        postAvailable={isPostAvailable}
                        onTab={goTo}
                    />
                </div>

                <div
                    key={tab}
                    className="pmis-scrollbar min-h-0 flex-1 space-y-5 overflow-y-auto bg-muted/30 p-4"
                >
                    {tab === 1 ? (
                        <>
                            <section className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
                                <div className="space-y-3 p-4">
                                    <p className="text-sm text-muted-foreground">
                                        Select items and use Bulk Edit to update
                                        multiple records
                                    </p>
                                    {items.length > SEARCH_FROM && (
                                        <ItemSearch
                                            value={query}
                                            onChange={(v) => {
                                                setQuery(v);
                                                setPage(1);
                                            }}
                                        />
                                    )}
                                    {items.length > 0 && (
                                        <div
                                            role="group"
                                            aria-label="Filter items by status"
                                            className="flex flex-wrap gap-2"
                                        >
                                            {(
                                                [
                                                    null,
                                                    'noMode',
                                                    'inProgress',
                                                    'ready',
                                                ] as (ItemStatus | null)[]
                                            ).map((s) => {
                                                const n =
                                                    s === null
                                                        ? searched.length
                                                        : counts[s];
                                                if (
                                                    s !== null &&
                                                    n === 0 &&
                                                    filter !== s
                                                ) {
                                                    return null;
                                                }

                                                return (
                                                    <button
                                                        key={s ?? 'all'}
                                                        type="button"
                                                        aria-pressed={
                                                            filter === s
                                                        }
                                                        onClick={() => {
                                                            setFilter(s);
                                                            setPage(1);
                                                        }}
                                                        className={cn(
                                                            'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                                                            filter === s
                                                                ? 'border-primary bg-primary text-primary-foreground'
                                                                : 'border-border bg-card text-muted-foreground hover:bg-muted',
                                                        )}
                                                    >
                                                        {s === null
                                                            ? 'All'
                                                            : STATUS_LABELS[s]}
                                                        <span className="font-semibold tabular-nums">
                                                            {n}
                                                        </span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    )}
                                    {items.length === 0 && (
                                        <p className="py-6 text-center text-sm text-muted-foreground">
                                            This procurement request has no
                                            items to display.
                                        </p>
                                    )}
                                    {items.length > 0 &&
                                        listed.length === 0 && (
                                            <p className="py-6 text-center text-sm text-muted-foreground">
                                                {needle
                                                    ? `No items match "${query.trim()}"${filter ? ' with this status' : ''}.`
                                                    : 'No items with this status.'}
                                            </p>
                                        )}
                                    {visible.length > 0 && (
                                        <div className="flex flex-wrap items-center justify-between gap-3">
                                            <label className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                                                <input
                                                    type="checkbox"
                                                    aria-label="Select all items on this page"
                                                    checked={visible.every(
                                                        (i) =>
                                                            selected.includes(
                                                                i.prItemID,
                                                            ),
                                                    )}
                                                    onChange={(e) =>
                                                        setSelected((s) =>
                                                            e.target.checked
                                                                ? [
                                                                      ...new Set(
                                                                          [
                                                                              ...s,
                                                                              ...visible.map(
                                                                                  (
                                                                                      i,
                                                                                  ) =>
                                                                                      i.prItemID,
                                                                              ),
                                                                          ],
                                                                      ),
                                                                  ]
                                                                : s.filter(
                                                                      (id) =>
                                                                          !visible.some(
                                                                              (
                                                                                  i,
                                                                              ) =>
                                                                                  i.prItemID ===
                                                                                  id,
                                                                          ),
                                                                  ),
                                                        )
                                                    }
                                                    className="rounded border-border text-emerald-600"
                                                />
                                                Select all on this page
                                            </label>
                                            {listed.length > visible.length &&
                                                !allListedSelected && (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setSelected((s) => [
                                                                ...new Set([
                                                                    ...s,
                                                                    ...listed.map(
                                                                        (i) =>
                                                                            i.prItemID,
                                                                    ),
                                                                ]),
                                                            ])
                                                        }
                                                        className="text-xs font-medium text-emerald-700 underline-offset-2 hover:underline dark:text-emerald-300"
                                                    >
                                                        Select all{' '}
                                                        {listed.length} items
                                                    </button>
                                                )}
                                            {selected.length > 0 && (
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                                                        {selected.length}{' '}
                                                        item(s) selected
                                                    </span>
                                                    <Button
                                                        variant="outline"
                                                        size="sm"
                                                        onClick={() =>
                                                            setSelected([])
                                                        }
                                                    >
                                                        Clear Selection
                                                    </Button>
                                                    <Button
                                                        size="sm"
                                                        onClick={() =>
                                                            openBulk()
                                                        }
                                                        className="bg-primary text-primary-foreground hover:bg-primary/90"
                                                    >
                                                        <Pencil />
                                                        Edit
                                                    </Button>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                    {selectionOk && (
                                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-800 dark:bg-emerald-900/20 dark:text-emerald-200">
                                            <span>
                                                Bulk Edit needs the same mode
                                                and schedule data.{' '}
                                                {matching.length} of{' '}
                                                {listed.length} item
                                                {listed.length === 1
                                                    ? ''
                                                    : 's'}{' '}
                                                match the selection; the others
                                                are dimmed.
                                            </span>
                                            {matching.length >
                                                matching.filter((id) =>
                                                    selected.includes(id),
                                                ).length && (
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    onClick={() =>
                                                        setSelected((s) => [
                                                            ...new Set([
                                                                ...s,
                                                                ...matching,
                                                            ]),
                                                        ])
                                                    }
                                                    className="border-emerald-300 bg-card text-emerald-700 hover:bg-emerald-50"
                                                >
                                                    <Check />
                                                    Select all matching (
                                                    {matching.length})
                                                </Button>
                                            )}
                                        </div>
                                    )}
                                    {selectionErrors.length > 0 && (
                                        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-200">
                                            <Lock className="mt-0.5 size-3.5 shrink-0" />
                                            <span>
                                                Bulk Edit won't open for this
                                                selection.{' '}
                                                {selectionErrors.join(' ')}
                                            </span>
                                        </div>
                                    )}
                                    <ul className="space-y-3">
                                        {visible.map((item) => (
                                            <ItemCard
                                                dimmed={
                                                    selectionOk &&
                                                    !matching.includes(
                                                        item.prItemID,
                                                    )
                                                }
                                                key={item.prItemID}
                                                item={item}
                                                abc={procurement.abc}
                                                modes={modes}
                                                selected={selected.includes(
                                                    item.prItemID,
                                                )}
                                                canAdd={
                                                    !!item.modes.at(-1) &&
                                                    current(item)
                                                        .mode_of_procurement_id ===
                                                        1 &&
                                                    canAddItemMode(
                                                        current(item),
                                                        false,
                                                        true,
                                                    )
                                                }
                                                onOpenEdit={() =>
                                                    openBulk([item.prItemID])
                                                }
                                                onOpenAdd={() =>
                                                    openAdd(item.prItemID)
                                                }
                                                onSelect={(on) =>
                                                    setSelected((s) =>
                                                        on
                                                            ? [
                                                                  ...s,
                                                                  item.prItemID,
                                                              ]
                                                            : s.filter(
                                                                  (id) =>
                                                                      id !==
                                                                      item.prItemID,
                                                              ),
                                                    )
                                                }
                                                onHistory={() =>
                                                    setHistory(item.prItemID)
                                                }
                                            />
                                        ))}
                                    </ul>
                                </div>
                                <ItemsFooter
                                    total={listed.length}
                                    perPage={perPage}
                                    page={pageNo}
                                    onPage={setPage}
                                    onPerPage={(n) => {
                                        setPerPage(n);
                                        setPage(1);
                                    }}
                                />
                            </section>
                        </>
                    ) : (
                        <PostTab
                            eligible={eligible}
                            posts={posts}
                            suppliers={suppliers}
                            modes={modes}
                            forwarded={saved.forwarded}
                            canForward={saved.canForward}
                            canEditMop={canEditMop}
                            selected={selectedPost}
                            onSelect={setSelectedPost}
                            onBulk={openPostBulk}
                            onForward={openForward}
                        />
                    )}
                </div>

                <ModalFooter>
                    {/* No Save: the cards are read-only and every change is
                        saved by its own Edit / Forward dialog (user, 2026-12-11). */}
                    <Button variant="outline" onClick={onClose}>
                        Close
                    </Button>
                </ModalFooter>

                {historyItem && (
                    <HistoryListDialog
                        title="Mode of Procurement History"
                        description={`Item #${historyItem.item_no ?? ''} · ${historyItem.description ?? ''}`}
                        rows={historyItem.modes.slice(0, -1)}
                        abc={procurement.abc}
                        modes={modes}
                        canEditMop={canEditMop}
                        onEdit={(uid) =>
                            setEditing({ item: historyItem.prItemID, uid })
                        }
                        onClose={() => setHistory(null)}
                    />
                )}

                {editing && editingItem && editingRow && (
                    <HistoryDialog
                        row={editingRow}
                        modeName={
                            modes.find(
                                (m) =>
                                    m.id === editingRow.mode_of_procurement_id,
                            )?.name ?? 'Unknown Mode'
                        }
                        locked={
                            editingRow.bidding_result === 'SUCCESSFUL' &&
                            hasPostData(editingItem) &&
                            !canEditMop
                        }
                        saving={busy}
                        onClose={() => setEditing(null)}
                        onSave={(row) =>
                            saveModes(
                                items.map((i) =>
                                    i.prItemID === editing.item
                                        ? {
                                              ...i,
                                              modes: i.modes.map((r) =>
                                                  r.uid === row.uid ? row : r,
                                              ),
                                          }
                                        : i,
                                ),
                                row.uid,
                                () => setEditing(null),
                            )
                        }
                    />
                )}

                {bulk && (
                    <BulkDialog
                        bulk={bulk}
                        picked={items.filter((i) =>
                            bulk.items.includes(i.prItemID),
                        )}
                        rows={rowsOf(bulk.items)}
                        abc={procurement.abc}
                        modes={modes}
                        canEditMop={canEditMop}
                        withPost={items
                            .filter((i) => bulk.items.includes(i.prItemID))
                            .map((i) => withPost.has(i.prItemID))}
                        busy={busy}
                        onChange={setBulk}
                        onApply={applyBulk}
                        onClose={() => setBulk(null)}
                    />
                )}

                {postBulk && (
                    <PostBulkDialog
                        data={postBulk}
                        labels={eligible
                            .filter((i) => postBulkIds.includes(i.prItemID))
                            .map((i) => i.item_no ?? '')}
                        targets={eligible
                            .filter((i) => postBulkIds.includes(i.prItemID))
                            .map(toTarget)}
                        suppliers={suppliers}
                        saved={saved.posts[postBulkIds[0] ?? ''] ?? postBulk}
                        busy={busy}
                        ask={ASK.postBulk}
                        onChange={setPostBulk}
                        onApply={applyPostBulk}
                        lockNoa={postBulkIds.some((id) =>
                            saved.noaLocked.includes(id),
                        )}
                        onClose={() => setPostBulk(null)}
                    />
                )}

                {forward && (
                    <ForwardManyDialog
                        subtitle={`PR Number: ${procurement.pr_number ?? 'N/A'}`}
                        initial={forward.at}
                        forwardedCount={
                            forward.items.filter((id) => saved.forwarded[id])
                                .length
                        }
                        pendingCount={
                            forward.items.filter((id) => !saved.forwarded[id])
                                .length
                        }
                        busy={busy}
                        ask={ASK.forward}
                        onClose={() => setForward(null)}
                        onConfirm={(at) =>
                            send(
                                'post',
                                `${base}/forward`,
                                {
                                    items: forward.items,
                                    actual_date_forwarded: at,
                                },
                                () => {
                                    setForward(null);
                                    setSelectedPost([]);
                                },
                            )
                        }
                    />
                )}
            </DialogContent>
        </Dialog>
    );
}
/**
 * v1's Bulk Edit modal (tab 1), laid out as Update per Lot: the items being
 * edited, then one card with the mode in its green header and the schedule
 * fields below. Titled by what it does: Edit (one item), Bulk Edit (several)
 * or Add Mode of Procurement (user, 2026-12-11). Same rules as v1.
 */
function BulkDialog({
    bulk,
    picked,
    rows,
    abc,
    modes,
    canEditMop,
    withPost,
    busy,
    onChange,
    onApply,
    onClose,
}: {
    bulk: Bulk;
    /** The items being edited, in list order (rows / withPost follow it). */
    picked: Item[];
    rows: MopRow[];
    abc: number | null;
    modes: Props['modes'];
    canEditMop: boolean;
    withPost: boolean[];
    busy: boolean;
    onChange: (bulk: Bulk) => void;
    onApply: () => void;
    onClose: () => void;
}) {
    const keys = bulkFields(bulk.mode, abc);
    const fields = FIELDS.filter((f) => keys.includes(f.key));
    // v1 getDisableModeSelectProperty() / getDisableBulkInputsProperty() / getShowAddModeButtonProperty().
    const disableMode = !bulk.addForm && rows.some((r) => hasSchedule(r));
    const disableInputs =
        !bulk.addForm &&
        !canEditMop &&
        rows.length > 0 &&
        rows.every((r, i) => r.bidding_result === 'SUCCESSFUL' && withPost[i]);
    const showAdd =
        !bulk.addForm &&
        rows.length > 0 &&
        rows.every((r) => canAddItemMode(r, false, true));
    // v1: the mode select is also locked while the inputs are, and while the
    // Add Mode button shows (click + first) (user, 2026-12-10: follow v1).
    const lockMode = disableInputs || disableMode || showAdd;
    const confirm = useConfirm(ASK.bulk, onApply);
    // Unsaved changes: against the items' saved values, which a successful
    // Apply reloads. The add form holds only the newly picked mode.
    const savedMode =
        rows.find((r) => r.mode_of_procurement_id !== null)
            ?.mode_of_procurement_id ?? null;
    const dirty = bulk.addForm
        ? bulk.mode !== null
        : bulk.mode !== savedMode ||
          !sameValues(bulk.values, bulkValues(rows, bulk.mode, abc));
    const discard = useDiscardGuard(dirty, onClose, busy);
    const required = postRequiredFields(bulk.mode, abc);

    const single = picked.length === 1 ? picked[0] : undefined;
    const title = bulk.addForm
        ? 'Add Mode of Procurement'
        : single
          ? 'Edit Mode of Procurement'
          : 'Bulk Edit Mode of Procurement';
    const startAdd = () =>
        onChange({
            items: bulk.items,
            mode: null,
            values: {},
            addForm: true,
        });

    return (
        <Dialog open onOpenChange={(open) => !open && discard.requestClose()}>
            <DialogContent className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden border-t-2 border-t-emerald-600 p-0 sm:max-w-6xl">
                <ModalHeader
                    title={title}
                    description={
                        <>
                            {single
                                ? `Item #${single.item_no ?? ''}`
                                : `${picked.length} items`}
                        </>
                    }
                />

                <div className="pmis-scrollbar min-h-0 flex-1 space-y-3 overflow-y-auto bg-muted/30 p-4">
                    <EditTargets
                        targets={picked.map(toTarget)}
                        summary={`Editing ${picked.length} items with the same mode and schedule data`}
                    />

                    {disableInputs && (
                        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-200">
                            <Lock className="mt-0.5 size-4 shrink-0" />
                            {single ? 'This item has' : 'These items have'} a
                            SUCCESSFUL bidding result with post-procurement
                            data. Editing {single ? 'it' : 'them'} requires the
                            Edit Mode of Procurement permission.
                        </div>
                    )}

                    {/* For BAC decision (mode 1): only the Add button (v1; user, 2026-12-11). */}
                    {!(bulk.mode === 1 && !bulk.addForm) && (
                        <section className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
                            <div className="border-b border-emerald-500 bg-gradient-to-r from-emerald-50 to-emerald-100 px-4 py-4 dark:border-emerald-600 dark:from-emerald-900/30 dark:to-emerald-900/20">
                                <label
                                    htmlFor="bulk-mode"
                                    className="mb-1 block text-xs font-semibold tracking-wide text-emerald-800 uppercase dark:text-emerald-300"
                                >
                                    {bulk.addForm
                                        ? 'New Mode of Procurement'
                                        : 'Mode of Procurement'}
                                </label>
                                <div className="flex items-center gap-3">
                                    <select
                                        id="bulk-mode"
                                        value={bulk.mode ?? ''}
                                        disabled={lockMode}
                                        onChange={(e) => {
                                            const mode =
                                                e.target.value === ''
                                                    ? null
                                                    : Number(e.target.value);
                                            // v1: a new mode starts blank; otherwise the items' common values.
                                            onChange({
                                                ...bulk,
                                                mode,
                                                values: bulk.addForm
                                                    ? {}
                                                    : bulkValues(
                                                          rows,
                                                          mode,
                                                          abc,
                                                      ),
                                            });
                                        }}
                                        className={cn(
                                            FORM_INPUT,
                                            'min-w-0 flex-1 border-emerald-300 bg-card text-base font-semibold shadow-xs',
                                        )}
                                    >
                                        <option value="">Select Mode...</option>
                                        {pickable(
                                            modes,
                                            (m) => m.id,
                                            bulk.mode,
                                        ).map((m) => (
                                            <option key={m.id} value={m.id}>
                                                {m.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                            <div className="space-y-4 p-4">
                                {bulk.addForm ? (
                                    <p className="rounded-lg border border-dashed border-border bg-muted/30 px-4 py-3 text-sm text-muted-foreground">
                                        Choose the new mode and press Save. Its
                                        schedule fields open here once it is
                                        saved.
                                    </p>
                                ) : (
                                    <>
                                        {required.length > 0 && (
                                            <p className="text-xs text-muted-foreground">
                                                <span className="font-semibold text-red-500">
                                                    *
                                                </span>{' '}
                                                Needed to unlock Post
                                                Procurement. Not required to
                                                save: fill in what you have now.
                                            </p>
                                        )}
                                        <FieldSections
                                            fields={fields}
                                            values={bulk.values}
                                            requiredKeys={required}
                                            disabled={disableInputs}
                                            onChange={(key, value) =>
                                                onChange({
                                                    ...bulk,
                                                    values: {
                                                        ...bulk.values,
                                                        [key]: value ?? '',
                                                    },
                                                })
                                            }
                                        />
                                    </>
                                )}
                            </div>
                        </section>
                    )}

                    {showAdd && (
                        <div className="flex justify-end">
                            <Button
                                type="button"
                                variant="outline"
                                disabled={disableInputs}
                                onClick={startAdd}
                                className="border-emerald-300 bg-card text-emerald-700 hover:bg-emerald-50"
                            >
                                <Plus />
                                Add Mode of Procurement
                            </Button>
                        </div>
                    )}
                </div>

                <ModalFooter>
                    <Button variant="outline" onClick={discard.requestClose}>
                        Close
                    </Button>
                    <Button
                        onClick={confirm.request}
                        disabled={busy}
                        className="bg-primary text-primary-foreground hover:bg-primary/90"
                    >
                        {busy ? <Spinner /> : <Check />}
                        Save
                    </Button>
                </ModalFooter>
                {confirm.dialog}
                {discard.dialog}
            </DialogContent>
        </Dialog>
    );
}

/** v1's Post Procurement tab, per item. */
function PostTab({
    eligible,
    posts,
    suppliers,
    modes,
    forwarded,
    canForward,
    canEditMop,
    selected,
    onSelect,
    onBulk,
    onForward,
}: {
    eligible: Item[];
    posts: Record<string, Post>;
    suppliers: Props['suppliers'];
    modes: Props['modes'];
    forwarded: Props['forwarded'];
    canForward: string[];
    canEditMop: boolean;
    selected: string[];
    onSelect: (ids: string[]) => void;
    onBulk: (ids?: string[]) => void;
    onForward: (ids: string[]) => void;
}) {
    // Search (as the Mode of Procurement tab), then paging over what it found.
    const [query, setQuery] = useState('');
    const needle = query.trim().toLowerCase();
    const found = eligible.filter((i) => matches(i, needle));
    const selectable = found
        .map((i) => i.prItemID)
        .filter((id) => !forwarded[id]);
    const ready = selected.some((id) => canForward.includes(id));
    const done = selected.filter((id) => forwarded[id]).length;
    // Paging as the Mode of Procurement tab and the index (5 / 10 / 25 / 50).
    const [page, setPage] = useState(1);
    const [perPage, setPerPage] = useState(10);
    const pageNo = Math.min(
        page,
        Math.max(1, Math.ceil(found.length / perPage)),
    );
    const shown = found.slice((pageNo - 1) * perPage, pageNo * perPage);

    return (
        <div className="flex flex-col gap-6">
            <section className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
                <div className="space-y-3 p-4">
                    <p className="text-sm text-muted-foreground">
                        {`${eligible.length} item${eligible.length === 1 ? '' : 's'} available for post-procurement`}
                    </p>
                    {eligible.length > SEARCH_FROM && (
                        <ItemSearch
                            value={query}
                            onChange={(v) => {
                                setQuery(v);
                                setPage(1);
                            }}
                        />
                    )}
                    {eligible.length === 0 && (
                        <EmptyState compact title="No items found" />
                    )}
                    {eligible.length > 0 && found.length === 0 && (
                        <EmptyState
                            compact
                            icon={IconSearchOff}
                            title={`No items match "${query.trim()}".`}
                        />
                    )}
                    {selectable.length > 0 && (
                        <>
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <label className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                                    <input
                                        type="checkbox"
                                        aria-label="Select all items"
                                        checked={selectable.every((id) =>
                                            selected.includes(id),
                                        )}
                                        onChange={(e) =>
                                            onSelect(
                                                e.target.checked
                                                    ? [
                                                          ...new Set([
                                                              ...selected,
                                                              ...selectable,
                                                          ]),
                                                      ]
                                                    : selected.filter(
                                                          (id) =>
                                                              !selectable.includes(
                                                                  id,
                                                              ),
                                                      ),
                                            )
                                        }
                                        className="rounded border-border text-emerald-600"
                                    />
                                    Select all
                                </label>
                                {selected.length > 0 && (
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                                            {selected.length} item(s) selected
                                        </span>
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={() => onSelect([])}
                                        >
                                            Clear Selection
                                        </Button>
                                        <Button
                                            size="sm"
                                            onClick={() => onBulk()}
                                            variant="soft"
                                        >
                                            <Pencil />
                                            Edit
                                        </Button>
                                        {ready ? (
                                            <Button
                                                size="sm"
                                                onClick={() =>
                                                    onForward(selected)
                                                }
                                                className="bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-700"
                                            >
                                                <ArrowRight />
                                                Forward to PMU
                                                {done > 0 && (
                                                    <span className="rounded-full bg-blue-200 px-1.5 py-0.5 text-xs text-blue-800">
                                                        {done} done
                                                    </span>
                                                )}
                                            </Button>
                                        ) : (
                                            <Tooltip>
                                                <TooltipTrigger asChild>
                                                    <span tabIndex={0}>
                                                        <Button
                                                            size="sm"
                                                            disabled
                                                            variant="outline"
                                                        >
                                                            <Lock />
                                                            Forward to PMU
                                                        </Button>
                                                    </span>
                                                </TooltipTrigger>
                                                <TooltipContent className="max-w-72">
                                                    <p className="mb-1 font-semibold">
                                                        Select items and
                                                        complete all required
                                                        fields to forward:
                                                    </p>
                                                    <p>
                                                        Resolution Award Number,
                                                        Resolution Award Date,
                                                        Notice of Award Number,
                                                        Awarded Amount,
                                                        Supplier.
                                                    </p>
                                                </TooltipContent>
                                            </Tooltip>
                                        )}
                                    </div>
                                )}
                            </div>
                            <p className="text-xs text-muted-foreground">
                                <span className="font-semibold text-red-500">
                                    *
                                </span>{' '}
                                Needed to forward to PMU. Not required to save:
                                fill in what you have now.
                            </p>
                        </>
                    )}
                    <ul className="space-y-3">
                        {shown.map((item) => {
                            const id = item.prItemID;

                            return (
                                <ItemPostCard
                                    key={id}
                                    item={item}
                                    post={posts[id]}
                                    suppliers={suppliers}
                                    modes={modes}
                                    sent={forwarded[id]}
                                    selected={selected.includes(id)}
                                    canEditMop={canEditMop}
                                    onSelect={(on) =>
                                        onSelect(
                                            on
                                                ? [...selected, id]
                                                : selected.filter(
                                                      (s) => s !== id,
                                                  ),
                                        )
                                    }
                                    onForward={() => onForward([id])}
                                    onEdit={() => onBulk([id])}
                                />
                            );
                        })}
                    </ul>
                </div>
                <ItemsFooter
                    total={found.length}
                    perPage={perPage}
                    page={pageNo}
                    onPage={setPage}
                    onPerPage={(n) => {
                        setPerPage(n);
                        setPage(1);
                    }}
                />
            </section>
        </div>
    );
}
