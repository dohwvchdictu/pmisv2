import { router, useForm } from '@inertiajs/react';
import {
    ArrowRight,
    Check,
    ChevronDown,
    ChevronRight,
    CircleCheck,
    Lock,
    Pencil,
    Plus,
} from 'lucide-react';
import { useState } from 'react';
import type { MopProcurement, Post } from '@/components/pmis/mop-shared';
import {
    errorToast,
    FIELDS,
    FieldInput,
    fieldShown,
    ForwardDialog,
    Header,
    HistoryDialog,
    INPUT,
    money,
    POST_FIELDS,
    SectionTitle,
    Stepper,
    toast,
} from '@/components/pmis/mop-shared';
import { DiscardChangesDialog } from '@/components/pmis/discard-changes-dialog';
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
    canAddRebid,
    hasSchedule,
    newRow,
    postAvailable,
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
    forwardDefault: string;
    modes: { id: number; name: string }[];
    suppliers: { id: number; name: string }[];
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
    const [tab, setTab] = useState<1 | 2>(1);
    const [showHistory, setShowHistory] = useState(false);
    const [editing, setEditing] = useState<number | null>(null);
    const [forwarding, setForwarding] = useState(false);
    const [saving, setSaving] = useState(false);
    const post = useForm<Post>(props.post);
    const isPostAvailable = postAvailable(rows, procurement.abc);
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
    const lockedByPost = (row: MopRow) =>
        row.bidding_result === 'SUCCESSFUL' && props.hasPost && !canEditMop;

    // Unsaved changes: against the saved state the list just sent (props),
    // so Cancel right after a good save closes without asking.
    const [confirmingClose, setConfirmingClose] = useState(false);
    const dirty =
        JSON.stringify(rows) !== JSON.stringify(props.rows) || post.isDirty;
    const requestCancel = () => (dirty ? setConfirmingClose(true) : onClose());

    return (
        <Dialog open onOpenChange={(open) => !open && requestCancel()}>
            <DialogContent className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(110rem,96vw)]">
                <DialogHeader className="sr-only">
                    <DialogTitle>Update Mode of Procurement</DialogTitle>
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
                        onTab={(t) => (t === 1 ? setTab(1) : goToPost())}
                    />
                </div>

                <div
                    key={tab}
                    className="pmis-scrollbar min-h-0 flex-1 overflow-y-auto p-4"
                >
                    {tab === 1 ? (
                        <section className="overflow-hidden rounded-xl border border-border bg-card shadow-md">
                            <SectionTitle
                                title="Mode of Procurement Details"
                                text="Manage procurement methods and bidding information"
                            />
                            <div className="max-h-[60vh] overflow-auto">
                                <table className="w-full min-w-max text-xs">
                                    <thead className="sticky top-0 z-10 bg-muted">
                                        <tr>
                                            <th className="w-12 px-2 py-3" />
                                            <th className="w-16 px-2 py-3" />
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
                                        {rows.length === 0 && (
                                            <tr>
                                                <td
                                                    colSpan={FIELDS.length + 3}
                                                    className="px-2 py-8 text-center text-muted-foreground"
                                                >
                                                    No items available
                                                </td>
                                            </tr>
                                        )}
                                        {[...rows]
                                            .map((row, index) => ({
                                                row,
                                                index,
                                            }))
                                            .reverse()
                                            .map(({ row, index }, position) => {
                                                const isCurrent =
                                                    position === 0;
                                                if (
                                                    !isCurrent &&
                                                    !showHistory
                                                ) {
                                                    return null;
                                                }
                                                const mode =
                                                    row.mode_of_procurement_id;
                                                const saved = row.id !== null;
                                                const disableSelect =
                                                    !isCurrent ||
                                                    hasSchedule(row) ||
                                                    row.uid === 'MOP-1-1' ||
                                                    (props.forwarded &&
                                                        !canEditMop);
                                                const disableInputs =
                                                    !isCurrent ||
                                                    (props.hasPost &&
                                                        !canEditMop) ||
                                                    (props.forwarded &&
                                                        !canEditMop);

                                                return (
                                                    <tr
                                                        key={row.uid}
                                                        className={cn(
                                                            !isCurrent &&
                                                                'bg-amber-50 dark:bg-amber-900/10',
                                                        )}
                                                    >
                                                        <td className="px-2 py-2 text-center">
                                                            {isCurrent &&
                                                            row.uid !==
                                                                'MOP-1-1' ? (
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        setShowHistory(
                                                                            (
                                                                                s,
                                                                            ) =>
                                                                                !s,
                                                                        )
                                                                    }
                                                                    aria-expanded={
                                                                        showHistory
                                                                    }
                                                                    aria-label="Toggle history"
                                                                    title="Toggle History"
                                                                    className={cn(
                                                                        'rounded p-1',
                                                                        showHistory
                                                                            ? 'bg-emerald-100 text-emerald-600'
                                                                            : 'text-muted-foreground hover:bg-emerald-100',
                                                                    )}
                                                                >
                                                                    {showHistory ? (
                                                                        <ChevronDown className="size-4" />
                                                                    ) : (
                                                                        <ChevronRight className="size-4" />
                                                                    )}
                                                                </button>
                                                            ) : !isCurrent ? (
                                                                <span className="text-muted-foreground italic">
                                                                    History
                                                                </span>
                                                            ) : null}
                                                        </td>
                                                        <td className="px-2 py-2 text-center">
                                                            {isCurrent &&
                                                                current &&
                                                                canAddRebid(
                                                                    current,
                                                                    isPostAvailable,
                                                                ) && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() =>
                                                                            setRows(
                                                                                (
                                                                                    list,
                                                                                ) => [
                                                                                    ...list,
                                                                                    newRow(
                                                                                        list.length +
                                                                                            1,
                                                                                    ),
                                                                                ],
                                                                            )
                                                                        }
                                                                        aria-label="Add new procurement row"
                                                                        title="Add New Row"
                                                                        className="inline-flex size-7 items-center justify-center rounded-lg text-emerald-600 hover:bg-emerald-50"
                                                                    >
                                                                        <Plus className="size-4" />
                                                                    </button>
                                                                )}
                                                            {!isCurrent &&
                                                                mode !== 1 &&
                                                                canEditMop && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() =>
                                                                            lockedByPost(
                                                                                row,
                                                                            )
                                                                                ? toast(
                                                                                      'Permission Denied',
                                                                                      'Cannot edit SUCCESSFUL bidding records when post-procurement data exists. This requires special permission.',
                                                                                  )
                                                                                : setEditing(
                                                                                      index,
                                                                                  )
                                                                        }
                                                                        aria-label="Edit history record"
                                                                        title="Edit History Record"
                                                                        className="inline-flex size-7 items-center justify-center rounded-lg text-amber-600 hover:bg-amber-50"
                                                                    >
                                                                        <Pencil className="size-4" />
                                                                    </button>
                                                                )}
                                                        </td>
                                                        <td className="px-2 py-2">
                                                            <select
                                                                value={
                                                                    mode ?? ''
                                                                }
                                                                disabled={
                                                                    disableSelect
                                                                }
                                                                aria-label="Mode of procurement"
                                                                onChange={(e) =>
                                                                    update(
                                                                        index,
                                                                        'mode_of_procurement_id',
                                                                        e.target
                                                                            .value ===
                                                                            ''
                                                                            ? null
                                                                            : Number(
                                                                                  e
                                                                                      .target
                                                                                      .value,
                                                                              ),
                                                                    )
                                                                }
                                                                className={cn(
                                                                    INPUT,
                                                                    'max-w-xs',
                                                                )}
                                                            >
                                                                <option value="">
                                                                    Select
                                                                    Mode...
                                                                </option>
                                                                {modes.map(
                                                                    (m) => (
                                                                        <option
                                                                            key={
                                                                                m.id
                                                                            }
                                                                            value={
                                                                                m.id
                                                                            }
                                                                            title={
                                                                                m.name
                                                                            }
                                                                        >
                                                                            {m
                                                                                .name
                                                                                .length >
                                                                            35
                                                                                ? `${m.name.slice(0, 35)}...`
                                                                                : m.name}
                                                                        </option>
                                                                    ),
                                                                )}
                                                            </select>
                                                        </td>
                                                        {FIELDS.map((f) => (
                                                            <td
                                                                key={f.key}
                                                                className="px-2 py-2"
                                                            >
                                                                {saved &&
                                                                    fieldShown(
                                                                        f,
                                                                        mode,
                                                                        procurement.abc,
                                                                    ) && (
                                                                        <FieldInput
                                                                            field={
                                                                                f
                                                                            }
                                                                            value={
                                                                                row[
                                                                                    f
                                                                                        .key
                                                                                ]
                                                                            }
                                                                            disabled={
                                                                                disableInputs ||
                                                                                (f.type ===
                                                                                    'result' &&
                                                                                    lockedByPost(
                                                                                        row,
                                                                                    ))
                                                                            }
                                                                            onChange={(
                                                                                v,
                                                                            ) =>
                                                                                update(
                                                                                    index,
                                                                                    f.key,
                                                                                    v,
                                                                                )
                                                                            }
                                                                        />
                                                                    )}
                                                            </td>
                                                        ))}
                                                    </tr>
                                                );
                                            })}
                                    </tbody>
                                </table>
                            </div>
                        </section>
                    ) : (
                        <PostTab
                            form={post}
                            suppliers={suppliers}
                            disabled={props.forwarded && !canEditMop}
                            forwarded={props.forwarded}
                            forwardedAt={props.forwardedAt}
                            canForward={props.canForward}
                            canEditMop={canEditMop}
                            onForward={() => setForwarding(true)}
                        />
                    )}
                </div>

                <DialogFooter className="shrink-0 border-t border-border p-3">
                    <Button variant="secondary" onClick={requestCancel}>
                        Cancel
                    </Button>
                    <Button
                        onClick={save}
                        disabled={saving || post.processing}
                        className="bg-emerald-600 text-white hover:bg-emerald-700"
                    >
                        {saving || post.processing ? <Spinner /> : <Check />}
                        Save
                    </Button>
                </DialogFooter>

                {editing !== null && rows[editing] && (
                    <HistoryDialog
                        row={rows[editing]}
                        modeName={
                            modes.find(
                                (m) =>
                                    m.id ===
                                    rows[editing]?.mode_of_procurement_id,
                            )?.name ?? 'Unknown Mode'
                        }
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
    onForward,
}: {
    form: ReturnType<typeof useForm<Post>>;
    suppliers: Props['suppliers'];
    disabled: boolean;
    forwarded: boolean;
    forwardedAt: string | null;
    canForward: boolean;
    canEditMop: boolean;
    onForward: () => void;
}) {
    const { data, setData } = form;

    return (
        <section className="overflow-hidden rounded-xl border border-border bg-card shadow-md">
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
                        className="bg-blue-600 text-white hover:bg-blue-700"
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
            <div className="overflow-x-auto">
                <table className="w-full min-w-max text-xs">
                    <thead className="bg-muted">
                        <tr>
                            {POST_FIELDS.map((f) => (
                                <th
                                    key={f.key}
                                    className={cn(
                                        'px-2 py-3 font-semibold',
                                        f.type === 'amount'
                                            ? 'text-right'
                                            : 'text-left',
                                        f.type === 'supplier' && 'w-72',
                                    )}
                                >
                                    {f.label}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        <tr>
                            {POST_FIELDS.map((f) => (
                                <td key={f.key} className="px-2 py-2 align-top">
                                    {f.type === 'supplier' ? (
                                        <select
                                            aria-label={f.label}
                                            disabled={disabled}
                                            value={data.supplier_id ?? ''}
                                            onChange={(e) =>
                                                setData(
                                                    'supplier_id',
                                                    e.target.value === ''
                                                        ? null
                                                        : Number(
                                                              e.target.value,
                                                          ),
                                                )
                                            }
                                            className={INPUT}
                                        >
                                            <option value="">
                                                Select Supplier...
                                            </option>
                                            {suppliers.map((s) => (
                                                <option key={s.id} value={s.id}>
                                                    {s.name}
                                                </option>
                                            ))}
                                        </select>
                                    ) : f.type === 'amount' ? (
                                        <div className="relative">
                                            <span className="pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 text-xs text-muted-foreground">
                                                ₱
                                            </span>
                                            <input
                                                aria-label={f.label}
                                                disabled={disabled}
                                                inputMode="decimal"
                                                placeholder="0.00"
                                                value={
                                                    data.awarded_amount ?? ''
                                                }
                                                onChange={(e) =>
                                                    setData(
                                                        'awarded_amount',
                                                        money(e.target.value),
                                                    )
                                                }
                                                className={cn(
                                                    INPUT,
                                                    'pl-6 text-right',
                                                )}
                                            />
                                        </div>
                                    ) : (
                                        <input
                                            aria-label={f.label}
                                            disabled={disabled}
                                            type={f.type}
                                            placeholder={f.placeholder}
                                            value={
                                                (data[f.key] as
                                                    | string
                                                    | null) ?? ''
                                            }
                                            onChange={(e) =>
                                                setData(f.key, e.target.value)
                                            }
                                            className={cn(
                                                INPUT,
                                                f.type === 'text' &&
                                                    'text-right',
                                            )}
                                        />
                                    )}
                                </td>
                            ))}
                        </tr>
                    </tbody>
                </table>
            </div>
        </section>
    );
}
