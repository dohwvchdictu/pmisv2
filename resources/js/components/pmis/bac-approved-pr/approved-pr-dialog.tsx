import { useForm } from '@inertiajs/react';
import { Check, ExternalLink, Eye, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { DiscardChangesDialog } from '@/components/pmis/discard-changes-dialog';
import {
    PmisFile,
    PmisReadonlyInput,
    PmisTextarea,
} from '@/components/pmis/forms/pmis-fields';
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
    const Icon = ICONS[mode];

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
            {/* Short form: no scrolling body, so the PR dropdown is never clipped. */}
            <DialogContent
                className="gap-0 border-t-4 border-t-emerald-600 p-0 sm:max-w-4xl"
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
                <DialogHeader className="rounded-t-xl border-b border-emerald-100 bg-emerald-50 px-6 py-4 pr-12 dark:border-emerald-500/20 dark:bg-emerald-500/10">
                    <DialogTitle className="flex items-center gap-2 text-emerald-800 dark:text-emerald-200">
                        <Icon className="size-5" />
                        {TITLES[mode]}
                    </DialogTitle>
                    <DialogDescription>
                        {viewOnly ? (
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
                        )}
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-4 bg-muted/30 p-5">
                    <div className="rounded-xl border border-border bg-card p-4 shadow">
                        <div className="grid grid-cols-2 gap-4 md:grid-cols-10">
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

                    <div className="rounded-xl border border-border bg-card p-4 shadow">
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-7">
                            <PmisFile
                                id="document"
                                label="Approved PR Document (PDF)"
                                file={viewOnly ? record.filepath : data.document}
                                onChange={(f) => setData('document', f)}
                                accept="application/pdf,.pdf"
                                required={isCreate}
                                viewOnly={viewOnly}
                                colspan="md:col-span-4"
                                error={errors.document}
                                selectedText="selected. It is uploaded to DMAS when you save."
                                helpText={
                                    isCreate
                                        ? `PDF, up to ${maxUploadMb} MB.`
                                        : `Leave empty to keep the current document, or choose a PDF (up to ${maxUploadMb} MB) to replace it.`
                                }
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
                        {!isCreate && record.filepath && (
                            <div className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
                                <span>Current Document:</span>
                                <a
                                    href={record.filepath}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title="View Document"
                                    className="inline-flex items-center gap-1 font-medium text-emerald-700 hover:underline dark:text-emerald-400"
                                >
                                    <ExternalLink className="size-4" />
                                    View Document
                                </a>
                            </div>
                        )}
                    </div>
                </div>

                <DialogFooter className="rounded-b-2xl border-t border-border bg-background px-6 py-4">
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
                            className="bg-emerald-600 text-white hover:bg-emerald-700"
                        >
                            {form.processing ? <Spinner /> : <Check />}
                            Save
                        </Button>
                    )}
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
