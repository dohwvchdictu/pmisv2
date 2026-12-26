import { pickable } from '@/lib/pickable';
import { ModalFooter, ModalHeader } from '@/components/pmis/modal-frame';
import { StatusBadge } from '@/components/pmis/status-badge';
import {
    IconCheck as Check,
    IconChevronDown as ChevronDown,
    IconChevronRight as ChevronRight,
    IconHistory as History,
    IconLock as Lock,
    IconPencil as Pencil,
} from '@tabler/icons-react';
import { useState } from 'react';
import type { ConfirmAsk, Field, Post } from '@/components/pmis/mop-shared';
import {
    FIELDS,
    FieldInput,
    fieldShown,
    FORM_INPUT,
    money,
    moneyTyped,
    POST_FIELDS,
    SectionTitle,
    useConfirm,
} from '@/components/pmis/mop-shared';
import { formatDate } from '@/components/pmis/cells';
import { DateInput } from '@/components/pmis/forms/date-input';
import {
    sameValues,
    useDiscardGuard,
} from '@/components/pmis/use-discard-guard';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Spinner } from '@/components/ui/spinner';
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from '@/components/ui/tooltip';
import type { MopRow, ScheduleField } from '@/lib/mop-rules';
import { hasValue, isBidding, isSvp } from '@/lib/mop-rules';
import { cn } from '@/lib/utils';

/**
 * The form-card pieces shared by the Update per Lot and Update per Item
 * dialogs: one mode's schedule fields as labelled sections, and a history
 * entry. Presentation only; the rules (what is shown, disabled or required)
 * are passed in by each dialog.
 */

export type ModeOption = { id: number; name: string; active?: boolean };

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
    savedMode,
    onChange,
}: {
    row: MopRow;
    /**
     * The mode this row was last saved with. A mode picked but not yet saved
     * shows no schedule fields: Save first, then fill them in.
     */
    savedMode?: number | null;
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
    const saved =
        row.id !== null &&
        (savedMode === undefined || row.mode_of_procurement_id === savedMode);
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
                        {pickable(modes, (m) => m.id, mode).map((m) => (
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
                        <div className="grid gap-x-3 gap-y-2.5 sm:grid-cols-2 lg:grid-cols-12">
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
                    <div className="grid gap-x-3 gap-y-2.5 sm:grid-cols-2 lg:grid-cols-12">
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
    lockNoa = false,
    onChange,
}: {
    data: Post | undefined;
    disabled: boolean;
    suppliers: { id: number; name: string; active?: boolean }[];
    /** Makes the input ids unique when several are on screen. */
    idPrefix: string;
    marks: boolean;
    /** The NOA number is locked once forwarded to PMU (super admins excepted). */
    lockNoa?: boolean;
    onChange: (key: keyof Post, value: string | number | null) => void;
}) {
    return (
        <>
            {POST_GROUPS.map((g) => (
                <fieldset key={g.title} className="min-w-0">
                    <legend className="mb-2 w-full border-b border-border pb-1 text-sm font-semibold text-emerald-800 dark:text-emerald-300">
                        {g.title}
                    </legend>
                    <div className="grid gap-x-3 gap-y-2.5 sm:grid-cols-2 lg:grid-cols-3">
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
                                            {pickable(
                                                suppliers,
                                                (s) => s.id,
                                                data?.supplier_id,
                                            ).map((s) => (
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
                                                        moneyTyped(e.target),
                                                    )
                                                }
                                                className={cn(
                                                    FORM_INPUT,
                                                    'pl-7 text-right',
                                                )}
                                            />
                                        </div>
                                    ) : f.type === 'date' ? (
                                        <DateInput
                                            id={id}
                                            disabled={disabled}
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
                                    ) : (
                                        <input
                                            id={id}
                                            disabled={
                                                disabled ||
                                                (lockNoa &&
                                                    f.key ===
                                                        'notice_of_award_number')
                                            }
                                            title={
                                                lockNoa &&
                                                f.key ===
                                                    'notice_of_award_number'
                                                    ? 'Locked: forwarded to PMU. A super admin can correct it.'
                                                    : undefined
                                            }
                                            type="text"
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
 * The nine award fields as read-only label / value pairs: the same sections
 * as PostFields, the supplier by name and the amount with ₱. Fields in
 * `requiredKeys` that are still empty read "Not set".
 */
export function PostSummary({
    data,
    suppliers,
    requiredKeys = [],
}: {
    data: Post | undefined;
    suppliers: { id: number; name: string; active?: boolean }[];
    requiredKeys?: (keyof Post)[];
}) {
    return (
        <div className="space-y-3">
            {POST_GROUPS.map((g) => (
                <div key={g.title}>
                    <h4 className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                        {g.title}
                    </h4>
                    <dl className="grid grid-cols-1 gap-x-4 gap-y-2.5 sm:grid-cols-2 lg:grid-cols-3">
                        {g.keys.map((k) => {
                            const f = POST_FIELDS.find((p) => p.key === k);
                            if (!f) {
                                return null;
                            }
                            const raw = data?.[f.key];
                            const empty = !hasValue(raw);
                            const required = requiredKeys.includes(f.key);
                            const value =
                                f.type === 'supplier'
                                    ? (suppliers.find((s) => s.id === raw)
                                          ?.name ?? String(raw))
                                    : f.type === 'date'
                                      ? formatDate(String(raw))
                                      : f.type === 'amount'
                                        ? `₱${money(String(raw))}`
                                        : String(raw);

                            return (
                                <div
                                    key={f.key}
                                    className={cn(
                                        'min-w-0',
                                        f.type === 'supplier' &&
                                            'sm:col-span-2',
                                    )}
                                >
                                    <dt className="text-xs text-muted-foreground">
                                        {f.label}
                                        {required && (
                                            <span
                                                className="text-red-500"
                                                title="Needed to forward to PMU"
                                            >
                                                {' '}
                                                *
                                            </span>
                                        )}
                                    </dt>
                                    <dd
                                        className={cn(
                                            'text-sm wrap-break-word',
                                            empty
                                                ? required
                                                    ? 'text-amber-600 italic dark:text-amber-400'
                                                    : 'text-muted-foreground'
                                                : 'font-medium text-foreground',
                                        )}
                                    >
                                        {empty
                                            ? required
                                                ? 'Not set'
                                                : '—'
                                            : value}
                                    </dd>
                                </div>
                            );
                        })}
                    </dl>
                </div>
            ))}
        </div>
    );
}

/** One item or PR an edit modal changes (see EditTargets). */
export type EditTarget = {
    key: string;
    /** Shown as is, e.g. "#3" or a PR number. */
    label: string;
    description?: string | null;
    amount?: number;
};

/**
 * The top of an edit modal: what it changes. One target as a strip (label,
 * description, amount), several as chips under `summary`.
 */
export function EditTargets({
    targets,
    summary,
}: {
    targets: EditTarget[];
    summary: string;
}) {
    const single = targets.length === 1 ? targets[0] : undefined;

    if (single) {
        return (
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 text-sm shadow-xs">
                <span className="font-bold text-foreground tabular-nums">
                    {single.label}
                </span>
                {single.description && (
                    <span
                        className="min-w-0 flex-1 truncate"
                        title={single.description}
                    >
                        {single.description}
                    </span>
                )}
                {single.amount !== undefined && (
                    <span className="ml-auto shrink-0 font-semibold">
                        ₱
                        {single.amount.toLocaleString('en-PH', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                        })}
                    </span>
                )}
            </div>
        );
    }

    return (
        <div className="rounded-xl border border-border bg-card px-4 py-3 shadow-xs">
            <p className="mb-2 text-xs font-medium text-muted-foreground">
                {summary}
            </p>
            <div className="flex flex-wrap gap-1.5">
                {targets.map((t) => (
                    <span
                        key={t.key}
                        title={t.description ?? undefined}
                        className="rounded-md border border-border bg-muted/60 px-2 py-0.5 text-xs font-semibold text-foreground tabular-nums"
                    >
                        {t.label}
                    </span>
                ))}
            </div>
        </div>
    );
}

/**
 * v1's Post Procurement Bulk Edit modal, laid out as Update per Lot's Post
 * step: what is edited on top, then one card with the nine award fields.
 * Titled "Edit Post Procurement" for one item / PR, "Bulk Edit Post
 * Procurement" for several (user, 2026-12-11). Fields needed to forward to
 * PMU carry the red `*` and line (not needed to save). Same apply flow.
 */
export function PostBulkDialog({
    data,
    saved,
    labels,
    targets,
    noun = 'item',
    note,
    suppliers,
    lockNoa,
    busy,
    ask,
    onChange,
    onApply,
    onClose,
}: {
    data: Post;
    /** What `data` holds when nothing was typed; a successful Apply moves it. */
    saved: Post;
    labels: string[];
    /** Richer top card (description, amount); defaults to `labels`. */
    targets?: EditTarget[];
    noun?: string;
    note?: string;
    suppliers: { id: number; name: string; active?: boolean }[];
    lockNoa?: boolean;
    busy: boolean;
    /** v1's "Apply Changes?" question, now "Save Changes?", before Save. */
    ask?: ConfirmAsk;
    onChange: (data: Post) => void;
    onApply: () => void;
    onClose: () => void;
}) {
    const confirm = useConfirm(ask, onApply);
    const discard = useDiscardGuard(!sameValues(data, saved), onClose, busy);
    const single = labels.length === 1;
    const Noun = noun.charAt(0).toUpperCase() + noun.slice(1);
    const label = (l: string) => (noun === 'item' ? `#${l}` : l);
    const shown = targets ?? labels.map((l) => ({ key: l, label: label(l) }));

    return (
        <Dialog open onOpenChange={(open) => !open && discard.requestClose()}>
            <DialogContent className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden border-t-2 border-t-emerald-600 p-0 sm:max-w-4xl">
                <ModalHeader
                    title={
                        single
                            ? 'Edit Post Procurement'
                            : 'Bulk Edit Post Procurement'
                    }
                    description={
                        <>
                            {single
                                ? `${Noun} ${label(labels[0] ?? '')}`
                                : `${labels.length} ${noun}s`}
                        </>
                    }
                />
                <div className="pmis-scrollbar min-h-0 flex-1 space-y-3 overflow-y-auto bg-muted/30 p-4">
                    <EditTargets
                        targets={shown}
                        summary={`Editing ${labels.length} ${noun}s`}
                    />
                    <section className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
                        <SectionTitle
                            title="Post-Procurement Data"
                            text="Award information and supplier details"
                        />
                        <div className="space-y-4 p-4">
                            {note && (
                                <p className="text-xs text-muted-foreground">
                                    {note}
                                </p>
                            )}
                            <p className="text-xs text-muted-foreground">
                                <span className="font-semibold text-red-500">
                                    *
                                </span>{' '}
                                Needed to forward to PMU. Not required to save:
                                fill in what you have now.
                            </p>
                            <PostFields
                                data={data}
                                disabled={false}
                                suppliers={suppliers}
                                idPrefix="post-bulk"
                                marks
                                lockNoa={lockNoa}
                                onChange={(key, value) =>
                                    onChange({ ...data, [key]: value })
                                }
                            />
                        </div>
                    </section>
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
    const [opened] = useState<MopRow>(row);
    const discard = useDiscardGuard(
        !sameValues(draft, opened),
        onClose,
        saving,
    );
    const mode = draft.mode_of_procurement_id;
    const fields = FIELDS.filter((f) =>
        isBidding(mode)
            ? f.show !== 'svp'
            : isSvp(mode)
              ? f.show === 'svp' || f.show === 'both'
              : false,
    );

    return (
        <Dialog open onOpenChange={(open) => !open && discard.requestClose()}>
            <DialogContent className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden border-t-2 border-t-emerald-600 p-0 sm:max-w-4xl">
                <ModalHeader
                    title="Edit History Record"
                    description="Previous mode of procurement"
                />
                <div className="pmis-scrollbar min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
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
                    <div className="rounded-lg border-b border-emerald-500 bg-gradient-to-r from-emerald-50 to-emerald-100 px-4 py-4 dark:border-emerald-600 dark:from-emerald-900/30 dark:to-emerald-900/20">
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
                <ModalFooter>
                    <Button variant="outline" onClick={discard.requestClose}>
                        Cancel
                    </Button>
                    <Button
                        onClick={() => onSave(draft)}
                        disabled={saving}
                        className="bg-primary text-primary-foreground hover:bg-primary/90"
                    >
                        {saving ? <Spinner /> : <Check />}
                        Save
                    </Button>
                </ModalFooter>
                {discard.dialog}
            </DialogContent>
        </Dialog>
    );
}

/**
 * One mode's schedule as read-only label / value pairs: the same groups and
 * show-per-mode rules as RoundFields, for cards that are not edited inline.
 * Fields in `requiredKeys` that are still empty read "Not set".
 */
export function RoundSummary({
    row,
    abc,
    requiredKeys = [],
}: {
    row: MopRow;
    abc: number | null;
    requiredKeys?: ScheduleField[];
}) {
    const mode = row.mode_of_procurement_id;
    const sections = GROUPS.map((g) => ({
        title: g.title,
        fields: g.keys
            .map((k) => FIELDS.find((f) => f.key === k))
            .filter((f): f is Field => !!f && fieldShown(f, mode, abc)),
    })).filter((g) => g.fields.length > 0);

    if (sections.length === 0) {
        return (
            <p className="text-sm text-muted-foreground">
                This mode has no schedule fields.
            </p>
        );
    }

    return (
        <div className="space-y-3">
            {sections.map((section) => (
                <div key={section.title}>
                    <h4 className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                        {section.title}
                    </h4>
                    <dl className="grid grid-cols-1 gap-x-4 gap-y-2.5 sm:grid-cols-2 lg:grid-cols-4">
                        {section.fields.map((field) => {
                            const raw = row[field.key];
                            const empty = !hasValue(raw);
                            const required = requiredKeys.includes(field.key);

                            return (
                                <div
                                    key={field.key}
                                    className={cn(
                                        'min-w-0',
                                        field.type === 'textarea' &&
                                            'sm:col-span-2',
                                    )}
                                >
                                    <dt className="text-xs text-muted-foreground">
                                        {field.label}
                                        {required && (
                                            <span className="text-red-500">
                                                {' '}
                                                *
                                            </span>
                                        )}
                                    </dt>
                                    <dd
                                        className={cn(
                                            'text-sm wrap-break-word',
                                            field.type === 'textarea' &&
                                                'whitespace-pre-line',
                                            empty
                                                ? required
                                                    ? 'text-amber-600 italic dark:text-amber-400'
                                                    : 'text-muted-foreground'
                                                : 'font-medium text-foreground',
                                        )}
                                    >
                                        {empty
                                            ? required
                                                ? 'Not set'
                                                : '—'
                                            : field.type === 'date'
                                              ? formatDate(raw)
                                              : raw}
                                    </dd>
                                </div>
                            );
                        })}
                    </dl>
                </div>
            ))}
        </div>
    );
}

/** A previous mode: a summary line that expands to its read-only fields. */
export function HistoryItem({
    row,
    modeName,
    abc,
    canEdit,
    onEdit,
}: {
    row: MopRow;
    modeName: string;
    abc: number | null;
    canEdit: boolean;
    onEdit: () => void;
}) {
    const [open, setOpen] = useState(false);
    // Mode 1 (for BAC decision) has no schedule fields: nothing to expand.
    const expandable = row.mode_of_procurement_id !== 1;

    return (
        <li className="relative">
            <span className="absolute top-4 -left-[1.62rem] size-3 rounded-full border border-amber-400 bg-background" />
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
                    <div className="border-t border-amber-200 bg-card p-4 dark:border-amber-800">
                        <RoundSummary row={row} abc={abc} />
                    </div>
                )}
            </div>
        </li>
    );
}

/**
 * One item's earlier modes in a modal (newest first), opened from the item
 * card's History button. The pencil (v1: edit_mode::of::procurement, not For
 * BAC decision) opens HistoryDialog over it through `onEdit`.
 */
export function HistoryListDialog({
    title,
    description,
    rows,
    abc,
    modes,
    canEditMop,
    onEdit,
    onClose,
}: {
    title: string;
    description: string;
    /** Earlier modes, oldest first (the item's modes without its current one). */
    rows: MopRow[];
    abc: number | null;
    modes: ModeOption[];
    canEditMop: boolean;
    onEdit: (uid: string) => void;
    onClose: () => void;
}) {
    const modeName = (id: number | null) =>
        modes.find((m) => m.id === id)?.name ?? 'Unknown Mode';

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="flex max-h-[85dvh] flex-col gap-0 overflow-hidden border-t-2 border-t-amber-400 p-0 sm:max-w-4xl">
                <ModalHeader
                    tone="amber"
                    descriptionClassName="truncate"
                    title={title}
                    description={description}
                />
                <div className="pmis-scrollbar min-h-0 flex-1 overflow-y-auto p-4">
                    {rows.length === 0 ? (
                        <p className="py-6 text-center text-sm text-muted-foreground">
                            No earlier modes.
                        </p>
                    ) : (
                        <ol className="relative ml-2 space-y-3 border-l-2 border-amber-300 pl-5 dark:border-amber-700">
                            {[...rows].reverse().map((row) => (
                                <HistoryItem
                                    key={row.uid}
                                    row={row}
                                    modeName={modeName(
                                        row.mode_of_procurement_id,
                                    )}
                                    abc={abc}
                                    canEdit={
                                        row.mode_of_procurement_id !== 1 &&
                                        canEditMop
                                    }
                                    onEdit={() => onEdit(row.uid)}
                                />
                            ))}
                        </ol>
                    )}
                </div>
                <ModalFooter>
                    <Button variant="outline" onClick={onClose}>
                        Close
                    </Button>
                </ModalFooter>
            </DialogContent>
        </Dialog>
    );
}

/**
 * The amber icon-only History button (with the count of earlier modes) that
 * opens HistoryListDialog: item cards and the Per Lot mode card.
 */
export function HistoryButton({
    count,
    label,
    onClick,
}: {
    count: number;
    /** Accessible name, e.g. "History of item 3". */
    label: string;
    onClick: () => void;
}) {
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={onClick}
                    aria-label={`${label} (${count})`}
                    className="relative size-8 shrink-0 border-amber-300 bg-card text-amber-700 hover:bg-amber-50 dark:text-amber-300"
                >
                    <History />
                    <span className="absolute -top-1.5 -right-1.5 min-w-4 rounded-full bg-amber-500 px-1 text-xs leading-4 font-semibold text-white tabular-nums">
                        {count}
                    </span>
                </Button>
            </TooltipTrigger>
            <TooltipContent>
                History ({count} earlier mode{count === 1 ? '' : 's'})
            </TooltipContent>
        </Tooltip>
    );
}

/** The amber note saying why the fields are greyed out. */
export function LockNote({ children }: { children: React.ReactNode }) {
    return (
        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-200">
            <Lock className="mt-0.5 size-4 shrink-0" />
            <span>{children}</span>
        </div>
    );
}
