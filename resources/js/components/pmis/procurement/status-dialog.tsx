import { SectionHeading } from '@/components/pmis/section-tile';
import { EmptyState } from '@/components/pmis/empty-state';
import { useForm } from '@inertiajs/react';
import {
    IconCheck as Check,
    IconChevronLeft as ChevronLeft,
    IconChevronRight as ChevronRight,
    IconCircleCheck as CircleCheck,
    IconListDetails as ListDetails,
    IconPencil as Pencil,
} from '@tabler/icons-react';
import { useState } from 'react';
import {
    Muted,
    NoRemark,
    RemarkBadge,
    StageBadge,
} from '@/components/pmis/cells';
import { DiscardChangesDialog } from '@/components/pmis/discard-changes-dialog';
import { PmisTextarea } from '@/components/pmis/forms/pmis-fields';
import { PmisSelect } from '@/components/pmis/forms/pmis-select';
import {
    BulkEditModal,
    BulkReviewDialog,
    changesFrom,
    EMPTY_BULK,
    ItemSelectionBar,
} from '@/components/pmis/procurement/item-status-dialogs';
import type { BulkValues } from '@/components/pmis/procurement/item-status-dialogs';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Spinner } from '@/components/ui/spinner';
import { showAlert } from '@/lib/pmis-alert';
import { cn } from '@/lib/utils';
import { ModalFooter, ModalHeader } from '@/components/pmis/modal-frame';
import { THEAD } from '@/components/pmis/list-ui';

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

/** Items per page in the Per Item table (as in the list's items panel). */
const ITEMS_PER_PAGE = 10;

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

    // Per Item bulk edit: tick items (across pages), Bulk Edit (N) opens the
    // fields, Review shows what will be filled in, Apply fills the rows (a
    // blank field keeps each item's value). Save then has its own review.
    const [picked, setPicked] = useState<Set<string>>(new Set());
    const [bulk, setBulk] = useState<BulkValues>(EMPTY_BULK);
    const [bulkStep, setBulkStep] = useState<'closed' | 'edit' | 'review'>(
        'closed',
    );
    // The one item opened with its pencil; the ticked rows stay as they are.
    const [editing, setEditing] = useState<string | null>(null);
    const [page, setPage] = useState(1);
    const pages = Math.max(
        1,
        Math.ceil(procurement.items.length / ITEMS_PER_PAGE),
    );
    const offset = (Math.min(page, pages) - 1) * ITEMS_PER_PAGE;
    // The header checkbox ticks only the items on this page.
    const pageIds = procurement.items
        .slice(offset, offset + ITEMS_PER_PAGE)
        .map((i) => i.prItemID);
    const pagePicked =
        pageIds.length > 0 && pageIds.every((id) => picked.has(id));
    const togglePage = () =>
        setPicked((prev) => {
            const next = new Set(prev);

            for (const id of pageIds) {
                if (pagePicked) {
                    next.delete(id);
                } else {
                    next.add(id);
                }
            }

            return next;
        });
    const togglePicked = (prItemID: string) =>
        setPicked((prev) => {
            const next = new Set(prev);

            if (!next.delete(prItemID)) {
                next.add(prItemID);
            }

            return next;
        });
    const targets = editing === null ? picked : new Set([editing]);
    const targetItems = procurement.items.filter((i) =>
        targets.has(i.prItemID),
    );
    const valuesOf = (prItemID: string | null): BulkValues => {
        const item = data.items.find((i) => i.prItemID === prItemID);

        return item
            ? {
                  stage_id: item.stage_id,
                  remarks_id: item.remarks_id,
                  notes: item.notes,
              }
            : EMPTY_BULK;
    };
    const initial = valuesOf(editing);
    const changes = changesFrom(bulk, initial);
    const editItem = (prItemID: string) => {
        setEditing(prItemID);
        setBulk(valuesOf(prItemID));
        setBulkStep('edit');
    };
    const closeBulk = () => {
        setBulkStep('closed');
        setBulk(EMPTY_BULK);
        setEditing(null);
    };
    // Apply saves right away: only the target items are sent, with just the
    // changes (blank = null/empty, so nothing is written for that part).
    const applyBulk = () => {
        const applied = changes;
        const ids = targets;
        form.transform((d) => ({
            ...d,
            // Stay on the Update Status modal after saving.
            keep_open: true,
            items: d.items
                .filter((item) => ids.has(item.prItemID))
                .map((item) => ({
                    ...item,
                    stage_id: applied.stage_id,
                    remarks_id: applied.remarks_id,
                    notes: applied.notes.trim(),
                })),
        }));
        form.put(
            `/procurements/${procurement.procID}/update_status${window.location.search}`,
            {
                preserveScroll: true,
                preserveState: true,
                // Saved: the Review and Bulk Edit modals close; Update Status
                // stays open, its rows showing the saved values.
                onSuccess: () => {
                    setData(
                        'items',
                        form.data.items.map((item) =>
                            ids.has(item.prItemID)
                                ? {
                                      ...item,
                                      stage_id:
                                          applied.stage_id ?? item.stage_id,
                                      remarks_id:
                                          applied.remarks_id ?? item.remarks_id,
                                      notes:
                                          applied.notes.trim() !== ''
                                              ? applied.notes
                                              : item.notes,
                                  }
                                : item,
                        ),
                    );
                    if (editing === null) {
                        setPicked(new Set());
                    }

                    closeBulk();
                },
                onError: (errs) => {
                    closeBulk();
                    showAlert({
                        title: 'ERROR!',
                        text: Object.values(errs).join('\n'),
                        icon: 'error',
                        toast: true,
                        position: 'top-end',
                    });
                },
                // The plain Save sends every item again.
                onFinish: () => form.transform((d) => d),
            },
        );
    };

    // The list's query rides along, so saving returns to the same page and filters.
    const save = () =>
        form.put(
            `/procurements/${procurement.procID}/update_status${window.location.search}`,
            {
                preserveScroll: true,
                preserveState: true,
                onError: (errs) => {
                    showAlert({
                        title: 'ERROR!',
                        text: Object.values(errs).join('\n'),
                        icon: 'error',
                        toast: true,
                        position: 'top-end',
                    });
                },
            },
        );

    // Unsaved changes: ask first, in a confirm dialog over this one.
    const requestClose = () => {
        if (form.processing) {
            return;
        }

        // Per Item rows are read-only (Bulk Edit saves at once): nothing to discard.
        if (form.isDirty && !isPerItem) {
            setConfirmingClose(true);
        } else {
            onClose();
        }
    };

    return (
        <Dialog open onOpenChange={(open) => !open && requestClose()}>
            <DialogContent
                // Radix focuses the first field on open, and the Stage select
                // opens its list on focus: keep it closed until it is clicked.
                onOpenAutoFocus={(e) => e.preventDefault()}
                className={cn(
                    'bg-pmis-page',
                    isPerItem
                        ? 'max-h-[90dvh] grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden sm:max-w-6xl'
                        : 'sm:max-w-4xl',
                )}
            >
                <ModalHeader
                    padded
                    icon={CircleCheck}
                    title="Update Status"
                    description={
                        <>
                            PR No.{' '}
                            <span className="font-semibold text-foreground">
                                {procurement.pr_number}
                            </span>{' '}
                            · {isPerItem ? 'Per Item' : 'Per Lot'}
                        </>
                    }
                />

                <div
                    className={cn(
                        'pmis-brand-fields pmis-brand-buttons space-y-3',
                        isPerItem &&
                            'pmis-scrollbar -mx-5 min-h-0 overflow-y-auto px-5 pb-1',
                    )}
                >
                    <div className="flex flex-col rounded-xl border border-border bg-card p-4">
                        <span className="mb-1 text-sm font-medium text-muted-foreground">
                            Procurement Program / Project
                        </span>
                        <div className="rounded-lg border border-(--pmis-card-border) bg-pmis-alt px-3 py-2 text-sm">
                            {procurement.procurement_program_project}
                        </div>
                    </div>

                    {isPerItem ? (
                        <div className="rounded-xl border border-border bg-card p-4">
                            <SectionHeading icon={ListDetails}>
                                Update Item Status
                            </SectionHeading>
                            {procurement.items.length > 0 && (
                                <p className="mb-2 rounded-lg bg-pmis-band px-3 py-2 text-sm text-pmis-head-foreground">
                                    Tick items to edit them together, or use the
                                    pencil for one.
                                </p>
                            )}
                            <div className="overflow-x-auto rounded-lg border border-border">
                                <table className="min-w-full divide-y divide-border">
                                    <thead className={THEAD}>
                                        <tr className="text-xs font-semibold text-muted-foreground">
                                            <th className="w-10 px-2.5 py-1.5 text-center">
                                                <input
                                                    type="checkbox"
                                                    aria-label="Select the items on this page"
                                                    checked={pagePicked}
                                                    onChange={togglePage}
                                                    className="size-3.5 accent-pmis-mid"
                                                />
                                            </th>
                                            <th className="w-12 px-2.5 py-1.5 text-center">
                                                No.
                                            </th>
                                            <th className="px-2.5 py-1.5 text-left">
                                                Description
                                            </th>
                                            <th className="w-28 px-2.5 py-1.5 text-right">
                                                Amount
                                            </th>
                                            <th className="w-56 px-2.5 py-1.5 text-center">
                                                Stage
                                            </th>
                                            <th className="w-48 px-2.5 py-1.5 text-center">
                                                Remarks
                                            </th>
                                            <th className="w-64 px-2.5 py-1.5 text-center">
                                                Notes
                                            </th>
                                            <th className="w-12 px-2.5 py-1.5">
                                                <span className="sr-only">
                                                    Edit
                                                </span>
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-border">
                                        {procurement.items.length === 0 ? (
                                            <tr>
                                                <td colSpan={8} className="p-0">
                                                    <EmptyState
                                                        compact
                                                        title="No items found"
                                                    />
                                                </td>
                                            </tr>
                                        ) : (
                                            procurement.items
                                                .slice(
                                                    offset,
                                                    offset + ITEMS_PER_PAGE,
                                                )
                                                .map((item, i) => {
                                                    const index = offset + i;
                                                    const value =
                                                        data.items[index];

                                                    return value ? (
                                                        <ItemRow
                                                            key={item.prItemID}
                                                            item={item}
                                                            value={value}
                                                            checked={picked.has(
                                                                item.prItemID,
                                                            )}
                                                            onToggle={() =>
                                                                togglePicked(
                                                                    item.prItemID,
                                                                )
                                                            }
                                                            onEdit={() =>
                                                                editItem(
                                                                    item.prItemID,
                                                                )
                                                            }
                                                            stage={
                                                                stages.find(
                                                                    (s) =>
                                                                        s.value ===
                                                                        value.stage_id,
                                                                )?.label
                                                            }
                                                            remark={
                                                                remarks.find(
                                                                    (r) =>
                                                                        r.value ===
                                                                        value.remarks_id,
                                                                )?.label
                                                            }
                                                        />
                                                    ) : null;
                                                })
                                        )}
                                    </tbody>
                                </table>
                            </div>
                            {procurement.items.length > ITEMS_PER_PAGE && (
                                <div className="mt-2 flex items-center justify-between gap-3 text-xs text-muted-foreground">
                                    <span>
                                        Showing {offset + 1} to{' '}
                                        {Math.min(
                                            offset + ITEMS_PER_PAGE,
                                            procurement.items.length,
                                        )}{' '}
                                        of {procurement.items.length} items
                                    </span>
                                    <div className="flex items-center gap-1">
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="icon"
                                            className="size-7"
                                            disabled={page <= 1}
                                            onClick={() => setPage(page - 1)}
                                            aria-label="Previous items"
                                        >
                                            <ChevronLeft />
                                        </Button>
                                        <span className="px-2">
                                            {Math.min(page, pages)} / {pages}
                                        </span>
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="icon"
                                            className="size-7"
                                            disabled={page >= pages}
                                            onClick={() => setPage(page + 1)}
                                            aria-label="Next items"
                                        >
                                            <ChevronRight />
                                        </Button>
                                    </div>
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-card p-4 md:grid-cols-7">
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

                <ModalFooter
                    padded
                    className={cn(isPerItem && 'sticky -bottom-5')}
                >
                    {picked.size > 0 && (
                        <ItemSelectionBar
                            count={picked.size}
                            onClear={() => setPicked(new Set())}
                            onBulkEdit={() => setBulkStep('edit')}
                        />
                    )}
                    <Button
                        type="button"
                        variant="outline"
                        onClick={requestClose}
                        disabled={form.processing}
                    >
                        {isPerItem ? 'Close' : 'Cancel'}
                    </Button>
                    {/* Per Item saves through Bulk Edit, so it has no Save here. */}
                    {!isPerItem && (
                        <Button
                            type="button"
                            onClick={save}
                            disabled={form.processing}
                            className="bg-primary text-primary-foreground hover:bg-primary/90"
                        >
                            {form.processing ? <Spinner /> : <Check />}
                            Save
                        </Button>
                    )}
                </ModalFooter>

                {bulkStep === 'edit' && (
                    <BulkEditModal
                        count={targets.size}
                        itemNo={
                            editing === null
                                ? undefined
                                : targetItems[0]?.item_no
                        }
                        initial={initial}
                        values={bulk}
                        onChange={setBulk}
                        stages={stages}
                        remarks={remarks}
                        onCancel={closeBulk}
                        onReview={() => setBulkStep('review')}
                    />
                )}
                {bulkStep === 'review' && (
                    <BulkReviewDialog
                        title={
                            editing === null ? undefined : 'Review item edit'
                        }
                        items={targetItems}
                        values={changes}
                        stages={stages}
                        remarks={remarks}
                        onBack={() => setBulkStep('edit')}
                        processing={form.processing}
                        onApply={applyBulk}
                    />
                )}
                <DiscardChangesDialog
                    open={confirmingClose}
                    onKeepEditing={() => setConfirmingClose(false)}
                    onDiscard={onClose}
                />
            </DialogContent>
        </Dialog>
    );
}

/**
 * One item: its stage, remark and notes, read-only. They change through its
 * pencil, or Bulk Edit (tick the item).
 */
function ItemRow({
    item,
    value,
    checked,
    onToggle,
    onEdit,
    stage,
    remark,
}: {
    item: Item;
    value: ItemValue;
    checked: boolean;
    onToggle: () => void;
    onEdit: () => void;
    stage: string | undefined;
    remark: string | undefined;
}) {
    return (
        <tr className={checked ? 'bg-pmis-hover' : undefined}>
            <td className="px-2.5 py-1.5 text-center">
                <input
                    type="checkbox"
                    aria-label={`Select item ${item.item_no}`}
                    checked={checked}
                    onChange={onToggle}
                    className="size-3.5 accent-pmis-mid"
                />
            </td>
            <td className="px-2.5 py-1.5 text-center text-sm">
                {item.item_no}
            </td>
            <td className="px-2.5 py-1.5 text-sm">{item.description}</td>
            <td className="px-2.5 py-1.5 text-right text-sm whitespace-nowrap">
                {item.amount}
            </td>
            <td className="px-2.5 py-1.5">
                {stage ? <StageBadge stage={stage} /> : <Muted>No Stage</Muted>}
            </td>
            <td className="px-2.5 py-1.5">
                {remark ? <RemarkBadge remark={remark} /> : <NoRemark />}
            </td>
            <td className="px-2.5 py-1.5 text-sm whitespace-pre-wrap">
                {value.notes || <Muted>—</Muted>}
            </td>
            <td className="px-2.5 py-1.5 text-center">
                <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="size-7"
                    onClick={onEdit}
                    title={`Edit item ${item.item_no ?? ''}`}
                    aria-label={`Edit item ${item.item_no ?? ''}`}
                >
                    <Pencil />
                </Button>
            </td>
        </tr>
    );
}
