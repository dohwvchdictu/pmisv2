import { EmptyState } from '@/components/pmis/empty-state';
import { useForm } from '@inertiajs/react';
import {
    IconClipboardCheck as ClipboardCheck,
    IconEdit as PencilLine,
    IconSend as Send,
} from '@tabler/icons-react';
import { useEffect, useRef, useState } from 'react';
import { formatDate, formatDateTime } from '@/components/pmis/cells';
import { DateInput } from '@/components/pmis/forms/date-input';
import { PmisDocument } from '@/components/pmis/forms/pmis-document';
import { TD, TH, THEAD, TROW } from '@/components/pmis/list-ui';
import { focusFirstError } from '@/components/pmis/focus-first-error';
import { ModalFooter, ModalHeader } from '@/components/pmis/modal-frame';
import { LockNote } from '@/components/pmis/mop/round-form';
import {
    ISSUANCE,
    Pill,
    PrLink,
    statusTone,
    usePager,
    Pager,
} from '@/components/pmis/pmu-rows';
import {
    sameValues,
    useDiscardGuard,
} from '@/components/pmis/use-discard-guard';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent } from '@/components/ui/dialog';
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
    maxUploadMb: number;
    canCorrectNumbers: boolean;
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

/** 1234.5 -> "1,234.50" for display; '' and non-numbers are left as typed. */
const formatAmount = (value: string) =>
    value === '' || Number.isNaN(Number(value))
        ? value
        : new Intl.NumberFormat('en-US', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
          }).format(Number(value));

const money = (value: string) =>
    value === ''
        ? null
        : `₱ ${new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(value))}`;

/**
 * v1 PmuEditPage: bulk-edit the PMU PO details of a NOA's PRs / items, as a
 * modal over the PMU list (?edit=NOA number; user, 2026-12-10). Its actions
 * return to the list with the modal still open, so `data` is always the
 * saved state. It keeps no unsaved edits of its own (they live in its Edit /
 * Forward / Remarks modals, which ask before discarding), so closing it never
 * asks.
 */
export function PmuEditDialog({
    data: {
        noa,
        noticeOfAward,
        dateForwarded,
        remarks,
        maxUploadMb,
        canCorrectNumbers,
        rows,
    },
    onClose,
    onOpenPr,
    prModal,
}: {
    data: PmuEditData;
    onClose: () => void;
    /** A PR number opens the PR's View Details modal. */
    onOpenPr: (procID: string) => void;
    /** That modal, rendered inside this one's DialogContent while it is open. */
    prModal?: React.ReactNode;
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
    const counts = {
        ready: rows.filter((r) => r.status === 'Ready to Forward').length,
        forwarded: rows.filter((r) => r.forwarded).length,
        late: rows.filter(
            (r) => r.issuance === 'exceeded' || r.issuance === 'overdue',
        ).length,
    };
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
                <ModalHeader
                    title="Update PMU"
                    description={<>Notice of Award No. {noa}</>}
                />
                <div className="pmis-brand-fields pmis-brand-buttons pmis-scrollbar min-h-0 flex-1 space-y-5 overflow-y-auto bg-pmis-page p-4">
                    <Card className="p-4">
                        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
                            <div className="rounded-lg bg-pmis-head p-3">
                                <p className="text-xs font-medium text-pmis-head-foreground">
                                    Notice of Award No.
                                </p>
                                <p className="text-lg font-semibold text-pmis-head-foreground">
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
                                        className="text-xs font-medium text-pmis-head-foreground hover:underline"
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

                    <Card className="gap-0 overflow-hidden p-0">
                        <div className="p-4">
                            <div className="flex flex-wrap items-center gap-2">
                                <h2 className="text-sm font-semibold text-pmis-head-foreground">
                                    Linked PRs / Items{' '}
                                    <span className="ml-1 rounded-full bg-pmis-head px-2 py-0.5 text-xs font-medium text-pmis-head-foreground tabular-nums">
                                        {rows.length}
                                    </span>
                                </h2>
                                {counts.ready > 0 && (
                                    <Pill tone="emerald">
                                        {counts.ready} Ready to Forward
                                    </Pill>
                                )}
                                {counts.forwarded > 0 && (
                                    <Pill tone="teal">
                                        {counts.forwarded} Forwarded
                                    </Pill>
                                )}
                                {counts.late > 0 && (
                                    <Pill tone="red">
                                        {counts.late} Overdue / Exceeded
                                    </Pill>
                                )}
                            </div>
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
                                            <td colSpan={19} className="p-0">
                                                <EmptyState
                                                    compact
                                                    title="No linked PRs or items found."
                                                />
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
                                                        // Green when ticked; amber when the PO is Exceeded / Overdue.
                                                        selected.includes(r.key)
                                                            ? 'bg-pmis-hover'
                                                            : warning &&
                                                                  'bg-amber-50/60 dark:bg-amber-500/5',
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
                                                            onOpen={onOpenPr}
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
                                                        {formatDate(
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
                                                        {formatDate(
                                                            r.po
                                                                .contract_signing_date,
                                                        ) ?? dash}
                                                    </td>
                                                    <td className={td}>
                                                        {formatDate(
                                                            r.po
                                                                .notice_to_proceed_date,
                                                        ) ?? dash}
                                                    </td>
                                                    <td className={td}>
                                                        {formatDate(
                                                            r.po
                                                                .date_po_receipt_by_supplier,
                                                        ) ?? dash}
                                                    </td>
                                                    <td className={td}>
                                                        {formatDate(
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
                                                                <p className="mt-1 text-xs text-muted-foreground">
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

                    {/* Floating bar (as the lists'): stays in view while the table scrolls. */}
                    {selected.length > 0 && (
                        <div className="sticky bottom-0 z-20 flex flex-col items-center gap-2">
                            {!(allComplete && anyNotForwarded) && (
                                <div className="max-w-2xl">
                                    <LockNote>
                                        {allComplete
                                            ? 'Every selected item is already forwarded to Supply.'
                                            : 'Forward to Supply is available once every selected item has its PO / contract details filled in (PO Status: Ready to Forward).'}
                                    </LockNote>
                                </div>
                            )}
                            <div className="pmis-brand-buttons flex max-w-full flex-wrap items-center gap-x-3 gap-y-1.5 rounded-full border border-[#50a684] bg-card px-4 py-1.5 shadow-lg">
                                <span className="flex items-center gap-2 text-sm font-semibold text-pmis-head-foreground">
                                    <ClipboardCheck className="size-4" />
                                    {selected.length} item(s) selected
                                </span>
                                <button
                                    type="button"
                                    onClick={() => setSelected([])}
                                    className="text-xs font-medium text-red-600 hover:text-red-700 dark:text-red-400"
                                >
                                    Clear
                                </button>
                                <Button
                                    onClick={openEdit}
                                    variant="soft"
                                    className="h-8 border-pmis-head-border bg-pmis-head text-pmis-head-foreground hover:bg-[#cfe0cc] dark:border-pmis-head-border dark:bg-pmis-head dark:text-pmis-head-foreground dark:hover:bg-[#285c4d]"
                                >
                                    <PencilLine />
                                    Edit
                                </Button>
                                {allComplete && anyNotForwarded && (
                                    <Button
                                        onClick={() => setForwarding(true)}
                                        className="h-8 bg-teal-600 text-white hover:bg-teal-700 dark:bg-teal-600 dark:hover:bg-teal-700"
                                    >
                                        <Send />
                                        Forward to Supply
                                    </Button>
                                )}
                            </div>
                        </div>
                    )}
                </div>

                <ModalFooter>
                    <Button variant="outline" onClick={onClose}>
                        Close
                    </Button>
                </ModalFooter>

                {editing && (
                    <BulkEditDialog
                        noa={noa}
                        rows={selected}
                        initial={editing}
                        deadline={deadline}
                        maxUploadMb={maxUploadMb}
                        anyForwarded={chosen.some((r) => r.forwarded)}
                        canCorrectNumbers={canCorrectNumbers}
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
                {prModal}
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
    nested,
}: {
    title: string;
    description?: string;
    wide?: boolean;
    children: React.ReactNode;
    footer: React.ReactNode;
    onClose: () => void;
    /** A dialog over this one, rendered inside its DialogContent. */
    nested?: React.ReactNode;
}) {
    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent
                className={cn(
                    'flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-0',
                    wide ? 'sm:max-w-4xl' : 'sm:max-w-lg',
                )}
            >
                <ModalHeader title={title} description={description ?? ' '} />
                <div className="pmis-brand-fields pmis-brand-buttons pmis-scrollbar min-h-0 flex-1 space-y-3 overflow-y-auto bg-pmis-page p-5">
                    <div className="space-y-3 rounded-xl border border-border bg-card p-4">
                        {children}
                    </div>
                </div>
                <ModalFooter>{footer}</ModalFooter>
                {nested}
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
    maxUploadMb,
    anyForwarded,
    canCorrectNumbers,
    onClose,
    onSaved,
}: {
    noa: string;
    rows: string[];
    initial: Record<string, string>;
    deadline: string | null;
    maxUploadMb: number;
    /** A selected item is already Forwarded to Supply. */
    anyForwarded: boolean;
    canCorrectNumbers: boolean;
    onClose: () => void;
    onSaved: () => void;
}) {
    // The PO / NTP PDFs are uploaded to DMAS on Save; the link fields still carry the current links.
    // What the form opened with. Not form.isDirty: the "Contract Amount
    // Mismatch" warning saves nothing, yet counts as a success there.
    const [opened] = useState<Record<string, string | File | boolean | null>>(
        () => ({
            ...initial,
            po_contract_number_file: null,
            ntp_file: null,
            // Drop the current document's link on save (the PDF stays in DMAS).
            remove_po_contract_number_file: false,
            remove_ntp_file: false,
        }),
    );
    const form = useForm(opened);
    const { data, setData, errors } = form;
    const discard = useDiscardGuard(
        !sameValues(data, opened),
        onClose,
        form.processing,
    );
    const [amountFocused, setAmountFocused] = useState(false);
    const formRef = useRef<HTMLDivElement>(null);
    // Bumped by a failed save; the effect runs after the errors have rendered.
    const [errorRound, setErrorRound] = useState(0);
    useEffect(() => {
        if (errorRound > 0) {
            focusFirstError(formRef.current);
        }
    }, [errorRound]);

    const save = () => {
        // A file needs multipart, which PHP only reads on POST: Laravel treats this
        // POST as PUT via _method.
        form.transform((d) => ({ ...d, rows, _method: 'put' }));
        form.post(`/pmu/${encodeURIComponent(noa)}/po`, {
            forceFormData: true,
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
            onError: (errs) => {
                toast(errs);
                setErrorRound((n) => n + 1);
            },
        });
    };

    // A PDF uploaded to DMAS on Save, showing the current document if any.
    // `removable` is for optional documents; a required one can only be replaced.
    const fileField = (
        key: string,
        label: string,
        currentLink: string,
        removable: boolean,
    ) => (
        <PmisDocument
            id={key}
            label={label}
            currentUrl={currentLink || null}
            file={data[key] as File | null}
            onChange={(f) => setData(key, f)}
            removed={data[`remove_${key}`] === true}
            onRemovedChange={
                removable ? (v) => setData(`remove_${key}`, v) : undefined
            }
            maxMb={maxUploadMb}
            error={errors[key]}
        />
    );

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
            {type === 'date' || type === 'datetime-local' ? (
                <DateInput
                    type={type}
                    value={(data[key] as string | null) ?? ''}
                    onChange={(e) => setData(key, e.target.value)}
                    wrapperClassName="mt-1"
                    className={cn(INPUT, 'mt-0')}
                />
            ) : (
                <input
                    type={type}
                    value={(data[key] as string | null) ?? ''}
                    placeholder={placeholder}
                    onChange={(e) => setData(key, e.target.value)}
                    // Forwarded to Supply: the PO number is its Supply record's
                    // key. Mixed selections stay editable; the server checks.
                    readOnly={
                        key === 'po_contract_number' &&
                        anyForwarded &&
                        !canCorrectNumbers &&
                        !!initial.po_contract_number
                    }
                    className={cn(INPUT, 'read-only:bg-muted')}
                />
            )}
            {errors[key] && (
                <span data-field-error className="text-sm text-red-600">
                    {errors[key]}
                </span>
            )}
        </label>
    );

    return (
        <Shell
            wide
            title="Edit PO / Contract Details"
            description={`${rows.length} item(s) selected`}
            onClose={discard.requestClose}
            nested={discard.dialog}
            footer={
                <>
                    <Button variant="outline" onClick={discard.requestClose}>
                        Cancel
                    </Button>
                    <Button
                        onClick={save}
                        disabled={form.processing}
                        className="bg-primary text-primary-foreground hover:bg-primary/90"
                    >
                        {form.processing && <Spinner />}
                        {form.processing &&
                        (data.po_contract_number_file || data.ntp_file)
                            ? 'Uploading to DMAS…'
                            : 'Save'}
                    </Button>
                </>
            }
        >
            {deadline && (
                <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-4 py-2 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                    PO Date Deadline: <strong>{formatDate(deadline)}</strong>
                </div>
            )}
            <div
                ref={formRef}
                className="grid grid-cols-1 gap-3 md:grid-cols-2"
            >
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
                            // Typed raw (digits and one dot, which is what is
                            // sent); shown as 1,234.50 once the field is left.
                            value={
                                amountFocused
                                    ? ((data.contract_amount as string) ?? '')
                                    : formatAmount(
                                          (data.contract_amount as string) ??
                                              '',
                                      )
                            }
                            onFocus={() => setAmountFocused(true)}
                            onBlur={() => setAmountFocused(false)}
                            onChange={(e) =>
                                setData(
                                    'contract_amount',
                                    e.target.value
                                        .replace(/[^0-9.]/g, '')
                                        .replace(/^(\d*\.\d*)\./, '$1'),
                                )
                            }
                            className={cn(INPUT, 'pl-7 text-right')}
                        />
                    </div>
                    {errors.contract_amount && (
                        <span data-field-error className="text-sm text-red-600">
                            {errors.contract_amount}
                        </span>
                    )}
                </label>
                {field('contract_signing_date', 'Contract Signing Date')}
                {field('notice_to_proceed_date', 'Notice to Proceed Date')}
                {fileField(
                    'po_contract_number_file',
                    'PO / Contract Document (PDF)',
                    (data.po_contract_number_link as string) ?? '',
                    // Locked (replace only) once an item is forwarded to Supply.
                    !anyForwarded,
                )}
                {fileField(
                    'ntp_file',
                    'NTP Document (PDF)',
                    (data.ntp_link as string) ?? '',
                    true,
                )}
                {field(
                    'date_po_receipt_by_supplier',
                    'Date Receipt of PO / NTP from Supplier',
                )}
                {field('date_coa_stamped_received', 'Stamped Received of COA')}
                <label className="block">
                    <span className="text-sm font-medium">PO Status</span>
                    <select
                        value={(data.manual_status as string) ?? ''}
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
                    {anyForwarded && data.manual_status === 'auto' && (
                        <span className="mt-1 block text-xs text-amber-700">
                            Items already Forwarded to Supply keep that status.
                        </span>
                    )}
                </label>
                <label className="block md:col-span-2">
                    <span className="text-sm font-medium">Remarks</span>
                    <textarea
                        rows={2}
                        value={(data.remarks as string) ?? ''}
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
    // Review step: check the items and the date before forwarding.
    const [reviewing, setReviewing] = useState(false);
    const discard = useDiscardGuard(form.isDirty, onClose, form.processing);

    const submit = () => {
        form.transform((d) => ({ ...d, rows: rows.map((r) => r.key) }));
        form.post(`/pmu/${encodeURIComponent(noa)}/forward`, {
            preserveScroll: true,
            onSuccess: onDone,
            onError: (errs) => {
                // Back to the form, where the field error shows.
                setReviewing(false);
                toast(errs);
            },
        });
    };

    return (
        <Shell
            title="Forward to Supply"
            description={`${rows.length} item(s) selected`}
            onClose={discard.requestClose}
            nested={discard.dialog}
            footer={
                reviewing ? (
                    <>
                        <Button
                            variant="outline"
                            onClick={() => setReviewing(false)}
                            disabled={form.processing}
                        >
                            Go Back &amp; Edit
                        </Button>
                        <Button
                            onClick={submit}
                            disabled={form.processing}
                            className="bg-teal-600 text-white hover:bg-teal-700 dark:bg-teal-600 dark:hover:bg-teal-700"
                        >
                            {form.processing && <Spinner />}
                            Confirm Forward
                        </Button>
                    </>
                ) : (
                    <>
                        <Button
                            variant="outline"
                            onClick={discard.requestClose}
                        >
                            Cancel
                        </Button>
                        <Button
                            onClick={() => setReviewing(true)}
                            disabled={!form.data.actual_date_forwarded}
                            className="bg-teal-600 text-white hover:bg-teal-700 dark:bg-teal-600 dark:hover:bg-teal-700"
                        >
                            Forward to Supply
                        </Button>
                    </>
                )
            }
        >
            {reviewing && (
                <div className="space-y-3">
                    <p className="text-sm font-medium">
                        Please review before confirming.
                    </p>
                    <dl className="space-y-3 rounded-lg border p-4 text-sm">
                        <div>
                            <dt className="text-xs font-medium text-muted-foreground">
                                Notice of Award No.
                            </dt>
                            <dd className="font-semibold">{noa}</dd>
                        </div>
                        <div>
                            <dt className="text-xs font-medium text-muted-foreground">
                                Actual Date &amp; Time Forwarded
                            </dt>
                            <dd className="font-semibold">
                                {formatDateTime(
                                    form.data.actual_date_forwarded,
                                )}
                            </dd>
                        </div>
                        <div>
                            <dt className="text-xs font-medium text-muted-foreground">
                                Items ({rows.length})
                            </dt>
                            <dd className="mt-1 space-y-1">
                                {rows.map((r) => (
                                    <p key={r.key} className="text-xs">
                                        <span className="font-semibold">
                                            {r.pr_number}
                                        </span>{' '}
                                        {r.description}
                                    </p>
                                ))}
                            </dd>
                        </div>
                    </dl>
                    {already > 0 && (
                        <p className="rounded-lg bg-amber-50/70 p-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
                            <strong>Note:</strong> {already} item(s) already
                            forwarded will have their date updated.
                        </p>
                    )}
                </div>
            )}
            <div className={cn('space-y-3', reviewing && 'hidden')}>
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
                    <DateInput
                        type="datetime-local"
                        value={form.data.actual_date_forwarded}
                        onChange={(e) =>
                            form.setData(
                                'actual_date_forwarded',
                                e.target.value,
                            )
                        }
                        wrapperClassName="mt-1"
                        className={cn(INPUT, 'mt-0')}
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
    const discard = useDiscardGuard(form.isDirty, onClose, form.processing);

    return (
        <Shell
            title="Edit NOA Remarks"
            description={noa}
            onClose={discard.requestClose}
            nested={discard.dialog}
            footer={
                <>
                    <Button variant="outline" onClick={discard.requestClose}>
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
                        className="bg-primary text-primary-foreground hover:bg-primary/90"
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
