import { Check, ChevronDown, ChevronRight, Lock, Pencil } from 'lucide-react';
import { useState } from 'react';
import type { ConfirmAsk, Field, Post } from '@/components/pmis/mop-shared';
import {
    FIELDS,
    FieldInput,
    fieldShown,
    FORM_INPUT,
    money,
    POST_FIELDS,
    useConfirm,
} from '@/components/pmis/mop-shared';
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
import type { MopRow, ScheduleField } from '@/lib/mop-rules';
import { hasValue, isBidding, isSvp } from '@/lib/mop-rules';
import { cn } from '@/lib/utils';

/**
 * The form-card pieces shared by the Update per Lot and Update per Item
 * dialogs: one mode's schedule fields as labelled sections, and a history
 * entry. Presentation only; the rules (what is shown, disabled or required)
 * are passed in by each dialog.
 */

export type ModeOption = { id: number; name: string };

/**
 * Tab 1 field groups for the form-card layout. Same fields, same order and
 * same show-per-mode rules as v1's columns (FIELDS / fieldShown); only the
 * presentation changed from one wide table row to labelled sections.
 */
export const GROUPS: { title: string; keys: Field['key'][] }[] = [
    {
        title: 'Posting & Advertisement',
        keys: [
            'bidding_number',
            'ib_number',
            'philgeps_posting_ref_no',
            'ads_post_ib',
        ],
    },
    {
        title: 'Conferences & Bid Opening',
        keys: [
            'pre_proc_conference',
            'pre_bid_conf',
            'eligibility_check',
            'sub_open_bids',
        ],
    },
    {
        title: 'Observers',
        keys: [
            'list_invited_observers',
            'obsrvr_prebid_conf',
            'obsrvr_eligibility',
            'obsrvr_sub_open_of_bid',
            'obsrvr_bid',
            'obsrvr_post_qual',
        ],
    },
    {
        title: 'Evaluation & Result',
        keys: [
            'bid_evaluation_date',
            'post_qualification_date',
            'bidding_result',
            'resolution_number_mop',
        ],
    },
    {
        title: 'Canvass (SVP)',
        keys: [
            'rfq_no',
            'canvass_date',
            'date_returned_of_canvass',
            'abstract_of_canvass_date',
        ],
    },
];

/** Tab 2 groups: the same nine fields as v1's single row, in labelled sections. */
export const POST_GROUPS: { title: string; keys: (keyof Post)[] }[] = [
    {
        title: 'Resolution',
        keys: ['resolution_award_number', 'resolution_award_date'],
    },
    {
        title: 'Notice of Award',
        keys: [
            'notice_of_award_number',
            'notice_of_award',
            'philgeps_notice_of_award_no',
            'philgeps_posting_of_award',
            'date_receipt_of_supplier_noa',
        ],
    },
    { title: 'Award & Supplier', keys: ['awarded_amount', 'supplier_id'] },
];

/** v1's forward-to-PMU requirements (the old tooltip list). */
export const REQUIRED_FOR_FORWARD: (keyof Post)[] = [
    'resolution_award_number',
    'resolution_award_date',
    'notice_of_award_number',
    'notice_of_award',
    'awarded_amount',
    'supplier_id',
    'date_receipt_of_supplier_noa',
];

/**
 * Column span (of 12, large screens) for fields that are not the default 3:
 * short values get less room, so Bidding # (2 digits) is not a wide box.
 * Full class names, so Tailwind can see them.
 */
const SPAN: Partial<Record<Field['key'], string>> = {
    bidding_number: 'lg:col-span-2',
    philgeps_posting_ref_no: 'lg:col-span-4',
};

export const LABEL = 'mb-1 block text-xs font-medium text-muted-foreground';

/**
 * One mode as a form: the mode select, then the schedule fields grouped into
 * labelled sections. Fields appear only once the mode is saved and only when
 * the mode needs them (v1's rule, via fieldShown).
 */
export function RoundFields({
    row,
    abc,
    modes,
    disableSelect,
    disableInputs,
    lockResult,
    hideSelect = false,
    requiredKeys,
    onChange,
}: {
    row: MopRow;
    /** Fields needed to unlock Post Procurement (marked *; not needed to save). */
    requiredKeys?: ScheduleField[];
    abc: number | null;
    modes: ModeOption[];
    /** The mode select lives in the card header instead (current mode). */
    hideSelect?: boolean;
    disableSelect: boolean;
    disableInputs: boolean;
    lockResult: boolean;
    onChange: (field: string, value: string | number | null) => void;
}) {
    const mode = row.mode_of_procurement_id;
    const saved = row.id !== null;
    const sections = GROUPS.map((g) => ({
        title: g.title,
        fields: g.keys
            .map((k) => FIELDS.find((f) => f.key === k))
            .filter((f): f is Field => !!f && fieldShown(f, mode, abc)),
    })).filter((g) => g.fields.length > 0);

    return (
        <>
            {!hideSelect && (
                <div className="max-w-md">
                    <label className={LABEL} htmlFor={`mode-${row.uid}`}>
                        Mode of Procurement
                    </label>
                    <select
                        id={`mode-${row.uid}`}
                        value={mode ?? ''}
                        disabled={disableSelect}
                        onChange={(e) =>
                            onChange(
                                'mode_of_procurement_id',
                                e.target.value === ''
                                    ? null
                                    : Number(e.target.value),
                            )
                        }
                        className={FORM_INPUT}
                    >
                        <option value="">Select Mode...</option>
                        {modes.map((m) => (
                            <option key={m.id} value={m.id}>
                                {m.name}
                            </option>
                        ))}
                    </select>
                </div>
            )}

            {!saved ? (
                <p className="rounded-lg border border-dashed border-border bg-muted/30 px-4 py-3 text-sm text-muted-foreground">
                    Select a mode and press Save to unlock the schedule fields
                    for it.
                </p>
            ) : sections.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border bg-muted/30 px-4 py-3 text-sm text-muted-foreground">
                    This mode has no schedule fields.
                </p>
            ) : (
                sections.map((s) => (
                    <fieldset key={s.title} className="min-w-0">
                        <legend className="mb-2 w-full border-b border-border pb-1 text-sm font-semibold text-emerald-800 dark:text-emerald-300">
                            {s.title}
                        </legend>
                        <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2 lg:grid-cols-12">
                            {s.fields.map((f) => (
                                <div
                                    key={f.key}
                                    className={cn(
                                        f.type === 'textarea'
                                            ? 'sm:col-span-2 lg:col-span-12'
                                            : (SPAN[f.key] ?? 'lg:col-span-3'),
                                        requiredKeys?.includes(f.key) &&
                                            !hasValue(row[f.key]) &&
                                            'border-l-2 border-red-400 pl-2',
                                    )}
                                >
                                    <span className={LABEL}>
                                        {f.label}
                                        {requiredKeys?.includes(f.key) && (
                                            <span
                                                className="ml-0.5 text-red-500"
                                                title="Needed to unlock Post Procurement"
                                            >
                                                *
                                            </span>
                                        )}
                                    </span>
                                    <FieldInput
                                        variant="form"
                                        field={f}
                                        value={row[f.key]}
                                        disabled={
                                            disableInputs ||
                                            (f.type === 'result' && lockResult)
                                        }
                                        onChange={(v) => onChange(f.key, v)}
                                    />
                                </div>
                            ))}
                        </div>
                    </fieldset>
                ))
            )}
        </>
    );
}

/**
 * Schedule fields as labelled sections for a bulk edit: the same groups,
 * sizes and inputs as one mode's form, over a plain `values` map.
 */
export function FieldSections({
    fields,
    values,
    disabled,
    lockResult = false,
    requiredKeys,
    onChange,
}: {
    fields: Field[];
    values: Partial<Record<ScheduleField, string | null>>;
    /** Fields needed to unlock Post Procurement (marked *; not needed to save). */
    requiredKeys?: ScheduleField[];
    disabled: boolean;
    /** Lock only the Bidding Result select. */
    lockResult?: boolean;
    onChange: (key: ScheduleField, value: string | null) => void;
}) {
    const sections = GROUPS.map((g) => ({
        title: g.title,
        fields: g.keys
            .map((k) => fields.find((f) => f.key === k))
            .filter((f): f is Field => !!f),
    })).filter((g) => g.fields.length > 0);

    if (sections.length === 0) {
        return (
            <p className="rounded-lg border border-dashed border-border bg-muted/30 px-4 py-3 text-sm text-muted-foreground">
                Select a mode to edit its schedule fields.
            </p>
        );
    }

    return (
        <>
            {sections.map((s) => (
                <fieldset key={s.title} className="min-w-0">
                    <legend className="mb-2 w-full border-b border-border pb-1 text-sm font-semibold text-emerald-800 dark:text-emerald-300">
                        {s.title}
                    </legend>
                    <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2 lg:grid-cols-12">
                        {s.fields.map((f) => (
                            <div
                                key={f.key}
                                className={cn(
                                    f.type === 'textarea'
                                        ? 'sm:col-span-2 lg:col-span-12'
                                        : (SPAN[f.key] ?? 'lg:col-span-3'),
                                    requiredKeys?.includes(f.key) &&
                                        !hasValue(values[f.key]) &&
                                        'border-l-2 border-red-400 pl-2',
                                )}
                            >
                                <span className={LABEL}>
                                    {f.label}
                                    {requiredKeys?.includes(f.key) && (
                                        <span
                                            className="ml-0.5 text-red-500"
                                            title="Needed to unlock Post Procurement"
                                        >
                                            *
                                        </span>
                                    )}
                                </span>
                                <FieldInput
                                    variant="form"
                                    field={f}
                                    value={values[f.key] ?? null}
                                    disabled={
                                        disabled ||
                                        (f.type === 'result' && lockResult)
                                    }
                                    onChange={(v) => onChange(f.key, v)}
                                />
                            </div>
                        ))}
                    </div>
                </fieldset>
            ))}
        </>
    );
}

/**
 * The nine award fields as labelled sections (Post Procurement). Fields
 * needed to forward to PMU get a red `*`, and a red line while empty, when
 * `marks` is on. Not needed to save.
 */
export function PostFields({
    data,
    disabled,
    suppliers,
    idPrefix,
    marks,
    onChange,
}: {
    data: Post | undefined;
    disabled: boolean;
    suppliers: { id: number; name: string }[];
    /** Makes the input ids unique when several are on screen. */
    idPrefix: string;
    marks: boolean;
    onChange: (key: keyof Post, value: string | number | null) => void;
}) {
    return (
        <>
            {POST_GROUPS.map((g) => (
                <fieldset key={g.title} className="min-w-0">
                    <legend className="mb-2 w-full border-b border-border pb-1 text-sm font-semibold text-emerald-800 dark:text-emerald-300">
                        {g.title}
                    </legend>
                    <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
                        {g.keys.map((k) => {
                            const f = POST_FIELDS.find((p) => p.key === k);
                            if (!f) {
                                return null;
                            }
                            const id = `${idPrefix}-${f.key}`;
                            const required =
                                marks && REQUIRED_FOR_FORWARD.includes(f.key);

                            return (
                                <div
                                    key={f.key}
                                    className={cn(
                                        f.type === 'supplier' &&
                                            'sm:col-span-2',
                                        required &&
                                            !hasValue(data?.[f.key]) &&
                                            'border-l-2 border-red-400 pl-2',
                                    )}
                                >
                                    <label htmlFor={id} className={LABEL}>
                                        {f.label}
                                        {required && (
                                            <span
                                                className="ml-0.5 text-red-500"
                                                title="Needed to forward to PMU"
                                            >
                                                *
                                            </span>
                                        )}
                                    </label>
                                    {f.type === 'supplier' ? (
                                        <select
                                            id={id}
                                            disabled={disabled}
                                            value={data?.supplier_id ?? ''}
                                            onChange={(e) =>
                                                onChange(
                                                    'supplier_id',
                                                    e.target.value === ''
                                                        ? null
                                                        : Number(
                                                              e.target.value,
                                                          ),
                                                )
                                            }
                                            className={FORM_INPUT}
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
                                            <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">
                                                ₱
                                            </span>
                                            <input
                                                id={id}
                                                disabled={disabled}
                                                inputMode="decimal"
                                                placeholder="0.00"
                                                value={
                                                    data?.awarded_amount ?? ''
                                                }
                                                onChange={(e) =>
                                                    onChange(
                                                        'awarded_amount',
                                                        money(e.target.value),
                                                    )
                                                }
                                                className={cn(
                                                    FORM_INPUT,
                                                    'pl-7 text-right',
                                                )}
                                            />
                                        </div>
                                    ) : (
                                        <input
                                            id={id}
                                            disabled={disabled}
                                            type={f.type}
                                            placeholder={f.placeholder}
                                            value={
                                                (data?.[f.key] as
                                                    | string
                                                    | null
                                                    | undefined) ?? ''
                                            }
                                            onChange={(e) =>
                                                onChange(f.key, e.target.value)
                                            }
                                            className={FORM_INPUT}
                                        />
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </fieldset>
            ))}
        </>
    );
}

/**
 * v1's Post Procurement Bulk Edit modal, in the form-card layout: the nine
 * award fields for the picked rows. Fields needed to forward to PMU carry the
 * red `*` and line (not needed to save). Same apply flow as before.
 */
export function PostBulkDialog({
    data,
    labels,
    noun = 'item',
    note,
    suppliers,
    busy,
    ask,
    onChange,
    onApply,
    onClose,
}: {
    data: Post;
    labels: string[];
    noun?: string;
    note?: string;
    suppliers: { id: number; name: string }[];
    busy: boolean;
    /** v1's "Apply Changes?" question before Apply. */
    ask?: ConfirmAsk;
    onChange: (data: Post) => void;
    onApply: () => void;
    onClose: () => void;
}) {
    const confirm = useConfirm(ask, onApply);

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl">
                <DialogHeader className="shrink-0 border-b border-emerald-100 bg-emerald-50 px-6 py-4 pr-12 dark:border-emerald-500/20 dark:bg-emerald-500/10">
                    <DialogTitle className="text-emerald-800 dark:text-emerald-200">
                        Bulk Edit Post Procurement
                    </DialogTitle>
                    <DialogDescription>
                        {labels.length} {noun}
                        {labels.length > 1 ? 's' : ''}: {labels.join(', ')}
                    </DialogDescription>
                </DialogHeader>
                <div className="pmis-scrollbar min-h-0 flex-1 space-y-5 overflow-y-auto p-6">
                    {note && (
                        <p className="text-xs text-muted-foreground">{note}</p>
                    )}
                    <p className="text-xs text-muted-foreground">
                        <span className="font-semibold text-red-500">*</span>{' '}
                        Needed to forward to PMU. Not required to save: fill in
                        what you have now.
                    </p>
                    <PostFields
                        data={data}
                        disabled={false}
                        suppliers={suppliers}
                        idPrefix="post-bulk"
                        marks
                        onChange={(key, value) =>
                            onChange({ ...data, [key]: value })
                        }
                    />
                </div>
                <DialogFooter className="shrink-0 border-t border-border p-3">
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

/**
 * v1's "Edit History Record" modal, in the form-card layout: the mode name,
 * then every field of that mode (bidding: all but the SVP ones; SVP: its five)
 * as labelled sections. Same rules and save as before.
 */
export function HistoryDialog({
    row,
    modeName,
    locked,
    saving,
    onClose,
    onSave,
}: {
    row: MopRow;
    modeName: string;
    locked: boolean;
    saving: boolean;
    onClose: () => void;
    onSave: (row: MopRow) => void;
}) {
    const [draft, setDraft] = useState<MopRow>(row);
    const mode = draft.mode_of_procurement_id;
    const fields = FIELDS.filter((f) =>
        isBidding(mode)
            ? f.show !== 'svp'
            : isSvp(mode)
              ? f.show === 'svp' || f.show === 'both'
              : false,
    );

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl">
                <DialogHeader className="shrink-0 border-b border-emerald-100 bg-emerald-50 px-6 py-4 pr-12 dark:border-emerald-500/20 dark:bg-emerald-500/10">
                    <DialogTitle className="text-emerald-800 dark:text-emerald-200">
                        Edit History Record
                    </DialogTitle>
                    <DialogDescription>
                        Previous mode of procurement
                    </DialogDescription>
                </DialogHeader>
                <div className="pmis-scrollbar min-h-0 flex-1 space-y-5 overflow-y-auto p-6">
                    {locked && (
                        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-800 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-200">
                            <Lock className="mt-0.5 size-4" />
                            <div>
                                <p className="text-sm font-medium">
                                    Bidding Result Locked
                                </p>
                                <p className="text-xs">
                                    Cannot change SUCCESSFUL result because
                                    post-procurement data exists. Special
                                    permission required.
                                </p>
                            </div>
                        </div>
                    )}
                    <div className="rounded-lg border-b-2 border-emerald-500 bg-gradient-to-r from-emerald-50 to-emerald-100 px-4 py-4 dark:border-emerald-600 dark:from-emerald-900/30 dark:to-emerald-900/20">
                        <p className="mb-1 text-xs font-semibold tracking-wide text-emerald-800 uppercase dark:text-emerald-300">
                            Mode of Procurement
                        </p>
                        <p className="text-base font-semibold">{modeName}</p>
                    </div>
                    <FieldSections
                        fields={fields}
                        values={draft}
                        disabled={false}
                        lockResult={locked}
                        onChange={(key, value) =>
                            setDraft((d) => ({ ...d, [key]: value }))
                        }
                    />
                </div>
                <DialogFooter className="shrink-0 border-t border-border p-3">
                    <Button variant="outline" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button
                        onClick={() => onSave(draft)}
                        disabled={saving}
                        className="bg-emerald-600 text-white hover:bg-emerald-700"
                    >
                        {saving ? <Spinner /> : <Check />}
                        Save
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

/** A previous mode: a summary line that expands to its read-only fields. */
export function HistoryItem({
    row,
    modeName,
    abc,
    modes,
    canEdit,
    onEdit,
}: {
    row: MopRow;
    modeName: string;
    abc: number | null;
    modes: ModeOption[];
    canEdit: boolean;
    onEdit: () => void;
}) {
    const [open, setOpen] = useState(false);
    // Mode 1 (for BAC decision) has no schedule fields: nothing to expand.
    const expandable = row.mode_of_procurement_id !== 1;

    return (
        <li className="relative">
            <span className="absolute top-4 -left-[1.62rem] size-3 rounded-full border-2 border-amber-400 bg-background" />
            <div className="overflow-hidden rounded-lg border border-amber-200 bg-amber-50 dark:border-amber-800 dark:bg-amber-900/10">
                <div className="flex items-center gap-2 px-3 py-2">
                    <button
                        type="button"
                        disabled={!expandable}
                        onClick={() => setOpen((o) => !o)}
                        aria-expanded={expandable ? open : undefined}
                        className="flex min-w-0 flex-1 items-center gap-2 py-1.5 text-left disabled:cursor-default"
                    >
                        {expandable &&
                            (open ? (
                                <ChevronDown className="size-4 shrink-0" />
                            ) : (
                                <ChevronRight className="size-4 shrink-0" />
                            ))}
                        <span className="truncate text-sm font-medium">
                            {modeName}
                        </span>
                        {row.bidding_number && (
                            <span className="text-xs text-muted-foreground">
                                Bidding #{row.bidding_number}
                            </span>
                        )}
                        {row.bidding_result && (
                            <span
                                className={cn(
                                    'rounded-full px-2 py-0.5 text-[11px] font-semibold',
                                    row.bidding_result === 'SUCCESSFUL'
                                        ? 'bg-emerald-100 text-emerald-700'
                                        : 'bg-red-100 text-red-700',
                                )}
                            >
                                {row.bidding_result}
                            </span>
                        )}
                    </button>
                    {canEdit && (
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={onEdit}
                            aria-label="Edit history record"
                            title="Edit History Record"
                        >
                            <Pencil className="text-amber-600" />
                        </Button>
                    )}
                </div>
                {open && expandable && (
                    <div className="space-y-5 border-t border-amber-200 bg-card p-4 dark:border-amber-800">
                        <RoundFields
                            row={row}
                            abc={abc}
                            modes={modes}
                            disableSelect
                            disableInputs
                            lockResult
                            onChange={() => undefined}
                        />
                    </div>
                )}
            </div>
        </li>
    );
}
