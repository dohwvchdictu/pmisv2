import { SectionHeading } from '@/components/pmis/section-tile';
import { EmptyState } from '@/components/pmis/empty-state';
import { router, useForm } from '@inertiajs/react';
import {
    IconCalendarPlus as CalendarPlus,
    IconCheck as Check,
    IconChevronLeft as ChevronLeft,
    IconChevronRight as ChevronRight,
    IconPlaylistAdd as ListPlus,
    IconListDetails as ListDetails,
    IconPencil as Pencil,
    IconSearch as Search,
    IconX as X,
} from '@tabler/icons-react';
import { useEffect, useRef, useState } from 'react';
import { DiscardChangesDialog } from '@/components/pmis/discard-changes-dialog';
import {
    PmisDate,
    PmisInput,
    PmisReadonlyInput,
    PmisTextarea,
    PmisYesNoToggle,
} from '@/components/pmis/forms/pmis-fields';
import { focusFirstError } from '@/components/pmis/focus-first-error';
import { ModalFooter, ModalHeader } from '@/components/pmis/modal-frame';
import { PmisSelect } from '@/components/pmis/forms/pmis-select';
import { useDiscardGuard } from '@/components/pmis/use-discard-guard';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Spinner } from '@/components/ui/spinner';
import { showAlert } from '@/lib/pmis-alert';
import { cn } from '@/lib/utils';
import { THEAD } from '@/components/pmis/list-ui';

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

/** The `form` prop of the Schedule list (?edit=id, or ?create=1&type=…). */
export type ScheduleFormData = {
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
};

export type { Picker as SchedulePicker };

const SELECTED_PER_PAGE = 10;

const peso = (n: number) =>
    `₱ ${new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)}`;

/**
 * v1 ScheduleForPrCreatePage / ScheduleForPrEditPage as a modal over the
 * list: the schedule, the PRs (Per Lot) or items (Per Item) it covers, and
 * the ABC with 2%, 5% and 30%. `picker` is the list's on-demand prop for the
 * Select dialog; `submitUrl` carries the list's query.
 */
export function ScheduleFormDialog({
    data: {
        mode,
        type,
        schedule,
        selected: initialSelected,
        statuses,
        actions,
    },
    picker,
    submitUrl,
    onClose,
}: {
    data: ScheduleFormData;
    picker?: Picker;
    submitUrl: string;
    onClose: () => void;
}) {
    const isEdit = mode === 'edit';
    const isLot = type === 'perLot';
    const form = useForm({ ...schedule, type, ids: [] as number[] });
    const { data, setData, errors } = form;
    const [selected, setSelected] = useState<Pick[]>(initialSelected);
    const [picking, setPicking] = useState(false);
    const [page, setPage] = useState(1);
    const [confirmingClose, setConfirmingClose] = useState(false);
    const formRef = useRef<HTMLDivElement>(null);
    // Bumped by a failed save; the effect runs after the errors have rendered.
    const [errorRound, setErrorRound] = useState(0);
    useEffect(() => {
        if (errorRound > 0) {
            focusFirstError(formRef.current);
        }
    }, [errorRound]);

    // Unsaved changes: the fields, or a different set of PRs / items.
    const selectionChanged =
        selected.map((r) => r.id).join() !==
        initialSelected.map((r) => r.id).join();
    const requestClose = () => {
        if (form.processing) {
            return;
        }

        if (form.isDirty || selectionChanged) {
            setConfirmingClose(true);
        } else {
            onClose();
        }
    };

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
            preserveState: true,
            onError: (errs: Record<string, string>) => {
                showAlert({
                    title: 'ERROR!',
                    text: Object.values(errs).join('\n'),
                    icon: 'error',
                    toast: true,
                    position: 'top-end',
                });
                setErrorRound((n) => n + 1);
            },
        };

        if (isEdit) {
            form.put(submitUrl, options);
        } else {
            form.post(submitUrl, options);
        }
    };

    return (
        <Dialog open onOpenChange={(open) => !open && requestClose()}>
            <DialogContent className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-6xl">
                <ModalHeader
                    icon={isEdit ? Pencil : CalendarPlus}
                    title={isEdit ? 'Edit Schedule' : 'New Schedule'}
                    description={
                        <>
                            {isLot ? 'Per Lot' : 'Per Item'}
                            {isEdit && schedule.ib_number && (
                                <>
                                    {' '}
                                    · IB No.{' '}
                                    <span className="font-semibold text-foreground">
                                        {schedule.ib_number}
                                    </span>
                                </>
                            )}{' '}
                            · Fields marked * are required.
                        </>
                    }
                />

                <div
                    ref={formRef}
                    className="pmis-brand-fields pmis-brand-buttons pmis-scrollbar min-h-0 flex-1 space-y-5 overflow-y-auto bg-pmis-page p-4"
                >
                    <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
                        <span className="mb-4 inline-flex rounded-full bg-pmis-head px-3 py-1 text-xs font-semibold text-pmis-head-foreground">
                            {isLot ? 'Per Lot' : 'Per Item'}
                        </span>
                        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                            <PmisInput
                                id="ib_number"
                                label="IB Number"
                                value={data.ib_number}
                                onChange={(v) => setData('ib_number', v)}
                                maxLength={255}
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
                                maxLength={1000}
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

                    <div className="space-y-3 rounded-xl border border-border bg-card p-4 shadow-xs">
                        <div className="flex flex-wrap items-end justify-between gap-4">
                            <Button
                                type="button"
                                onClick={() => setPicking(true)}
                                className="bg-primary text-primary-foreground hover:bg-primary/90"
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
                                <SectionHeading icon={ListDetails}>
                                    {isLot ? 'Selected PR' : 'Selected Items'}
                                </SectionHeading>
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
                                        from={
                                            (current - 1) * SELECTED_PER_PAGE +
                                            1
                                        }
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

                <ModalFooter>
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
                        className="bg-primary text-primary-foreground hover:bg-primary/90"
                    >
                        {form.processing ? <Spinner /> : <Check />}
                        Save
                    </Button>
                </ModalFooter>

                {/* Nested dialogs stay inside this one's content (Radix children). */}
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
                <DiscardChangesDialog
                    open={confirmingClose}
                    onKeepEditing={() => setConfirmingClose(false)}
                    onDiscard={onClose}
                />
            </DialogContent>
        </Dialog>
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
        <div className="overflow-x-auto rounded-lg border border-border">
            <table className="min-w-full divide-y divide-border text-sm">
                <thead className={cn(THEAD, 'text-xs font-semibold')}>
                    <tr>
                        <th className="px-3 py-2 text-left">PR No.</th>
                        <th className="px-3 py-2 text-left">
                            {isLot
                                ? 'Procurement Program / Project'
                                : 'Item Description'}
                        </th>
                        <th className="px-3 py-2 text-right">Amount</th>
                        <th className="w-12 px-3 py-2">
                            <span className="sr-only">Remove</span>
                        </th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-border">
                    {rows.map((row) => (
                        <tr key={row.id}>
                            <td className="px-3 py-2 font-medium whitespace-nowrap">
                                {row.pr_number}
                            </td>
                            <td className="px-3 py-2">{row.description}</td>
                            <td className="px-3 py-2 text-right whitespace-nowrap">
                                {peso(row.amount)}
                            </td>
                            <td className="px-3 py-2 text-center">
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
        <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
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
    // Ticks not yet confirmed with "Selected" are asked about before closing.
    const ids = (rows: Pick[]) =>
        rows
            .map((r) => r.id)
            .sort((a, b) => a - b)
            .join();
    const discard = useDiscardGuard(ids(chosen) !== ids(initial), onClose);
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
        <Dialog open onOpenChange={(open) => !open && discard.requestClose()}>
            <DialogContent className="max-h-[90dvh] grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden bg-pmis-page sm:max-w-5xl">
                <ModalHeader
                    padded
                    title="Select"
                    description={
                        isLot
                            ? 'Tick the Per Lot PRs to schedule.'
                            : 'Tick the Per Item items to schedule.'
                    }
                />

                <div className="pmis-brand-fields pmis-brand-buttons pmis-scrollbar -mx-5 grid min-h-0 gap-4 overflow-y-auto px-5 pb-1">
                    <div className="relative">
                        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search..."
                            aria-label="Search"
                            className="w-full rounded-lg border border-input bg-background py-1.5 pr-3 pl-9 text-sm text-foreground"
                        />
                    </div>

                    <div
                        className={cn(
                            'rounded-xl border border-border bg-card p-4',
                            loading && 'opacity-60',
                        )}
                    >
                        <div className="overflow-x-auto rounded-lg border border-border">
                            <table className="min-w-full divide-y divide-border text-sm">
                                <thead
                                    className={cn(
                                        THEAD,
                                        'text-xs font-semibold',
                                    )}
                                >
                                    <tr>
                                        <th className="w-10 px-2.5 py-2" />
                                        <th className="px-2.5 py-2 text-left">
                                            PR No.
                                        </th>
                                        <th className="px-2.5 py-2 text-left">
                                            {isLot
                                                ? 'Procurement Program / Project'
                                                : 'Item Description'}
                                        </th>
                                        <th className="px-2.5 py-2 text-right">
                                            {isLot ? 'ABC Amount' : 'Amount'}
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border">
                                    {!picker && loading ? (
                                        <tr>
                                            <td
                                                colSpan={4}
                                                className="py-6 text-center"
                                            >
                                                <Spinner className="mx-auto" />
                                            </td>
                                        </tr>
                                    ) : (picker?.rows.length ?? 0) === 0 ? (
                                        <tr>
                                            <td colSpan={4} className="p-0">
                                                <EmptyState
                                                    compact
                                                    title={
                                                        isLot
                                                            ? 'No available procurements found.'
                                                            : 'No available items found.'
                                                    }
                                                />
                                            </td>
                                        </tr>
                                    ) : (
                                        picker?.rows.map((row) => (
                                            <tr
                                                key={row.id}
                                                onClick={() => toggle(row)}
                                                className="cursor-pointer hover:bg-pmis-hover"
                                            >
                                                <td className="px-2.5 py-2">
                                                    <input
                                                        type="checkbox"
                                                        checked={isChosen(
                                                            row.id,
                                                        )}
                                                        onChange={() =>
                                                            toggle(row)
                                                        }
                                                        onClick={(e) =>
                                                            e.stopPropagation()
                                                        }
                                                        aria-label={`Select ${row.pr_number ?? ''} ${row.description ?? ''}`}
                                                        className="size-4 accent-pmis-mid"
                                                    />
                                                </td>
                                                <td className="px-2.5 py-2 font-medium whitespace-nowrap">
                                                    {row.pr_number}
                                                </td>
                                                <td className="px-2.5 py-2">
                                                    {row.description}
                                                </td>
                                                <td className="px-2.5 py-2 text-right whitespace-nowrap">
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
                        <div className="rounded-xl border border-border bg-card p-4">
                            <SectionHeading icon={ListDetails}>
                                Selected ({chosen.length})
                            </SectionHeading>
                            <PickTable
                                rows={chosen}
                                isLot={isLot}
                                onRemove={(id) =>
                                    setChosen((c) =>
                                        c.filter((r) => r.id !== id),
                                    )
                                }
                            />
                        </div>
                    )}
                </div>

                <ModalFooter padded className="sticky -bottom-5">
                    <Button
                        type="button"
                        variant="outline"
                        onClick={discard.requestClose}
                    >
                        Cancel
                    </Button>
                    <Button
                        type="button"
                        disabled={chosen.length === 0}
                        onClick={() => onSelect(chosen)}
                        className="bg-primary text-primary-foreground hover:bg-primary/90"
                    >
                        <Check />
                        Selected ({chosen.length})
                    </Button>
                </ModalFooter>
                {discard.dialog}
            </DialogContent>
        </Dialog>
    );
}
