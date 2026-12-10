import { useForm } from '@inertiajs/react';
import { PencilLine, Send, X } from 'lucide-react';
import { useState } from 'react';
import { EMPTY, TD, TH, THEAD, TROW } from '@/components/pmis/list-ui';
import {
    ISSUANCE,
    Pill,
    PrLink,
    statusTone,
    usePager,
    Pager,
} from '@/components/pmis/pmu-rows';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Spinner } from '@/components/ui/spinner';
import { manilaNow } from '@/lib/manila';
import { showAlert } from '@/lib/pmis-alert';
import { cn } from '@/lib/utils';

type Po = {
    po_date_deadline: string | null;
    po_date: string | null;
    date_coa_stamped_received: string | null;
    date_po_receipt_by_supplier: string | null;
    contract_amount: string;
    po_contract_number: string;
    po_contract_number_link: string;
    ntp_link: string;
    contract_signing_date: string | null;
    notice_to_proceed_date: string | null;
    remarks: string;
    manual_status: string | null;
    exists: boolean;
};

type Row = {
    key: string;
    type: 'lot' | 'item';
    procID: string;
    pr_number: string | null;
    description: string | null;
    abc: string;
    awarded_amount: string | null;
    supplier: string | null;
    date_receipt_of_supplier_noa: string | null;
    po_date_deadline: string | null;
    issuance: 'exceeded' | 'overdue' | 'soon' | 'on_track' | null;
    status: string | null;
    complete: boolean;
    forwarded: boolean;
    forwarded_at: string | null;
    po: Po;
};

/** The PMU list's `edit` prop (App\Support\PmuEditData::for()). */
export type PmuEditData = {
    noa: string;
    noticeOfAward: string | null;
    dateForwarded: string | null;
    remarks: string | null;
    rows: Row[];
};

const FIELDS = [
    'po_date',
    'date_coa_stamped_received',
    'date_po_receipt_by_supplier',
    'contract_amount',
    'po_contract_number',
    'po_contract_number_link',
    'ntp_link',
    'contract_signing_date',
    'notice_to_proceed_date',
    'remarks',
] as const;

const INPUT =
    'mt-1 block w-full rounded-md border bg-background px-3 py-1.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50';

const fmtDate = (value: string | null) =>
    value
        ? new Date(`${value}T00:00:00`).toLocaleDateString('en-US', {
              month: 'short',
              day: '2-digit',
              year: 'numeric',
          })
        : null;

const money = (value: string) =>
    value === ''
        ? null
        : `₱ ${new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(value))}`;

/**
 * v1 PmuEditPage: bulk-edit the PMU PO details of a NOA's PRs / items, as a
 * modal over the PMU list (?edit=NOA number; user, 2026-12-10). Its actions
 * return to the list with the modal still open, so `data` is always the
 * saved state. It keeps no unsaved edits of its own (they live in its Edit /
 * Forward / Remarks modals), so closing never asks.
 */
export function PmuEditDialog({
    data: { noa, noticeOfAward, dateForwarded, remarks, rows },
    onClose,
}: {
    data: PmuEditData;
    onClose: () => void;
}) {
    const [selected, setSelected] = useState<string[]>([]);
    const [editing, setEditing] = useState<Record<string, string> | null>(null);
    const [deadline, setDeadline] = useState<string | null>(null);
    const [forwarding, setForwarding] = useState(false);
    const [editingRemarks, setEditingRemarks] = useState(false);
    const pager = usePager(rows);
    const chosen = rows.filter((r) => selected.includes(r.key));
    const allComplete = chosen.length > 0 && chosen.every((r) => r.complete);
    const anyNotForwarded = chosen.some((r) => !r.forwarded);
    const pageKeys = pager.shown.map((r) => r.key);
    const pageAllSelected =
        pageKeys.length > 0 && pageKeys.every((k) => selected.includes(k));

    const toggle = (key: string) =>
        setSelected((s) =>
            s.includes(key) ? s.filter((k) => k !== key) : [...s, key],
        );

    /** v1 openBulkEditModal(): the selected rows must share the same details. */
    const openEdit = () => {
        const snapshots = chosen.map((r) =>
            JSON.stringify(FIELDS.map((f) => r.po[f] ?? '')),
        );
        if (new Set(snapshots).size > 1) {
            showAlert({
                title: 'Conflicting Data',
                text: 'The selected items have different PO / Contract details. Please select items with identical data or edit them one at a time.',
                icon: 'error',
                toast: true,
                position: 'top-end',
                timer: 5000,
            });

            return;
        }

        const first = chosen[0]?.po;
        const earliest =
            chosen
                .map((r) => r.po.po_date_deadline)
                .filter((d): d is string => !!d)
                .sort()[0] ?? null;
        const statuses = new Set(chosen.map((r) => r.po.manual_status));
        const common = statuses.size === 1 ? [...statuses][0] : undefined;

        setDeadline(earliest);
        setEditing({
            ...Object.fromEntries(FIELDS.map((f) => [f, first?.[f] ?? ''])),
            // v1: an empty PO Date starts at the PO Date Deadline.
            po_date: first?.po_date || earliest || '',
            manual_status:
                common === undefined ? '' : common === null ? 'auto' : common,
        });
    };

    const th = TH;
    const td = cn(TD, 'whitespace-nowrap');
    const dash = <span className="text-muted-foreground">—</span>;

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(110rem,96vw)]">
                <DialogHeader className="shrink-0 border-b border-emerald-100 bg-emerald-50 px-6 py-4 pr-12 text-left dark:border-emerald-500/20 dark:bg-emerald-500/10">
                    <DialogTitle className="text-emerald-800 dark:text-emerald-200">
                        Update PMU
                    </DialogTitle>
                    <DialogDescription>
                        Notice of Award No. {noa}
                    </DialogDescription>
                </DialogHeader>
                <div className="pmis-scrollbar min-h-0 flex-1 space-y-6 overflow-y-auto p-4">
                    <Card className="p-5">
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
                            <div className="rounded-lg bg-emerald-100/60 p-3 dark:bg-emerald-500/10">
                                <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                                    Notice of Award No.
                                </p>
                                <p className="text-lg font-semibold text-emerald-800 dark:text-emerald-200">
                                    {noa}
                                </p>
                            </div>
                            <Info
                                label="Notice of Award Date"
                                value={noticeOfAward ?? '—'}
                            />
                            <Info
                                label="Date Forwarded"
                                value={dateForwarded ?? '—'}
                            />
                            <div>
                                <div className="flex items-center justify-between">
                                    <p className="text-xs font-medium text-muted-foreground">
                                        Remarks
                                    </p>
                                    <button
                                        type="button"
                                        onClick={() => setEditingRemarks(true)}
                                        aria-label="Edit NOA remarks"
                                        className="text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400"
                                    >
                                        Edit
                                    </button>
                                </div>
                                <p className="mt-0.5 text-sm whitespace-pre-line">
                                    {remarks || '—'}
                                </p>
                            </div>
                        </div>
                    </Card>

                    {selected.length > 0 && (
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-5 py-3 dark:border-emerald-500/30 dark:bg-emerald-500/10">
                            <div>
                                <p className="font-semibold text-emerald-800 dark:text-emerald-200">
                                    {selected.length} item(s) selected
                                </p>
                                <p className="text-xs text-emerald-700 dark:text-emerald-300">
                                    Ready for bulk editing
                                </p>
                            </div>
                            <div className="flex gap-2">
                                <Button
                                    variant="ghost"
                                    onClick={() => setSelected([])}
                                >
                                    <X />
                                    Clear Selection
                                </Button>
                                <Button
                                    onClick={openEdit}
                                    className="bg-emerald-600 text-white hover:bg-emerald-700"
                                >
                                    <PencilLine />
                                    Edit
                                </Button>
                                {allComplete && anyNotForwarded && (
                                    <Button
                                        onClick={() => setForwarding(true)}
                                        className="bg-teal-600 text-white hover:bg-teal-700"
                                    >
                                        <Send />
                                        Forward to Supply
                                    </Button>
                                )}
                            </div>
                        </div>
                    )}

                    <Card className="gap-0 overflow-hidden p-0">
                        <div className="p-4">
                            <h2 className="text-sm font-semibold">
                                Linked PRs / Items{' '}
                                <span className="ml-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700 tabular-nums dark:bg-emerald-500/20 dark:text-emerald-300">
                                    {rows.length}
                                </span>
                            </h2>
                            <p className="text-xs text-muted-foreground">
                                Select items to bulk-edit PMU contract details
                            </p>
                        </div>
                        <div className="overflow-x-auto border-t">
                            <table className="min-w-full">
                                <thead className={THEAD}>
                                    <tr className="border-b">
                                        <th className={cn(th, 'w-10')}>
                                            <Checkbox
                                                aria-label="Select all on this page"
                                                checked={pageAllSelected}
                                                onCheckedChange={() =>
                                                    setSelected((s) =>
                                                        pageAllSelected
                                                            ? s.filter(
                                                                  (k) =>
                                                                      !pageKeys.includes(
                                                                          k,
                                                                      ),
                                                              )
                                                            : [
                                                                  ...new Set([
                                                                      ...s,
                                                                      ...pageKeys,
                                                                  ]),
                                                              ],
                                                    )
                                                }
                                            />
                                        </th>
                                        {[
                                            'PR Number',
                                            'Title / Description',
                                            'ABC / Amount',
                                            'Awarded Amount',
                                            'Supplier',
                                            'Date Receipt of Supplier (NOA)',
                                            'PO Date Deadline',
                                            'PO Date',
                                            'PO / Contract No.',
                                            'Contract Amount',
                                            'Contract Signing Date',
                                            'Notice to Proceed Date',
                                            'Date Receipt of PO / NTP from Supplier',
                                            'Stamped Received of COA',
                                            'PO / Contract No. Link',
                                            'NTP Link',
                                            'Remarks',
                                            'PO Status',
                                        ].map((h) => (
                                            <th key={h} className={th}>
                                                {h}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody>
                                    {pager.shown.length === 0 ? (
                                        <tr>
                                            <td colSpan={19} className={EMPTY}>
                                                No linked PRs or items found.
                                            </td>
                                        </tr>
                                    ) : (
                                        pager.shown.map((r) => {
                                            const warning =
                                                r.issuance &&
                                                r.issuance !== 'on_track'
                                                    ? ISSUANCE[r.issuance]
                                                    : null;

                                            return (
                                                <tr
                                                    key={r.key}
                                                    className={cn(
                                                        TROW,
                                                        selected.includes(
                                                            r.key,
                                                        ) &&
                                                            'bg-emerald-50/60 dark:bg-emerald-500/5',
                                                    )}
                                                >
                                                    <td className={td}>
                                                        <Checkbox
                                                            aria-label={`Select ${r.pr_number ?? ''} ${r.description ?? ''}`}
                                                            checked={selected.includes(
                                                                r.key,
                                                            )}
                                                            onCheckedChange={() =>
                                                                toggle(r.key)
                                                            }
                                                            title={
                                                                r.forwarded
                                                                    ? `Forwarded to Supply: ${r.forwarded_at ?? 'N/A'}`
                                                                    : undefined
                                                            }
                                                            className={cn(
                                                                r.forwarded &&
                                                                    'data-[state=checked]:border-teal-600 data-[state=checked]:bg-teal-600',
                                                            )}
                                                        />
                                                    </td>
                                                    <td className={td}>
                                                        <PrLink
                                                            procID={r.procID}
                                                            pr={r.pr_number}
                                                        />
                                                    </td>
                                                    <td
                                                        className={cn(
                                                            TD,
                                                            'max-w-sm min-w-64',
                                                        )}
                                                    >
                                                        {r.description}
                                                    </td>
                                                    <td
                                                        className={cn(
                                                            td,
                                                            'text-right',
                                                        )}
                                                    >
                                                        {r.abc}
                                                    </td>
                                                    <td
                                                        className={cn(
                                                            td,
                                                            'text-right',
                                                        )}
                                                    >
                                                        {r.awarded_amount ??
                                                            dash}
                                                    </td>
                                                    <td
                                                        className={cn(
                                                            TD,
                                                            'min-w-40',
                                                        )}
                                                    >
                                                        {r.supplier ?? dash}
                                                    </td>
                                                    <td className={td}>
                                                        {r.date_receipt_of_supplier_noa ??
                                                            dash}
                                                    </td>
                                                    <td className={td}>
                                                        <div className="flex flex-col items-start gap-1">
                                                            {r.po_date_deadline ??
                                                                dash}
                                                            {warning && (
                                                                <Pill
                                                                    tone={
                                                                        warning.tone
                                                                    }
                                                                >
                                                                    {
                                                                        warning.label
                                                                    }
                                                                </Pill>
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td className={td}>
                                                        {fmtDate(
                                                            r.po.po_date,
                                                        ) ?? dash}
                                                    </td>
                                                    <td className={td}>
                                                        {r.po
                                                            .po_contract_number ||
                                                            dash}
                                                    </td>
                                                    <td
                                                        className={cn(
                                                            td,
                                                            'text-right',
                                                        )}
                                                    >
                                                        {money(
                                                            r.po
                                                                .contract_amount,
                                                        ) ?? dash}
                                                    </td>
                                                    <td className={td}>
                                                        {fmtDate(
                                                            r.po
                                                                .contract_signing_date,
                                                        ) ?? dash}
                                                    </td>
                                                    <td className={td}>
                                                        {fmtDate(
                                                            r.po
                                                                .notice_to_proceed_date,
                                                        ) ?? dash}
                                                    </td>
                                                    <td className={td}>
                                                        {fmtDate(
                                                            r.po
                                                                .date_po_receipt_by_supplier,
                                                        ) ?? dash}
                                                    </td>
                                                    <td className={td}>
                                                        {fmtDate(
                                                            r.po
                                                                .date_coa_stamped_received,
                                                        ) ?? dash}
                                                    </td>
                                                    <td className={td}>
                                                        {r.po
                                                            .po_contract_number_link ? (
                                                            <a
                                                                href={
                                                                    r.po
                                                                        .po_contract_number_link
                                                                }
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="text-blue-600 hover:underline dark:text-blue-400"
                                                            >
                                                                Link
                                                            </a>
                                                        ) : (
                                                            dash
                                                        )}
                                                    </td>
                                                    <td className={td}>
                                                        {r.po.ntp_link ? (
                                                            <a
                                                                href={
                                                                    r.po
                                                                        .ntp_link
                                                                }
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="text-blue-600 hover:underline dark:text-blue-400"
                                                            >
                                                                Link
                                                            </a>
                                                        ) : (
                                                            dash
                                                        )}
                                                    </td>
                                                    <td
                                                        className={cn(
                                                            TD,
                                                            'max-w-xs',
                                                        )}
                                                    >
                                                        {r.po.remarks || dash}
                                                    </td>
                                                    <td className={td}>
                                                        {r.status ? (
                                                            <Pill
                                                                tone={statusTone(
                                                                    r.status,
                                                                )}
                                                            >
                                                                {r.status}
                                                            </Pill>
                                                        ) : (
                                                            dash
                                                        )}
                                                        {r.forwarded &&
                                                            r.forwarded_at && (
                                                                <p className="mt-1 text-[11px] text-muted-foreground">
                                                                    {
                                                                        r.forwarded_at
                                                                    }
                                                                </p>
                                                            )}
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                        </div>
                        <div className="border-t px-4 py-3">
                            <Pager pager={pager} />
                        </div>
                    </Card>
                </div>

                <DialogFooter className="shrink-0 border-t border-border p-3">
                    <Button variant="secondary" onClick={onClose}>
                        Close
                    </Button>
                </DialogFooter>

                {editing && (
                    <BulkEditDialog
                        noa={noa}
                        rows={selected}
                        initial={editing}
                        deadline={deadline}
                        onClose={() => setEditing(null)}
                        onSaved={() => {
                            setEditing(null);
                            setSelected([]);
                        }}
                    />
                )}
                {forwarding && (
                    <ForwardDialog
                        noa={noa}
                        rows={chosen}
                        onClose={() => setForwarding(false)}
                        onDone={() => {
                            setForwarding(false);
                            setSelected([]);
                        }}
                    />
                )}
                {editingRemarks && (
                    <RemarksDialog
                        noa={noa}
                        remarks={remarks ?? ''}
                        onClose={() => setEditingRemarks(false)}
                    />
                )}
            </DialogContent>
        </Dialog>
    );
}

function Info({ label, value }: { label: string; value: string }) {
    return (
        <div>
            <p className="text-xs font-medium text-muted-foreground">{label}</p>
            <p className="mt-0.5 text-sm font-semibold">{value}</p>
        </div>
    );
}

function Shell({
    title,
    description,
    wide = false,
    children,
    footer,
    onClose,
}: {
    title: string;
    description?: string;
    wide?: boolean;
    children: React.ReactNode;
    footer: React.ReactNode;
    onClose: () => void;
}) {
    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent
                className={cn(
                    'max-h-[90dvh] overflow-y-auto',
                    wide ? 'sm:max-w-4xl' : 'sm:max-w-lg',
                )}
            >
                <DialogHeader>
                    <DialogTitle>{title}</DialogTitle>
                    <DialogDescription>{description ?? ' '}</DialogDescription>
                </DialogHeader>
                {children}
                <DialogFooter className="sticky -bottom-6 -mx-6 -mb-6 rounded-b-2xl border-t bg-background px-6 py-4">
                    {footer}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

const toast = (errs: Record<string, string>) =>
    showAlert({
        title: 'Error',
        text: Object.values(errs).join('\n'),
        icon: 'error',
        toast: true,
        position: 'top-end',
    });

/** v1's bulk "Edit" modal. */
function BulkEditDialog({
    noa,
    rows,
    initial,
    deadline,
    onClose,
    onSaved,
}: {
    noa: string;
    rows: string[];
    initial: Record<string, string>;
    deadline: string | null;
    onClose: () => void;
    onSaved: () => void;
}) {
    const form = useForm<Record<string, string>>(initial);
    const { data, setData, errors } = form;

    const save = () => {
        form.transform((d) => ({ ...d, rows }));
        form.put(`/pmu/${encodeURIComponent(noa)}/po`, {
            preserveScroll: true,
            onSuccess: (page) => {
                const alert = (
                    page.flash as { alert?: { icon?: string } } | undefined
                )?.alert;
                // A mismatch warning keeps the modal open (v1).
                if (!alert || alert.icon === 'success') {
                    onSaved();
                }
            },
            onError: toast,
        });
    };

    const field = (
        key: string,
        label: string,
        type = 'date',
        placeholder?: string,
    ) => (
        <label className="block">
            <span className="text-sm font-medium">
                {label}
                {key === 'po_contract_number' && (
                    <span className="ml-1 text-red-500">*</span>
                )}
            </span>
            <input
                type={type}
                value={data[key] ?? ''}
                placeholder={placeholder}
                onChange={(e) => setData(key, e.target.value)}
                className={INPUT}
            />
            {errors[key] && (
                <span className="text-sm text-red-600">{errors[key]}</span>
            )}
        </label>
    );

    return (
        <Shell
            wide
            title="Edit PO / Contract Details"
            description={`${rows.length} item(s) selected`}
            onClose={onClose}
            footer={
                <>
                    <Button variant="outline" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button
                        onClick={save}
                        disabled={form.processing}
                        className="bg-emerald-600 text-white hover:bg-emerald-700"
                    >
                        {form.processing && <Spinner />}
                        Save
                    </Button>
                </>
            }
        >
            {deadline && (
                <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-4 py-2 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                    PO Date Deadline: <strong>{fmtDate(deadline)}</strong>
                </div>
            )}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {field('po_date', 'PO Date')}
                {field(
                    'po_contract_number',
                    'PO / Contract Number',
                    'text',
                    'e.g. 2026-01-0001',
                )}
                <label className="block">
                    <span className="text-sm font-medium">Contract Amount</span>
                    <div className="relative">
                        <span className="absolute top-1/2 left-3 mt-0.5 -translate-y-1/2 text-sm text-muted-foreground">
                            ₱
                        </span>
                        <input
                            type="text"
                            inputMode="decimal"
                            placeholder="0.00"
                            value={data.contract_amount ?? ''}
                            onChange={(e) =>
                                setData(
                                    'contract_amount',
                                    e.target.value.replace(/[^0-9.]/g, ''),
                                )
                            }
                            className={cn(INPUT, 'pl-7 text-right')}
                        />
                    </div>
                    {errors.contract_amount && (
                        <span className="text-sm text-red-600">
                            {errors.contract_amount}
                        </span>
                    )}
                </label>
                {field('contract_signing_date', 'Contract Signing Date')}
                {field('notice_to_proceed_date', 'Notice to Proceed Date')}
                {field(
                    'po_contract_number_link',
                    'PO / Contract Number Link',
                    'url',
                    'https://...',
                )}
                {field('ntp_link', 'NTP Link', 'url', 'https://...')}
                {field(
                    'date_po_receipt_by_supplier',
                    'Date Receipt of PO / NTP from Supplier',
                )}
                {field('date_coa_stamped_received', 'Stamped Received of COA')}
                <label className="block">
                    <span className="text-sm font-medium">PO Status</span>
                    <select
                        value={data.manual_status ?? ''}
                        onChange={(e) =>
                            setData('manual_status', e.target.value)
                        }
                        className={INPUT}
                    >
                        {/* v1: a mixed selection keeps each row's own status. */}
                        {data.manual_status === '' && (
                            <option value="">— No Change —</option>
                        )}
                        <option value="auto">Auto</option>
                        <option value="return_to_bac">Return to BAC</option>
                        <option value="for_end_user_compliance">
                            For End-User Compliance
                        </option>
                    </select>
                    {data.manual_status !== '' &&
                        data.manual_status !== 'auto' && (
                            <span className="mt-1 block text-xs text-amber-700">
                                This will override the computed stage badge for
                                all selected items.
                            </span>
                        )}
                </label>
                <label className="block md:col-span-2">
                    <span className="text-sm font-medium">Remarks</span>
                    <textarea
                        rows={2}
                        value={data.remarks ?? ''}
                        placeholder="Enter any remarks..."
                        onChange={(e) => setData('remarks', e.target.value)}
                        className={INPUT}
                    />
                </label>
            </div>
        </Shell>
    );
}

/** v1's "Forward to Supply" confirmation. */
function ForwardDialog({
    noa,
    rows,
    onClose,
    onDone,
}: {
    noa: string;
    rows: Row[];
    onClose: () => void;
    onDone: () => void;
}) {
    const form = useForm({ actual_date_forwarded: manilaNow() });
    const already = rows.filter((r) => r.forwarded_at).length;
    const pending = rows.length - already;

    const submit = () => {
        form.transform((d) => ({ ...d, rows: rows.map((r) => r.key) }));
        form.post(`/pmu/${encodeURIComponent(noa)}/forward`, {
            preserveScroll: true,
            onSuccess: onDone,
            onError: toast,
        });
    };

    return (
        <Shell
            title="Forward to Supply"
            description={`${rows.length} item(s) selected`}
            onClose={onClose}
            footer={
                <>
                    <Button variant="outline" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button
                        onClick={submit}
                        disabled={form.processing}
                        className="bg-teal-600 text-white hover:bg-teal-700"
                    >
                        {form.processing && <Spinner />}
                        Confirm Forward
                    </Button>
                </>
            }
        >
            <div className="space-y-4">
                <div className="flex gap-2">
                    {already > 0 && (
                        <Pill tone="teal">{already} already forwarded</Pill>
                    )}
                    {pending > 0 && <Pill tone="amber">{pending} pending</Pill>}
                </div>
                {already > 0 && (
                    <p className="rounded-lg bg-amber-50/70 p-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
                        <strong>Note:</strong> {already} item(s) already
                        forwarded — their date will be updated to the date you
                        enter below.
                    </p>
                )}
                <label className="block">
                    <span className="text-sm font-medium">
                        Actual Date &amp; Time Forwarded{' '}
                        <span className="text-red-500">*</span>
                    </span>
                    <input
                        type="datetime-local"
                        value={form.data.actual_date_forwarded}
                        onChange={(e) =>
                            form.setData(
                                'actual_date_forwarded',
                                e.target.value,
                            )
                        }
                        className={INPUT}
                    />
                    {form.errors.actual_date_forwarded && (
                        <span className="text-sm text-red-600">
                            {form.errors.actual_date_forwarded}
                        </span>
                    )}
                </label>
            </div>
        </Shell>
    );
}

/** v1's "Edit NOA Remarks" modal. */
function RemarksDialog({
    noa,
    remarks,
    onClose,
}: {
    noa: string;
    remarks: string;
    onClose: () => void;
}) {
    const form = useForm({ remarks });

    return (
        <Shell
            title="Edit NOA Remarks"
            description={noa}
            onClose={onClose}
            footer={
                <>
                    <Button variant="outline" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button
                        onClick={() =>
                            form.put(
                                `/pmu/${encodeURIComponent(noa)}/remarks`,
                                {
                                    preserveScroll: true,
                                    onSuccess: onClose,
                                    onError: toast,
                                },
                            )
                        }
                        disabled={form.processing}
                        className="bg-emerald-600 text-white hover:bg-emerald-700"
                    >
                        Save Remarks
                    </Button>
                </>
            }
        >
            <label className="block">
                <span className="text-sm font-medium">
                    Remarks{' '}
                    <span className="text-muted-foreground">(optional)</span>
                </span>
                <textarea
                    rows={4}
                    value={form.data.remarks}
                    placeholder="Enter remarks about this NOA..."
                    onChange={(e) => form.setData('remarks', e.target.value)}
                    className={INPUT}
                />
                {form.errors.remarks && (
                    <span className="text-sm text-red-600">
                        {form.errors.remarks}
                    </span>
                )}
            </label>
        </Shell>
    );
}
