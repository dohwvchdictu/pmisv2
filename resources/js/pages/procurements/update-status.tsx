import { Head, router, useForm } from '@inertiajs/react';
import { Check } from 'lucide-react';
import { PmisTextarea } from '@/components/pmis/forms/pmis-fields';
import { PmisSelect } from '@/components/pmis/forms/pmis-select';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { showAlert } from '@/lib/pmis-alert';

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

type Props = {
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
    backQuery: string;
};

const SELECT =
    'block w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500 dark:border-neutral-600 dark:bg-neutral-700 dark:text-white';

/**
 * v1 PRUpdateStatus: the PR (read-only) and its new stage / remark / notes,
 * for the lot or for each item.
 */
export default function UpdateStatus({
    procurement,
    stages,
    remarks,
    backQuery,
}: Props) {
    const isPerItem = procurement.procurement_type === 'perItem';
    const query = backQuery ? `?${backQuery}` : '';
    const form = useForm({
        selectedStageId: procurement.stage_id,
        remarksId: procurement.remarks_id,
        lotNotes: procurement.notes ?? '',
        items: procurement.items.map((item) => ({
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

    const save = () =>
        form.put(`/procurements/${procurement.procID}/update_status${query}`, {
            preserveScroll: true,
            onError: (errs) =>
                showAlert({
                    title: 'ERROR!',
                    text: Object.values(errs).join('\n'),
                    icon: 'error',
                    toast: true,
                    position: 'top-end',
                }),
        });

    return (
        <>
            <Head title="Procurement" />
            <div className="space-y-6 pb-4">
                <div className="rounded-xl border border-gray-200 bg-white p-4 shadow dark:border-neutral-700 dark:bg-neutral-800">
                    <div className="grid grid-cols-2 gap-4 md:grid-cols-10">
                        <div className="col-span-1 flex flex-col">
                            <span className="mb-1 text-sm font-medium text-gray-500 dark:text-neutral-400">
                                PR No.
                            </span>
                            <div className="rounded-md border border-gray-200 bg-gray-50 px-3 py-2 text-right text-sm font-semibold dark:border-neutral-600 dark:bg-neutral-700">
                                {procurement.pr_number}
                            </div>
                        </div>
                        <div className="col-span-1 flex flex-col md:col-span-9">
                            <span className="mb-1 text-sm font-medium text-gray-500 dark:text-neutral-400">
                                Procurement Program / Project
                            </span>
                            <div className="rounded-md border border-gray-200 bg-gray-50 px-3 py-2 text-sm dark:border-neutral-600 dark:bg-neutral-700">
                                {procurement.procurement_program_project}
                            </div>
                        </div>
                    </div>
                    <div className="mt-6 flex items-center gap-x-4 text-sm">
                        <span className="font-medium text-gray-500 dark:text-neutral-400">
                            Type:
                        </span>
                        <span className="font-semibold text-gray-900 dark:text-white">
                            {isPerItem ? 'Per Item' : 'Per Lot'}
                        </span>
                    </div>
                </div>

                <div className="rounded-xl border border-gray-200 bg-white p-4 shadow dark:border-neutral-700 dark:bg-neutral-800">
                    {isPerItem ? (
                        <>
                            <h3 className="mb-4 font-semibold text-gray-700 dark:text-white">
                                Update Item Status
                            </h3>
                            <div className="overflow-x-auto">
                                <table className="min-w-full divide-y divide-gray-200 dark:divide-neutral-700">
                                    <thead className="bg-gray-100 dark:bg-neutral-900">
                                        <tr className="text-xs font-semibold text-gray-600 dark:text-gray-300">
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
                                    <tbody className="divide-y divide-gray-200 dark:divide-neutral-700">
                                        {procurement.items.length === 0 ? (
                                            <tr>
                                                <td
                                                    colSpan={6}
                                                    className="px-3 py-4 text-center text-gray-500"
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
                        </>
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
                                colspan="md:col-span-2"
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
                                colspan="md:col-span-1"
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
                                colspan="md:col-span-4"
                                error={errors.lotNotes}
                            />
                        </div>
                    )}
                </div>
            </div>

            <div className="sticky bottom-10 z-40 -mx-4 flex justify-end gap-3 border-t border-gray-200 bg-white/95 px-4 py-3 backdrop-blur md:-mx-6 md:px-6 dark:border-neutral-700 dark:bg-neutral-800/95">
                <Button
                    type="button"
                    variant="outline"
                    onClick={() => router.get(`/procurements${query}`)}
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
            </div>
        </>
    );
}

type ItemValue = {
    prItemID: string;
    stage_id: number | null;
    remarks_id: number | null;
    notes: string;
};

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
                    className="block field-sizing-content w-full resize-none rounded-lg border border-gray-300 px-2 py-1 text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500 dark:border-neutral-600 dark:bg-neutral-700 dark:text-white"
                />
            </td>
        </tr>
    );
}
