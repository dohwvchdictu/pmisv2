import { SectionHeading } from '@/components/pmis/section-tile';
import { useForm } from '@inertiajs/react';
import {
    IconCheck as Check,
    IconChevronLeft as ChevronLeft,
    IconChevronRight as ChevronRight,
    IconCircleCheck as CircleCheck,
    IconListDetails as ListDetails,
} from '@tabler/icons-react';
import { useState } from 'react';
import { DiscardChangesDialog } from '@/components/pmis/discard-changes-dialog';
import { PmisTextarea } from '@/components/pmis/forms/pmis-fields';
import { PmisSelect } from '@/components/pmis/forms/pmis-select';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Spinner } from '@/components/ui/spinner';
import { showAlert } from '@/lib/pmis-alert';
import { ModalFooter, ModalHeader } from '@/components/pmis/modal-frame';
import { cn } from '@/lib/utils';
import { THEAD } from '@/components/pmis/list-ui';

/** Selected PRs shown per page in the modal. */
const PRS_PER_PAGE = 5;

type Option = { value: number; label: string };

/** The `bulkStatus` prop of the procurement list (?bulkStatus[]=procID). */
export type BulkStatusDialogData = {
    procurements: {
        procID: string;
        pr_number: string | null;
        procurement_program_project: string | null;
        stage: string | null;
    }[];
    stages: Option[];
    remarks: Option[];
};

/**
 * Bulk Update Status (Per Lot) as a modal over the procurement list: one
 * stage / remark / notes for every picked PR. A blank field leaves each PR's
 * current value as it is.
 */
export function BulkStatusDialog({
    data: { procurements, stages, remarks },
    onClose,
    onSaved,
}: {
    data: BulkStatusDialogData;
    onClose: () => void;
    /** After a successful save (the list clears its selection). */
    onSaved: () => void;
}) {
    const [confirmingClose, setConfirmingClose] = useState(false);
    const [reviewing, setReviewing] = useState(false);
    const [page, setPage] = useState(1);
    const pages = Math.max(1, Math.ceil(procurements.length / PRS_PER_PAGE));
    const current = Math.min(page, pages);
    const offset = (current - 1) * PRS_PER_PAGE;
    const form = useForm<{
        items: string[];
        selectedStageId: number | null;
        remarksId: number | null;
        lotNotes: string;
    }>({
        items: procurements.map((p) => p.procID),
        selectedStageId: null,
        remarksId: null,
        lotNotes: '',
    });
    const { data, setData, errors } = form;
    const hasChange =
        data.selectedStageId !== null ||
        data.remarksId !== null ||
        data.lotNotes.trim() !== '';

    // The list's query rides along, so saving returns to the same page and filters.
    const save = () =>
        form.put(`/procurements/bulk-status${window.location.search}`, {
            preserveScroll: true,
            preserveState: true,
            onSuccess: onSaved,
            onError: (errs) => {
                setReviewing(false);
                showAlert({
                    title: 'ERROR!',
                    text: Object.values(errs).join('\n'),
                    icon: 'error',
                    toast: true,
                    position: 'top-end',
                });
            },
        });

    const stageLabel = stages.find(
        (s) => s.value === data.selectedStageId,
    )?.label;
    const remarkLabel = remarks.find((r) => r.value === data.remarksId)?.label;

    // Unsaved changes: ask first, in a confirm dialog over this one.
    const requestClose = () => {
        if (form.processing) {
            return;
        }

        if (hasChange) {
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
                className="max-h-[90dvh] grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden bg-pmis-page sm:max-w-4xl"
            >
                <ModalHeader
                    padded
                    icon={CircleCheck}
                    title="Update Status"
                    description={
                        <>
                            {procurements.length} Per Lot PR
                            {procurements.length === 1 ? '' : 's'} · the same
                            stage, remark and notes for all
                        </>
                    }
                />

                <div className="pmis-brand-fields pmis-brand-buttons pmis-scrollbar -mx-5 min-h-0 space-y-3 overflow-y-auto px-5 pb-1">
                    <div className="rounded-xl border border-border bg-card p-4">
                        <SectionHeading icon={ListDetails}>
                            Selected PRs
                        </SectionHeading>
                        <div className="overflow-hidden rounded-lg border border-border">
                            <table className="min-w-full divide-y divide-border">
                                <thead className={cn(THEAD, 'sticky top-0')}>
                                    <tr className="text-xs font-semibold text-muted-foreground">
                                        <th className="px-2.5 py-1.5 text-left">
                                            PR Number
                                        </th>
                                        <th className="px-2.5 py-1.5 text-left">
                                            Program / Project
                                        </th>
                                        <th className="px-2.5 py-1.5 text-left">
                                            Current Stage
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border text-sm">
                                    {procurements
                                        .slice(offset, offset + PRS_PER_PAGE)
                                        .map((p) => (
                                            <tr key={p.procID}>
                                                <td className="px-2.5 py-1.5 font-semibold whitespace-nowrap tabular-nums">
                                                    {p.pr_number}
                                                </td>
                                                <td className="px-2.5 py-1.5">
                                                    {
                                                        p.procurement_program_project
                                                    }
                                                </td>
                                                <td className="px-2.5 py-1.5 whitespace-nowrap text-muted-foreground">
                                                    {p.stage ?? 'No Stage'}
                                                </td>
                                            </tr>
                                        ))}
                                </tbody>
                            </table>
                        </div>
                        {procurements.length > PRS_PER_PAGE && (
                            <div className="mt-2 flex items-center justify-between gap-3 text-xs text-muted-foreground">
                                <span>
                                    Showing {offset + 1} to{' '}
                                    {Math.min(
                                        offset + PRS_PER_PAGE,
                                        procurements.length,
                                    )}{' '}
                                    of {procurements.length} PRs
                                </span>
                                <div className="flex items-center gap-1">
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="icon"
                                        className="size-7"
                                        disabled={current <= 1}
                                        onClick={() => setPage(current - 1)}
                                        aria-label="Previous PRs"
                                    >
                                        <ChevronLeft />
                                    </Button>
                                    <span className="px-2">
                                        {current} / {pages}
                                    </span>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="icon"
                                        className="size-7"
                                        disabled={current >= pages}
                                        onClick={() => setPage(current + 1)}
                                        aria-label="Next PRs"
                                    >
                                        <ChevronRight />
                                    </Button>
                                </div>
                            </div>
                        )}
                    </div>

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
                    <p className="text-xs text-muted-foreground">
                        Leave a field blank to keep each PR's current value.
                    </p>
                </div>

                <ModalFooter padded className="sticky -bottom-5">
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
                        onClick={() => setReviewing(true)}
                        disabled={form.processing || !hasChange}
                        className="bg-primary text-primary-foreground hover:bg-primary/90"
                    >
                        {form.processing ? <Spinner /> : <Check />}
                        Update {procurements.length} PR
                        {procurements.length === 1 ? '' : 's'}
                    </Button>
                </ModalFooter>

                {/* Review before saving: what will be applied to how many PRs. */}
                <Dialog
                    open={reviewing}
                    onOpenChange={(o) =>
                        !o && !form.processing && setReviewing(false)
                    }
                >
                    <DialogContent className="bg-pmis-page sm:max-w-md">
                        <ModalHeader
                            padded
                            title="Review changes"
                            description={
                                <>
                                    This will update {procurements.length} Per
                                    Lot PR
                                    {procurements.length === 1 ? '' : 's'}.
                                </>
                            }
                        />
                        <dl className="space-y-3 rounded-xl border border-border bg-card p-4 text-sm">
                            <ReviewRow label="Stage" value={stageLabel} />
                            <ReviewRow label="Remark" value={remarkLabel} />
                            <ReviewRow
                                label="Notes"
                                value={data.lotNotes.trim() || undefined}
                            />
                        </dl>
                        <p className="text-xs text-muted-foreground">
                            Fields marked "unchanged" keep each PR's current
                            value.
                        </p>
                        <ModalFooter padded>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setReviewing(false)}
                                disabled={form.processing}
                            >
                                Back
                            </Button>
                            <Button
                                type="button"
                                onClick={save}
                                disabled={form.processing}
                                className="bg-primary text-primary-foreground hover:bg-primary/90"
                            >
                                {form.processing ? <Spinner /> : <Check />}
                                Confirm &amp; Save
                            </Button>
                        </ModalFooter>
                    </DialogContent>
                </Dialog>

                <DiscardChangesDialog
                    open={confirmingClose}
                    onKeepEditing={() => setConfirmingClose(false)}
                    onDiscard={onClose}
                />
            </DialogContent>
        </Dialog>
    );
}

/** One line of the review: the value to apply, or "unchanged" when left blank. */
function ReviewRow({ label, value }: { label: string; value?: string }) {
    return (
        <div className="flex gap-3">
            <dt className="w-20 shrink-0 font-medium text-muted-foreground">
                {label}
            </dt>
            <dd className="max-h-[30dvh] min-w-0 overflow-y-auto wrap-break-word whitespace-pre-wrap">
                {value ?? (
                    <span className="text-muted-foreground italic">
                        unchanged
                    </span>
                )}
            </dd>
        </div>
    );
}
