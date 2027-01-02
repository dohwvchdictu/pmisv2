import { useForm } from '@inertiajs/react';
import {
    IconCheck as Check,
    IconEye as Eye,
    IconPencil as Pencil,
    IconPlus as Plus,
} from '@tabler/icons-react';
import { useState } from 'react';
import { DiscardChangesDialog } from '@/components/pmis/discard-changes-dialog';
import { PmisDocument } from '@/components/pmis/forms/pmis-document';
import {
    PmisReadonlyInput,
    PmisTextarea,
} from '@/components/pmis/forms/pmis-fields';
import { PmisSelect } from '@/components/pmis/forms/pmis-select';
import { Button } from '@/components/ui/button';
import { ModalFooter, ModalHeader } from '@/components/pmis/modal-frame';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Spinner } from '@/components/ui/spinner';
import { showAlert } from '@/lib/pmis-alert';

/** The `form` prop of the BAC Approved PR list (?create=1, ?edit= or ?view=procID). */
export type ApprovedPrFormData = {
    mode: 'create' | 'edit' | 'view';
    procID?: string;
    record: {
        pr_number: string | null;
        procurement_program_project: string;
        filepath: string;
        remarks: string;
    };
    /** Largest PDF DMAS accepts, in MB (config dmas.max_upload_kb). */
    maxUploadMb: number;
    /** Create only: the PRs without an approved PR yet. */
    procurements: { value: string; label: string; project: string | null }[];
};

const TITLES = {
    create: 'New Approved PR',
    edit: 'Edit Approved PR',
    view: 'Approved PR',
} as const;

const ICONS = { create: Plus, edit: Pencil, view: Eye } as const;

/**
 * v1 BacApprovedPrCreatePage / BacApprovedPrEditPage (and v2's read-only
 * view) as a modal over the list: the PR (picked on create, fixed after), the
 * approved document's URL and remarks. `submitUrl` carries the list's query
 * so saving returns to the same page.
 */
export function ApprovedPrDialog({
    data: { mode, record, procurements, maxUploadMb },
    submitUrl,
    onClose,
}: {
    data: ApprovedPrFormData;
    submitUrl: string;
    onClose: () => void;
}) {
    const isCreate = mode === 'create';
    const viewOnly = mode === 'view';
    const [confirmingClose, setConfirmingClose] = useState(false);
    const form = useForm({
        // On create this is the picked PR's procID (v1's select value).
        pr_number: isCreate ? null : record.pr_number,
        // The PDF to upload to DMAS (Edit: only when replacing the current one).
        document: null as File | null,
        remarks: record.remarks,
    });
    const { data, setData, errors } = form;
    const project = isCreate
        ? (procurements.find((p) => p.value === data.pr_number)?.project ?? '')
        : record.procurement_program_project;

    const save = () => {
        const options = {
            preserveScroll: true,
            preserveState: true,
            onError: (errs: Record<string, string>) =>
                showAlert({
                    title: 'ERROR!',
                    text: Object.values(errs).join('\n'),
                    icon: 'error',
                    toast: true,
                    position: 'top-end',
                }),
        };

        // A file needs multipart, which PHP only reads on POST: Edit is a POST
        // that Laravel treats as PUT via _method.
        if (isCreate) {
            form.post(submitUrl, { ...options, forceFormData: true });
        } else {
            form.transform((d) => ({ ...d, _method: 'put' }));
            form.post(submitUrl, { ...options, forceFormData: true });
        }
    };

    // Unsaved changes: ask first, in a confirm dialog over this one.
    const requestClose = () => {
        if (form.processing) {
            return;
        }

        if (!viewOnly && form.isDirty) {
            setConfirmingClose(true);
        } else {
            onClose();
        }
    };

    return (
        <Dialog open onOpenChange={(open) => !open && requestClose()}>
            {/* The body scrolls only on a short window, where Save would fall off
                screen: scrolling always would clip the PR No. dropdown. The
                narrow (stacked) layout is taller, so it starts sooner. */}
            <DialogContent
                className="flex max-h-[92dvh] flex-col gap-0 p-0 sm:max-w-4xl"
                // Don't focus the first field: the PR No. dropdown opens on focus
                // and would look picked. Edit starts in the URL, the first field
                // that can change.
                onOpenAutoFocus={(e) => {
                    e.preventDefault();
                    if (mode === 'edit') {
                        document.getElementById('document')?.focus();
                    }
                }}
            >
                <ModalHeader
                    // The content has no overflow clip (dropdown), so round here.
                    className="rounded-t-2xl"
                    icon={ICONS[mode]}
                    title={TITLES[mode]}
                    description={
                        viewOnly ? (
                            'Viewing this record.'
                        ) : isCreate ? (
                            'Pick a PR without an approved PR yet. Fields marked * are required.'
                        ) : (
                            <>
                                PR No.{' '}
                                <span className="font-semibold text-foreground">
                                    {record.pr_number ?? '—'}
                                </span>{' '}
                                · Fields marked * are required.
                            </>
                        )
                    }
                />

                <div className="pmis-brand-fields pmis-brand-buttons pmis-scrollbar min-h-0 space-y-3 bg-pmis-page p-5 [@media(max-height:560px)]:overflow-y-auto max-md:[@media(max-height:860px)]:overflow-y-auto">
                    <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
                        <div className="grid grid-cols-2 gap-3 md:grid-cols-10">
                            {isCreate ? (
                                <PmisSelect
                                    id="pr_number"
                                    label="PR No."
                                    value={data.pr_number}
                                    onChange={(v) =>
                                        setData(
                                            'pr_number',
                                            v === null ? null : String(v),
                                        )
                                    }
                                    options={procurements}
                                    required
                                    colspan="col-span-2 md:col-span-3"
                                    error={errors.pr_number}
                                />
                            ) : (
                                // Locked after create: only the URL and remarks change (v1).
                                <PmisReadonlyInput
                                    id="pr_number"
                                    label="PR No."
                                    value={record.pr_number}
                                    textAlign="right"
                                    required={!viewOnly}
                                    viewOnly={viewOnly}
                                    colspan="col-span-2 md:col-span-2"
                                />
                            )}
                            <PmisTextarea
                                id="procurement_program_project"
                                label="Procurement Program / Project"
                                value={project}
                                readOnly
                                viewOnly={viewOnly}
                                required={!viewOnly}
                                rows={1}
                                autoResize
                                colspan={
                                    isCreate
                                        ? 'col-span-2 md:col-span-7'
                                        : 'col-span-2 md:col-span-8'
                                }
                            />
                        </div>
                    </div>

                    <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
                        <div className="grid grid-cols-1 gap-3 md:grid-cols-7">
                            <PmisDocument
                                id="document"
                                label="Approved PR Document (PDF)"
                                currentUrl={record.filepath}
                                file={data.document}
                                onChange={(f) => setData('document', f)}
                                // Always needed: Edit can replace the PDF, never remove it.
                                required
                                viewOnly={viewOnly}
                                maxMb={maxUploadMb}
                                colspan="md:col-span-4"
                                error={errors.document}
                            />
                            <PmisTextarea
                                id="remarks"
                                label="Remarks"
                                value={data.remarks}
                                onChange={(v) => setData('remarks', v)}
                                viewOnly={viewOnly}
                                rows={1}
                                autoResize
                                colspan="md:col-span-3"
                                error={errors.remarks}
                            />
                        </div>
                    </div>
                </div>

                <ModalFooter className="rounded-b-2xl">
                    <Button
                        type="button"
                        variant="outline"
                        onClick={requestClose}
                        disabled={form.processing}
                    >
                        {viewOnly ? 'Close' : 'Cancel'}
                    </Button>
                    {!viewOnly && (
                        <Button
                            type="button"
                            onClick={save}
                            disabled={form.processing}
                            className="bg-primary text-primary-foreground hover:bg-primary/90"
                        >
                            {form.processing ? <Spinner /> : <Check />}
                            {form.processing && data.document
                                ? 'Uploading to DMAS…'
                                : 'Save'}
                        </Button>
                    )}
                </ModalFooter>

                <DiscardChangesDialog
                    open={confirmingClose}
                    onKeepEditing={() => setConfirmingClose(false)}
                    onDiscard={onClose}
                />
            </DialogContent>
        </Dialog>
    );
}
