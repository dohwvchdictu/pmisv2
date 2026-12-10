import { router } from '@inertiajs/react';
import type { Page as InertiaPage } from '@inertiajs/core';
import {
    ArrowRight,
    Check,
    ChevronDown,
    ChevronRight,
    Lock,
    Pencil,
    Plus,
    X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type {
    ConfirmAsk,
    MopProcurement,
    Post,
} from '@/components/pmis/mop-shared';
import {
    useConfirm,
    FIELDS,
    FieldInput,
    fieldShown,
    Header,
    ForwardManyDialog,
    HistoryDialog,
    INPUT,
    PostBulkDialog,
    PostInput,
    POST_FIELDS,
    SectionTitle,
    SelectionBar,
    Stepper,
    toast,
} from '@/components/pmis/mop-shared';
import { DiscardChangesDialog } from '@/components/pmis/discard-changes-dialog';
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
    isSvp,
    itemHasSchedule,
    itemPostEligible,
    newRow,
    postAvailable,
} from '@/lib/mop-rules';
import { showAlert } from '@/lib/pmis-alert';
import { cn } from '@/lib/utils';

type Item = {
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
    now: string;
    modes: { id: number; name: string }[];
    suppliers: { id: number; name: string }[];
};

type Props = ItemUpdateData;

/** v1's toast titles for each kind of server error. */
/**
 * v1's questions before an action (confirmBulkEditSave, confirmPostBulkEditSave,
 * confirmForwardToPmu), shown as nested dialogs (user, 2026-12-10: follow v1).
 */
const ASK: Record<'bulk' | 'postBulk' | 'forward', ConfirmAsk> = {
    bulk: {
        title: 'Apply Changes?',
        text: 'Apply changes to selected items?',
        confirmText: 'Yes, Apply',
    },
    postBulk: {
        title: 'Apply Changes?',
        text: 'Apply post-procurement changes to selected items?',
        confirmText: 'Yes, Apply',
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

const failed = (errors: Record<string, string>) => {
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

const peso = (n: number) =>
    `₱${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const current = (item: Item): MopRow => item.modes.at(-1) ?? newRow(1);

/** The bidding fields the Bulk Edit modal edits (v1 updateBiddingFields()). */
const BULK_BIDDING = FIELDS.filter((f) => f.show !== 'svp').map((f) => f.key);

/** The SVP fields it edits; PhilGEPS and Ads/Post IB from ₱200,000. */
const bulkSvp = (abc: number | null): ScheduleField[] => [
    'rfq_no',
    'canvass_date',
    'date_returned_of_canvass',
    'abstract_of_canvass_date',
    'resolution_number_mop',
    ...((abc ?? 0) >= ABC_THRESHOLD
        ? (['philgeps_posting_ref_no', 'ads_post_ib'] as ScheduleField[])
        : []),
];

const bulkFields = (mode: number | null, abc: number | null): ScheduleField[] =>
    isBidding(mode) ? BULK_BIDDING : isSvp(mode) ? bulkSvp(abc) : [];

type Bulk = {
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
    const [tab, setTab] = useState<1 | 2>(1);
    const [history, setHistory] = useState<string | null>(null);
    const [editing, setEditing] = useState<{
        item: string;
        uid: string;
    } | null>(null);
    const [selected, setSelected] = useState<string[]>([]);
    const [selectedPost, setSelectedPost] = useState<string[]>([]);
    const [bulk, setBulk] = useState<Bulk | null>(null);
    const [postBulk, setPostBulk] = useState<Post | null>(null);
    const [forward, setForward] = useState<{
        items: string[];
        at: string;
    } | null>(null);
    const [busy, setBusy] = useState(false);
    const [page, setPage] = useState(1);
    const [perPage, setPerPage] = useState(10);

    const withPost = useMemo(() => new Set(saved.withPost), [saved.withPost]);
    const isPostAvailable = postAvailable(
        items.flatMap((i) => i.modes),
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

    const save = () => {
        if (tab === 2) {
            send('put', `${base}/post`, {
                posts: Object.fromEntries(
                    eligible.map((i) => [i.prItemID, posts[i.prItemID]]),
                ),
            });

            return;
        }
        saveModes(items, null);
    };

    const setRow = (prItemID: string, uid: string, patch: Partial<MopRow>) =>
        setItems((list) =>
            list.map((i) =>
                i.prItemID === prItemID
                    ? {
                          ...i,
                          modes: i.modes.map((r) =>
                              r.uid === uid ? { ...r, ...patch } : r,
                          ),
                      }
                    : i,
            ),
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

    const selectedRows = items
        .filter((i) => selected.includes(i.prItemID))
        .map(current);

    const openBulk = () => {
        if (selected.length === 0) {
            toast(
                'No Items Selected',
                'Please select at least one item to edit.',
                'warning',
            );

            return;
        }
        // v1 validateBulkEditSelection().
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
                  ? bulkSvp(0)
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
        if (errors.length > 0) {
            toast('Bulk Edit Validation Failed', errors.join(' '));

            return;
        }
        const mode = used[0] ?? 1;
        setBulk({
            mode,
            values: bulkValues(selectedRows, mode, procurement.abc),
            addForm: false,
        });
    };

    const applyBulk = () => {
        if (!bulk) {
            return;
        }
        send(
            'put',
            `${base}/bulk`,
            {
                items: selected,
                mode_of_procurement_id: bulk.mode,
                ...bulk.values,
            },
            (p) => {
                const rows = p.items
                    .filter((i) => selected.includes(i.prItemID))
                    .map(current);
                const mode = rows[0]?.mode_of_procurement_id ?? bulk.mode;
                setBulk({
                    mode,
                    values: bulkValues(rows, mode, procurement.abc),
                    addForm: false,
                });
            },
        );
    };

    // ---- Post tab ----------------------------------------------------------

    const openPostBulk = () => {
        if (selectedPost.length === 0) {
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
            selectedPost.map((id) =>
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
        const first = saved.posts[selectedPost[0] ?? ''];
        if (first) {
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
            { items: selectedPost, ...postBulk },
            (p) => {
                const first = p.posts[selectedPost[0] ?? ''];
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
                timer: 8000,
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
                timer: 5000,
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

    const lastPage = Math.max(1, Math.ceil(items.length / perPage));
    const pageNo = Math.min(page, lastPage);
    const visible = items.slice((pageNo - 1) * perPage, pageNo * perPage);
    const pager: Page<Item> = {
        data: visible,
        current_page: pageNo,
        last_page: lastPage,
        from: items.length ? (pageNo - 1) * perPage + 1 : null,
        to: items.length ? Math.min(pageNo * perPage, items.length) : null,
        total: items.length,
    };

    const editingItem = editing
        ? items.find((i) => i.prItemID === editing.item)
        : undefined;
    const editingRow = editingItem?.modes.find((r) => r.uid === editing?.uid);

    // Unsaved changes: against the saved state the list just sent (props),
    // so Cancel right after a good save closes without asking.
    const [confirmingClose, setConfirmingClose] = useState(false);
    const dirty =
        JSON.stringify(items) !== JSON.stringify(props.items) ||
        JSON.stringify(posts) !== JSON.stringify(props.posts);
    const requestCancel = () => (dirty ? setConfirmingClose(true) : onClose());

    return (
        <Dialog open onOpenChange={(open) => !open && requestCancel()}>
            <DialogContent className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(110rem,96vw)]">
                <DialogHeader className="sr-only">
                    <DialogTitle>
                        Update Mode of Procurement - Per Item
                    </DialogTitle>
                    <DialogDescription>
                        PR Number: {procurement.pr_number ?? 'N/A'}
                    </DialogDescription>
                </DialogHeader>
                <div className="shrink-0 space-y-4 border-b border-border bg-muted/30 p-4 pr-12">
                    <Header
                        procurement={procurement}
                        canView={can('view_procurement')}
                    />

                    <Stepper
                        tab={tab}
                        postAvailable={isPostAvailable}
                        onTab={goTo}
                    />
                </div>

                <div
                    key={tab}
                    className="pmis-scrollbar min-h-0 flex-1 space-y-6 overflow-y-auto p-4"
                >
                    {tab === 1 ? (
                        <>
                            {selected.length > 0 && (
                                <SelectionBar
                                    count={selected.length}
                                    text="Click Edit to update mode of procurement data for all selected items"
                                    onClear={() => setSelected([])}
                                >
                                    <Button
                                        onClick={openBulk}
                                        className="bg-emerald-600 text-white hover:bg-emerald-700"
                                    >
                                        <Pencil />
                                        Edit
                                    </Button>
                                </SelectionBar>
                            )}

                            <section className="overflow-hidden rounded-xl border border-border bg-card shadow-md">
                                <SectionTitle
                                    title="Mode of Procurement Items"
                                    text="Select items and use Bulk Edit to update multiple records"
                                />
                                <div className="max-h-[60vh] overflow-auto">
                                    <table className="w-full min-w-max text-xs">
                                        <caption className="sr-only">
                                            Mode of Procurement Details - Per
                                            Item View
                                        </caption>
                                        <thead className="sticky top-0 z-10 bg-muted">
                                            <tr>
                                                <th className="w-12 px-2 py-3 text-center">
                                                    <input
                                                        type="checkbox"
                                                        aria-label="Select all items on this page"
                                                        checked={
                                                            visible.length >
                                                                0 &&
                                                            visible.every((i) =>
                                                                selected.includes(
                                                                    i.prItemID,
                                                                ),
                                                            )
                                                        }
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
                                                                          (
                                                                              id,
                                                                          ) =>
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
                                                </th>
                                                <th className="w-16 px-2 py-3" />
                                                <th className="px-2 py-3 text-left font-semibold">
                                                    Item No.
                                                </th>
                                                <th className="w-64 px-2 py-3 text-left font-semibold">
                                                    Item Description
                                                </th>
                                                <th className="px-2 py-3 text-right font-semibold">
                                                    ABC Amount
                                                </th>
                                                <th className="w-44 px-2 py-3 text-left font-semibold">
                                                    Mode of Procurement
                                                </th>
                                                {FIELDS.map((f) => (
                                                    <th
                                                        key={f.key}
                                                        className="px-2 py-3 text-left font-semibold whitespace-nowrap"
                                                    >
                                                        {f.label}
                                                    </th>
                                                ))}
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-border">
                                            {items.length === 0 && (
                                                <tr>
                                                    <td
                                                        colSpan={
                                                            FIELDS.length + 6
                                                        }
                                                        className="px-2 py-8 text-center text-muted-foreground"
                                                    >
                                                        This procurement request
                                                        has no items to display.
                                                    </td>
                                                </tr>
                                            )}
                                            {visible.map((item) => (
                                                <ItemRows
                                                    key={item.prItemID}
                                                    item={item}
                                                    abc={procurement.abc}
                                                    modes={modes}
                                                    selected={selected.includes(
                                                        item.prItemID,
                                                    )}
                                                    showHistory={
                                                        history ===
                                                        item.prItemID
                                                    }
                                                    hasPostData={hasPostData(
                                                        item,
                                                    )}
                                                    withPost={withPost.has(
                                                        item.prItemID,
                                                    )}
                                                    canEditMop={canEditMop}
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
                                                        setHistory((h) =>
                                                            h === item.prItemID
                                                                ? null
                                                                : item.prItemID,
                                                        )
                                                    }
                                                    onAdd={() => {
                                                        // v1 addItem(): a new current row after the item's newest.
                                                        setItems((list) =>
                                                            list.map((i) =>
                                                                i.prItemID ===
                                                                item.prItemID
                                                                    ? {
                                                                          ...i,
                                                                          modes: [
                                                                              ...i.modes,
                                                                              newRow(
                                                                                  current(
                                                                                      i,
                                                                                  )
                                                                                      .mode_order +
                                                                                      1,
                                                                              ),
                                                                          ],
                                                                      }
                                                                    : i,
                                                            ),
                                                        );
                                                        setHistory(null);
                                                    }}
                                                    onRemove={(uid) =>
                                                        setItems((list) =>
                                                            list.map((i) =>
                                                                i.prItemID ===
                                                                item.prItemID
                                                                    ? {
                                                                          ...i,
                                                                          modes: i.modes.filter(
                                                                              (
                                                                                  r,
                                                                              ) =>
                                                                                  r.uid !==
                                                                                  uid,
                                                                          ),
                                                                      }
                                                                    : i,
                                                            ),
                                                        )
                                                    }
                                                    onEdit={(uid) =>
                                                        setEditing({
                                                            item: item.prItemID,
                                                            uid,
                                                        })
                                                    }
                                                    onChange={(uid, patch) =>
                                                        setRow(
                                                            item.prItemID,
                                                            uid,
                                                            patch,
                                                        )
                                                    }
                                                />
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                                <div className="border-t border-border p-3">
                                    <ServerPager
                                        page={pager}
                                        perPage={perPage}
                                        options={[10, 20, 50, 100]}
                                        noun="items"
                                        onPage={setPage}
                                        onPerPage={(n) => {
                                            setPerPage(n);
                                            setPage(1);
                                        }}
                                    />
                                </div>
                            </section>
                        </>
                    ) : (
                        <PostTab
                            eligible={eligible}
                            posts={posts}
                            suppliers={suppliers}
                            forwarded={saved.forwarded}
                            canForward={saved.canForward}
                            canEditMop={canEditMop}
                            selected={selectedPost}
                            onSelect={setSelectedPost}
                            onChange={(id, key, value) =>
                                setPosts((p) => ({
                                    ...p,
                                    [id]: { ...p[id], [key]: value } as Post,
                                }))
                            }
                            onBulk={openPostBulk}
                            onForward={openForward}
                        />
                    )}
                </div>

                <DialogFooter className="shrink-0 border-t border-border p-3">
                    <Button variant="secondary" onClick={requestCancel}>
                        Cancel
                    </Button>
                    <Button
                        onClick={save}
                        disabled={busy}
                        className="bg-emerald-600 text-white hover:bg-emerald-700"
                    >
                        {busy ? <Spinner /> : <Check />}
                        Save
                    </Button>
                </DialogFooter>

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
                        rows={selectedRows}
                        itemNos={items
                            .filter((i) => selected.includes(i.prItemID))
                            .map((i) => i.item_no ?? '')}
                        abc={procurement.abc}
                        modes={modes}
                        canEditMop={canEditMop}
                        withPost={selected.map((id) => withPost.has(id))}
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
                            .filter((i) => selectedPost.includes(i.prItemID))
                            .map((i) => i.item_no ?? '')}
                        note="Every selected item gets these values, blank fields included."
                        suppliers={suppliers}
                        busy={busy}
                        ask={ASK.postBulk}
                        onChange={setPostBulk}
                        onApply={applyPostBulk}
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

                <DiscardChangesDialog
                    open={confirmingClose}
                    onKeepEditing={() => setConfirmingClose(false)}
                    onDiscard={() => {
                        setConfirmingClose(false);
                        onClose();
                    }}
                />
            </DialogContent>
        </Dialog>
    );
}
/** One item: its current row, and its history rows when opened. */
function ItemRows({
    item,
    abc,
    modes,
    selected,
    showHistory,
    hasPostData,
    withPost,
    canEditMop,
    onSelect,
    onHistory,
    onAdd,
    onRemove,
    onEdit,
    onChange,
}: {
    item: Item;
    abc: number | null;
    modes: Props['modes'];
    selected: boolean;
    showHistory: boolean;
    hasPostData: boolean;
    withPost: boolean;
    canEditMop: boolean;
    onSelect: (on: boolean) => void;
    onHistory: () => void;
    onAdd: () => void;
    onRemove: (uid: string) => void;
    onEdit: (uid: string) => void;
    onChange: (uid: string, patch: Partial<MopRow>) => void;
}) {
    const row = current(item);
    const mode = row.mode_of_procurement_id;
    const saved = row.id !== null;
    const history = item.modes.slice(0, -1).reverse();
    // v1: the item's inputs lock once it has award details; the mode once it has a schedule or is Pending.
    const disableInputs = hasPostData && !canEditMop;
    const disableSelect = itemHasSchedule(row) || mode === 1;
    // v1 shows SVP PhilGEPS / Ads by the PR's ABC; a bidding row always shows them.
    const shown = (f: (typeof FIELDS)[number]) =>
        saved && fieldShown(f, mode, abc);

    return (
        <>
            <tr
                className={cn(
                    'hover:bg-muted/40',
                    selected &&
                        'bg-emerald-100 shadow-[inset_4px_0_0_0_rgb(52_211_153)] dark:bg-emerald-900/30',
                )}
            >
                <td className="px-2 py-2 text-center">
                    <input
                        type="checkbox"
                        aria-label={`Select item ${item.item_no ?? ''}`}
                        checked={selected}
                        onChange={(e) => onSelect(e.target.checked)}
                        className="rounded border-border text-emerald-600"
                    />
                </td>
                <td className="px-2 py-2">
                    <div className="flex items-center justify-center gap-1">
                        {history.length > 0 ? (
                            <button
                                type="button"
                                onClick={onHistory}
                                aria-expanded={showHistory}
                                aria-label={
                                    showHistory
                                        ? 'Hide history'
                                        : 'Show history'
                                }
                                title={
                                    showHistory
                                        ? 'Hide History'
                                        : 'Show History'
                                }
                                className="inline-flex size-7 items-center justify-center rounded-lg text-emerald-600 hover:bg-muted"
                            >
                                {showHistory ? (
                                    <ChevronDown className="size-4" />
                                ) : (
                                    <ChevronRight className="size-4" />
                                )}
                            </button>
                        ) : (
                            <span className="size-7" />
                        )}
                        {!saved && item.modes.length > 1 ? (
                            <button
                                type="button"
                                onClick={() => onRemove(row.uid)}
                                aria-label="Remove this unsaved mode"
                                title="Remove"
                                className="inline-flex size-7 items-center justify-center rounded-lg text-red-500 hover:bg-red-50"
                            >
                                <X className="size-4" />
                            </button>
                        ) : saved && canAddItemMode(row, hasPostData) ? (
                            <button
                                type="button"
                                onClick={onAdd}
                                aria-label="Add new mode"
                                title="Add New Mode"
                                className="inline-flex size-7 items-center justify-center rounded-lg text-emerald-600 hover:bg-emerald-50"
                            >
                                <Plus className="size-4" />
                            </button>
                        ) : (
                            <span className="size-7" />
                        )}
                    </div>
                </td>
                <td className="px-2 py-2 whitespace-nowrap">{item.item_no}</td>
                <td
                    className="w-64 max-w-64 truncate px-2 py-2"
                    title={item.description ?? ''}
                >
                    {item.description}
                </td>
                <td className="px-2 py-2 text-right font-semibold">
                    {peso(item.amount)}
                </td>
                <td className="px-2 py-2">
                    <select
                        value={mode ?? ''}
                        disabled={disableSelect}
                        aria-label={`Mode of procurement, item ${item.item_no ?? ''}`}
                        onChange={(e) =>
                            onChange(row.uid, {
                                mode_of_procurement_id:
                                    e.target.value === ''
                                        ? null
                                        : Number(e.target.value),
                            })
                        }
                        className={cn(INPUT, 'max-w-xs')}
                    >
                        <option value="">Select Mode...</option>
                        {modes.map((m) => (
                            <option key={m.id} value={m.id} title={m.name}>
                                {m.name.length > 35
                                    ? `${m.name.slice(0, 35)}...`
                                    : m.name}
                            </option>
                        ))}
                    </select>
                </td>
                {FIELDS.map((f) => (
                    <td key={f.key} className="px-2 py-2">
                        {shown(f) && (
                            <FieldInput
                                field={f}
                                value={row[f.key]}
                                disabled={disableInputs}
                                onChange={(v) =>
                                    onChange(row.uid, { [f.key]: v })
                                }
                            />
                        )}
                    </td>
                ))}
            </tr>
            {showHistory &&
                history.map((h) => (
                    <tr
                        key={h.uid}
                        className="bg-amber-50 dark:bg-amber-900/10"
                    >
                        <td className="px-2 py-2" />
                        <td className="px-2 py-2 text-center">
                            {h.mode_of_procurement_id !== 1 && canEditMop ? (
                                <button
                                    type="button"
                                    onClick={() =>
                                        h.bidding_result === 'SUCCESSFUL' &&
                                        withPost &&
                                        !canEditMop
                                            ? toast(
                                                  'Permission Denied',
                                                  'You do not have permission to edit successful bids with post-procurement data.',
                                                  'warning',
                                              )
                                            : onEdit(h.uid)
                                    }
                                    aria-label="Edit history record"
                                    title="Edit History Record"
                                    className="inline-flex size-7 items-center justify-center rounded-lg text-amber-600 hover:bg-amber-100"
                                >
                                    <Pencil className="size-4" />
                                </button>
                            ) : (
                                <Lock className="mx-auto size-4 text-muted-foreground/50" />
                            )}
                        </td>
                        <td
                            className="px-2 py-2 text-muted-foreground italic"
                            colSpan={3}
                        >
                            History
                        </td>
                        <td className="px-2 py-2">
                            {modes.find(
                                (m) => m.id === h.mode_of_procurement_id,
                            )?.name ?? ''}
                        </td>
                        {FIELDS.map((f) => (
                            <td key={f.key} className="px-2 py-2">
                                {fieldShown(
                                    f,
                                    h.mode_of_procurement_id,
                                    abc,
                                ) && (
                                    <FieldInput
                                        field={f}
                                        value={h[f.key]}
                                        disabled
                                        onChange={() => undefined}
                                    />
                                )}
                            </td>
                        ))}
                    </tr>
                ))}
        </>
    );
}

/** v1's Bulk Edit modal (tab 1). */
function BulkDialog({
    bulk,
    rows,
    itemNos,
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
    rows: MopRow[];
    itemNos: string[];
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

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-h-[90dvh] overflow-y-auto border-t-4 border-t-emerald-600 sm:max-w-6xl">
                <DialogHeader className="-mx-6 -mt-6 rounded-t-xl border-b border-emerald-100 bg-emerald-50 px-6 py-4 pr-12 dark:border-emerald-500/20 dark:bg-emerald-500/10">
                    <DialogTitle className="text-emerald-800 dark:text-emerald-200">
                        Bulk Edit Mode of Procurement
                    </DialogTitle>
                    <DialogDescription>
                        {itemNos.length} item{itemNos.length > 1 ? 's' : ''}:{' '}
                        {itemNos.join(', ')}
                    </DialogDescription>
                </DialogHeader>
                {disableInputs && (
                    <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-200">
                        <Lock className="mt-0.5 size-4" />
                        These items have a SUCCESSFUL bidding result with
                        post-procurement data. Editing them requires the Edit
                        Mode of Procurement permission.
                    </div>
                )}
                <div className="max-h-[60vh] overflow-auto rounded-lg border border-border">
                    <table className="w-full min-w-max text-xs">
                        <thead className="sticky top-0 bg-muted">
                            <tr>
                                <th className="w-44 px-2 py-2 text-left font-semibold">
                                    Mode of Procurement
                                </th>
                                {fields.map((f) => (
                                    <th
                                        key={f.key}
                                        className="px-2 py-2 text-left font-semibold whitespace-nowrap"
                                    >
                                        {f.label}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            <tr>
                                <td className="px-2 py-2">
                                    <div className="flex items-center gap-1">
                                        <select
                                            value={bulk.mode ?? ''}
                                            disabled={lockMode}
                                            aria-label="Mode of procurement"
                                            onChange={(e) => {
                                                const mode =
                                                    e.target.value === ''
                                                        ? null
                                                        : Number(
                                                              e.target.value,
                                                          );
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
                                            className={INPUT}
                                        >
                                            <option value="">
                                                Select Mode...
                                            </option>
                                            {modes.map((m) => (
                                                <option key={m.id} value={m.id}>
                                                    {m.name}
                                                </option>
                                            ))}
                                        </select>
                                        {showAdd && (
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    onChange({
                                                        mode: null,
                                                        values: {},
                                                        addForm: true,
                                                    })
                                                }
                                                aria-label="Add mode"
                                                title="Add Mode"
                                                disabled={disableInputs}
                                                className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg text-emerald-600 hover:bg-emerald-50"
                                            >
                                                <Plus className="size-4" />
                                            </button>
                                        )}
                                    </div>
                                </td>
                                {fields.map((f) => (
                                    <td key={f.key} className="px-2 py-2">
                                        <FieldInput
                                            field={f}
                                            value={bulk.values[f.key] ?? null}
                                            disabled={disableInputs}
                                            onChange={(v) =>
                                                onChange({
                                                    ...bulk,
                                                    values: {
                                                        ...bulk.values,
                                                        [f.key]: v ?? '',
                                                    },
                                                })
                                            }
                                        />
                                    </td>
                                ))}
                            </tr>
                        </tbody>
                    </table>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={onClose}>
                        Close
                    </Button>
                    <Button
                        onClick={confirm.request}
                        disabled={busy}
                        className="bg-emerald-600 text-white hover:bg-emerald-700"
                    >
                        {busy ? <Spinner /> : <Check />}
                        Apply
                    </Button>
                </DialogFooter>
                {confirm.dialog}
            </DialogContent>
        </Dialog>
    );
}

/** v1's Post Procurement tab, per item. */
function PostTab({
    eligible,
    posts,
    suppliers,
    forwarded,
    canForward,
    canEditMop,
    selected,
    onSelect,
    onChange,
    onBulk,
    onForward,
}: {
    eligible: Item[];
    posts: Record<string, Post>;
    suppliers: Props['suppliers'];
    forwarded: Props['forwarded'];
    canForward: string[];
    canEditMop: boolean;
    selected: string[];
    onSelect: (ids: string[]) => void;
    onChange: (
        id: string,
        key: keyof Post,
        value: string | number | null,
    ) => void;
    onBulk: () => void;
    onForward: (ids: string[]) => void;
}) {
    const selectable = eligible
        .map((i) => i.prItemID)
        .filter((id) => !forwarded[id]);
    const ready = selected.some((id) => canForward.includes(id));
    const done = selected.filter((id) => forwarded[id]).length;

    return (
        <div className="flex flex-col gap-6">
            {selected.length > 0 && (
                <SelectionBar
                    count={selected.length}
                    text="Click Edit to update post procurement data for all selected items"
                    onClear={() => onSelect([])}
                >
                    <Button
                        onClick={onBulk}
                        className="bg-emerald-600 text-white hover:bg-emerald-700"
                    >
                        <Pencil />
                        Edit
                    </Button>
                    {ready ? (
                        <Button
                            onClick={() => onForward(selected)}
                            className="bg-blue-600 text-white hover:bg-blue-700"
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
                                    <Button disabled variant="outline">
                                        <Lock />
                                        Forward to PMU
                                    </Button>
                                </span>
                            </TooltipTrigger>
                            <TooltipContent className="max-w-72">
                                <p className="mb-1 font-semibold">
                                    Select items and complete all required
                                    fields to forward:
                                </p>
                                <p>
                                    Resolution Award Number, Resolution Award
                                    Date, Notice of Award Number, Awarded
                                    Amount, Supplier.
                                </p>
                            </TooltipContent>
                        </Tooltip>
                    )}
                </SelectionBar>
            )}

            <section className="overflow-hidden rounded-xl border border-border bg-card shadow-md">
                <SectionTitle
                    title="Post Procurement Details"
                    text={`${eligible.length} item${eligible.length === 1 ? '' : 's'} available for post-procurement`}
                />
                <div className="max-h-[600px] overflow-auto">
                    <table className="w-full min-w-max text-xs">
                        <thead className="sticky top-0 z-10 bg-muted">
                            <tr>
                                <th className="w-10 px-2 py-3 text-center">
                                    <input
                                        type="checkbox"
                                        aria-label="Select all items"
                                        checked={
                                            selectable.length > 0 &&
                                            selectable.every((id) =>
                                                selected.includes(id),
                                            )
                                        }
                                        onChange={(e) =>
                                            onSelect(
                                                e.target.checked
                                                    ? selectable
                                                    : [],
                                            )
                                        }
                                        className="rounded border-border text-emerald-600"
                                    />
                                </th>
                                <th className="w-16 px-2 py-3 text-left font-semibold">
                                    No.
                                </th>
                                <th className="px-2 py-3 text-left font-semibold">
                                    Description
                                </th>
                                {POST_FIELDS.map((f) => (
                                    <th
                                        key={f.key}
                                        className={cn(
                                            'px-2 py-3 text-left font-semibold whitespace-nowrap',
                                            f.type === 'supplier' && 'w-72',
                                        )}
                                    >
                                        {f.label}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                            {eligible.length === 0 && (
                                <tr>
                                    <td
                                        colSpan={POST_FIELDS.length + 3}
                                        className="px-4 py-12 text-center text-muted-foreground"
                                    >
                                        No items found
                                    </td>
                                </tr>
                            )}
                            {eligible.map((item) => {
                                const id = item.prItemID;
                                const sent = forwarded[id];
                                const on = selected.includes(id);

                                return (
                                    <tr
                                        key={id}
                                        className={cn(
                                            sent &&
                                                'bg-blue-50 dark:bg-blue-900/20',
                                            on &&
                                                'bg-emerald-100 outline-2 outline-emerald-400 dark:bg-emerald-900/30',
                                        )}
                                    >
                                        <td className="px-2 py-2 text-center">
                                            {sent ? (
                                                <div className="flex flex-col items-center gap-0.5">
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
                                                            Forwarded to PMU:{' '}
                                                            {sent.at}
                                                        </TooltipContent>
                                                    </Tooltip>
                                                    {canEditMop && (
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                onForward([id])
                                                            }
                                                            aria-label="Edit forwarded date"
                                                            title="Edit forwarded date"
                                                            className="rounded p-0.5 text-blue-500 hover:bg-blue-100"
                                                        >
                                                            <Pencil className="size-3" />
                                                        </button>
                                                    )}
                                                </div>
                                            ) : (
                                                <input
                                                    type="checkbox"
                                                    aria-label={`Select item ${item.item_no ?? ''}`}
                                                    checked={on}
                                                    onChange={(e) =>
                                                        onSelect(
                                                            e.target.checked
                                                                ? [
                                                                      ...selected,
                                                                      id,
                                                                  ]
                                                                : selected.filter(
                                                                      (s) =>
                                                                          s !==
                                                                          id,
                                                                  ),
                                                        )
                                                    }
                                                    className="rounded border-border text-emerald-600"
                                                />
                                            )}
                                        </td>
                                        <td className="px-2 py-2 whitespace-nowrap">
                                            {item.item_no}
                                        </td>
                                        <td className="px-2 py-2">
                                            {item.description}
                                        </td>
                                        {POST_FIELDS.map((f) => (
                                            <td
                                                key={f.key}
                                                className="px-2 py-2"
                                            >
                                                <PostInput
                                                    field={f}
                                                    value={
                                                        posts[id]?.[f.key] ??
                                                        null
                                                    }
                                                    suppliers={suppliers}
                                                    onChange={(v) =>
                                                        onChange(id, f.key, v)
                                                    }
                                                />
                                            </td>
                                        ))}
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </section>
        </div>
    );
}
