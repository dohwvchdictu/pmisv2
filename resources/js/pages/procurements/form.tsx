import { Head, router, useForm } from '@inertiajs/react';
import {
    Check,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    Plus,
    Trash2,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useState } from 'react';
import { FieldLabel } from '@/components/pmis/forms/field-label';
import {
    PmisCurrencyInput,
    PmisDate,
    PmisInput,
    PmisReadonlyInput,
    PmisTextarea,
    PmisYesNoToggle,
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
import { cn } from '@/lib/utils';

type Item = {
    uid: string;
    prItemID?: string | null;
    item_no: number | string;
    description: string | null;
    amount: number | string;
};

type ProcurementForm = {
    pr_number: string | null;
    procurement_program_project: string | null;
    procurement_type: 'perLot' | 'perItem';
    date_receipt: string | null;
    dtrack_no: string | null;
    unicode: string | null;
    divisions_id: number | null;
    cluster_committees_id: number | null;
    category_id: number | null;
    venue_specific_id: number | null;
    venue_province_huc_id: number | null;
    approved_ppmp: boolean;
    app_updated: boolean;
    immediate_date_needed: string | null;
    date_needed: string | null;
    end_users_id: number | null;
    early_procurement: boolean;
    fund_source_id: number | null;
    expense_class: string | null;
    abc: number;
    items: Item[];
};

type Option = { value: number; label: string };
type CategoryOption = Option & {
    category_type: string | null;
    bac: string | null;
};

type Props = {
    mode: 'create' | 'edit';
    procID?: string;
    procurement: ProcurementForm;
    options: {
        divisions: Option[];
        categories: CategoryOption[];
        clusters: Option[];
        venue_specifics: Option[];
        venue_provinces: Option[];
        end_users: Option[];
        fund_sources: Option[];
    };
    canConvertType: boolean;
    backQuery: string;
};

const PER_PAGE_OPTIONS = [5, 10, 25, 50, 100];

const peso = (n: number) =>
    new Intl.NumberFormat('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    }).format(n);

/** v1: strip everything but digits and the dot. */
const toAmount = (value: number | string | null | undefined) =>
    Number.parseFloat(String(value ?? '').replace(/[^0-9.]/g, '')) || 0;

const abc50k = (abc: number) => (abc >= 50000 ? 'above 50k' : '50k or less');

/** Row keys for new items (crypto.randomUUID needs HTTPS; the site may run on HTTP). */
let nextUid = 0;

const newItem = (): Item => ({
    uid: `new-${Date.now()}-${++nextUid}`,
    prItemID: null,
    item_no: 0,
    description: '',
    amount: 0,
});

/** v1 reorderItemNumbers(): 1..n in list order. */
const renumber = (items: Item[]) =>
    items.map((item, i) => ({ ...item, item_no: i + 1 }));

const Box = ({
    className,
    children,
}: {
    className?: string;
    children: ReactNode;
}) => (
    <div
        className={cn(
            'rounded-xl border border-gray-200 bg-white p-4 shadow dark:border-neutral-700 dark:bg-neutral-800',
            className,
        )}
    >
        {children}
    </div>
);

/**
 * v1 ProcurementCreatePage / ProcurementEditPage: one form, five boxes,
 * "Save" validates and opens the review modal, "Confirm & Save" saves.
 */
export default function ProcurementFormPage({
    mode,
    procID,
    procurement,
    options,
    canConvertType,
    backQuery,
}: Props) {
    const isEdit = mode === 'edit';
    const storedType = procurement.procurement_type;
    const form = useForm<ProcurementForm>(procurement);
    const { data, setData, errors } = form;
    const [reviewing, setReviewing] = useState(false);
    const [showTable, setShowTable] = useState(true);
    const [page, setPage] = useState(1);
    const [perPage, setPerPage] = useState(10);
    const [search, setSearch] = useState('');

    const isPerItem = data.procurement_type === 'perItem';
    const category = options.categories.find(
        (c) => c.value === data.category_id,
    );
    const itemsTotal = data.items.reduce(
        (sum, i) => sum + toAmount(i.amount),
        0,
    );
    const abc = isPerItem ? itemsTotal : toAmount(data.abc);
    const venue = options.venue_specifics.find(
        (v) => v.value === data.venue_specific_id,
    );
    const province = options.venue_provinces.find(
        (p) => p.value === data.venue_province_huc_id,
    );
    // v1 updateCategoryVenue().
    const categoryVenue =
        category && venue
            ? `${category.label} - ${venue.label}${province ? `, ${province.label}` : ''}`
            : null;
    const converting =
        isEdit &&
        storedType === 'perLot' &&
        data.procurement_type === 'perItem';
    const url = isEdit
        ? `/procurements/${procID}${backQuery ? `?${backQuery}` : ''}`
        : '/procurements';
    const listUrl = `/procurements${backQuery ? `?${backQuery}` : ''}`;

    const setType = (type: 'perLot' | 'perItem') => {
        // v1: only Per Lot -> Per Item on an untouched PR (undo allowed until saved).
        if (isEdit && type !== storedType && !canConvertType) {
            return;
        }

        if (type === 'perLot') {
            setData((d) => ({ ...d, procurement_type: type, items: [] }));

            return;
        }

        setData((d) => ({
            ...d,
            procurement_type: type,
            items: renumber(
                d.items.length > 0 ? d.items : [{ ...newItem(), amount: 0 }],
            ),
        }));
    };

    const updateItem = (index: number, changes: Partial<Item>) =>
        setData(
            'items',
            data.items.map((item, i) =>
                i === index ? { ...item, ...changes } : item,
            ),
        );

    const submit = (review: boolean) => {
        form.transform((d) => ({
            ...d,
            abc,
            ...(review ? { review: true } : {}),
        }));

        const options = {
            preserveScroll: true,
            preserveState: true,
            onError: (errs: Record<string, string>) => {
                setReviewing(false);
                // v1 showed every message in one error toast.
                showAlert({
                    title: 'ERROR!',
                    text: Object.values(errs).join('\n'),
                    icon: 'error',
                    toast: true,
                    position: 'top-end',
                });
            },
            onSuccess: () => review && setReviewing(true),
        };

        if (isEdit) {
            form.put(url, options);
        } else {
            form.post(url, options);
        }
    };

    // Newest items first (v1's prItems-table reverses the list).
    const indexed = data.items
        .map((item, index) => ({ item, index }))
        .reverse()
        .filter(
            ({ item }) =>
                search === '' ||
                String(item.description ?? '')
                    .toLowerCase()
                    .includes(search.toLowerCase()) ||
                String(item.item_no)
                    .toLowerCase()
                    .includes(search.toLowerCase()),
        );
    const pages = Math.max(1, Math.ceil(indexed.length / perPage));
    const currentPage = Math.min(page, pages);
    const offset = (currentPage - 1) * perPage;
    const shown = indexed.slice(offset, offset + perPage);

    return (
        <>
            <Head title="Procurement" />
            <div className="space-y-6 pb-4">
                {/* Box 1: PR No. / Program / Type / Items */}
                <Box>
                    <div className="grid grid-cols-2 gap-4 md:grid-cols-10">
                        <PmisInput
                            id="pr_number"
                            label="PR No."
                            value={data.pr_number}
                            onChange={(v) => setData('pr_number', v)}
                            required={!isEdit}
                            textAlign="right"
                            error={errors.pr_number}
                            colspan="col-span-1"
                        />
                        <PmisTextarea
                            id="procurement_program_project"
                            label="Procurement Program / Project"
                            value={data.procurement_program_project}
                            onChange={(v) =>
                                setData('procurement_program_project', v)
                            }
                            required
                            maxLength={1000}
                            rows={1}
                            autoResize
                            error={errors.procurement_program_project}
                            colspan="col-span-1 md:col-span-9"
                        />
                    </div>

                    <div className="mt-6">
                        <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2">
                            <TypeToggle
                                value={data.procurement_type}
                                clickable={!isEdit || canConvertType}
                                onChange={setType}
                            />
                            {isPerItem && (
                                <button
                                    type="button"
                                    onClick={() => setShowTable((s) => !s)}
                                    aria-label={
                                        showTable ? 'Hide items' : 'Show items'
                                    }
                                    className={cn(
                                        'rounded-lg border p-2 transition-all',
                                        showTable
                                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-900/20 dark:text-emerald-400'
                                            : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50 dark:border-neutral-600 dark:bg-neutral-700 dark:text-gray-300',
                                    )}
                                >
                                    {showTable ? (
                                        <ChevronDown className="size-4" />
                                    ) : (
                                        <ChevronRight className="size-4" />
                                    )}
                                </button>
                            )}
                            {isEdit && !canConvertType && (
                                <span className="text-xs text-gray-500 dark:text-neutral-400">
                                    Type is locked once the PR advances past
                                    Stage 1 or a Mode of Procurement is set.
                                </span>
                            )}
                            {errors.procurement_type && (
                                <span className="text-sm text-red-600">
                                    {errors.procurement_type}
                                </span>
                            )}
                        </div>

                        {isPerItem && showTable && (
                            <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm dark:border-neutral-600 dark:bg-neutral-800">
                                <div className="flex items-center justify-between gap-4 border-b border-gray-200 px-6 py-4 dark:border-neutral-600">
                                    <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                                        Item List
                                    </h2>
                                    <div className="flex flex-1 items-center justify-end gap-3">
                                        {isEdit && (
                                            <input
                                                type="text"
                                                value={search}
                                                onChange={(e) => {
                                                    setSearch(e.target.value);
                                                    setPage(1);
                                                }}
                                                placeholder="Search items..."
                                                aria-label="Search items"
                                                className="w-full max-w-xs rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500 dark:border-neutral-600 dark:bg-neutral-800 dark:text-white"
                                            />
                                        )}
                                        <Button
                                            type="button"
                                            size="sm"
                                            onClick={() => {
                                                setData(
                                                    'items',
                                                    renumber([
                                                        ...data.items,
                                                        newItem(),
                                                    ]),
                                                );
                                                setPage(1);
                                            }}
                                            className="bg-emerald-600 text-white hover:bg-emerald-700"
                                        >
                                            <Plus />
                                            Add Item
                                        </Button>
                                    </div>
                                </div>

                                <ItemsTable
                                    rows={shown}
                                    errors={errors as Record<string, string>}
                                    onDescription={(index, value) =>
                                        updateItem(index, {
                                            description: value,
                                        })
                                    }
                                    onAmount={(index, value) =>
                                        updateItem(index, { amount: value })
                                    }
                                    onRemove={(index) =>
                                        setData(
                                            'items',
                                            renumber(
                                                data.items.filter(
                                                    (_, i) => i !== index,
                                                ),
                                            ),
                                        )
                                    }
                                />

                                {indexed.length > 0 && (
                                    <div className="flex flex-wrap items-center justify-between gap-4 border-t border-gray-200 px-6 py-3 text-xs text-gray-600 dark:border-neutral-600 dark:text-gray-300">
                                        <label className="flex items-center gap-2">
                                            Show
                                            <select
                                                value={perPage}
                                                onChange={(e) => {
                                                    setPerPage(
                                                        Number(e.target.value),
                                                    );
                                                    setPage(1);
                                                }}
                                                className="rounded-lg border border-gray-300 px-2 py-1 dark:border-neutral-600 dark:bg-neutral-700"
                                            >
                                                {PER_PAGE_OPTIONS.map((n) => (
                                                    <option key={n} value={n}>
                                                        {n}
                                                    </option>
                                                ))}
                                            </select>
                                            per page
                                        </label>
                                        <span>
                                            Showing {offset + 1} to{' '}
                                            {Math.min(
                                                offset + perPage,
                                                indexed.length,
                                            )}{' '}
                                            of {indexed.length} items
                                        </span>
                                        <div className="flex items-center gap-1">
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="icon"
                                                className="size-7"
                                                disabled={currentPage <= 1}
                                                onClick={() =>
                                                    setPage(currentPage - 1)
                                                }
                                                aria-label="Previous items"
                                            >
                                                <ChevronLeft />
                                            </Button>
                                            <span className="px-2">
                                                {currentPage} / {pages}
                                            </span>
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="icon"
                                                className="size-7"
                                                disabled={currentPage >= pages}
                                                onClick={() =>
                                                    setPage(currentPage + 1)
                                                }
                                                aria-label="Next items"
                                            >
                                                <ChevronRight />
                                            </Button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </Box>

                {/* Box 2: Receipt / Category / Codes / Division / Cluster */}
                <Box>
                    <div className="grid grid-cols-2 gap-4 md:grid-cols-8">
                        <PmisDate
                            id="date_receipt"
                            label="Date Receipt"
                            value={data.date_receipt}
                            onChange={(v) => setData('date_receipt', v)}
                            required
                            error={errors.date_receipt}
                        />
                        <PmisSelect
                            id="category_id"
                            label="Category"
                            value={data.category_id}
                            onChange={(v) =>
                                setData(
                                    'category_id',
                                    v === null ? null : Number(v),
                                )
                            }
                            options={options.categories}
                            required
                            colspan="col-span-2"
                            error={errors.category_id}
                        />
                        <PmisReadonlyInput
                            id="category_type"
                            label="Category Type"
                            value={category?.category_type ?? ''}
                        />
                        <PmisReadonlyInput
                            id="rbac_sbac"
                            label="BAC Category"
                            value={category?.bac ?? ''}
                        />
                        <PmisInput
                            id="dtrack_no"
                            label="DTRACK #"
                            value={data.dtrack_no}
                            onChange={(v) => setData('dtrack_no', v)}
                            error={errors.dtrack_no}
                        />
                        <PmisInput
                            id="unicode"
                            label="UniCode"
                            value={data.unicode}
                            onChange={(v) => setData('unicode', v)}
                            required
                            colspan="col-span-2"
                            error={errors.unicode}
                        />
                        <PmisSelect
                            id="divisions_id"
                            label="Division"
                            value={data.divisions_id}
                            onChange={(v) =>
                                setData(
                                    'divisions_id',
                                    v === null ? null : Number(v),
                                )
                            }
                            options={options.divisions}
                            required
                            colspan="col-span-2 md:col-span-4"
                            error={errors.divisions_id}
                        />
                        <PmisSelect
                            id="cluster_committees_id"
                            label="Cluster / Committee"
                            value={data.cluster_committees_id}
                            onChange={(v) =>
                                setData(
                                    'cluster_committees_id',
                                    v === null ? null : Number(v),
                                )
                            }
                            options={options.clusters}
                            required
                            colspan="col-span-2"
                            error={errors.cluster_committees_id}
                        />
                    </div>
                </Box>

                {/* Box 3: Venue / PPMP / APP */}
                <Box className="p-6">
                    <div className="grid grid-cols-4 gap-4">
                        <PmisSelect
                            id="venue_specific_id"
                            label="Venue|Specific"
                            value={data.venue_specific_id}
                            onChange={(v) =>
                                setData(
                                    'venue_specific_id',
                                    v === null ? null : Number(v),
                                )
                            }
                            options={options.venue_specifics}
                            colspan="col-span-4 md:col-span-2"
                        />
                        <PmisSelect
                            id="venue_province_huc_id"
                            label="Venue|Province/HUC"
                            value={data.venue_province_huc_id}
                            onChange={(v) =>
                                setData(
                                    'venue_province_huc_id',
                                    v === null ? null : Number(v),
                                )
                            }
                            options={options.venue_provinces}
                            colspan="col-span-4 md:col-span-2"
                        />
                        <PmisReadonlyInput
                            id="category_venue"
                            label="Category / Venue"
                            value={categoryVenue ?? ''}
                            colspan="col-span-4"
                        />
                        <PmisYesNoToggle
                            id="approved_ppmp"
                            label="Approved PPMP?"
                            checked={data.approved_ppmp}
                            onChange={(v) => setData('approved_ppmp', v)}
                            colspan="col-span-4 md:col-span-2"
                        />
                        <PmisYesNoToggle
                            id="app_updated"
                            label="APP Updated?"
                            checked={data.app_updated}
                            onChange={(v) => setData('app_updated', v)}
                            colspan="col-span-4 md:col-span-2"
                        />
                    </div>
                </Box>

                {/* Box 4: Dates Needed / End-User / Early Procurement */}
                <Box className="p-6">
                    <div className="grid grid-cols-4 gap-4">
                        <div className="col-span-4 flex flex-col gap-4 sm:flex-row md:col-span-3">
                            <PmisTextarea
                                id="immediate_date_needed"
                                label="Immediate Date Needed"
                                value={data.immediate_date_needed}
                                onChange={(v) =>
                                    setData('immediate_date_needed', v)
                                }
                                required
                                maxLength={500}
                                rows={4}
                                autoResize
                                colspan="flex-1"
                                error={errors.immediate_date_needed}
                            />
                            <PmisTextarea
                                id="date_needed"
                                label="Date Needed"
                                value={data.date_needed}
                                onChange={(v) => setData('date_needed', v)}
                                required
                                maxLength={500}
                                rows={4}
                                autoResize
                                colspan="flex-1"
                                error={errors.date_needed}
                            />
                        </div>
                        <div className="col-span-4 flex flex-col gap-4 md:col-span-1">
                            <PmisSelect
                                id="end_users_id"
                                label="PMO/End-User"
                                value={data.end_users_id}
                                onChange={(v) =>
                                    setData(
                                        'end_users_id',
                                        v === null ? null : Number(v),
                                    )
                                }
                                options={options.end_users}
                                required
                                error={errors.end_users_id}
                            />
                            <div>
                                <FieldLabel
                                    htmlFor="early_procurement"
                                    label="Early Procurement"
                                />
                                <PmisYesNoToggle
                                    id="early_procurement"
                                    label=""
                                    checked={data.early_procurement}
                                    onChange={(v) =>
                                        setData('early_procurement', v)
                                    }
                                />
                            </div>
                        </div>
                    </div>
                </Box>

                {/* Box 5: Source of Funds / Expense Class / ABC / 50k */}
                <div className="flex justify-center">
                    <Box className="w-full max-w-4xl">
                        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                            <PmisSelect
                                id="fund_source_id"
                                label="Source of Funds"
                                value={data.fund_source_id}
                                onChange={(v) =>
                                    setData(
                                        'fund_source_id',
                                        v === null ? null : Number(v),
                                    )
                                }
                                options={options.fund_sources}
                                required
                                error={errors.fund_source_id}
                            />
                            <PmisInput
                                id="expense_class"
                                label="Expense Class"
                                value={data.expense_class}
                                onChange={(v) => setData('expense_class', v)}
                                textAlign="right"
                                error={errors.expense_class}
                            />
                            {isPerItem ? (
                                <PmisReadonlyInput
                                    id="abc"
                                    label="ABC Amount"
                                    value={`₱ ${peso(itemsTotal)}`}
                                    textAlign="right"
                                />
                            ) : (
                                <PmisCurrencyInput
                                    id="abc"
                                    label="ABC Amount"
                                    value={data.abc}
                                    onChange={(v) => setData('abc', v ?? 0)}
                                    required
                                    error={errors.abc}
                                />
                            )}
                            <PmisReadonlyInput
                                id="abc_50k"
                                label="ABC ⇔ 50k"
                                value={abc50k(abc)}
                            />
                        </div>
                    </Box>
                </div>
            </div>

            {/* Above the fixed PMIS footer (v1 pinned its Save bar the same way). */}
            <div className="sticky bottom-10 z-40 -mx-4 flex justify-end gap-3 border-t border-gray-200 bg-white/95 px-4 py-3 backdrop-blur md:-mx-6 md:px-6 dark:border-neutral-700 dark:bg-neutral-800/95">
                {isEdit && (
                    <Button
                        type="button"
                        variant="outline"
                        onClick={() => router.get(listUrl)}
                    >
                        Cancel
                    </Button>
                )}
                <Button
                    type="button"
                    onClick={() => submit(true)}
                    disabled={form.processing}
                    className="bg-emerald-600 text-white hover:bg-emerald-700"
                >
                    {form.processing && !reviewing ? <Spinner /> : <Check />}
                    {form.processing && !reviewing ? 'Saving…' : 'Save'}
                </Button>
            </div>

            {reviewing && (
                <ReviewDialog
                    data={data}
                    abc={abc}
                    options={options}
                    categoryVenue={categoryVenue}
                    converting={converting}
                    processing={form.processing}
                    onClose={() => setReviewing(false)}
                    onConfirm={() => submit(false)}
                />
            )}
        </>
    );
}

/** x-forms.prType: Per Lot / Per Item switch (read-only when locked). */
function TypeToggle({
    value,
    clickable,
    onChange,
}: {
    value: 'perLot' | 'perItem';
    clickable: boolean;
    onChange: (value: 'perLot' | 'perItem') => void;
}) {
    return (
        <div className="flex items-center gap-x-4">
            <span
                className={cn(
                    'text-sm font-medium',
                    clickable
                        ? 'text-gray-700 dark:text-neutral-400'
                        : 'text-gray-500 dark:text-neutral-400',
                )}
            >
                Type:
            </span>
            {clickable ? (
                <div className="flex items-center gap-1">
                    <span className="text-sm font-medium text-gray-700 dark:text-white">
                        Per Lot
                    </span>
                    <label
                        htmlFor="procurement-type-toggle"
                        className="relative inline-block h-6 w-12 cursor-pointer"
                    >
                        <input
                            type="checkbox"
                            id="procurement-type-toggle"
                            className="peer sr-only"
                            checked={value === 'perItem'}
                            onChange={(e) =>
                                onChange(
                                    e.target.checked ? 'perItem' : 'perLot',
                                )
                            }
                            aria-label="Per Item"
                        />
                        <span className="absolute inset-0 rounded-full bg-blue-500 transition-colors peer-checked:bg-emerald-600" />
                        <span className="absolute start-1 top-1/2 size-4 -translate-y-1/2 rounded-full bg-white shadow-xs transition-transform peer-checked:translate-x-6" />
                    </label>
                    <span className="text-sm font-medium text-gray-700 dark:text-white">
                        Per Item
                    </span>
                </div>
            ) : (
                <span className="text-sm font-semibold text-gray-900 dark:text-white">
                    {value === 'perItem' ? 'Per Item' : 'Per Lot'}
                </span>
            )}
        </div>
    );
}

/** x-forms.prItems-table (edit mode). */
function ItemsTable({
    rows,
    errors,
    onDescription,
    onAmount,
    onRemove,
}: {
    rows: { item: Item; index: number }[];
    errors: Record<string, string>;
    onDescription: (index: number, value: string) => void;
    onAmount: (index: number, value: number) => void;
    onRemove: (index: number) => void;
}) {
    return (
        <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 dark:divide-neutral-600">
                <thead className="bg-gray-50 dark:bg-neutral-900">
                    <tr className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                        <th className="w-20 px-4 py-3 text-center">Item #</th>
                        <th className="min-w-96 px-4 py-3 text-left">
                            Description
                        </th>
                        <th className="w-48 px-4 py-3 text-right">Amount</th>
                        <th className="w-16 px-4 py-3">
                            <span className="sr-only">Remove</span>
                        </th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 dark:divide-neutral-600">
                    {rows.length === 0 ? (
                        <tr>
                            <td
                                colSpan={4}
                                className="px-4 py-12 text-center text-sm text-gray-500"
                            >
                                <p className="font-medium">
                                    No items added yet
                                </p>
                                <p className="text-xs text-gray-400">
                                    Click the "Add Item" button to get started
                                </p>
                            </td>
                        </tr>
                    ) : (
                        rows.map(({ item, index }) => (
                            <tr
                                key={item.uid}
                                className="hover:bg-gray-50 dark:hover:bg-neutral-700/50"
                            >
                                <td className="px-4 py-3">
                                    <input
                                        type="text"
                                        value={item.item_no}
                                        disabled
                                        aria-label="Item number"
                                        className="block w-full cursor-not-allowed rounded-lg border border-gray-300 bg-gray-50 px-3 py-2 text-center text-sm text-gray-700 dark:border-neutral-600 dark:bg-neutral-900 dark:text-white"
                                    />
                                </td>
                                <td className="px-4 py-3">
                                    <textarea
                                        value={item.description ?? ''}
                                        onChange={(e) =>
                                            onDescription(index, e.target.value)
                                        }
                                        rows={1}
                                        placeholder="Enter item description"
                                        aria-label={`Item ${item.item_no} description`}
                                        className={cn(
                                            'w-full resize-none rounded-lg border px-3 py-2 text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500 dark:bg-neutral-900 dark:text-white',
                                            errors[`items.${index}.description`]
                                                ? 'border-red-500'
                                                : 'border-gray-300 dark:border-neutral-600',
                                        )}
                                    />
                                    {errors[`items.${index}.description`] && (
                                        <span className="text-xs text-red-600">
                                            {
                                                errors[
                                                    `items.${index}.description`
                                                ]
                                            }
                                        </span>
                                    )}
                                </td>
                                <td className="px-4 py-3">
                                    <AmountInput
                                        value={item.amount}
                                        label={`Item ${item.item_no} amount`}
                                        onChange={(v) => onAmount(index, v)}
                                    />
                                </td>
                                <td className="px-4 py-3 text-center">
                                    <button
                                        type="button"
                                        onClick={() => onRemove(index)}
                                        title="Remove item"
                                        aria-label={`Remove item ${item.item_no}`}
                                        className="inline-flex size-8 items-center justify-center rounded-lg text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-900/20"
                                    >
                                        <Trash2 className="size-5" />
                                    </button>
                                </td>
                            </tr>
                        ))
                    )}
                </tbody>
            </table>
        </div>
    );
}

/** An item amount: digits while typing, "1,234.00" on blur (v1). */
function AmountInput({
    value,
    label,
    onChange,
}: {
    value: number | string;
    label: string;
    onChange: (value: number) => void;
}) {
    const [display, setDisplay] = useState(peso(toAmount(value)));

    return (
        <div className="relative">
            <span className="absolute top-1/2 left-3 -translate-y-1/2 text-sm text-gray-500">
                ₱
            </span>
            <input
                type="text"
                inputMode="decimal"
                value={display}
                aria-label={label}
                placeholder="0.00"
                onChange={(e) =>
                    setDisplay(e.target.value.replace(/[^0-9.,]/g, ''))
                }
                onBlur={() => {
                    const amount = toAmount(display);
                    setDisplay(peso(amount));
                    onChange(amount);
                }}
                className="w-full rounded-lg border border-gray-300 py-2 pr-3 pl-8 text-right text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500 dark:border-neutral-600 dark:bg-neutral-900 dark:text-white"
            />
        </div>
    );
}

/** x-forms.procurement-review-modal: "Review before saving". */
function ReviewDialog({
    data,
    abc,
    options,
    categoryVenue,
    converting,
    processing,
    onClose,
    onConfirm,
}: {
    data: ProcurementForm;
    abc: number;
    options: Props['options'];
    categoryVenue: string | null;
    converting: boolean;
    processing: boolean;
    onClose: () => void;
    onConfirm: () => void;
}) {
    const label = (list: Option[], id: number | null) =>
        list.find((o) => o.value === id)?.label ?? '—';
    const category = options.categories.find(
        (c) => c.value === data.category_id,
    );
    const text = (v: string | null | undefined) => (v ? v : '—');
    const yesNo = (v: boolean) => (v ? 'Yes' : 'No');
    const date = data.date_receipt
        ? new Date(
              `${data.date_receipt.slice(0, 10)}T00:00:00`,
          ).toLocaleDateString('en-US', {
              month: 'long',
              day: 'numeric',
              year: 'numeric',
          })
        : '—';

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-h-[90dvh] overflow-y-auto border-t-4 border-t-emerald-600 sm:max-w-6xl">
                <DialogHeader className="-mx-6 -mt-6 rounded-t-xl border-b border-emerald-100 bg-emerald-50 px-6 py-4 pr-12 dark:border-emerald-500/20 dark:bg-emerald-500/10">
                    <DialogTitle className="text-emerald-800 dark:text-emerald-200">
                        Review before saving
                    </DialogTitle>
                    <DialogDescription>
                        Please double-check the details below. Once you confirm,
                        this record will be saved.
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-4">
                    {converting && (
                        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-900/20 dark:text-amber-200">
                            <span className="font-semibold">
                                This PR will be converted from Per Lot to Per
                                Item.
                            </span>{' '}
                            {data.items.length} item(s) will be created, each
                            starting at Stage 1. Tracking will move from the lot
                            to the individual items, and the procurement type
                            cannot be changed back.
                        </div>
                    )}

                    <ReviewBox className="md:grid-cols-10">
                        <Cell label="PR No." value={text(data.pr_number)} />
                        <Cell
                            label="Procurement Program / Project"
                            value={text(data.procurement_program_project)}
                            span="col-span-2 md:col-span-9"
                        />
                        <Cell
                            label="Procurement Type"
                            value={
                                data.procurement_type === 'perItem'
                                    ? 'Per Item'
                                    : 'Per Lot'
                            }
                        />
                        {data.procurement_type === 'perItem' &&
                            data.items.length > 0 && (
                                <div className="col-span-2 md:col-span-10">
                                    <h4 className="mb-2 text-sm font-semibold text-gray-700 dark:text-gray-200">
                                        Items ({data.items.length})
                                    </h4>
                                    <div className="overflow-hidden rounded-lg border border-gray-200 dark:border-neutral-700">
                                        <table className="min-w-full divide-y divide-gray-200 text-sm dark:divide-neutral-700">
                                            <thead className="bg-gray-50 text-xs font-medium text-gray-500 dark:bg-neutral-700 dark:text-gray-400">
                                                <tr>
                                                    <th className="px-3 py-2 text-left">
                                                        #
                                                    </th>
                                                    <th className="px-3 py-2 text-left">
                                                        Description
                                                    </th>
                                                    <th className="px-3 py-2 text-right">
                                                        Amount
                                                    </th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-gray-100 dark:divide-neutral-700">
                                                {data.items.map((item) => (
                                                    <tr key={item.uid}>
                                                        <td className="px-3 py-2">
                                                            {item.item_no}
                                                        </td>
                                                        <td className="px-3 py-2">
                                                            {text(
                                                                item.description,
                                                            )}
                                                        </td>
                                                        <td className="px-3 py-2 text-right font-medium">
                                                            ₱{' '}
                                                            {peso(
                                                                toAmount(
                                                                    item.amount,
                                                                ),
                                                            )}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            )}
                    </ReviewBox>

                    <ReviewBox className="md:grid-cols-8">
                        <Cell label="Date Receipt" value={date} />
                        <Cell
                            label="Category"
                            value={category?.label ?? '—'}
                            span="col-span-2"
                        />
                        <Cell
                            label="Category Type"
                            value={text(category?.category_type)}
                        />
                        <Cell
                            label="BAC Category"
                            value={text(category?.bac)}
                        />
                        <Cell label="DTRACK #" value={text(data.dtrack_no)} />
                        <Cell
                            label="UniCode"
                            value={text(data.unicode)}
                            span="col-span-2"
                        />
                        <Cell
                            label="Division"
                            value={label(options.divisions, data.divisions_id)}
                            span="col-span-2 md:col-span-4"
                        />
                        <Cell
                            label="Cluster / Committee"
                            value={label(
                                options.clusters,
                                data.cluster_committees_id,
                            )}
                            span="col-span-2"
                        />
                    </ReviewBox>

                    <ReviewBox className="md:grid-cols-4">
                        <Cell
                            label="Venue (Specific)"
                            value={label(
                                options.venue_specifics,
                                data.venue_specific_id,
                            )}
                            span="col-span-2"
                        />
                        <Cell
                            label="Venue (Province/HUC)"
                            value={label(
                                options.venue_provinces,
                                data.venue_province_huc_id,
                            )}
                            span="col-span-2"
                        />
                        <Cell
                            label="Category / Venue"
                            value={text(categoryVenue)}
                            span="col-span-2 md:col-span-4"
                        />
                        <Cell
                            label="Approved PPMP"
                            value={yesNo(data.approved_ppmp)}
                            span="col-span-2"
                        />
                        <Cell
                            label="APP Updated"
                            value={yesNo(data.app_updated)}
                            span="col-span-2"
                        />
                    </ReviewBox>

                    <ReviewBox className="md:grid-cols-4">
                        <Cell
                            label="Immediate Date Needed"
                            value={text(data.immediate_date_needed)}
                            span="col-span-2 md:col-span-1"
                        />
                        <Cell
                            label="Date Needed"
                            value={text(data.date_needed)}
                            span="col-span-2 md:col-span-2"
                        />
                        <div className="col-span-2 flex flex-col gap-3 md:col-span-1">
                            <Cell
                                label="PMO / End-User"
                                value={label(
                                    options.end_users,
                                    data.end_users_id,
                                )}
                            />
                            <Cell
                                label="Early Procurement"
                                value={yesNo(data.early_procurement)}
                            />
                        </div>
                    </ReviewBox>

                    <ReviewBox className="md:grid-cols-4">
                        <Cell
                            label="Source of Funds"
                            value={label(
                                options.fund_sources,
                                data.fund_source_id,
                            )}
                        />
                        <Cell
                            label="Expense Class"
                            value={text(data.expense_class)}
                        />
                        <Cell label="ABC Amount" value={`₱ ${peso(abc)}`} />
                        <Cell label="ABC ⇔ 50k" value={abc50k(abc)} />
                    </ReviewBox>
                </div>

                <DialogFooter className="sticky -bottom-6 -mx-6 -mb-6 rounded-b-2xl border-t border-gray-100 bg-background px-6 py-4 dark:border-neutral-700">
                    <Button type="button" variant="outline" onClick={onClose}>
                        Go Back &amp; Edit
                    </Button>
                    <Button
                        type="button"
                        onClick={onConfirm}
                        disabled={processing}
                        className="bg-emerald-600 text-white hover:bg-emerald-700"
                    >
                        {processing ? <Spinner /> : <Check />}
                        {processing ? 'Saving…' : 'Confirm & Save'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

function ReviewBox({
    className,
    children,
}: {
    className?: string;
    children: ReactNode;
}) {
    return (
        <dl
            className={cn(
                'grid grid-cols-2 gap-4 rounded-xl border border-gray-200 bg-white p-4 dark:border-neutral-700 dark:bg-neutral-800',
                className,
            )}
        >
            {children}
        </dl>
    );
}

function Cell({
    label,
    value,
    span = 'col-span-1',
}: {
    label: string;
    value: string;
    span?: string;
}) {
    return (
        <div className={cn('flex flex-col', span)}>
            <dt className="text-xs font-medium tracking-wide text-gray-500 uppercase dark:text-gray-400">
                {label}
            </dt>
            <dd className="mt-0.5 text-sm font-medium break-words whitespace-pre-line text-gray-900 dark:text-white">
                {value}
            </dd>
        </div>
    );
}
