import { useForm } from '@inertiajs/react';
import {
    IconClipboardCheck as ClipboardCheck,
    IconEdit as PencilLine,
} from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import { EmptyState } from '@/components/pmis/empty-state';
import { focusFirstError } from '@/components/pmis/focus-first-error';
import { DateInput } from '@/components/pmis/forms/date-input';
import { ModalFooter, ModalHeader } from '@/components/pmis/modal-frame';
import { Pager, usePager } from '@/components/pmis/pmu-rows';
import type { SupplyRow } from '@/components/pmis/supply-rows';
import {
    SUPPLY_COLUMNS,
    SupplyCells,
    TableFrame,
    th,
} from '@/components/pmis/supply-rows';
import { useDiscardGuard } from '@/components/pmis/use-discard-guard';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Spinner } from '@/components/ui/spinner';
import { useCan } from '@/hooks/use-can';
import { showAlert } from '@/lib/pmis-alert';
import { cn } from '@/lib/utils';
import { THEAD } from '@/components/pmis/list-ui';

const FIELDS = [
    'description',
    'deadline',
    'date_of_delivery',
    'date_of_acceptance',
    'delivery_completion',
    'date_received_from_end_user',
] as const;

type Field = (typeof FIELDS)[number];

type Row = SupplyRow & {
    key: string;
    spo: Record<Field, string>;
};

/** The Supply list's `edit` prop (App\Support\SupplyEditData::for()). */
export type SupplyEditData = {
    supply: {
        id: number;
        po_contract_number: string;
        date_forwarded: string | null;
        date_received: string | null;
        remarks: string | null;
    };
    rows: Row[];
};

const INPUT =
    'mt-1 block w-full rounded-lg border border-input bg-background text-foreground px-3 py-1.5 text-sm';

const toast = (errs: Record<string, string>) =>
    showAlert({
        title: 'Error',
        text: Object.values(errs).join('\n'),
        icon: 'error',
        toast: true,
        position: 'top-end',
    });

/**
 * v1 SupplyEditPage: bulk-edit the supply details of a PO's PRs / items, as
 * a modal over the Supply list (?edit=supplies.id; user, 2026-12-10). Its
 * actions return to the list with the modal still open, so `data` is always
 * the saved state. It keeps no unsaved edits of its own (they live in its
 * Edit / Remarks modals, which ask before discarding), so closing it never
 * asks.
 */
export function SupplyEditDialog({
    data: { supply, rows },
    onClose,
    onOpenPr,
    prModal,
}: {
    data: SupplyEditData;
    onClose: () => void;
    /** A PR number opens the PR's View Details modal. */
    onOpenPr: (procID: string) => void;
    /** That modal, rendered inside this one's DialogContent while it is open. */
    prModal?: ReactNode;
}) {
    const can = useCan();
    const [selected, setSelected] = useState<string[]>([]);
    const [editing, setEditing] = useState<Record<Field, string> | null>(null);
    const [editingRemarks, setEditingRemarks] = useState(false);
    const pager = usePager(rows);
    const pageKeys = pager.shown.map((r) => r.key);
    const pageAllSelected =
        pageKeys.length > 0 && pageKeys.every((k) => selected.includes(k));

    const toggle = (key: string) =>
        setSelected((s) =>
            s.includes(key) ? s.filter((k) => k !== key) : [...s, key],
        );

    /** v1 openBulkEditModal(): the selected rows must share the same details. */
    const openEdit = () => {
        const chosen = rows.filter((r) => selected.includes(r.key));
        const snapshots = new Set(
            chosen.map((r) => JSON.stringify(FIELDS.map((f) => r.spo[f]))),
        );
        if (snapshots.size > 1) {
            showAlert({
                title: 'Conflicting Data',
                text: 'The selected items have different supply details. Please select items with identical data or edit them one at a time.',
                icon: 'error',
                toast: true,
                position: 'top-end',
            });

            return;
        }

        const first = chosen[0]?.spo;
        setEditing(
            Object.fromEntries(
                FIELDS.map((f) => [f, first?.[f] ?? '']),
            ) as Record<Field, string>,
        );
    };

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(110rem,96vw)]">
                <ModalHeader
                    title="Update Supply"
                    description={
                        <>PO / Contract No. {supply.po_contract_number}</>
                    }
                />
                <div className="pmis-brand-fields pmis-brand-buttons pmis-scrollbar min-h-0 flex-1 space-y-4 overflow-y-auto bg-pmis-page p-4">
                    <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
                        <div className="h-1.5 bg-pmis-mid" />
                        <div className="grid grid-cols-1 gap-3 p-5 md:grid-cols-4">
                            <div className="rounded-lg bg-pmis-head p-3">
                                <p className="text-xs font-medium text-pmis-head-foreground">
                                    PO / Contract No.
                                </p>
                                <p className="text-lg font-bold text-pmis-head-foreground">
                                    {supply.po_contract_number}
                                </p>
                            </div>
                            <Info label="Date Forwarded from PMU">
                                {supply.date_forwarded ?? '—'}
                            </Info>
                            <Info label="Date Received">
                                {supply.date_received ? (
                                    <span className="text-pmis-head-foreground">
                                        {supply.date_received}
                                    </span>
                                ) : (
                                    <span className="font-normal text-muted-foreground">
                                        Not yet received
                                    </span>
                                )}
                            </Info>
                            <div>
                                <div className="flex items-center justify-between">
                                    <p className="text-xs font-medium text-muted-foreground">
                                        Remarks
                                    </p>
                                    {can('update_supply') && (
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setEditingRemarks(true)
                                            }
                                            aria-label="Edit remarks"
                                            className="text-xs font-medium text-pmis-head-foreground hover:underline"
                                        >
                                            Edit
                                        </button>
                                    )}
                                </div>
                                <p className="mt-0.5 text-sm whitespace-pre-line text-foreground">
                                    {supply.remarks || '—'}
                                </p>
                            </div>
                        </div>
                    </div>

                    <section className="space-y-3 rounded-xl border border-border bg-card p-4 shadow-xs">
                        <div>
                            <h3 className="font-semibold text-pmis-head-foreground">
                                Linked PRs / Items{' '}
                                <span className="ml-1 rounded-full bg-pmis-head px-2 text-xs text-pmis-head-foreground">
                                    {rows.length}
                                </span>
                            </h3>
                            <p className="text-xs text-muted-foreground">
                                Select items to bulk-edit supply details
                            </p>
                        </div>
                        <TableFrame>
                            <thead className={cn(THEAD, 'sticky top-0 z-10')}>
                                <tr>
                                    <th className={cn(th, 'w-10')}>
                                        <input
                                            type="checkbox"
                                            aria-label="Select all on this page"
                                            checked={pageAllSelected}
                                            onChange={() =>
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
                                            className="size-4 accent-pmis-mid"
                                        />
                                    </th>
                                    {SUPPLY_COLUMNS.map((h) => (
                                        <th
                                            key={h}
                                            className={cn(
                                                th,
                                                h === 'Contract Amount' &&
                                                    'text-right',
                                            )}
                                        >
                                            {h}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
                                {pager.shown.length === 0 ? (
                                    <tr>
                                        <td colSpan={SUPPLY_COLUMNS.length + 1}>
                                            <EmptyState
                                                compact
                                                title="No linked procurement records found."
                                            />
                                        </td>
                                    </tr>
                                ) : (
                                    pager.shown.map((r) => (
                                        <tr
                                            key={r.key}
                                            className={cn(
                                                selected.includes(r.key)
                                                    ? 'bg-pmis-hover'
                                                    : 'hover:bg-muted/40',
                                            )}
                                        >
                                            <td className="px-2.5 py-2">
                                                <input
                                                    type="checkbox"
                                                    aria-label={`Select ${r.pr_number ?? ''} ${r.description ?? ''}`}
                                                    checked={selected.includes(
                                                        r.key,
                                                    )}
                                                    onChange={() =>
                                                        toggle(r.key)
                                                    }
                                                    className="size-4 accent-pmis-mid"
                                                />
                                            </td>
                                            <SupplyCells
                                                r={r}
                                                onOpenPr={onOpenPr}
                                            />
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </TableFrame>
                        <Pager pager={pager} />
                    </section>

                    {/* Floating bar (as the lists'): stays in view while the table scrolls. */}
                    {selected.length > 0 && (
                        <div className="sticky bottom-0 z-20 flex justify-center">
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
                                    className="h-8 bg-primary text-primary-foreground hover:bg-primary/90"
                                >
                                    <PencilLine />
                                    Edit
                                </Button>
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
                        supplyId={supply.id}
                        rows={selected}
                        initial={editing}
                        onClose={() => setEditing(null)}
                        onSaved={() => {
                            setEditing(null);
                            setSelected([]);
                        }}
                    />
                )}
                {editingRemarks && (
                    <RemarksDialog
                        supply={supply}
                        onClose={() => setEditingRemarks(false)}
                    />
                )}
                {prModal}
            </DialogContent>
        </Dialog>
    );
}

function Info({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div>
            <p className="text-xs font-medium text-muted-foreground">{label}</p>
            <p className="mt-0.5 text-sm font-semibold text-foreground">
                {children}
            </p>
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
    description: string;
    wide?: boolean;
    children: ReactNode;
    footer: ReactNode;
    onClose: () => void;
    /** A dialog over this one, rendered inside its DialogContent. */
    nested?: ReactNode;
}) {
    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent
                className={cn(
                    'flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-0',
                    wide ? 'sm:max-w-3xl' : 'sm:max-w-lg',
                )}
            >
                <ModalHeader title={title} description={description} />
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

/** v1's "Edit — Supply Details" modal. */
function BulkEditDialog({
    supplyId,
    rows,
    initial,
    onClose,
    onSaved,
}: {
    supplyId: number;
    rows: string[];
    initial: Record<Field, string>;
    onClose: () => void;
    onSaved: () => void;
}) {
    const form = useForm<Record<Field, string>>(initial);
    const { data, setData, errors } = form;
    const discard = useDiscardGuard(form.isDirty, onClose, form.processing);
    const formRef = useRef<HTMLDivElement>(null);
    // Bumped by a failed save; the effect runs after the errors have rendered.
    const [errorRound, setErrorRound] = useState(0);
    useEffect(() => {
        if (errorRound > 0) {
            focusFirstError(formRef.current);
        }
    }, [errorRound]);

    const save = () => {
        form.transform((d) => ({ ...d, rows }));
        form.put(`/supply/${supplyId}/po`, {
            preserveScroll: true,
            onSuccess: onSaved,
            onError: (errs) => {
                toast(errs);
                setErrorRound((n) => n + 1);
            },
        });
    };

    const field = (
        key: Field,
        label: string,
        type: 'date' | 'datetime-local' = 'date',
    ) => (
        <label className="block">
            <span className="text-sm font-medium text-foreground/80">
                {label}
            </span>
            <DateInput
                type={type}
                value={data[key]}
                onChange={(e) => setData(key, e.target.value)}
                wrapperClassName="mt-1"
                className={cn(INPUT, 'mt-0')}
            />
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
            title="Edit — Supply Details"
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
                        Save
                    </Button>
                </>
            }
        >
            <div
                ref={formRef}
                className="grid grid-cols-1 gap-3 md:grid-cols-3"
            >
                <label className="block md:col-span-3">
                    <span className="text-sm font-medium text-foreground/80">
                        Description / Item(s)
                    </span>
                    <textarea
                        rows={2}
                        value={data.description}
                        placeholder="Enter description or items..."
                        onChange={(e) => setData('description', e.target.value)}
                        className={INPUT}
                    />
                    {errors.description && (
                        <span data-field-error className="text-sm text-red-600">
                            {errors.description}
                        </span>
                    )}
                </label>
                {field('deadline', 'Deadline')}
                {field('date_of_delivery', 'Date of Delivery')}
                {field('date_of_acceptance', 'Date of Acceptance')}
                {field('delivery_completion', 'Delivery Completion')}
                {field(
                    'date_received_from_end_user',
                    'Date Received from End User',
                    'datetime-local',
                )}
            </div>
        </Shell>
    );
}

/** v1's "Edit Remarks" modal. */
function RemarksDialog({
    supply,
    onClose,
}: {
    supply: SupplyEditData['supply'];
    onClose: () => void;
}) {
    const form = useForm({ remarks: supply.remarks ?? '' });
    const discard = useDiscardGuard(form.isDirty, onClose, form.processing);

    return (
        <Shell
            title="Edit Remarks"
            description={supply.po_contract_number}
            onClose={discard.requestClose}
            nested={discard.dialog}
            footer={
                <>
                    <Button variant="outline" onClick={discard.requestClose}>
                        Cancel
                    </Button>
                    <Button
                        onClick={() =>
                            form.put(`/supply/${supply.id}/remarks`, {
                                preserveScroll: true,
                                onSuccess: onClose,
                                onError: toast,
                            })
                        }
                        disabled={form.processing}
                        className="bg-primary text-primary-foreground hover:bg-primary/90"
                    >
                        {form.processing && <Spinner />}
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
                    placeholder="Enter remarks..."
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
