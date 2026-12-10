import { useForm } from '@inertiajs/react';
import { ArrowRight, Check, CircleHelp, Lock } from 'lucide-react';
import { useRef, useState } from 'react';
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
import { isBidding, isSvp } from '@/lib/mop-rules';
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
    'w-full rounded border border-border px-2 py-1 text-xs focus:ring-2 focus:ring-emerald-500 disabled:cursor-not-allowed disabled:opacity-60 dark:text-white';

export const fieldShown = (
    field: Field,
    mode: number | null,
    abc: number | null,
) =>
    isBidding(mode)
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

export function Header({
    procurement,
    canView,
}: {
    procurement: MopProcurement;
    canView: boolean;
}) {
    const chip =
        'inline-flex items-center rounded-tl-xl rounded-br-xl bg-emerald-600 px-3 py-1.5 text-sm font-semibold text-white shadow-md';

    return (
        <div className="relative overflow-hidden rounded-xl border border-border bg-card shadow">
            <div className="absolute top-0 left-0 z-10">
                {canView ? (
                    <a
                        href={`/procurements/${procurement.procID}/view`}
                        target="_blank"
                        rel="noreferrer"
                        className={cn(chip, 'hover:bg-emerald-700')}
                    >
                        PR #{procurement.pr_number ?? 'N/A'}
                    </a>
                ) : (
                    <span className={chip}>
                        PR #{procurement.pr_number ?? 'N/A'}
                    </span>
                )}
            </div>
            <div className="absolute top-0 right-0 z-10">
                <span className="inline-flex items-center rounded-tr-xl rounded-bl-xl bg-blue-600 px-3 py-1.5 text-sm font-semibold text-white shadow-md">
                    ABC: ₱
                    {procurement.abc
                        ? procurement.abc.toLocaleString('en-US', {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                          })
                        : 'N/A'}
                </span>
            </div>
            <div className="h-1.5 bg-gradient-to-r from-emerald-600 to-emerald-500" />
            <div className="p-6 pt-10">
                <p className="mb-1 text-xs text-muted-foreground">
                    Procurement Program / Project
                </p>
                <h1 className="text-lg font-bold text-foreground md:text-xl">
                    {procurement.procurement_program_project ??
                        'No project description available'}
                </h1>
            </div>
        </div>
    );
}

export function Stepper({
    tab,
    postAvailable: available,
    onTab,
}: {
    tab: 1 | 2;
    postAvailable: boolean;
    onTab: (tab: 1 | 2) => void;
}) {
    const step = (n: 1 | 2, label: string, enabled: boolean) => (
        <div className="flex items-center">
            <button
                type="button"
                onClick={() => onTab(n)}
                disabled={!enabled}
                aria-current={tab === n ? 'step' : undefined}
                className={cn(
                    'flex size-10 items-center justify-center rounded-full text-sm font-semibold shadow-md transition',
                    tab === n
                        ? 'bg-emerald-600 text-white ring-3 ring-emerald-400'
                        : enabled
                          ? 'bg-emerald-500 text-white hover:bg-emerald-600'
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
        <div className="flex items-center rounded-xl border border-border bg-card px-4 py-3 shadow">
            {step(1, 'Mode of Procurement', true)}
            <div
                className={cn(
                    'mx-3 h-px flex-1',
                    tab === 2 || available ? 'bg-emerald-500' : 'bg-border',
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
        <div className="flex items-center justify-between gap-4 border-b-2 border-emerald-500 bg-gradient-to-r from-emerald-50 to-emerald-100 px-4 py-4 dark:border-emerald-600 dark:from-emerald-900/30 dark:to-emerald-900/20">
            <div>
                <h3 className="text-base font-bold text-emerald-900 dark:text-emerald-100">
                    {title}
                </h3>
                <p className="mt-0.5 text-xs text-emerald-700 dark:text-emerald-300">
                    {text}
                </p>
            </div>
            {children}
        </div>
    );
}

export function FieldInput({
    field,
    value,
    disabled,
    onChange,
}: {
    field: Field;
    value: string | null;
    disabled: boolean;
    onChange: (value: string | null) => void;
}) {
    const common = { 'aria-label': field.label, disabled, className: INPUT };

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
                    rows={1}
                    value={value ?? ''}
                    placeholder={field.placeholder}
                    onChange={(e) => onChange(e.target.value)}
                />
            );
        case 'date':
            return (
                <input
                    {...common}
                    type="date"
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
                    className={cn(INPUT, 'text-right')}
                />
            );
    }
}

/** v1's "Edit History Record" modal. */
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
    // v1's modal: every bidding field, or the five SVP fields.
    const fields = FIELDS.filter((f) =>
        isBidding(mode)
            ? f.show !== 'svp'
            : isSvp(mode)
              ? f.show === 'svp' || f.show === 'both'
              : false,
    );

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-h-[90dvh] overflow-y-auto border-t-4 border-t-emerald-600 sm:max-w-6xl">
                <DialogHeader className="-mx-6 -mt-6 rounded-t-xl border-b border-emerald-100 bg-emerald-50 px-6 py-4 pr-12 dark:border-emerald-500/20 dark:bg-emerald-500/10">
                    <DialogTitle className="text-emerald-800 dark:text-emerald-200">
                        Edit History Record
                    </DialogTitle>
                    <DialogDescription>
                        Mode of Procurement: {modeName}
                    </DialogDescription>
                </DialogHeader>
                {locked && (
                    <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-800 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-200">
                        <Lock className="mt-0.5 size-4" />
                        <div>
                            <p className="text-sm font-medium">
                                Bidding Result Locked
                            </p>
                            <p className="text-xs">
                                Cannot change SUCCESSFUL result because
                                post-procurement data exists. Special permission
                                required.
                            </p>
                        </div>
                    </div>
                )}
                <div className="max-h-[60vh] overflow-auto rounded-lg border border-border">
                    <table className="w-full min-w-max text-xs">
                        <thead className="sticky top-0 bg-muted">
                            <tr>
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
                                {fields.map((f) => (
                                    <td key={f.key} className="px-2 py-2">
                                        <FieldInput
                                            field={f}
                                            value={draft[f.key]}
                                            disabled={
                                                f.type === 'result' && locked
                                            }
                                            onChange={(v) =>
                                                setDraft((d) => ({
                                                    ...d,
                                                    [f.key]: v,
                                                }))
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

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="border-t-4 border-t-emerald-600 sm:max-w-lg">
                <DialogHeader className="-mx-6 -mt-6 rounded-t-xl border-b border-emerald-100 bg-emerald-50 px-6 py-4 pr-12 dark:border-emerald-500/20 dark:bg-emerald-500/10">
                    <DialogTitle className="text-emerald-800 dark:text-emerald-200">
                        Forward to PMU
                    </DialogTitle>
                    <DialogDescription>
                        PR Number: {prNumber ?? 'N/A'}
                    </DialogDescription>
                </DialogHeader>
                <label className="block">
                    <span className="text-sm font-medium">
                        Actual Date &amp; Time Forwarded{' '}
                        <span className="text-red-500">*</span>
                    </span>
                    <input
                        type="datetime-local"
                        required
                        value={form.data.actual_date_forwarded}
                        onChange={(e) =>
                            form.setData(
                                'actual_date_forwarded',
                                e.target.value,
                            )
                        }
                        className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500 dark:text-white"
                    />
                    {form.errors.actual_date_forwarded && (
                        <p className="mt-1 text-xs text-red-600">
                            {form.errors.actual_date_forwarded}
                        </p>
                    )}
                </label>
                <DialogFooter>
                    <Button variant="outline" onClick={onClose}>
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
                        className="bg-emerald-600 text-white hover:bg-emerald-700"
                    >
                        {form.processing ? <Spinner /> : <ArrowRight />}
                        Confirm Forward
                    </Button>
                </DialogFooter>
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
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border-l-4 border-emerald-500 bg-emerald-50 p-4 shadow-sm dark:border-emerald-600 dark:bg-emerald-900/20">
            <div>
                <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-200">
                    {count} {noun}(s) selected for bulk edit
                </p>
                <p className="mt-0.5 text-xs text-emerald-700 dark:text-emerald-300">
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

export type Supplier = { id: number; name: string };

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
                {suppliers.map((s) => (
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
                    onChange={(e) => onChange(money(e.target.value))}
                    className={cn(INPUT, 'pl-6 text-right')}
                />
            </div>
        );
    }

    return (
        <input
            aria-label={field.label}
            type={field.type}
            placeholder={field.placeholder}
            value={value ?? ''}
            onChange={(e) => onChange(e.target.value)}
            className={cn(INPUT, field.type === 'text' && 'text-right')}
        />
    );
}

/** v1's Post Procurement Bulk Edit modal: one row of award fields for the picked rows. */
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
    note: string;
    suppliers: Supplier[];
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
            <DialogContent className="max-h-[90dvh] overflow-y-auto border-t-4 border-t-emerald-600 sm:max-w-6xl">
                <DialogHeader className="-mx-6 -mt-6 rounded-t-xl border-b border-emerald-100 bg-emerald-50 px-6 py-4 pr-12 dark:border-emerald-500/20 dark:bg-emerald-500/10">
                    <DialogTitle className="text-emerald-800 dark:text-emerald-200">
                        Bulk Edit Post Procurement
                    </DialogTitle>
                    <DialogDescription>
                        {labels.length} {noun}
                        {labels.length > 1 ? 's' : ''}: {labels.join(', ')}
                    </DialogDescription>
                </DialogHeader>
                <p className="text-xs text-muted-foreground">{note}</p>
                <div className="max-h-[60vh] overflow-auto rounded-lg border border-border">
                    <table className="w-full min-w-max text-xs">
                        <thead className="sticky top-0 bg-muted">
                            <tr>
                                {POST_FIELDS.map((f) => (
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
                                {POST_FIELDS.map((f) => (
                                    <td key={f.key} className="px-2 py-2">
                                        <PostInput
                                            field={f}
                                            value={data[f.key]}
                                            suppliers={suppliers}
                                            onChange={(v) =>
                                                onChange({
                                                    ...data,
                                                    [f.key]: v,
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

/** A v1 "Are you sure?" question (its SweetAlert title, text and button). */
export type ConfirmAsk = {
    title: string;
    text: string;
    confirmText: string;
    /** v1's confirm button colour: emerald for Apply, blue for Forward. */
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
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-sky-100 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400">
                        <CircleHelp className="size-5" />
                    </span>
                    <div className="space-y-1.5">
                        <DialogTitle>{ask.title}</DialogTitle>
                        <DialogDescription>{ask.text}</DialogDescription>
                    </div>
                </DialogHeader>
                <DialogFooter>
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
                                ? 'bg-blue-600 hover:bg-blue-700'
                                : 'bg-emerald-600 hover:bg-emerald-700',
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

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="border-t-4 border-t-emerald-600 sm:max-w-lg">
                <DialogHeader className="-mx-6 -mt-6 rounded-t-xl border-b border-emerald-100 bg-emerald-50 px-6 py-4 pr-12 dark:border-emerald-500/20 dark:bg-emerald-500/10">
                    <DialogTitle className="text-emerald-800 dark:text-emerald-200">
                        Forward to PMU
                    </DialogTitle>
                    <DialogDescription>{subtitle}</DialogDescription>
                </DialogHeader>
                <div className="flex flex-wrap gap-2 text-xs">
                    {forwardedCount > 0 && (
                        <span className="rounded-full bg-blue-100 px-2 py-1 text-blue-800">
                            {forwardedCount} already forwarded (date will be
                            updated)
                        </span>
                    )}
                    {pendingCount > 0 && (
                        <span className="rounded-full bg-emerald-100 px-2 py-1 text-emerald-800">
                            {pendingCount} to forward
                        </span>
                    )}
                </div>
                <label className="block">
                    <span className="text-sm font-medium">
                        Actual Date &amp; Time Forwarded{' '}
                        <span className="text-red-500">*</span>
                    </span>
                    <input
                        type="datetime-local"
                        required
                        value={at}
                        onChange={(e) => setAt(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500 dark:text-white"
                    />
                </label>
                <DialogFooter>
                    <Button variant="outline" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button
                        onClick={confirm.request}
                        disabled={busy}
                        className="bg-emerald-600 text-white hover:bg-emerald-700"
                    >
                        {busy ? <Spinner /> : <ArrowRight />}
                        Confirm Forward
                    </Button>
                </DialogFooter>
                {confirm.dialog}
            </DialogContent>
        </Dialog>
    );
}
