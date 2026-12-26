import { pickable } from '@/lib/pickable';
import { ModalFooter } from '@/components/pmis/modal-frame';
import { router, useForm } from '@inertiajs/react';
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
import type { MopProcurement, Post } from '@/components/pmis/mop-shared';
import {
    errorToast,
    FORM_INPUT,
    ForwardDialog,
    Header,
    SectionTitle,
    Stepper,
    toast,
} from '@/components/pmis/mop-shared';
import { DiscardChangesDialog } from '@/components/pmis/discard-changes-dialog';
import {
    HistoryButton,
    HistoryDialog,
    HistoryListDialog,
    LockNote,
    PostFields,
    RoundFields,
} from '@/components/pmis/mop/round-form';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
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
    canAddRebid,
    hasSchedule,
    newRow,
    postAvailable,
    postRequiredFields,
} from '@/lib/mop-rules';
import { cn } from '@/lib/utils';

/** The list's `update` prop for a Per Lot PR (App\Support\Mop\LotData::page()). */
export type LotUpdateData = {
    type: 'perLot';
    procurement: MopProcurement;
    rows: MopRow[];
    post: Post;
    hasPost: boolean;
    canForward: boolean;
    forwarded: boolean;
    forwardedAt: string | null;
    /** The NOA number is locked for this user (forwarded to PMU). */
    noaLocked: boolean;
    forwardDefault: string;
    modes: { id: number; name: string; active?: boolean }[];
    suppliers: { id: number; name: string; active?: boolean }[];
};

type Props = LotUpdateData;

/** The fresh `update` prop after a save (the list re-renders with it). */
const updated = (page: { props: unknown }): LotUpdateData =>
    (page.props as { update: LotUpdateData }).update;

/**
 * v1 ModeOfProcurementPerLotPage, as a modal over the Mode of Procurement
 * list (?update=procID; user, 2026-12-10). Saves return to the list with the
 * modal still open, so `data` is always the saved state.
 */
export function LotUpdateDialog({
    data: props,
    onClose,
}: {
    data: LotUpdateData;
    onClose: () => void;
}) {
    const { procurement, modes, suppliers } = props;
    const can = useCan();
    const canEditMop = can('edit_mode::of::procurement');
    const [rows, setRows] = useState<MopRow[]>(props.rows);
    // Opens on Post Procurement when it is already active (same checks as the
    // step 2 button); otherwise on Mode of Procurement.
    const [tab, setTab] = useState<1 | 2>(() =>
        postAvailable(props.rows, procurement.abc) &&
        !abcThresholdError(
            props.rows,
            procurement.abc,
            procurement.pr_number ?? 'this PR',
        )
            ? 2
            : 1,
    );
    const [showHistory, setShowHistory] = useState(false);
    const [editing, setEditing] = useState<number | null>(null);
    const [forwarding, setForwarding] = useState(false);
    const [saving, setSaving] = useState(false);
    const post = useForm<Post>(props.post);
    // What may be added or opened follows the SAVED state (v1 wire:model.defer:
    // nothing reacts to a field until it is saved), not the unsaved edits.
    const isPostAvailable = postAvailable(props.rows, procurement.abc);
    const savedCurrent = props.rows.find((r) => r.uid === rows.at(-1)?.uid);
    const canAdd =
        !!savedCurrent &&
        rows.length === props.rows.length &&
        canAddRebid(savedCurrent, isPostAvailable);
    const base = `/mode-of-procurement/${procurement.procID}/update-per-lot`;

    const saveModes = (
        list: MopRow[],
        editingIndex: number | null,
        onDone?: () => void,
    ) =>
        router.put(
            `${base}/modes`,
            { rows: list, editing_index: editingIndex },
            {
                preserveScroll: true,
                onStart: () => setSaving(true),
                onFinish: () => setSaving(false),
                onSuccess: (page) => {
                    setRows(updated(page).rows);
                    onDone?.();
                },
                onError: errorToast,
            },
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
            post.put(`${base}/post`, {
                preserveScroll: true,
                onError: errorToast,
                onSuccess: (page) => post.setDefaults(updated(page).post),
            });

            return;
        }
        saveModes(rows, null);
    };

    const update = (
        index: number,
        field: string,
        value: string | number | null,
    ) =>
        setRows((list) =>
            list.map((r, i) => (i === index ? { ...r, [field]: value } : r)),
        );

    const current = rows.at(-1);
    const currentIndex = rows.length - 1;
    // The initial mode (1, for BAC decision) has no schedule fields: only the
    // Add Mode of Procurement button is shown for it (user, 2026-12-11).
    // A mode just added with Add and not saved yet: Remove drops it (as the
    // single-item modal; user, 2026-12-11).
    const unsaved = !!current && current.id === null && rows.length > 1;
    const isInitial =
        current?.mode_of_procurement_id === 1 && current.id !== null;
    const history = rows
        .map((row, index) => ({ row, index }))
        .slice(0, -1)
        .reverse();
    // Why the mode card's inputs are greyed out (v1's rule, unchanged), shown
    // as a note (user, 2026-12-11).
    const lockReason =
        canEditMop || (!props.hasPost && !props.forwarded)
            ? null
            : props.forwarded
              ? 'This PR has been forwarded to PMU.'
              : 'This PR has post-procurement data.';
    const lockedByPost = (row: MopRow) =>
        row.bidding_result === 'SUCCESSFUL' && props.hasPost && !canEditMop;
    const modeName = (id: number | null) =>
        modes.find((m) => m.id === id)?.name ?? 'Unknown Mode';

    // Unsaved changes: against the saved state the list just sent (props),
    // so Cancel right after a good save closes without asking.
    const [confirmingClose, setConfirmingClose] = useState(false);
    const dirty =
        JSON.stringify(rows) !== JSON.stringify(props.rows) || post.isDirty;
    const requestCancel = () => (dirty ? setConfirmingClose(true) : onClose());

    return (
        <Dialog open onOpenChange={(open) => !open && requestCancel()}>
            <DialogContent className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden border-t-2 border-t-emerald-600 p-0 sm:max-w-6xl">
                <div className="shrink-0 border-b shadow-xs">
                    <Header procurement={procurement} type="Per Lot" />

                    <Stepper
                        flat
                        tab={tab}
                        postAvailable={isPostAvailable}
                        onTab={(t) => (t === 1 ? setTab(1) : goToPost())}
                    />
                </div>

                <div
                    key={tab}
                    className="pmis-scrollbar min-h-0 flex-1 overflow-y-auto bg-muted/30 p-4"
                >
                    {tab === 1 ? (
                        <div className="space-y-3">
                            {!current && (
                                <p className="rounded-xl border border-border bg-card px-4 py-6 text-center text-sm text-muted-foreground shadow-xs">
                                    No items available
                                </p>
                            )}

                            {current && !isInitial && lockReason && (
                                <LockNote>
                                    {lockReason} Editing its Mode of Procurement
                                    requires the Edit Mode of Procurement
                                    permission.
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
                                        <div>
                                            <select
                                                id={`mode-${current.uid}`}
                                                value={
                                                    current.mode_of_procurement_id ??
                                                    ''
                                                }
                                                disabled={
                                                    hasSchedule(current) ||
                                                    current.uid === 'MOP-1-1' ||
                                                    (props.forwarded &&
                                                        !canEditMop)
                                                }
                                                onChange={(e) =>
                                                    update(
                                                        currentIndex,
                                                        'mode_of_procurement_id',
                                                        e.target.value === ''
                                                            ? null
                                                            : Number(
                                                                  e.target
                                                                      .value,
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
                                                {pickable(
                                                    modes,
                                                    (m) => m.id,
                                                    current.mode_of_procurement_id,
                                                ).map((m) => (
                                                    <option
                                                        key={m.id}
                                                        value={m.id}
                                                    >
                                                        {m.name}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                    </div>
                                    <div className="space-y-4 p-4">
                                        {postRequiredFields(
                                            current.mode_of_procurement_id,
                                            procurement.abc,
                                        ).length > 0 &&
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
                                            savedMode={
                                                savedCurrent?.mode_of_procurement_id ??
                                                null
                                            }
                                            requiredKeys={postRequiredFields(
                                                current.mode_of_procurement_id,
                                                procurement.abc,
                                            )}
                                            row={current}
                                            abc={procurement.abc}
                                            modes={modes}
                                            disableSelect={
                                                hasSchedule(current) ||
                                                current.uid === 'MOP-1-1' ||
                                                (props.forwarded && !canEditMop)
                                            }
                                            disableInputs={
                                                (props.hasPost &&
                                                    !canEditMop) ||
                                                (props.forwarded && !canEditMop)
                                            }
                                            lockResult={lockedByPost(current)}
                                            onChange={(field, value) =>
                                                update(
                                                    currentIndex,
                                                    field,
                                                    value,
                                                )
                                            }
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
                        </div>
                    ) : (
                        <PostTab
                            form={post}
                            suppliers={suppliers}
                            disabled={props.forwarded && !canEditMop}
                            forwarded={props.forwarded}
                            forwardedAt={props.forwardedAt}
                            canForward={props.canForward}
                            canEditMop={canEditMop}
                            noaLocked={props.noaLocked}
                            onForward={() => setForwarding(true)}
                        />
                    )}
                </div>

                <ModalFooter>
                    <Button variant="outline" onClick={requestCancel}>
                        Cancel
                    </Button>
                    <Button
                        onClick={save}
                        disabled={saving || post.processing}
                        className="bg-primary text-primary-foreground hover:bg-primary/90"
                    >
                        {saving || post.processing ? <Spinner /> : <Check />}
                        Save
                    </Button>
                </ModalFooter>

                {showHistory && (
                    <HistoryListDialog
                        title="Mode of Procurement History"
                        description={`PR Number: ${procurement.pr_number ?? 'N/A'}`}
                        rows={rows.slice(0, -1)}
                        abc={procurement.abc}
                        modes={modes}
                        canEditMop={canEditMop}
                        onEdit={(uid) => {
                            const index = rows.findIndex((r) => r.uid === uid);
                            const row = rows[index];
                            if (!row) {
                                return;
                            }
                            if (lockedByPost(row)) {
                                toast(
                                    'Permission Denied',
                                    'Cannot edit SUCCESSFUL bidding records when post-procurement data exists. This requires special permission.',
                                );

                                return;
                            }
                            setEditing(index);
                        }}
                        onClose={() => setShowHistory(false)}
                    />
                )}

                {editing !== null && rows[editing] && (
                    <HistoryDialog
                        row={rows[editing]}
                        modeName={modeName(
                            rows[editing]?.mode_of_procurement_id ?? null,
                        )}
                        locked={lockedByPost(rows[editing])}
                        saving={saving}
                        onClose={() => setEditing(null)}
                        onSave={(row) =>
                            saveModes(
                                rows.map((r, i) => (i === editing ? row : r)),
                                editing,
                                () => setEditing(null),
                            )
                        }
                    />
                )}

                {forwarding && (
                    <ForwardDialog
                        url={`${base}/forward`}
                        prNumber={procurement.pr_number}
                        initial={props.forwardDefault}
                        onClose={() => setForwarding(false)}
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

/** v1's Post Procurement tab. */
function PostTab({
    form,
    suppliers,
    disabled,
    forwarded,
    forwardedAt,
    canForward,
    canEditMop,
    noaLocked,
    onForward,
}: {
    form: ReturnType<typeof useForm<Post>>;
    suppliers: Props['suppliers'];
    disabled: boolean;
    forwarded: boolean;
    forwardedAt: string | null;
    canForward: boolean;
    canEditMop: boolean;
    noaLocked: boolean;
    onForward: () => void;
}) {
    const { data, setData } = form;

    return (
        <section className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
            <SectionTitle
                title="Post-Procurement Data"
                text="Award information and supplier details"
            >
                {forwarded ? (
                    <div className="flex items-center gap-2">
                        <div className="flex items-center gap-2 rounded-lg border border-blue-300 bg-blue-100 px-3 py-1.5 dark:border-blue-600 dark:bg-blue-900/40">
                            <CircleCheck className="size-4 text-blue-600" />
                            <div className="leading-tight">
                                <span className="text-xs font-semibold text-blue-700 dark:text-blue-300">
                                    Forwarded to PMU
                                </span>
                                {forwardedAt && (
                                    <span className="block text-xs text-blue-600 dark:text-blue-400">
                                        {forwardedAt}
                                    </span>
                                )}
                            </div>
                        </div>
                        {canEditMop && (
                            <Button
                                variant="ghost"
                                size="icon"
                                onClick={onForward}
                                aria-label="Edit forwarded date"
                                title="Edit forwarded date"
                            >
                                <Pencil className="text-blue-600" />
                            </Button>
                        )}
                    </div>
                ) : canForward ? (
                    <Button
                        onClick={onForward}
                        className="bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-700"
                    >
                        <ArrowRight />
                        Forward to PMU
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
                                Complete all required fields to forward:
                            </p>
                            <p>
                                Resolution Award Number, Resolution Award Date,
                                Notice of Award Number, Notice of Award Date,
                                Awarded Amount, Supplier, Date Receipt of
                                Supplier (NOA).
                            </p>
                        </TooltipContent>
                    </Tooltip>
                )}
            </SectionTitle>
            <div className="space-y-4 p-4">
                {disabled && (
                    <LockNote>
                        This PR has been forwarded to PMU. Editing its award
                        details requires the Edit Mode of Procurement
                        permission.
                    </LockNote>
                )}
                {!forwarded && !canForward && (
                    <p className="text-xs text-muted-foreground">
                        <span className="font-semibold text-red-500">*</span>{' '}
                        Needed to forward to PMU. Not required to save: fill in
                        what you have now.
                    </p>
                )}

                <PostFields
                    data={data}
                    disabled={disabled}
                    suppliers={suppliers}
                    idPrefix="post"
                    marks
                    lockNoa={noaLocked}
                    onChange={(key, value) => setData(key, value as never)}
                />
            </div>
        </section>
    );
}
