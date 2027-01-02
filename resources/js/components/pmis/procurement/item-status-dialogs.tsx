import {
    IconCheck as Check,
    IconClipboardCheck as ClipboardCheck,
    IconPencil as Pencil,
} from '@tabler/icons-react';
import { PmisTextarea } from '@/components/pmis/forms/pmis-fields';
import { PmisSelect } from '@/components/pmis/forms/pmis-select';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Spinner } from '@/components/ui/spinner';
import { ModalFooter, ModalHeader } from '@/components/pmis/modal-frame';
import { cn } from '@/lib/utils';
import { THEAD } from '@/components/pmis/list-ui';

type Option = { value: number; label: string };

/** What a bulk edit applies; a blank field keeps each item's current value. */
export type BulkValues = {
    stage_id: number | null;
    remarks_id: number | null;
    notes: string;
};

export const EMPTY_BULK: BulkValues = {
    stage_id: null,
    remarks_id: null,
    notes: '',
};

/**
 * The fields that differ from `initial`; the rest go blank, so they are not
 * written. Against EMPTY_BULK that is every filled field.
 */
export function changesFrom(
    values: BulkValues,
    initial: BulkValues,
): BulkValues {
    return {
        stage_id: values.stage_id === initial.stage_id ? null : values.stage_id,
        remarks_id:
            values.remarks_id === initial.remarks_id ? null : values.remarks_id,
        notes: values.notes.trim() === initial.notes.trim() ? '' : values.notes,
    };
}

/** The item as the review shows it. */
type ReviewItem = {
    item_no: string | null;
    description: string | null;
};

const labelOf = (options: Option[], id: number | null) =>
    options.find((o) => o.value === id)?.label;

/** At the left of the dialog footer while items are ticked. */
export function ItemSelectionBar({
    count,
    onClear,
    onBulkEdit,
}: {
    count: number;
    onClear: () => void;
    onBulkEdit: () => void;
}) {
    return (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 sm:mr-auto">
            <span className="flex items-center gap-2 text-sm font-semibold text-pmis-head-foreground">
                <ClipboardCheck className="size-4" />
                {count} item{count === 1 ? '' : 's'} selected
            </span>
            <button
                type="button"
                onClick={onClear}
                className="text-xs font-medium text-red-600 hover:text-red-700 dark:text-red-400"
            >
                Clear
            </button>
            <Button
                type="button"
                onClick={onBulkEdit}
                className="h-8 bg-primary text-primary-foreground hover:bg-primary/90"
            >
                <Pencil />
                Bulk Edit ({count})
            </Button>
        </div>
    );
}

/**
 * Step 1: the Update Status fields to apply to the ticked items, or to the one
 * item opened with its pencil (`itemNo`, filled with its current values).
 */
export function BulkEditModal({
    count,
    itemNo,
    initial = EMPTY_BULK,
    values,
    onChange,
    stages,
    remarks,
    onCancel,
    onReview,
}: {
    count: number;
    itemNo?: string | null;
    initial?: BulkValues;
    values: BulkValues;
    onChange: (values: BulkValues) => void;
    stages: Option[];
    remarks: Option[];
    onCancel: () => void;
    onReview: () => void;
}) {
    const single = itemNo !== undefined;
    const changes = changesFrom(values, initial);
    const canReview =
        changes.stage_id !== null ||
        changes.remarks_id !== null ||
        changes.notes.trim() !== '';

    return (
        <Dialog open onOpenChange={(open) => !open && onCancel()}>
            <DialogContent
                // The Stage select opens its list on focus: keep it closed.
                onOpenAutoFocus={(e) => e.preventDefault()}
                className="bg-pmis-page sm:max-w-2xl"
            >
                <ModalHeader
                    padded
                    icon={Pencil}
                    title={single ? `Edit Item ${itemNo ?? ''}` : 'Bulk Edit'}
                    description={
                        single ? (
                            'Change what you need to.'
                        ) : (
                            <>
                                Set the status of {count} selected item
                                {count === 1 ? '' : 's'}. A blank field keeps
                                each item's current value.
                            </>
                        )
                    }
                />
                <div className="pmis-brand-fields pmis-brand-buttons grid grid-cols-1 gap-3 rounded-xl border border-border bg-card p-4 md:grid-cols-5">
                    <PmisSelect
                        id="bulkStage"
                        label="Procurement Stage"
                        value={values.stage_id}
                        onChange={(v) =>
                            onChange({
                                ...values,
                                stage_id: v === null ? null : Number(v),
                            })
                        }
                        options={stages}
                        colspan="md:col-span-3"
                    />
                    <PmisSelect
                        id="bulkRemark"
                        label="Remark"
                        value={values.remarks_id}
                        onChange={(v) =>
                            onChange({
                                ...values,
                                remarks_id: v === null ? null : Number(v),
                            })
                        }
                        options={remarks}
                        colspan="md:col-span-2"
                    />
                    <PmisTextarea
                        id="bulkNotes"
                        label="Notes"
                        value={values.notes}
                        onChange={(v) => onChange({ ...values, notes: v })}
                        maxLength={5000}
                        rows={1}
                        placeholder="Notes here"
                        autoResize
                        colspan="md:col-span-5"
                    />
                    {single && (
                        <p className="text-xs text-muted-foreground md:col-span-5">
                            Emptying a field keeps its current value, so a saved
                            note can't be erased here.
                        </p>
                    )}
                </div>
                <ModalFooter padded>
                    <Button type="button" variant="outline" onClick={onCancel}>
                        Cancel
                    </Button>
                    <Button
                        type="button"
                        onClick={onReview}
                        disabled={!canReview}
                        className="bg-primary text-primary-foreground hover:bg-primary/90"
                    >
                        Update
                    </Button>
                </ModalFooter>
            </DialogContent>
        </Dialog>
    );
}

/** Step 2: what the bulk edit will fill in, and for which items. */
export function BulkReviewDialog({
    title = 'Review bulk edit',
    items,
    values,
    stages,
    remarks,
    processing,
    onBack,
    onApply,
}: {
    title?: string;
    items: ReviewItem[];
    values: BulkValues;
    stages: Option[];
    remarks: Option[];
    processing: boolean;
    onBack: () => void;
    onApply: () => void;
}) {
    return (
        <Dialog open onOpenChange={(open) => !open && !processing && onBack()}>
            <DialogContent className="max-h-[90dvh] grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden bg-pmis-page sm:max-w-2xl">
                <ModalHeader
                    padded
                    title={title}
                    description={
                        <>
                            This updates and saves {items.length} item
                            {items.length === 1 ? '' : 's'}.
                        </>
                    }
                />
                <div className="pmis-scrollbar -mx-5 grid min-h-0 gap-4 overflow-y-auto px-5 pb-1">
                    <ValueList
                        rows={[
                            ['Stage', labelOf(stages, values.stage_id)],
                            ['Remark', labelOf(remarks, values.remarks_id)],
                            ['Notes', values.notes.trim() || undefined],
                        ]}
                    />
                    <div className="max-h-48 overflow-y-auto rounded-lg border border-border bg-card">
                        <table className="min-w-full divide-y divide-border text-sm">
                            <thead
                                className={cn(
                                    THEAD,
                                    'sticky top-0 text-xs font-semibold',
                                )}
                            >
                                <tr>
                                    <th className="w-14 px-2.5 py-1.5 text-center">
                                        No.
                                    </th>
                                    <th className="px-2.5 py-1.5 text-left">
                                        Description
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
                                {items.map((item, i) => (
                                    <tr key={i}>
                                        <td className="px-2.5 py-1.5 text-center">
                                            {item.item_no}
                                        </td>
                                        <td className="px-2.5 py-1.5">
                                            {item.description}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
                <ModalFooter padded>
                    <Button
                        type="button"
                        variant="outline"
                        onClick={onBack}
                        disabled={processing}
                    >
                        Back
                    </Button>
                    <Button
                        type="button"
                        onClick={onApply}
                        disabled={processing}
                        className="bg-primary text-primary-foreground hover:bg-primary/90"
                    >
                        {processing ? <Spinner /> : <Check />}
                        Save {items.length} item
                        {items.length === 1 ? '' : 's'}
                    </Button>
                </ModalFooter>
            </DialogContent>
        </Dialog>
    );
}

function ValueList({ rows }: { rows: [string, string | undefined][] }) {
    return (
        <dl className="space-y-2 rounded-xl border border-border bg-card p-4 text-sm">
            {rows.map(([label, value]) => (
                <div key={label} className="flex gap-3">
                    <dt className="w-20 shrink-0 font-medium text-muted-foreground">
                        {label}
                    </dt>
                    <dd className="min-w-0 wrap-break-word whitespace-pre-wrap">
                        {value ?? (
                            <span className="text-muted-foreground italic">
                                unchanged
                            </span>
                        )}
                    </dd>
                </div>
            ))}
        </dl>
    );
}
