import { Head, router, useForm } from '@inertiajs/react';
import { ArrowLeft, PencilLine, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { useState } from 'react';
import { Pager, usePager } from '@/components/pmis/pmu-rows';
import type { SupplyRow } from '@/components/pmis/supply-rows';
import {
    SUPPLY_COLUMNS,
    SupplyCells,
    TableFrame,
    th,
} from '@/components/pmis/supply-rows';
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
import { useCan } from '@/hooks/use-can';
import { showAlert } from '@/lib/pmis-alert';
import { cn } from '@/lib/utils';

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

type Props = {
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
    'mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500 dark:border-neutral-600 dark:bg-neutral-700 dark:text-white';

const toast = (errs: Record<string, string>) =>
    showAlert({
        title: 'Error',
        text: Object.values(errs).join('\n'),
        icon: 'error',
        toast: true,
        position: 'top-end',
    });

/** v1 SupplyEditPage: bulk-edit the supply details of a PO's PRs / items. */
export default function SupplyEdit({ supply, rows }: Props) {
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
                timer: 5000,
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
        <>
            <Head title="Supply" />
            <div className="space-y-5 pb-4">
                <div className="flex items-center justify-between gap-3">
                    <h1 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-white">
                        Update Supply
                    </h1>
                    <Button
                        variant="outline"
                        onClick={() => router.get('/supply')}
                    >
                        <ArrowLeft />
                        Back to Supply
                    </Button>
                </div>

                <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm dark:border-neutral-700 dark:bg-neutral-800">
                    <div className="h-1.5 bg-emerald-600" />
                    <div className="grid grid-cols-1 gap-4 p-5 md:grid-cols-4">
                        <div className="rounded-lg bg-emerald-50 p-3 dark:bg-emerald-900/20">
                            <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                                PO / Contract No.
                            </p>
                            <p className="text-lg font-bold text-emerald-800 dark:text-emerald-200">
                                {supply.po_contract_number}
                            </p>
                        </div>
                        <Info label="Date Forwarded from PMU">
                            {supply.date_forwarded ?? '—'}
                        </Info>
                        <Info label="Date Received">
                            {supply.date_received ? (
                                <span className="text-emerald-700 dark:text-emerald-400">
                                    {supply.date_received}
                                </span>
                            ) : (
                                <span className="font-normal text-gray-400">
                                    Not yet received
                                </span>
                            )}
                        </Info>
                        <div>
                            <div className="flex items-center justify-between">
                                <p className="text-xs font-medium text-gray-500">
                                    Remarks
                                </p>
                                {can('update_supply') && (
                                    <button
                                        type="button"
                                        onClick={() => setEditingRemarks(true)}
                                        aria-label="Edit remarks"
                                        className="text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400"
                                    >
                                        Edit
                                    </button>
                                )}
                            </div>
                            <p className="mt-0.5 text-sm whitespace-pre-line text-gray-900 dark:text-white">
                                {supply.remarks || '—'}
                            </p>
                        </div>
                    </div>
                </div>

                {selected.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-3 dark:border-emerald-800 dark:bg-emerald-900/20">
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
                        </div>
                    </div>
                )}

                <section className="space-y-3 rounded-xl border border-gray-200 bg-white p-4 shadow-sm dark:border-neutral-700 dark:bg-neutral-800">
                    <div>
                        <h3 className="font-semibold text-gray-900 dark:text-white">
                            Linked PRs / Items{' '}
                            <span className="ml-1 rounded-full bg-emerald-100 px-2 text-xs text-emerald-700">
                                {rows.length}
                            </span>
                        </h3>
                        <p className="text-xs text-gray-500">
                            Select items to bulk-edit supply details
                        </p>
                    </div>
                    <TableFrame>
                        <thead className="sticky top-0 z-10 bg-gray-50 dark:bg-neutral-900">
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
                                        className="size-4 accent-emerald-600"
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
                        <tbody className="divide-y divide-gray-100 dark:divide-neutral-700">
                            {pager.shown.length === 0 ? (
                                <tr>
                                    <td
                                        colSpan={SUPPLY_COLUMNS.length + 1}
                                        className="px-3 py-8 text-center text-sm text-gray-500"
                                    >
                                        No linked procurement records found.
                                    </td>
                                </tr>
                            ) : (
                                pager.shown.map((r) => (
                                    <tr
                                        key={r.key}
                                        className={cn(
                                            selected.includes(r.key)
                                                ? 'bg-emerald-50/60 dark:bg-emerald-500/5'
                                                : 'hover:bg-gray-50 dark:hover:bg-neutral-700/50',
                                        )}
                                    >
                                        <td className="px-3 py-2.5">
                                            <input
                                                type="checkbox"
                                                aria-label={`Select ${r.pr_number ?? ''} ${r.description ?? ''}`}
                                                checked={selected.includes(
                                                    r.key,
                                                )}
                                                onChange={() => toggle(r.key)}
                                                className="size-4 accent-emerald-600"
                                            />
                                        </td>
                                        <SupplyCells r={r} />
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </TableFrame>
                    <Pager pager={pager} />
                </section>
            </div>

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
        </>
    );
}

function Info({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div>
            <p className="text-xs font-medium text-gray-500">{label}</p>
            <p className="mt-0.5 text-sm font-semibold text-gray-900 dark:text-white">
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
}: {
    title: string;
    description: string;
    wide?: boolean;
    children: ReactNode;
    footer: ReactNode;
    onClose: () => void;
}) {
    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent
                className={cn(
                    'max-h-[90dvh] overflow-y-auto border-t-4 border-t-emerald-600',
                    wide ? 'sm:max-w-3xl' : 'sm:max-w-lg',
                )}
            >
                <DialogHeader className="-mx-6 -mt-6 rounded-t-xl border-b border-emerald-100 bg-emerald-50 px-6 py-4 pr-12 dark:border-emerald-500/20 dark:bg-emerald-500/10">
                    <DialogTitle className="text-emerald-800 dark:text-emerald-200">
                        {title}
                    </DialogTitle>
                    <DialogDescription>{description}</DialogDescription>
                </DialogHeader>
                {children}
                <DialogFooter className="sticky -bottom-6 -mx-6 -mb-6 rounded-b-2xl border-t border-gray-100 bg-background px-6 py-4 dark:border-neutral-700">
                    {footer}
                </DialogFooter>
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

    const save = () => {
        form.transform((d) => ({ ...d, rows }));
        form.put(`/supply/${supplyId}/po`, {
            preserveScroll: true,
            onSuccess: onSaved,
            onError: toast,
        });
    };

    const field = (key: Field, label: string, type = 'date') => (
        <label className="block">
            <span className="text-sm font-medium text-gray-700 dark:text-gray-200">
                {label}
            </span>
            <input
                type={type}
                value={data[key]}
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
            title="Edit — Supply Details"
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
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <label className="block md:col-span-3">
                    <span className="text-sm font-medium text-gray-700 dark:text-gray-200">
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
                        <span className="text-sm text-red-600">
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
    supply: Props['supply'];
    onClose: () => void;
}) {
    const form = useForm({ remarks: supply.remarks ?? '' });

    return (
        <Shell
            title="Edit Remarks"
            description={supply.po_contract_number}
            onClose={onClose}
            footer={
                <>
                    <Button variant="outline" onClick={onClose}>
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
                        className="bg-emerald-600 text-white hover:bg-emerald-700"
                    >
                        {form.processing && <Spinner />}
                        Save Remarks
                    </Button>
                </>
            }
        >
            <label className="block">
                <span className="text-sm font-medium">
                    Remarks <span className="text-gray-400">(optional)</span>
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
