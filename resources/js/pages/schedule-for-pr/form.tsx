import { Head, router, useForm } from '@inertiajs/react';
import {
    Check,
    ChevronLeft,
    ChevronRight,
    ListPlus,
    Search,
    X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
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

type Pick = {
    id: number;
    pr_number: string | null;
    description: string | null;
    amount: number;
};

type Picker = {
    rows: Pick[];
    page: number;
    last_page: number;
    total: number;
    from: number | null;
    to: number | null;
};

type Option = { value: number | string; label: string };

type Props = {
    mode: 'create' | 'edit';
    scheduleId: number | null;
    type: 'perLot' | 'perItem';
    schedule: {
        ib_number: string;
        opening_of_bids: string | null;
        project_name: string;
        is_framework: boolean;
        status_id: number | null;
        action_taken: string | null;
        next_bidding_schedule: string | null;
        filepath: string;
    };
    selected: Pick[];
    statuses: Option[];
    actions: Option[];
    backQuery: string;
    picker?: Picker;
};

const SELECTED_PER_PAGE = 10;

const peso = (n: number) =>
    `₱ ${new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)}`;

/**
 * v1 ScheduleForPrCreatePage / ScheduleForPrEditPage: the schedule, the PRs
 * (Per Lot) or items (Per Item) it covers, and the ABC with 2%, 5% and 30%.
 */
export default function ScheduleForm({
    mode,
    scheduleId,
    type,
    schedule,
    selected: initialSelected,
    statuses,
    actions,
    backQuery,
    picker,
}: Props) {
    const isEdit = mode === 'edit';
    const isLot = type === 'perLot';
    const query = backQuery ? `?${backQuery}` : '';
    const form = useForm({ ...schedule, type, ids: [] as number[] });
    const { data, setData, errors } = form;
    const [selected, setSelected] = useState<Pick[]>(initialSelected);
    const [picking, setPicking] = useState(false);
    const [page, setPage] = useState(1);

    const total = selected.reduce((sum, row) => sum + row.amount, 0);
    const pages = Math.max(1, Math.ceil(selected.length / SELECTED_PER_PAGE));
    const current = Math.min(page, pages);
    const shown = selected.slice(
        (current - 1) * SELECTED_PER_PAGE,
        current * SELECTED_PER_PAGE,
    );

    const save = () => {
        form.transform((d) => ({ ...d, ids: selected.map((row) => row.id) }));
        const options = {
            preserveScroll: true,
            onError: (errs: Record<string, string>) =>
                showAlert({
                    title: 'ERROR!',
                    text: Object.values(errs).join('\n'),
                    icon: 'error',
                    toast: true,
                    position: 'top-end',
                }),
        };

        if (isEdit) {
            form.put(
                `/schedule-for-procurement/${scheduleId}${query}`,
                options,
            );
        } else {
            form.post('/schedule-for-procurement', options);
        }
    };

    return (
        <>
            <Head title="Schedule for PR" />
            <div className="space-y-6 pb-4">
                <div className="rounded-xl border border-gray-200 bg-white p-5 shadow dark:border-neutral-700 dark:bg-neutral-800">
                    <span className="mb-4 inline-flex rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">
                        {isLot ? 'Per Lot' : 'Per Item'}
                    </span>
                    <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                        <PmisInput
                            id="ib_number"
                            label="IB Number"
                            value={data.ib_number}
                            onChange={(v) => setData('ib_number', v)}
                            required
                            error={errors.ib_number}
                        />
                        <PmisDate
                            id="opening_of_bids"
                            label="Opening of Bids"
                            value={data.opening_of_bids}
                            onChange={(v) => setData('opening_of_bids', v)}
                            required
                            error={errors.opening_of_bids}
                        />
                        <PmisTextarea
                            id="project_name"
                            label="Project Name"
                            value={data.project_name}
                            onChange={(v) => setData('project_name', v)}
                            required
                            rows={1}
                            autoResize
                            colspan="col-span-full"
                            error={errors.project_name}
                        />
                        <PmisYesNoToggle
                            id="is_framework"
                            label="Framework"
                            checked={data.is_framework}
                            onChange={(v) => setData('is_framework', v)}
                            colspan="col-span-2"
                        />
                        <div className="hidden md:col-span-2 md:block" />
                        <PmisSelect
                            id="status_id"
                            label="Bidding Status"
                            value={data.status_id}
                            onChange={(v) =>
                                setData(
                                    'status_id',
                                    v === null ? null : Number(v),
                                )
                            }
                            options={statuses}
                            error={errors.status_id}
                        />
                        <PmisSelect
                            id="action_taken"
                            label="Action Taken"
                            value={data.action_taken}
                            onChange={(v) =>
                                setData(
                                    'action_taken',
                                    v === null ? null : String(v),
                                )
                            }
                            options={actions}
                            error={errors.action_taken}
                        />
                        <PmisDate
                            id="next_bidding_schedule"
                            label="Next Bid Schedule"
                            value={data.next_bidding_schedule}
                            onChange={(v) =>
                                setData('next_bidding_schedule', v || null)
                            }
                            error={errors.next_bidding_schedule}
                        />
                        <PmisInput
                            id="document_url"
                            label="Google Drive Link"
                            value={data.filepath}
                            onChange={(v) => setData('filepath', v)}
                            placeholder="http://example.com/path/to/document.pdf"
                            required
                            colspan="col-span-full"
                            error={errors.filepath}
                        />
                    </div>
                </div>

                <div className="space-y-4 rounded-xl border border-gray-200 bg-white p-5 shadow dark:border-neutral-700 dark:bg-neutral-800">
                    <div className="flex flex-wrap items-end justify-between gap-4">
                        <Button
                            type="button"
                            onClick={() => setPicking(true)}
                            className="bg-emerald-600 text-white hover:bg-emerald-700"
                        >
                            <ListPlus />
                            Select
                        </Button>
                        <div className="flex flex-wrap gap-3">
                            <PmisReadonlyInput
                                id="total_abc"
                                label="Total ABC"
                                value={peso(total)}
                                textAlign="right"
                                colspan="w-40"
                            />
                            <PmisReadonlyInput
                                id="two_percent"
                                label="2%"
                                value={peso(total * 0.02)}
                                textAlign="right"
                                colspan="w-36"
                            />
                            <PmisReadonlyInput
                                id="five_percent"
                                label="5%"
                                value={peso(total * 0.05)}
                                textAlign="right"
                                colspan="w-36"
                            />
                            <PmisReadonlyInput
                                id="thirty_percent"
                                label="30%"
                                value={peso(total * 0.3)}
                                textAlign="right"
                                colspan="w-36"
                            />
                        </div>
                    </div>

                    {selected.length > 0 && (
                        <>
                            <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-200">
                                {isLot ? 'Selected PR' : 'Selected Items'}
                            </h3>
                            <PickTable
                                rows={shown}
                                isLot={isLot}
                                onRemove={(id) =>
                                    setSelected((s) =>
                                        s.filter((r) => r.id !== id),
                                    )
                                }
                            />
                            {pages > 1 && (
                                <Pager
                                    from={(current - 1) * SELECTED_PER_PAGE + 1}
                                    to={Math.min(
                                        current * SELECTED_PER_PAGE,
                                        selected.length,
                                    )}
                                    total={selected.length}
                                    page={current}
                                    lastPage={pages}
                                    onPage={setPage}
                                />
                            )}
                        </>
                    )}
                </div>
            </div>

            <div className="sticky bottom-10 z-40 -mx-4 flex justify-end gap-3 border-t border-gray-200 bg-white/95 px-4 py-3 backdrop-blur md:-mx-6 md:px-6 dark:border-neutral-700 dark:bg-neutral-800/95">
                {isEdit && (
                    <Button
                        type="button"
                        variant="outline"
                        onClick={() =>
                            router.get(`/schedule-for-procurement${query}`)
                        }
                    >
                        Cancel
                    </Button>
                )}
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

            {picking && (
                <PickerDialog
                    isLot={isLot}
                    picker={picker}
                    initial={selected}
                    onClose={() => setPicking(false)}
                    onSelect={(rows) => {
                        setSelected(rows);
                        setPage(1);
                        setPicking(false);
                    }}
                />
            )}
        </>
    );
}

function PickTable({
    rows,
    isLot,
    onRemove,
}: {
    rows: Pick[];
    isLot: boolean;
    onRemove: (id: number) => void;
}) {
    return (
        <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-neutral-700">
            <table className="min-w-full divide-y divide-gray-200 text-sm dark:divide-neutral-700">
                <thead className="bg-gray-50 text-xs font-semibold text-gray-600 dark:bg-neutral-900 dark:text-gray-300">
                    <tr>
                        <th className="px-4 py-2.5 text-left">PR No.</th>
                        <th className="px-4 py-2.5 text-left">
                            {isLot
                                ? 'Procurement Program / Project'
                                : 'Item Description'}
                        </th>
                        <th className="px-4 py-2.5 text-right">Amount</th>
                        <th className="w-12 px-4 py-2.5">
                            <span className="sr-only">Remove</span>
                        </th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 dark:divide-neutral-700">
                    {rows.map((row) => (
                        <tr key={row.id}>
                            <td className="px-4 py-2.5 font-medium whitespace-nowrap">
                                {row.pr_number}
                            </td>
                            <td className="px-4 py-2.5">{row.description}</td>
                            <td className="px-4 py-2.5 text-right whitespace-nowrap">
                                {peso(row.amount)}
                            </td>
                            <td className="px-4 py-2.5 text-center">
                                <button
                                    type="button"
                                    onClick={() => onRemove(row.id)}
                                    aria-label={`Remove ${row.pr_number ?? ''}`}
                                    className="inline-flex size-7 items-center justify-center rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20"
                                >
                                    <X className="size-4" />
                                </button>
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

function Pager({
    from,
    to,
    total,
    page,
    lastPage,
    onPage,
}: {
    from: number;
    to: number;
    total: number;
    page: number;
    lastPage: number;
    onPage: (page: number) => void;
}) {
    return (
        <div className="flex items-center justify-between gap-3 text-xs text-gray-600 dark:text-gray-300">
            <span>
                Showing {from} to {to} of {total} items
            </span>
            <div className="flex items-center gap-1">
                <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="size-7"
                    disabled={page <= 1}
                    onClick={() => onPage(page - 1)}
                    aria-label="Previous page"
                >
                    <ChevronLeft />
                </Button>
                <span className="px-2">
                    {page} of {lastPage}
                </span>
                <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="size-7"
                    disabled={page >= lastPage}
                    onClick={() => onPage(page + 1)}
                    aria-label="Next page"
                >
                    <ChevronRight />
                </Button>
            </div>
        </div>
    );
}

/** v1 SelectModal: tick PRs (Per Lot) or items (Per Item), then "Selected (n)". */
function PickerDialog({
    isLot,
    picker,
    initial,
    onClose,
    onSelect,
}: {
    isLot: boolean;
    picker?: Picker;
    initial: Pick[];
    onClose: () => void;
    onSelect: (rows: Pick[]) => void;
}) {
    const [search, setSearch] = useState('');
    const [loading, setLoading] = useState(true);
    const [chosen, setChosen] = useState<Pick[]>(initial);
    const sent = useRef<string | null>(null);

    const load = (searchText: string, page: number) => {
        setLoading(true);
        router.reload({
            only: ['picker'],
            data: { picker_search: searchText, picker_page: page },
            onFinish: () => setLoading(false),
        });
    };

    // Load on open, and 300ms after typing (v1's debounce).
    useEffect(() => {
        if (sent.current === search) {
            return;
        }
        const timer = window.setTimeout(
            () => {
                sent.current = search;
                load(search, 1);
            },
            sent.current === null ? 0 : 300,
        );

        return () => window.clearTimeout(timer);
    }, [search]);

    const isChosen = (id: number) => chosen.some((r) => r.id === id);
    const toggle = (row: Pick) =>
        setChosen((c) =>
            isChosen(row.id) ? c.filter((r) => r.id !== row.id) : [...c, row],
        );

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-h-[90dvh] overflow-y-auto border-t-4 border-t-emerald-600 sm:max-w-5xl">
                <DialogHeader className="-mx-6 -mt-6 rounded-t-xl border-b border-emerald-100 bg-emerald-50 px-6 py-4 pr-12 dark:border-emerald-500/20 dark:bg-emerald-500/10">
                    <DialogTitle className="text-emerald-800 dark:text-emerald-200">
                        Select
                    </DialogTitle>
                    <DialogDescription>
                        {isLot
                            ? 'Tick the Per Lot PRs to schedule.'
                            : 'Tick the Per Item items to schedule.'}
                    </DialogDescription>
                </DialogHeader>

                <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gray-400" />
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search..."
                        aria-label="Search"
                        className="w-full rounded-lg border border-gray-300 py-2 pr-3 pl-9 text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500 dark:border-neutral-600 dark:bg-neutral-700 dark:text-white"
                    />
                </div>

                <div className={loading ? 'opacity-60' : ''}>
                    <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-neutral-700">
                        <table className="min-w-full divide-y divide-gray-200 text-sm dark:divide-neutral-700">
                            <thead className="bg-gray-50 text-xs font-semibold text-gray-600 dark:bg-neutral-900 dark:text-gray-300">
                                <tr>
                                    <th className="w-10 px-3 py-2.5" />
                                    <th className="px-3 py-2.5 text-left">
                                        PR No.
                                    </th>
                                    <th className="px-3 py-2.5 text-left">
                                        {isLot
                                            ? 'Procurement Program / Project'
                                            : 'Item Description'}
                                    </th>
                                    <th className="px-3 py-2.5 text-right">
                                        {isLot ? 'ABC Amount' : 'Amount'}
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-200 dark:divide-neutral-700">
                                {!picker && loading ? (
                                    <tr>
                                        <td
                                            colSpan={4}
                                            className="py-8 text-center"
                                        >
                                            <Spinner className="mx-auto" />
                                        </td>
                                    </tr>
                                ) : (picker?.rows.length ?? 0) === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={4}
                                            className="py-8 text-center text-gray-500"
                                        >
                                            {isLot
                                                ? 'No available procurements found.'
                                                : 'No available items found.'}
                                        </td>
                                    </tr>
                                ) : (
                                    picker?.rows.map((row) => (
                                        <tr
                                            key={row.id}
                                            onClick={() => toggle(row)}
                                            className="cursor-pointer hover:bg-emerald-50 dark:hover:bg-neutral-700/50"
                                        >
                                            <td className="px-3 py-2.5">
                                                <input
                                                    type="checkbox"
                                                    checked={isChosen(row.id)}
                                                    onChange={() => toggle(row)}
                                                    onClick={(e) =>
                                                        e.stopPropagation()
                                                    }
                                                    aria-label={`Select ${row.pr_number ?? ''} ${row.description ?? ''}`}
                                                    className="size-4 accent-emerald-600"
                                                />
                                            </td>
                                            <td className="px-3 py-2.5 font-medium whitespace-nowrap">
                                                {row.pr_number}
                                            </td>
                                            <td className="px-3 py-2.5">
                                                {row.description}
                                            </td>
                                            <td className="px-3 py-2.5 text-right whitespace-nowrap">
                                                {peso(row.amount)}
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                    {picker && picker.last_page > 1 && (
                        <div className="mt-3">
                            <Pager
                                from={picker.from ?? 0}
                                to={picker.to ?? 0}
                                total={picker.total}
                                page={picker.page}
                                lastPage={picker.last_page}
                                onPage={(p) => load(search, p)}
                            />
                        </div>
                    )}
                </div>

                {chosen.length > 0 && (
                    <div className="space-y-2">
                        <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-200">
                            Selected ({chosen.length})
                        </h3>
                        <PickTable
                            rows={chosen}
                            isLot={isLot}
                            onRemove={(id) =>
                                setChosen((c) => c.filter((r) => r.id !== id))
                            }
                        />
                    </div>
                )}

                <DialogFooter className="sticky -bottom-6 -mx-6 -mb-6 rounded-b-2xl border-t border-gray-100 bg-background px-6 py-4 dark:border-neutral-700">
                    <Button type="button" variant="outline" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button
                        type="button"
                        disabled={chosen.length === 0}
                        onClick={() => onSelect(chosen)}
                        className="bg-emerald-600 text-white hover:bg-emerald-700"
                    >
                        <Check />
                        Selected ({chosen.length})
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
