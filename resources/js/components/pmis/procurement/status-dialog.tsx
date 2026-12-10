import { useForm } from '@inertiajs/react';
import { Check, CircleCheck } from 'lucide-react';
import { useState } from 'react';
import { DiscardChangesDialog } from '@/components/pmis/discard-changes-dialog';
import { PmisTextarea } from '@/components/pmis/forms/pmis-fields';
import { PmisSelect } from '@/components/pmis/forms/pmis-select';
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
import { showAlert } from '@/lib/pmis-alert';
import { cn } from '@/lib/utils';

type Option = { value: number; label: string };

type Item = {
    prItemID: string;
    item_no: string | null;
    description: string | null;
    amount: string;
    stage_id: number | null;
    remarks_id: number | null;
    notes: string | null;
};

/** The `status` prop of the procurement list (?status=procID). */
export type StatusDialogData = {
    procurement: {
        procID: string;
        pr_number: string | null;
        procurement_program_project: string | null;
        procurement_type: 'perLot' | 'perItem';
        stage_id: number | null;
        remarks_id: number | null;
        notes: string | null;
        items: Item[];
    };
    stages: Option[];
    remarks: Option[];
};

type ItemValue = {
    prItemID: string;
    stage_id: number | null;
    remarks_id: number | null;
    notes: string;
};

const SELECT =
    'block w-full rounded-lg border border-input bg-background text-foreground px-2 py-1.5 text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500';

/**
 * v1 PRUpdateStatus as a modal over the procurement list: the PR (read-only)
 * and its new stage / remark / notes, for the lot or for each item.
 */
export function StatusDialog({
    data: { procurement, stages, remarks },
    onClose,
}: {
    data: StatusDialogData;
    onClose: () => void;
}) {
    const isPerItem = procurement.procurement_type === 'perItem';
    const [confirmingClose, setConfirmingClose] = useState(false);
    const form = useForm({
        selectedStageId: procurement.stage_id,
        remarksId: procurement.remarks_id,
        lotNotes: procurement.notes ?? '',
        items: procurement.items.map((item): ItemValue => ({
            prItemID: item.prItemID,
            stage_id: item.stage_id,
            remarks_id: item.remarks_id,
            notes: item.notes ?? '',
        })),
    });
    const { data, setData, errors } = form;

    const setItem = (index: number, changes: Partial<ItemValue>) =>
        setData(
            'items',
            data.items.map((item, i) =>
                i === index ? { ...item, ...changes } : item,
            ),
        );

    // The list's query rides along, so saving returns to the same page and filters.
    const save = () =>
        form.put(
            `/procurements/${procurement.procID}/update_status${window.location.search}`,
            {
                preserveScroll: true,
                preserveState: true,
                onError: (errs) =>
                    showAlert({
                        title: 'ERROR!',
                        text: Object.values(errs).join('\n'),
                        icon: 'error',
                        toast: true,
                        position: 'top-end',
                    }),
            },
        );

    // Unsaved changes: ask first, in a confirm dialog over this one.
    const requestClose = () => {
        if (form.processing) {
            return;
        }

        if (form.isDirty) {
            setConfirmingClose(true);
        } else {
            onClose();
        }
    };

    return (
        <Dialog open onOpenChange={(open) => !open && requestClose()}>
            <DialogContent
                className={cn(
                    'border-t-4 border-t-emerald-600',
                    isPerItem
                        ? 'max-h-[90dvh] overflow-y-auto sm:max-w-6xl'
                        : 'sm:max-w-4xl',
                )}
            >
                <DialogHeader className="-mx-6 -mt-6 rounded-t-xl border-b border-emerald-100 bg-emerald-50 px-6 py-4 pr-12 dark:border-emerald-500/20 dark:bg-emerald-500/10">
                    <DialogTitle className="flex items-center gap-2 text-emerald-800 dark:text-emerald-200">
                        <CircleCheck className="size-5" />
                        Update Status
                    </DialogTitle>
                    <DialogDescription>
                        PR No.{' '}
                        <span className="font-semibold text-foreground">
                            {procurement.pr_number}
                        </span>{' '}
                        · {isPerItem ? 'Per Item' : 'Per Lot'}
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-4">
                    <div className="flex flex-col">
                        <span className="mb-1 text-sm font-medium text-muted-foreground">
                            Procurement Program / Project
                        </span>
                        <div className="rounded-md border border-border bg-muted/40 px-3 py-2 text-sm">
                            {procurement.procurement_program_project}
                        </div>
                    </div>

                    {isPerItem ? (
                        <div>
                            <h3 className="mb-2 text-sm font-semibold text-foreground/80">
                                Update Item Status
                            </h3>
                            <div className="overflow-x-auto rounded-lg border border-border">
                                <table className="min-w-full divide-y divide-border">
                                    <thead className="bg-muted">
                                        <tr className="text-xs font-semibold text-muted-foreground">
                                            <th className="w-12 px-3 py-2 text-center">
                                                No.
                                            </th>
                                            <th className="px-3 py-2 text-left">
                                                Description
                                            </th>
                                            <th className="w-28 px-3 py-2 text-right">
                                                Amount
                                            </th>
                                            <th className="w-56 px-3 py-2 text-center">
                                                Stage
                                            </th>
                                            <th className="w-48 px-3 py-2 text-center">
                                                Remarks
                                            </th>
                                            <th className="w-64 px-3 py-2 text-center">
                                                Notes
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-border">
                                        {procurement.items.length === 0 ? (
                                            <tr>
                                                <td
                                                    colSpan={6}
                                                    className="px-3 py-4 text-center text-muted-foreground"
                                                >
                                                    No items found
                                                </td>
                                            </tr>
                                        ) : (
                                            procurement.items.map(
                                                (item, index) => {
                                                    const value =
                                                        data.items[index];

                                                    return value ? (
                                                        <ItemRow
                                                            key={item.prItemID}
                                                            item={item}
                                                            value={value}
                                                            stages={stages}
                                                            remarks={remarks}
                                                            onChange={(
                                                                changes,
                                                            ) =>
                                                                setItem(
                                                                    index,
                                                                    changes,
                                                                )
                                                            }
                                                        />
                                                    ) : null;
                                                },
                                            )
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-7">
                            <PmisSelect
                                id="selectedStageId"
                                label="Procurement Stage"
                                value={data.selectedStageId}
                                onChange={(v) =>
                                    setData(
                                        'selectedStageId',
                                        v === null ? null : Number(v),
                                    )
                                }
                                options={stages}
                                colspan="md:col-span-3"
                                error={errors.selectedStageId}
                            />
                            <PmisSelect
                                id="remarksId"
                                label="Remark"
                                value={data.remarksId}
                                onChange={(v) =>
                                    setData(
                                        'remarksId',
                                        v === null ? null : Number(v),
                                    )
                                }
                                options={remarks}
                                colspan="md:col-span-2"
                                error={errors.remarksId}
                            />
                            <PmisTextarea
                                id="lotNotes"
                                label="Notes"
                                value={data.lotNotes}
                                onChange={(v) => setData('lotNotes', v)}
                                maxLength={5000}
                                rows={1}
                                placeholder="Notes here"
                                autoResize
                                colspan="md:col-span-7"
                                error={errors.lotNotes}
                            />
                        </div>
                    )}
                </div>

                <DialogFooter
                    className={cn(
                        '-mx-6 -mb-6 rounded-b-2xl border-t border-border bg-background px-6 py-4',
                        isPerItem && 'sticky -bottom-6',
                    )}
                >
                    <Button
                        type="button"
                        variant="outline"
                        onClick={requestClose}
                        disabled={form.processing}
                    >
                        Cancel
                    </Button>
                    <Button
                        type="button"
                        onClick={save}
                        disabled={form.processing}
                        className="bg-emerald-600 text-white hover:bg-emerald-700"
                    >
                        {form.processing ? <Spinner /> : <Check />}
                        Save
                    </Button>
                </DialogFooter>

                <DiscardChangesDialog
                    open={confirmingClose}
                    onKeepEditing={() => setConfirmingClose(false)}
                    onDiscard={onClose}
                />
            </DialogContent>
        </Dialog>
    );
}

const toId = (value: string) => (value === '' ? null : Number(value));

/** One item: its new stage, remark and notes (v1 pre-selects the current ones). */
function ItemRow({
    item,
    value,
    stages,
    remarks,
    onChange,
}: {
    item: Item;
    value: ItemValue;
    stages: Option[];
    remarks: Option[];
    onChange: (changes: Partial<ItemValue>) => void;
}) {
    return (
        <tr>
            <td className="px-3 py-2 text-center text-sm">{item.item_no}</td>
            <td className="px-3 py-2 text-sm">{item.description}</td>
            <td className="px-3 py-2 text-right text-sm whitespace-nowrap">
                {item.amount}
            </td>
            <td className="px-3 py-2">
                <select
                    aria-label={`Item ${item.item_no} stage`}
                    className={SELECT}
                    value={value.stage_id ?? ''}
                    onChange={(e) =>
                        onChange({ stage_id: toId(e.target.value) })
                    }
                >
                    <option value="">Select Stage</option>
                    {stages.map((s) => (
                        <option key={s.value} value={s.value}>
                            {s.label}
                        </option>
                    ))}
                </select>
            </td>
            <td className="px-3 py-2">
                <select
                    aria-label={`Item ${item.item_no} remark`}
                    className={SELECT}
                    value={value.remarks_id ?? ''}
                    onChange={(e) =>
                        onChange({ remarks_id: toId(e.target.value) })
                    }
                >
                    <option value="">Select</option>
                    {remarks.map((r) => (
                        <option key={r.value} value={r.value}>
                            {r.label}
                        </option>
                    ))}
                </select>
            </td>
            <td className="px-3 py-2">
                <textarea
                    aria-label={`Item ${item.item_no} notes`}
                    rows={1}
                    maxLength={5000}
                    placeholder="Add notes..."
                    value={value.notes}
                    onChange={(e) => onChange({ notes: e.target.value })}
                    className="block field-sizing-content w-full resize-none rounded-lg border border-input bg-background px-2 py-1 text-sm text-foreground focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500"
                />
            </td>
        </tr>
    );
}
