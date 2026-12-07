import { Head, router, useForm } from '@inertiajs/react';
import { Check, ExternalLink } from 'lucide-react';
import { PmisInput, PmisTextarea } from '@/components/pmis/forms/pmis-fields';
import { PmisSelect } from '@/components/pmis/forms/pmis-select';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';

type Props = {
    mode: 'create' | 'edit' | 'view';
    procID?: string;
    record: {
        pr_number: string | null;
        procurement_program_project: string;
        filepath: string;
        remarks: string;
    };
    procurements: { value: string; label: string; project: string | null }[];
    backQuery: string;
};

/**
 * v1 BacApprovedPrCreatePage / BacApprovedPrEditPage: the PR (picked on
 * create, fixed on edit), the approved document's URL and remarks.
 */
export default function BacApprovedPrForm({
    mode,
    procID,
    record,
    procurements,
    backQuery,
}: Props) {
    const isCreate = mode === 'create';
    const viewOnly = mode === 'view';
    const query = backQuery ? `?${backQuery}` : '';
    const form = useForm({
        // On create this is the picked PR's procID (v1's select value).
        pr_number: isCreate ? null : record.pr_number,
        filepath: record.filepath,
        remarks: record.remarks,
    });
    const { data, setData, errors } = form;
    const project = isCreate
        ? (procurements.find((p) => p.value === data.pr_number)?.project ?? '')
        : record.procurement_program_project;

    const save = () => {
        if (isCreate) {
            form.post('/bac-approved-pr');
        } else {
            form.put(`/bac-approved-pr/${procID}${query}`);
        }
    };

    return (
        <>
            <Head title="BAC Approved PR" />
            <div className="space-y-6 pb-4">
                <div className="rounded-xl border border-gray-200 bg-white p-4 shadow dark:border-neutral-700 dark:bg-neutral-800">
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
                                colspan="col-span-2 md:col-span-2"
                                error={errors.pr_number}
                            />
                        ) : (
                            <PmisInput
                                id="pr_number"
                                label="PR No."
                                value={record.pr_number}
                                textAlign="right"
                                required={!viewOnly}
                                viewOnly={viewOnly}
                                disabled
                                colspan="col-span-1"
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
                                    ? 'col-span-2 md:col-span-8'
                                    : 'col-span-1 md:col-span-9'
                            }
                        />
                    </div>
                </div>

                <div className="rounded-xl border border-gray-200 bg-white p-4 shadow dark:border-neutral-700 dark:bg-neutral-800">
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-7">
                        <PmisInput
                            id="document_url"
                            label="Approved PR Document URL"
                            value={data.filepath}
                            onChange={(v) => setData('filepath', v)}
                            placeholder="http://example.com/path/to/document.pdf"
                            required={!viewOnly}
                            viewOnly={viewOnly}
                            colspan="md:col-span-5"
                            error={errors.filepath}
                        />
                        <PmisTextarea
                            id="remarks"
                            label="Remarks"
                            value={data.remarks}
                            onChange={(v) => setData('remarks', v)}
                            viewOnly={viewOnly}
                            rows={1}
                            autoResize
                            colspan="md:col-span-2"
                            error={errors.remarks}
                        />
                    </div>
                    {!isCreate && record.filepath && (
                        <div className="mt-4 flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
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

            <div className="sticky bottom-10 z-40 -mx-4 flex justify-end gap-3 border-t border-gray-200 bg-white/95 px-4 py-3 backdrop-blur md:-mx-6 md:px-6 dark:border-neutral-700 dark:bg-neutral-800/95">
                {!isCreate && (
                    <Button
                        type="button"
                        variant="outline"
                        onClick={() => router.get(`/bac-approved-pr${query}`)}
                    >
                        {viewOnly ? 'Back' : 'Cancel'}
                    </Button>
                )}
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
            </div>
        </>
    );
}
