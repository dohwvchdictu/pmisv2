import { pickable } from '@/lib/pickable';
import { ModalFooter, ModalHeader } from '@/components/pmis/modal-frame';
import { useForm } from '@inertiajs/react';
import { SectionTile } from '@/components/pmis/section-tile';
import {
    IconArrowRight as ArrowRight,
    IconCheck as Check,
    IconHelpCircle as CircleHelp,
    IconListDetails as ListDetails,
} from '@tabler/icons-react';
import { useRef, useState } from 'react';
import { DateInput } from '@/components/pmis/forms/date-input';
import { useDiscardGuard } from '@/components/pmis/use-discard-guard';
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
import type { ScheduleField } from '@/lib/mop-rules';
import {
    isBidding,
    isDirectContracting,
    isSvp,
    NO_POSTING_FIELDS,
} from '@/lib/mop-rules';
import { showAlert } from '@/lib/pmis-alert';
import { cn } from '@/lib/utils';

/**
 * Pieces shared by the Update per Lot and Update per Item pages (v1
 * ModeOfProcurementPerLotPage / PerItemPage): the schedule columns, their
 * inputs, the header, the two-step bar and the dialogs.
 */

export type MopProcurement = {
    procID: string;
    pr_number: string | null;
    procurement_program_project: string | null;
    abc: number | null;
};

export type Post = {
    resolution_award_number: string | null;
    resolution_award_date: string | null;
    notice_of_award_number: string | null;
    notice_of_award: string | null;
    awarded_amount: string | null;
    philgeps_notice_of_award_no: string | null;
    philgeps_posting_of_award: string | null;
    supplier_id: number | null;
    date_receipt_of_supplier_noa: string | null;
};

export type Field = {
    key: ScheduleField;
    label: string;
    type: 'text' | 'date' | 'textarea' | 'result';
    /** bid: bidding modes; svp: SVP modes; both; abc: bidding, and SVP when ABC ≥ 200,000. */
    show: 'bid' | 'svp' | 'both' | 'abc';
    placeholder?: string;
};

/** v1's columns after the mode, in order. */
export const FIELDS: Field[] = [
    { key: 'bidding_number', label: 'Bidding #', type: 'text', show: 'bid' },
    {
        key: 'ib_number',
        label: 'IB No.',
        type: 'text',
        show: 'bid',
        placeholder: 'IB-2025-002',
    },
    {
        key: 'philgeps_posting_ref_no',
        label: 'PhilGEPS Posting Ref #',
        type: 'text',
        show: 'abc',
        placeholder: 'PHL-2025-001',
    },
    { key: 'ads_post_ib', label: 'Ads/Post IB', type: 'date', show: 'abc' },
    {
        key: 'pre_proc_conference',
        label: 'Pre-Proc Conference',
        type: 'date',
        show: 'bid',
    },
    {
        key: 'list_invited_observers',
        label: 'List of Invited Observers',
        type: 'textarea',
        show: 'bid',
        placeholder: 'List observers...',
    },
    {
        key: 'obsrvr_prebid_conf',
        label: 'Observers (Pre-Bid)',
        type: 'date',
        show: 'bid',
    },
    {
        key: 'obsrvr_eligibility',
        label: 'Observers (Eligibility)',
        type: 'date',
        show: 'bid',
    },
    {
        key: 'obsrvr_sub_open_of_bid',
        label: 'Observers (Sub/Open)',
        type: 'date',
        show: 'bid',
    },
    { key: 'obsrvr_bid', label: 'Observers (Bid)', type: 'date', show: 'bid' },
    {
        key: 'obsrvr_post_qual',
        label: 'Observers (Post Qual)',
        type: 'date',
        show: 'bid',
    },
    {
        key: 'pre_bid_conf',
        label: 'Pre-Bid Conference',
        type: 'date',
        show: 'bid',
    },
    {
        key: 'eligibility_check',
        label: 'Eligibility Check',
        type: 'date',
        show: 'bid',
    },
    {
        key: 'sub_open_bids',
        label: 'Sub/Open of Bids',
        type: 'date',
        show: 'bid',
    },
    {
        key: 'bid_evaluation_date',
        label: 'Bid Evaluation Date',
        type: 'date',
        show: 'bid',
    },
    {
        key: 'post_qualification_date',
        label: 'Post Qualification Date',
        type: 'date',
        show: 'bid',
    },
    {
        key: 'bidding_result',
        label: 'Bidding Result',
        type: 'result',
        show: 'bid',
    },
    {
        key: 'resolution_number_mop',
        label: 'Resolution # (MOP)',
        type: 'text',
        show: 'both',
        placeholder: 'RES-2025-001',
    },
    {
        key: 'rfq_no',
        label: 'RFQ No.',
        type: 'text',
        show: 'svp',
        placeholder: 'RFQ-2025-001',
    },
    { key: 'canvass_date', label: 'Canvass Date', type: 'date', show: 'svp' },
    {
        key: 'date_returned_of_canvass',
        label: 'Returned of Canvass',
        type: 'date',
        show: 'svp',
    },
    {
        key: 'abstract_of_canvass_date',
        label: 'Abstract of Canvass',
        type: 'date',
        show: 'svp',
    },
];

export const INPUT =
    'w-full rounded border border-border px-2 py-1 text-xs focus:border-pmis-accent focus:ring-[3px] focus:ring-[#50a684]/35 disabled:cursor-not-allowed disabled:opacity-60 dark:text-white';

export const fieldShown = (
    field: Field,
    mode: number | null,
    abc: number | null,
) =>
    isDirectContracting(mode) && NO_POSTING_FIELDS.includes(field.key)
        ? false
        : isBidding(mode)
          ? field.show !== 'svp'
          : isSvp(mode)
            ? field.show === 'svp' ||
              field.show === 'both' ||
              (field.show === 'abc' && (abc ?? 0) >= 200000)
            : false;

export const toast = (
    title: string,
    text: string,
    icon: 'error' | 'warning' = 'error',
) => showAlert({ title, text, icon, toast: true, position: 'top-end' });

/** v1's toast titles: an unexpected save / forward error, a permission check, else validation. */
export const errorToast = (errors: Record<string, string>) =>
    toast(
        errors.save_failed
            ? 'Save Failed'
            : errors.forward_failed
              ? 'Forward Failed'
              : errors.permission
                ? 'Permission Denied!'
                : 'Validation Failed',
        Object.values(errors).join(' '),
    );

/**
 * The single-PR windows' header: the shared green title bar with the PR, then
 * the Procurement Program / Project (the steps go below it).
 */
export function Header({
    procurement,
    type,
}: {
    procurement: MopProcurement;
    type: 'Per Lot' | 'Per Item';
}) {
    const abc = procurement.abc
        ? procurement.abc.toLocaleString('en-US', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
          })
        : 'N/A';

    return (
        <>
            <ModalHeader
                title="Update Mode of Procurement"
                description={
                    <>
                        PR No.{' '}
                        <span className="font-semibold text-foreground">
                            {procurement.pr_number ?? 'N/A'}
                        </span>{' '}
                        · {type} · ABC ₱{abc}
                    </>
                }
            />
            <div className="border-b bg-card px-5 py-3">
                <p className="text-xs font-medium text-muted-foreground">
                    Procurement Program / Project
                </p>
                <p
                    className="line-clamp-2 text-base leading-snug font-semibold text-foreground"
                    title={procurement.procurement_program_project ?? undefined}
                >
                    {procurement.procurement_program_project ??
                        'No project description available'}
                </p>
            </div>
        </>
    );
}

export function Stepper({
    tab,
    postAvailable: available,
    onTab,
    flat = false,
}: {
    tab: 1 | 2;
    postAvailable: boolean;
    onTab: (tab: 1 | 2) => void;
    /** Modal-header look, as the Procurements View modal steps. */
    flat?: boolean;
}) {
    if (flat) {
        const steps: { n: 1 | 2; label: string; on: boolean }[] = [
            { n: 1, label: 'Mode of Procurement', on: true },
            { n: 2, label: 'Post Procurement', on: available || tab === 2 },
        ];

        return (
            <ol className="flex flex-wrap items-center gap-y-3 bg-card px-5 py-3">
                {steps.map((s, i) => {
                    const done = i === 0 && s.n !== tab && s.on && available;

                    return (
                        <li
                            key={s.n}
                            className={cn(
                                'flex items-center',
                                i < steps.length - 1 && 'flex-1',
                            )}
                        >
                            <button
                                type="button"
                                disabled={!s.on}
                                onClick={() => onTab(s.n)}
                                aria-current={tab === s.n ? 'step' : undefined}
                                className="flex items-center gap-2 disabled:cursor-not-allowed"
                            >
                                <span
                                    className={cn(
                                        'flex size-8 items-center justify-center rounded-full text-sm font-semibold shadow-sm transition',
                                        tab === s.n
                                            ? 'bg-pmis-mid text-white ring-4 ring-pmis-head dark:bg-[#2f6e5b]'
                                            : s.on
                                              ? 'bg-pmis-head text-pmis-head-foreground hover:bg-[#cfe0cc] dark:hover:bg-[#285c4d]'
                                              : 'bg-muted text-muted-foreground/60',
                                    )}
                                >
                                    {done ? <Check className="size-4" /> : s.n}
                                </span>
                                <span
                                    className={cn(
                                        'text-sm font-semibold whitespace-nowrap',
                                        s.on
                                            ? 'text-foreground'
                                            : 'text-muted-foreground/60',
                                    )}
                                >
                                    {s.label}
                                </span>
                            </button>
                            {i === 0 && (
                                <div
                                    className={cn(
                                        'mx-3 h-px flex-1',
                                        available || tab === 2
                                            ? 'bg-[#50a684]'
                                            : 'bg-border',
                                    )}
                                />
                            )}
                        </li>
                    );
                })}
            </ol>
        );
    }

    const step = (n: 1 | 2, label: string, enabled: boolean) => (
        <div className="flex items-center">
            <button
                type="button"
                onClick={() => onTab(n)}
                disabled={!enabled}
                aria-current={tab === n ? 'step' : undefined}
                className={cn(
                    'flex size-9 items-center justify-center rounded-full text-sm font-semibold shadow-md transition',
                    tab === n
                        ? 'bg-pmis-mid text-white ring-3 ring-[#50a684] dark:bg-[#2f6e5b]'
                        : enabled
                          ? 'bg-pmis-head text-pmis-head-foreground hover:bg-[#cfe0cc] dark:hover:bg-[#285c4d]'
                          : 'cursor-not-allowed bg-muted text-muted-foreground',
                )}
            >
                {n}
            </button>
            <span
                className={cn(
                    'ml-2 text-sm font-semibold whitespace-nowrap',
                    enabled || tab === n
                        ? 'text-foreground'
                        : 'text-muted-foreground',
                )}
            >
                {label}
            </span>
        </div>
    );

    return (
        <div className="flex items-center rounded-xl border border-border bg-card px-4 py-3 shadow-xs">
            {step(1, 'Mode of Procurement', true)}
            <div
                className={cn(
                    'mx-3 h-px flex-1',
                    tab === 2 || available ? 'bg-[#50a684]' : 'bg-border',
                )}
            />
            {step(2, 'Post Procurement', available || tab === 2)}
        </div>
    );
}

export function SectionTitle({
    title,
    text,
    children,
}: {
    title: string;
    text: string;
    children?: React.ReactNode;
}) {
    return (
        <div className="flex items-center justify-between gap-4 border-b border-(--pmis-card-border) px-4 py-3">
            <div className="flex items-center gap-2">
                <SectionTile icon={ListDetails} />
                <div>
                    <h3 className="text-sm font-semibold text-pmis-head-foreground">
                        {title}
                    </h3>
                    <p className="text-xs text-muted-foreground">{text}</p>
                </div>
            </div>
            {children}
        </div>
    );
}

/** Roomier, left-aligned input for the form-card layout (per-lot dialog). */
export const FORM_INPUT =
    'w-full rounded-md border border-border bg-background px-3 py-1.5 text-sm focus:border-pmis-accent focus:ring-[3px] focus:ring-[#50a684]/35 disabled:cursor-not-allowed disabled:opacity-60 dark:text-white';

export function FieldInput({
    field,
    value,
    disabled,
    onChange,
    variant = 'cell',
}: {
    field: Field;
    value: string | null;
    disabled: boolean;
    onChange: (value: string | null) => void;
    /** 'cell': compact table cell (default); 'form': labelled form card. */
    variant?: 'cell' | 'form';
}) {
    const form = variant === 'form';
    const common = {
        'aria-label': field.label,
        disabled,
        className: form ? FORM_INPUT : INPUT,
    };

    switch (field.type) {
        case 'result':
            return (
                <select
                    {...common}
                    value={value ?? ''}
                    onChange={(e) => onChange(e.target.value || null)}
                >
                    <option value="">Select...</option>
                    <option value="SUCCESSFUL">SUCCESSFUL</option>
                    <option value="UNSUCCESSFUL">UNSUCCESSFUL</option>
                </select>
            );
        case 'textarea':
            return (
                <textarea
                    {...common}
                    rows={form ? 3 : 1}
                    value={value ?? ''}
                    placeholder={field.placeholder}
                    onChange={(e) => onChange(e.target.value)}
                />
            );
        case 'date':
            return (
                <DateInput
                    {...common}
                    value={value ?? ''}
                    onChange={(e) => onChange(e.target.value)}
                />
            );
        default:
            return (
                <input
                    {...common}
                    type="text"
                    value={value ?? ''}
                    placeholder={field.placeholder}
                    maxLength={field.key === 'bidding_number' ? 2 : undefined}
                    onChange={(e) => onChange(e.target.value)}
                    className={form ? FORM_INPUT : cn(INPUT, 'text-right')}
                />
            );
    }
}

export const POST_FIELDS: {
    key: keyof Post;
    label: string;
    type: 'text' | 'date' | 'amount' | 'supplier';
    placeholder?: string;
}[] = [
    {
        key: 'resolution_award_number',
        label: 'Resolution Award Number',
        type: 'text',
        placeholder: 'RES-YYYY-NNN',
    },
    {
        key: 'resolution_award_date',
        label: 'Resolution Award Date',
        type: 'date',
    },
    {
        key: 'notice_of_award_number',
        label: 'Notice of Award Number',
        type: 'text',
        placeholder: 'NOAYYYY-NNNN',
    },
    { key: 'notice_of_award', label: 'Notice of Award Date', type: 'date' },
    { key: 'awarded_amount', label: 'Awarded Amount', type: 'amount' },
    {
        key: 'philgeps_notice_of_award_no',
        label: 'PhilGEPS Notice of Award No.',
        type: 'text',
        placeholder: 'PHL-NOA-YYYY-NNN',
    },
    {
        key: 'philgeps_posting_of_award',
        label: 'PhilGEPS Posting of Award',
        type: 'date',
    },
    { key: 'supplier_id', label: 'Supplier', type: 'supplier' },
    {
        key: 'date_receipt_of_supplier_noa',
        label: 'Date Receipt of Supplier (NOA)',
        type: 'date',
    },
];

/** v1's money mask: digits with thousands commas and up to two decimals. */
export function money(raw: string): string {
    const clean = raw.replace(/[^0-9.]/g, '');
    const [whole = '', ...rest] = clean.split('.');
    const decimals = rest.join('').slice(0, 2);
    const grouped = whole
        .replace(/^0+(?=\d)/, '')
        .replace(/\B(?=(\d{3})+(?!\d))/g, ',');

    return clean.includes('.') ? `${grouped}.${decimals}` : grouped;
}

/**
 * money() for a field being typed in: formats it and keeps the cursor after
 * the same digit, where adding a comma would otherwise send it to the end.
 */
export function moneyTyped(input: HTMLInputElement): string {
    const before = input.value.slice(0, input.selectionStart ?? undefined);
    const next = money(input.value);
    let digits = before.replace(/[^0-9.]/g, '').length;
    let caret = 0;

    while (caret < next.length && digits > 0) {
        if (next[caret] !== ',') {
            digits--;
        }

        caret++;
    }

    input.value = next;
    input.setSelectionRange(caret, caret);

    return next;
}

/** v1's "Forward to PMU" modal (date and time in Manila). */
export function ForwardDialog({
    url,
    prNumber,
    initial,
    onClose,
}: {
    url: string;
    prNumber: string | null;
    initial: string;
    onClose: () => void;
}) {
    const form = useForm({ actual_date_forwarded: initial });
    const discard = useDiscardGuard(form.isDirty, onClose, form.processing);

    return (
        <Dialog open onOpenChange={(open) => !open && discard.requestClose()}>
            <DialogContent className="bg-pmis-page sm:max-w-lg">
                <ModalHeader
                    padded
                    title="Forward to PMU"
                    description={<>PR Number: {prNumber ?? 'N/A'}</>}
                />
                <label className="pmis-brand-fields block rounded-xl border border-border bg-card p-4">
                    <span className="text-sm font-medium">
                        Actual Date &amp; Time Forwarded{' '}
                        <span className="text-red-500">*</span>
                    </span>
                    <DateInput
                        type="datetime-local"
                        required
                        value={form.data.actual_date_forwarded}
                        onChange={(e) =>
                            form.setData(
                                'actual_date_forwarded',
                                e.target.value,
                            )
                        }
                        wrapperClassName="mt-1"
                        className="rounded-lg border px-3 py-1.5 text-sm dark:text-white"
                    />
                    {form.errors.actual_date_forwarded && (
                        <p className="mt-1 text-xs text-red-600">
                            {form.errors.actual_date_forwarded}
                        </p>
                    )}
                </label>
                <ModalFooter padded>
                    <Button variant="outline" onClick={discard.requestClose}>
                        Cancel
                    </Button>
                    <Button
                        onClick={() =>
                            form.post(url, {
                                preserveScroll: true,
                                onSuccess: onClose,
                                // v1: an unexpected error is a toast; the dialog stays open.
                                onError: (errors) => {
                                    if (errors.forward_failed) {
                                        errorToast(errors);
                                    }
                                },
                            })
                        }
                        disabled={form.processing}
                        className="bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-700"
                    >
                        {form.processing ? <Spinner /> : <ArrowRight />}
                        Confirm Forward
                    </Button>
                </ModalFooter>
                {discard.dialog}
            </DialogContent>
        </Dialog>
    );
}

/** The bar over a table once rows are picked: Clear Selection and the actions. */
export function SelectionBar({
    count,
    noun = 'item',
    text,
    onClear,
    children,
}: {
    count: number;
    noun?: string;
    text: string;
    onClear: () => void;
    children: React.ReactNode;
}) {
    return (
        <div className="pmis-brand-buttons flex flex-wrap items-center justify-between gap-3 rounded-lg border-l-2 border-[#50a684] bg-pmis-head p-4 shadow-xs">
            <div>
                <p className="text-sm font-semibold text-pmis-head-foreground">
                    {count} {noun}(s) selected for bulk edit
                </p>
                <p className="mt-0.5 text-xs text-pmis-head-foreground">
                    {text}
                </p>
            </div>
            <div className="flex gap-2">
                <Button variant="outline" onClick={onClear}>
                    Clear Selection
                </Button>
                {children}
            </div>
        </div>
    );
}

export type Supplier = { id: number; name: string; active?: boolean };

/** One award field's input (text, date, the money mask or the supplier). */
export function PostInput({
    field,
    value,
    suppliers,
    onChange,
}: {
    field: (typeof POST_FIELDS)[number];
    value: string | number | null;
    suppliers: Supplier[];
    onChange: (value: string | number | null) => void;
}) {
    if (field.type === 'supplier') {
        return (
            <select
                aria-label={field.label}
                value={value ?? ''}
                onChange={(e) =>
                    onChange(
                        e.target.value === '' ? null : Number(e.target.value),
                    )
                }
                className={INPUT}
            >
                <option value="">Select Supplier...</option>
                {pickable(suppliers, (s) => s.id, value).map((s) => (
                    <option key={s.id} value={s.id}>
                        {s.name}
                    </option>
                ))}
            </select>
        );
    }
    if (field.type === 'amount') {
        return (
            <div className="relative">
                <span className="pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 text-xs text-muted-foreground">
                    ₱
                </span>
                <input
                    aria-label={field.label}
                    inputMode="decimal"
                    placeholder="0.00"
                    value={value ?? ''}
                    onChange={(e) => onChange(moneyTyped(e.target))}
                    className={cn(INPUT, 'pl-6 text-right')}
                />
            </div>
        );
    }

    if (field.type === 'date') {
        return (
            <DateInput
                aria-label={field.label}
                value={value ?? ''}
                onChange={(e) => onChange(e.target.value)}
                className={INPUT}
            />
        );
    }

    return (
        <input
            aria-label={field.label}
            type="text"
            placeholder={field.placeholder}
            value={value ?? ''}
            onChange={(e) => onChange(e.target.value)}
            className={cn(INPUT, 'text-right')}
        />
    );
}

/** A v1 "Are you sure?" question (its SweetAlert title, text and button). */
export type ConfirmAsk = {
    title: string;
    text: string;
    confirmText: string;
    /** Button and icon colour: brand green for Apply, blue for Forward. */
    tone?: 'emerald' | 'blue';
};

/**
 * v1's confirm question before an action in a modal, as a nested Radix
 * dialog: a SweetAlert over an open Radix dialog may not take clicks
 * (docs/modal-pattern.md section 7). Render it inside the parent's
 * DialogContent. As v1: No, Cancel on the left, the confirm button focused,
 * a click outside does nothing, Esc cancels.
 */
export function ConfirmDialog({
    ask,
    open,
    onCancel,
    onConfirm,
}: {
    ask: ConfirmAsk;
    open: boolean;
    onCancel: () => void;
    onConfirm: () => void;
}) {
    const confirm = useRef<HTMLButtonElement>(null);

    return (
        <Dialog open={open} onOpenChange={(o) => !o && onCancel()}>
            <DialogContent
                className="sm:max-w-md"
                onOpenAutoFocus={(e) => {
                    e.preventDefault();
                    confirm.current?.focus();
                }}
                onInteractOutside={(e) => e.preventDefault()}
            >
                <DialogHeader className="flex-row items-start gap-3 text-left">
                    <span
                        className={cn(
                            'flex size-10 shrink-0 items-center justify-center rounded-full',
                            // Matches the button: blue to forward, else the brand.
                            ask.tone === 'blue'
                                ? 'bg-blue-100 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400'
                                : 'bg-pmis-band text-pmis-accent',
                        )}
                    >
                        <CircleHelp className="size-5" />
                    </span>
                    <div className="space-y-1.5">
                        <DialogTitle>{ask.title}</DialogTitle>
                        <DialogDescription>{ask.text}</DialogDescription>
                    </div>
                </DialogHeader>
                <DialogFooter className="pmis-brand-buttons">
                    <Button type="button" variant="outline" onClick={onCancel}>
                        No, Cancel
                    </Button>
                    <Button
                        ref={confirm}
                        type="button"
                        onClick={onConfirm}
                        className={cn(
                            'text-white',
                            ask.tone === 'blue'
                                ? 'bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-700'
                                : 'bg-primary hover:bg-primary/90',
                        )}
                    >
                        {ask.confirmText}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

/**
 * The Apply / Confirm button's click: runs `action` straight away, or asks
 * `ask` first (v1 asked on some pages only). Render `dialog` inside the
 * modal's DialogContent.
 */
export function useConfirm(ask: ConfirmAsk | undefined, action: () => void) {
    const [asking, setAsking] = useState(false);

    return {
        request: () => (ask ? setAsking(true) : action()),
        dialog: ask ? (
            <ConfirmDialog
                ask={ask}
                open={asking}
                onCancel={() => setAsking(false)}
                onConfirm={() => {
                    setAsking(false);
                    action();
                }}
            />
        ) : null,
    };
}

/** v1's "Forward to PMU" modal for several rows (date and time in Manila). */
export function ForwardManyDialog({
    subtitle,
    initial,
    forwardedCount,
    pendingCount,
    busy,
    ask,
    onClose,
    onConfirm,
}: {
    subtitle: string;
    initial: string;
    forwardedCount: number;
    pendingCount: number;
    busy: boolean;
    /** v1 Update per Item asks "Forward to PMU?" first; Bulk Edit per Lot doesn't. */
    ask?: ConfirmAsk;
    onClose: () => void;
    onConfirm: (at: string) => void;
}) {
    const [at, setAt] = useState(initial);
    const confirm = useConfirm(ask, () => onConfirm(at));
    const discard = useDiscardGuard(at !== initial, onClose, busy);

    return (
        <Dialog open onOpenChange={(open) => !open && discard.requestClose()}>
            <DialogContent className="bg-pmis-page sm:max-w-lg">
                <ModalHeader
                    padded
                    title="Forward to PMU"
                    description={subtitle}
                />
                <div className="flex flex-wrap gap-2 text-xs">
                    {forwardedCount > 0 && (
                        <span className="rounded-full bg-blue-100 px-2 py-1 text-blue-800">
                            {forwardedCount} already forwarded (date will be
                            updated)
                        </span>
                    )}
                    {pendingCount > 0 && (
                        <span className="rounded-full bg-pmis-head px-2 py-1 text-pmis-head-foreground">
                            {pendingCount} to forward
                        </span>
                    )}
                </div>
                <label className="pmis-brand-fields block rounded-xl border border-border bg-card p-4">
                    <span className="text-sm font-medium">
                        Actual Date &amp; Time Forwarded{' '}
                        <span className="text-red-500">*</span>
                    </span>
                    <DateInput
                        type="datetime-local"
                        required
                        value={at}
                        onChange={(e) => setAt(e.target.value)}
                        wrapperClassName="mt-1"
                        className="rounded-lg border px-3 py-1.5 text-sm dark:text-white"
                    />
                </label>
                <ModalFooter padded>
                    <Button variant="outline" onClick={discard.requestClose}>
                        Cancel
                    </Button>
                    <Button
                        onClick={confirm.request}
                        disabled={busy}
                        className="bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-700"
                    >
                        {busy ? <Spinner /> : <ArrowRight />}
                        Confirm Forward
                    </Button>
                </ModalFooter>
                {confirm.dialog}
                {discard.dialog}
            </DialogContent>
        </Dialog>
    );
}
