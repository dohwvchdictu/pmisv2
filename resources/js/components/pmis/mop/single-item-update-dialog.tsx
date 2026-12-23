import type { Page as InertiaPage } from '@inertiajs/core';
import { router } from '@inertiajs/react';
import {
    IconArrowRight as ArrowRight,
    IconCheck as Check,
    IconCircleCheck as CircleCheck,
    IconLock as Lock,
    IconPencil as Pencil,
    IconPlus as Plus,
    IconX as X,
} from '@tabler/icons-react';
import { useState } from 'react';
import { DiscardChangesDialog } from '@/components/pmis/discard-changes-dialog';
import type { Post } from '@/components/pmis/mop-shared';
import {
    FORM_INPUT,
    ForwardManyDialog,
    Header,
    SectionTitle,
    Stepper,
    toast,
} from '@/components/pmis/mop-shared';
import { ASK, failed } from '@/components/pmis/mop/item-update-dialog';
import type { ItemUpdateData } from '@/components/pmis/mop/item-update-dialog';
import {
    HistoryButton,
    HistoryDialog,
    HistoryListDialog,
    LockNote,
    PostFields,
    RoundFields,
} from '@/components/pmis/mop/round-form';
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
import type { MopRow } from '@/lib/mop-rules';
import {
    abcThresholdError,
    canAddItemMode,
    hasValue,
    itemHasSchedule,
    itemPostEligible,
    newRow,
    postAvailable,
    postRequiredFields,
} from '@/lib/mop-rules';
import { cn } from '@/lib/utils';

type Props = ItemUpdateData;

/** The six award fields v1's Forward to PMU needs (openForwardModal()). */
const FORWARD_KEYS = [
    'resolution_award_number',
    'resolution_award_date',
    'notice_of_award_number',
    'notice_of_award',
    'awarded_amount',
    'supplier_id',
] as const;

/**
 * Update per Item for a PR with ONE item (user, 2026-12-10): the same
 * single-card layout as Update per Lot, saving through the Per Item endpoints
 * (mop_item, post_procurements by item, item stages). PRs with several items
 * keep ItemUpdateDialog (selection, Bulk Edit, paging).
 */
export function SingleItemUpdateDialog({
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
    const prItemID = props.items[0]?.prItemID ?? '';

    const [saved, setSaved] = useState<Props>(props);
    const [rows, setRows] = useState<MopRow[]>(props.items[0]?.modes ?? []);
    const [post, setPost] = useState<Post | undefined>(props.posts[prItemID]);

    const item = saved.items[0];
    const savedPost = saved.posts[prItemID];
    const savedRows = item?.modes ?? [];
    const current = rows.at(-1);
    const currentIndex = rows.length - 1;
    const savedCurrent = savedRows.find((r) => r.uid === current?.uid);

    // From the SAVED state (v1 wire:model.defer: nothing reacts until saved).
    const isPostAvailable = postAvailable(savedRows, procurement.abc);
    const eligible = !!current && itemPostEligible(current);
    const hasPostData =
        !!savedRows.at(-1) &&
        itemPostEligible(savedRows.at(-1) as MopRow) &&
        Object.values(savedPost ?? {}).some((v) => hasValue(v));
    const forwardedAs = saved.forwarded[prItemID];
    const canForward =
        !!savedPost && FORWARD_KEYS.every((k) => hasValue(savedPost[k]));

    const [tab, setTab] = useState<1 | 2>(() =>
        postAvailable(props.items[0]?.modes ?? [], procurement.abc) &&
        !abcThresholdError(
            props.items[0]?.modes ?? [],
            procurement.abc,
            procurement.pr_number ?? 'this PR',
        )
            ? 2
            : 1,
    );
    const [showHistory, setShowHistory] = useState(false);
    /** The history round open in Edit History Record (v1 pencil). */
    const [editingUid, setEditingUid] = useState<string | null>(null);
    const [forwarding, setForwarding] = useState(false);
    const [busy, setBusy] = useState(false);

    const refresh = (next: InertiaPage) => {
        const p = (next.props as unknown as { update: Props }).update;
        setSaved(p);
        setRows(p.items[0]?.modes ?? []);
        setPost(p.posts[prItemID]);

        return p;
    };

    const send = (
        method: 'put' | 'post',
        url: string,
        payload: Record<string, unknown>,
        onDone?: () => void,
    ) =>
        router[method](url, payload as never, {
            preserveScroll: true,
            onStart: () => setBusy(true),
            onFinish: () => setBusy(false),
            onSuccess: (next) => {
                refresh(next);
                onDone?.();
            },
            onError: failed,
        });

    const saveModes = (
        list: MopRow[],
        editingUid: string | null,
        onDone?: () => void,
    ) =>
        send(
            'put',
            `${base}/modes`,
            {
                items: [{ prItemID, modes: list }],
                editing_uid: editingUid,
            },
            onDone,
        );

    const goToPost = () => {
        if (!isPostAvailable) {
            toast(
                'Cannot Access Post Tab',
                'Please complete the Mode of Procurement details first. A SUCCESSFUL bidding result or complete SVP data is required.',
                'warning',
            );

            return;
        }
        const error = abcThresholdError(
            rows,
            procurement.abc,
            procurement.pr_number ?? 'this PR',
        );
        if (error) {
            toast('Validation Error!', error);

            return;
        }
        setTab(2);
    };

    const save = () => {
        if (tab === 2) {
            if (eligible && post) {
                send('put', `${base}/post`, { posts: { [prItemID]: post } });
            }

            return;
        }
        saveModes(rows, null);
    };

    const update = (field: string, value: string | number | null) =>
        setRows((list) =>
            list.map((r, i) =>
                i === currentIndex ? { ...r, [field]: value } : r,
            ),
        );

    const isInitial =
        current?.mode_of_procurement_id === 1 && current.id !== null;
    const history = rows
        .map((row) => row)
        .slice(0, -1)
        .reverse();
    const modeName = (id: number | null) =>
        modes.find((m) => m.id === id)?.name ?? 'Unknown Mode';
    const canAdd =
        !!savedCurrent &&
        rows.length === savedRows.length &&
        canAddItemMode(savedCurrent, hasPostData);
    const disableSelect =
        !!current &&
        (itemHasSchedule(current) || current.mode_of_procurement_id === 1);
    const disableInputs = hasPostData && !canEditMop;
    const required = current
        ? postRequiredFields(current.mode_of_procurement_id, procurement.abc)
        : [];
    const unsaved = !!current && current.id === null && rows.length > 1;
    const editingRow = editingUid
        ? rows.find((r) => r.uid === editingUid)
        : undefined;

    // Unsaved changes: against the saved state the list just sent (props).
    const [confirmingClose, setConfirmingClose] = useState(false);
    const dirty =
        JSON.stringify(rows) !== JSON.stringify(props.items[0]?.modes) ||
        JSON.stringify(post) !== JSON.stringify(props.posts[prItemID]);
    const requestCancel = () => (dirty ? setConfirmingClose(true) : onClose());

    return (
        <Dialog open onOpenChange={(open) => !open && requestCancel()}>
            <DialogContent className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-6xl">
                <DialogHeader className="sr-only">
                    <DialogTitle>
                        Update Mode of Procurement - Per Item
                    </DialogTitle>
                    <DialogDescription>
                        PR Number: {procurement.pr_number ?? 'N/A'}
                    </DialogDescription>
                </DialogHeader>
                <div className="shrink-0 border-b shadow-xs">
                    <Header
                        flat
                        procurement={procurement}
                        canView={can('view_procurement')}
                    />
                    <Stepper
                        flat
                        tab={tab}
                        postAvailable={isPostAvailable}
                        onTab={(t) => (t === 1 ? setTab(1) : goToPost())}
                    />
                </div>

                <div
                    key={tab}
                    className="pmis-scrollbar min-h-0 flex-1 space-y-3 overflow-y-auto bg-muted/30 p-4"
                >
                    {item && (
                        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 text-sm shadow-xs">
                            <span className="font-bold text-foreground tabular-nums">
                                #{item.item_no}
                            </span>
                            <span
                                className="min-w-0 flex-1 truncate"
                                title={item.description ?? ''}
                            >
                                {item.description}
                            </span>
                            <span className="shrink-0 font-semibold">
                                ₱
                                {item.amount.toLocaleString('en-PH', {
                                    minimumFractionDigits: 2,
                                    maximumFractionDigits: 2,
                                })}
                            </span>
                        </div>
                    )}

                    {tab === 1 ? (
                        <>
                            {!current && (
                                <p className="rounded-xl border border-border bg-card px-4 py-6 text-center text-sm text-muted-foreground shadow-xs">
                                    This procurement request has no items to
                                    display.
                                </p>
                            )}

                            {current && !isInitial && disableInputs && (
                                <LockNote>
                                    This item has post-procurement data. Editing
                                    its Mode of Procurement requires the Edit
                                    Mode of Procurement permission.
                                </LockNote>
                            )}

                            {current && !isInitial && (
                                <section className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
                                    <div className="border-b border-emerald-500 bg-gradient-to-r from-emerald-50 to-emerald-100 px-4 py-4 dark:border-emerald-600 dark:from-emerald-900/30 dark:to-emerald-900/20">
                                        <div className="mb-1 flex items-center justify-between gap-4">
                                            <label
                                                htmlFor={`mode-${current.uid}`}
                                                className="text-xs font-semibold tracking-wide text-emerald-800 uppercase dark:text-emerald-300"
                                            >
                                                Mode of Procurement
                                            </label>
                                            <div className="flex items-center gap-2">
                                                {unsaved && (
                                                    <Button
                                                        type="button"
                                                        variant="outline"
                                                        size="sm"
                                                        onClick={() =>
                                                            setRows((list) =>
                                                                list.slice(
                                                                    0,
                                                                    -1,
                                                                ),
                                                            )
                                                        }
                                                        className="text-red-600 hover:bg-red-50"
                                                    >
                                                        <X />
                                                        Remove
                                                    </Button>
                                                )}
                                                {history.length > 0 && (
                                                    <HistoryButton
                                                        count={history.length}
                                                        label="History"
                                                        onClick={() =>
                                                            setShowHistory(true)
                                                        }
                                                    />
                                                )}
                                            </div>
                                        </div>
                                        <select
                                            id={`mode-${current.uid}`}
                                            value={
                                                current.mode_of_procurement_id ??
                                                ''
                                            }
                                            disabled={disableSelect}
                                            onChange={(e) =>
                                                update(
                                                    'mode_of_procurement_id',
                                                    e.target.value === ''
                                                        ? null
                                                        : Number(
                                                              e.target.value,
                                                          ),
                                                )
                                            }
                                            className={cn(
                                                FORM_INPUT,
                                                'border-emerald-300 bg-card text-base font-semibold shadow-xs',
                                            )}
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
                                    </div>
                                    <div className="space-y-4 p-4">
                                        {required.length > 0 &&
                                            current.id !== null &&
                                            current.mode_of_procurement_id ===
                                                savedCurrent?.mode_of_procurement_id && (
                                                <p className="text-xs text-muted-foreground">
                                                    <span className="font-semibold text-red-500">
                                                        *
                                                    </span>{' '}
                                                    Needed to unlock Post
                                                    Procurement. Not required to
                                                    save: fill in what you have
                                                    now.
                                                </p>
                                            )}
                                        <RoundFields
                                            hideSelect
                                            requiredKeys={required}
                                            savedMode={
                                                savedCurrent?.mode_of_procurement_id ??
                                                null
                                            }
                                            row={current}
                                            abc={procurement.abc}
                                            modes={modes}
                                            disableSelect={disableSelect}
                                            disableInputs={disableInputs}
                                            lockResult={false}
                                            onChange={update}
                                        />
                                    </div>
                                </section>
                            )}

                            {current &&
                                (canAdd ||
                                    (isInitial && history.length > 0)) && (
                                    <div className="flex items-center justify-end gap-3">
                                        {isInitial && history.length > 0 && (
                                            <HistoryButton
                                                count={history.length}
                                                label="History"
                                                onClick={() =>
                                                    setShowHistory(true)
                                                }
                                            />
                                        )}
                                        {canAdd && (
                                            <Button
                                                type="button"
                                                variant="outline"
                                                onClick={() =>
                                                    setRows((list) => [
                                                        ...list,
                                                        newRow(list.length + 1),
                                                    ])
                                                }
                                                className="border-emerald-300 bg-card text-emerald-700 hover:bg-emerald-50"
                                            >
                                                <Plus />
                                                Add Mode of Procurement
                                            </Button>
                                        )}
                                    </div>
                                )}
                        </>
                    ) : eligible && post ? (
                        <section className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
                            <SectionTitle
                                title="Post-Procurement Data"
                                text="Award information and supplier details"
                            >
                                {forwardedAs ? (
                                    <div className="flex items-center gap-2">
                                        <div className="flex items-center gap-2 rounded-lg border border-blue-300 bg-blue-100 px-3 py-1.5 dark:border-blue-600 dark:bg-blue-900/40">
                                            <CircleCheck className="size-4 text-blue-600" />
                                            <div className="leading-tight">
                                                <span className="text-xs font-semibold text-blue-700 dark:text-blue-300">
                                                    Forwarded to PMU
                                                </span>
                                                <span className="block text-xs text-blue-600 dark:text-blue-400">
                                                    {forwardedAs.at}
                                                </span>
                                            </div>
                                        </div>
                                        {canEditMop && (
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                onClick={() =>
                                                    setForwarding(true)
                                                }
                                                aria-label="Edit forwarded date"
                                                title="Edit forwarded date"
                                            >
                                                <Pencil className="text-blue-600" />
                                            </Button>
                                        )}
                                    </div>
                                ) : canForward ? (
                                    <Button
                                        onClick={() => setForwarding(true)}
                                        className="bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-700"
                                    >
                                        <ArrowRight />
                                        Forward to PMU
                                    </Button>
                                ) : (
                                    <Tooltip>
                                        <TooltipTrigger asChild>
                                            <span tabIndex={0}>
                                                <Button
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
                                                Save these fields to forward:
                                            </p>
                                            <p>
                                                Resolution Award Number,
                                                Resolution Award Date, Notice of
                                                Award Number, Notice of Award
                                                Date, Awarded Amount, Supplier.
                                            </p>
                                        </TooltipContent>
                                    </Tooltip>
                                )}
                            </SectionTitle>
                            <div className="space-y-4 p-4">
                                {!forwardedAs && !canForward && (
                                    <p className="text-xs text-muted-foreground">
                                        <span className="font-semibold text-red-500">
                                            *
                                        </span>{' '}
                                        Needed to forward to PMU. Not required
                                        to save: fill in what you have now.
                                    </p>
                                )}
                                <PostFields
                                    data={post}
                                    disabled={false}
                                    suppliers={suppliers}
                                    idPrefix="post"
                                    marks={!forwardedAs}
                                    onChange={(key, value) =>
                                        setPost({
                                            ...post,
                                            [key]: value,
                                        } as Post)
                                    }
                                />
                            </div>
                        </section>
                    ) : (
                        <p className="rounded-xl border border-border bg-card px-4 py-6 text-center text-sm text-muted-foreground shadow-xs">
                            This item is not ready for post-procurement: a
                            SUCCESSFUL bidding result or complete SVP data is
                            required.
                        </p>
                    )}
                </div>

                <DialogFooter className="shrink-0 border-t border-border p-3">
                    <Button variant="secondary" onClick={requestCancel}>
                        Cancel
                    </Button>
                    <Button
                        onClick={save}
                        disabled={busy}
                        className="bg-primary text-primary-foreground hover:bg-primary/90"
                    >
                        {busy ? <Spinner /> : <Check />}
                        Save
                    </Button>
                </DialogFooter>

                {forwarding && (
                    <ForwardManyDialog
                        subtitle={`PR Number: ${procurement.pr_number ?? 'N/A'}`}
                        initial={forwardedAs?.input ?? saved.now}
                        forwardedCount={forwardedAs ? 1 : 0}
                        pendingCount={forwardedAs ? 0 : 1}
                        busy={busy}
                        ask={ASK.forward}
                        onClose={() => setForwarding(false)}
                        onConfirm={(at) =>
                            send(
                                'post',
                                `${base}/forward`,
                                {
                                    items: [prItemID],
                                    actual_date_forwarded: at,
                                },
                                () => setForwarding(false),
                            )
                        }
                    />
                )}

                {showHistory && (
                    <HistoryListDialog
                        title="Mode of Procurement History"
                        description={`Item #${item?.item_no ?? ''} · ${item?.description ?? ''}`}
                        rows={rows.slice(0, -1)}
                        abc={procurement.abc}
                        modes={modes}
                        canEditMop={canEditMop}
                        onEdit={setEditingUid}
                        onClose={() => setShowHistory(false)}
                    />
                )}

                {editingRow && (
                    <HistoryDialog
                        row={editingRow}
                        modeName={modeName(editingRow.mode_of_procurement_id)}
                        locked={
                            editingRow.bidding_result === 'SUCCESSFUL' &&
                            hasPostData &&
                            !canEditMop
                        }
                        saving={busy}
                        onClose={() => setEditingUid(null)}
                        onSave={(row) =>
                            saveModes(
                                rows.map((r) => (r.uid === row.uid ? row : r)),
                                row.uid,
                                () => setEditingUid(null),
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
