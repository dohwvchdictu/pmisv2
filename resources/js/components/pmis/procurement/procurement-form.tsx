import { useForm } from '@inertiajs/react';
import {
    IconArrowLeft as ArrowLeft,
    IconBuilding as Building,
    IconCalendar as Calendar,
    IconCheck as Check,
    IconChevronDown as ChevronDown,
    IconChevronLeft as ChevronLeft,
    IconChevronRight as ChevronRight,
    IconClipboardCheck as ClipboardCheck,
    IconCoin as Coin,
    IconFileText as FileText,
    IconMapPin as MapPin,
    IconPencil as Pencil,
    IconPlus as Plus,
    IconTrash as Trash2,
} from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { EmptyState } from '@/components/pmis/empty-state';
import { formatDate } from '@/components/pmis/cells';
import { useEffect, useRef, useState } from 'react';
import { DiscardChangesDialog } from '@/components/pmis/discard-changes-dialog';
import type {
    LotMopSummary,
    LotSchedule,
} from '@/components/pmis/procurement/convert-per-item-dialog';
import {
    ChangeToPerItemDialog,
    ConvertPerItemDialog,
    LotScheduleWarning,
} from '@/components/pmis/procurement/convert-per-item-dialog';
import { FieldLabel } from '@/components/pmis/forms/field-label';
import { PmisDocument } from '@/components/pmis/forms/pmis-document';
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
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Spinner } from '@/components/ui/spinner';
import { showAlert } from '@/lib/pmis-alert';
import { cn } from '@/lib/utils';
import { SectionTile } from '@/components/pmis/section-tile';
import { ErrorCount } from '@/components/pmis/error-count';
import { focusFirstError } from '@/components/pmis/focus-first-error';
import { ModalFooter, ModalHeader } from '@/components/pmis/modal-frame';
import { THEAD } from '@/components/pmis/list-ui';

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
    abc: number | null;
    items: Item[];
    /** Edit only: sent back so a save over someone else's is refused. */
    version?: string;
};

/** The form's state: the PR's values plus the approved PR's PDF, when one is picked. */
type FormState = ProcurementForm & { document: File | null };

type Option = { value: number; label: string };
type CategoryOption = Option & {
    category_type: string | null;
    bac: string | null;
};

/** What the server sends for the form (the list's `form` prop, or the create page). */
export type ProcurementFormData = {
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
    /** Per Lot -> Per Item is allowed, but deletes the PR's Mode of Procurement data. */
    conversionNeedsConfirm?: boolean;
    /** What that conversion deletes (rows per kind). */
    lotMopSummary?: LotMopSummary[];
    /** Sent back on conversion: refused if the MOP data changed since. */
    conversionVersion?: string | null;
    /** Schedule for PR entries that list this PR as a lot. */
    lotSchedules?: LotSchedule[];
    /** The PR's BAC Approved PR link, if it has one. */
    approvedPrUrl: string | null;
    /** Largest PDF DMAS accepts, in MB. */
    maxUploadMb: number;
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
    amount: '',
});

/** v1 reorderItemNumbers(): 1..n in list order. */
const renumber = (items: Item[]) =>
    items.map((item, i) => ({ ...item, item_no: i + 1 }));

/* The item list's outline buttons; the footer's are styled in app.css. */
const OUTLINE_BUTTON =
    'border-[#cbd5ce] bg-card hover:bg-[#e7efe7] hover:text-[#1b4034] focus-visible:border-[#50a684] focus-visible:ring-[#50a684]/50 dark:border-[#4a5a52] dark:hover:bg-white/10 dark:hover:text-neutral-100';

/* A pale green button or panel, the brand's quieter tone. */
const SOFT_GREEN =
    'border-pmis-head-border bg-pmis-head text-pmis-head-foreground hover:bg-[#cfe0cc] focus-visible:border-[#50a684] focus-visible:ring-[#50a684]/50 dark:border-pmis-head-border dark:bg-pmis-head dark:text-pmis-head-foreground dark:hover:bg-[#285c4d]';

/* The five sections, shared by the form and the review. */
const SECTION_ICONS = {
    'Purchase Request': FileText,
    'Classification and Office': Building,
    'Venue and Planning': MapPin,
    'Schedule and End-User': Calendar,
    'Funding and Document': Coin,
};

type SectionName = keyof typeof SECTION_ICONS;

const SectionTitle = ({ title }: { title: SectionName }) => (
    <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-pmis-head-foreground">
        <SectionTile icon={SECTION_ICONS[title]} />
        {title}
    </h3>
);

const Box = ({
    title,
    className,
    children,
}: {
    title: SectionName;
    className?: string;
    children: ReactNode;
}) => (
    <div
        className={cn(
            'rounded-xl border border-border bg-card p-4 shadow-xs',
            className,
        )}
    >
        <SectionTitle title={title} />
        {children}
    </div>
);

/**
 * v1 ProcurementCreatePage / ProcurementEditPage: one form, five boxes.
 * "Save" validates and shows the review in its place, "Confirm & Save" saves.
 *
 * `inModal`: rendered as the procurement list's modal (fixed header and
 * footer, scrolling body); closing it asks first when there are unsaved changes.
 * `submitUrl` carries the list's query so saving returns to the same page.
 */
export function ProcurementFormBody({
    data: {
        mode,
        procurement,
        options,
        canConvertType,
        conversionNeedsConfirm = false,
        lotMopSummary = [],
        conversionVersion = null,
        lotSchedules = [],
        approvedPrUrl,
        maxUploadMb,
    },
    submitUrl,
    inModal = false,
    onCancel,
}: {
    data: ProcurementFormData;
    submitUrl: string;
    inModal?: boolean;
    onCancel?: () => void;
}) {
    const isEdit = mode === 'edit';
    const storedType = procurement.procurement_type;
    const form = useForm<FormState>({ ...procurement, document: null });
    const { data, setData, errors } = form;
    const [reviewing, setReviewing] = useState(false);
    const [confirmingClose, setConfirmingClose] = useState(false);
    const [confirmingConvert, setConfirmingConvert] = useState(false);
    const [askingPerItem, setAskingPerItem] = useState(false);
    const formRef = useRef<HTMLDivElement>(null);
    // Bumped by a failed save; the effect runs after the errors have rendered.
    const [errorRound, setErrorRound] = useState(0);
    useEffect(() => {
        if (errorRound > 0) {
            focusFirstError(formRef.current);
        }
    }, [errorRound]);

    // On the page, the review replaces the form: show it from the top.
    useEffect(() => {
        if (reviewing && !inModal) {
            window.scrollTo({ top: 0 });
        }
    }, [reviewing, inModal]);
    const [showTable, setShowTable] = useState(true);
    const [page, setPage] = useState(1);
    const [perPage, setPerPage] = useState(10);
    const [search, setSearch] = useState('');
    // Where the cursor goes once the item list has changed: a row, or '' for
    // the Add Item button.
    const pendingFocus = useRef<string | null>(null);
    const addButton = useRef<HTMLButtonElement>(null);
    // Removed rows, newest last, for Undo.
    const [removed, setRemoved] = useState<{ item: Item; index: number }[]>([]);
    const lastRemoved = removed.at(-1);
    useEffect(() => {
        const uid = pendingFocus.current;

        if (uid === null) {
            return;
        }

        pendingFocus.current = null;
        const row = formRef.current?.querySelector<HTMLElement>(
            `[data-item="${uid}"]`,
        );
        (row ?? addButton.current)?.focus();
    }, [data.items]);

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

    // Unsaved changes: ask first, in a confirm dialog over this one.
    const requestCancel = () => {
        if (!onCancel || form.processing) {
            return;
        }

        if (form.isDirty) {
            setConfirmingClose(true);
        } else {
            onCancel();
        }
    };

    const setType = (type: 'perLot' | 'perItem') => {
        // Only Per Lot -> Per Item on an existing PR (undo allowed until saved).
        if (isEdit && type !== storedType && !canConvertType) {
            return;
        }

        if (type === 'perLot') {
            setData((d) => ({ ...d, procurement_type: type, items: [] }));
            setRemoved([]);

            return;
        }

        // Changing a saved Per Lot PR: ask first.
        if (isEdit && storedType === 'perLot') {
            setAskingPerItem(true);

            return;
        }

        applyPerItem();
    };

    const applyPerItem = () => {
        setAskingPerItem(false);
        setData((d) => ({
            ...d,
            procurement_type: 'perItem',
            items: renumber(d.items.length > 0 ? d.items : [newItem()]),
        }));
    };

    const updateItem = (index: number, changes: Partial<Item>) =>
        setData(
            'items',
            data.items.map((item, i) =>
                i === index ? { ...item, ...changes } : item,
            ),
        );

    const submit = (review: boolean, extra: Record<string, unknown> = {}) => {
        // A PDF makes the request multipart, which PHP only reads on POST: Edit then posts
        // with _method=put. Without one it is the same JSON request as before.
        const hasFile = data.document !== null;

        form.transform((d) => ({
            ...d,
            abc,
            ...(review ? { review: true } : {}),
            ...(isEdit && hasFile ? { _method: 'put' } : {}),
            ...extra,
        }));

        const options = {
            preserveScroll: true,
            preserveState: true,
            onError: (errs: Record<string, string>) => {
                // Password / confirmation problems show in the dialog, which stays open.
                if (
                    'current_password' in errs ||
                    'confirm_conversion' in errs ||
                    'conversion_version' in errs
                ) {
                    return;
                }

                setConfirmingConvert(false);
                setReviewing(false);

                // Open the item list, so its errors can be reached.
                if (Object.keys(errs).some((key) => key.startsWith('items.'))) {
                    setShowTable(true);
                    setSearch('');
                }

                setErrorRound((n) => n + 1);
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

        if (isEdit && !hasFile) {
            form.put(submitUrl, options);
        } else {
            form.post(submitUrl, options);
        }
    };

    // Back where it was, on its page, with the cursor on it.
    const undoRemove = () => {
        if (!lastRemoved) {
            return;
        }

        const items = [...data.items];
        const at = Math.min(lastRemoved.index, items.length);
        items.splice(at, 0, lastRemoved.item);
        pendingFocus.current = lastRemoved.item.uid;
        setData('items', renumber(items));
        setRemoved(removed.slice(0, -1));
        setSearch('');
        // Newest first, so the row's place is counted from the end.
        setPage(Math.floor((items.length - 1 - at) / perPage) + 1);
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
    // With an item error, every row shows, so none hides on another page.
    const rowsPerPage = Object.keys(errors).some((key) =>
        key.startsWith('items.'),
    )
        ? Math.max(1, indexed.length)
        : perPage;
    const pages = Math.max(1, Math.ceil(indexed.length / rowsPerPage));
    const currentPage = Math.min(page, pages);
    const offset = (currentPage - 1) * rowsPerPage;
    const shown = indexed.slice(offset, offset + rowsPerPage);

    const fields = (
        <div className="pmis-brand-fields space-y-5">
            {/* Box 1: PR No. / Program / Type / Items */}
            <Box title="Purchase Request">
                <div className="grid grid-cols-2 gap-3 md:grid-cols-10">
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
                                    'flex size-8 items-center justify-center rounded-lg border transition-colors outline-none focus-visible:ring-[3px]',
                                    showTable ? SOFT_GREEN : OUTLINE_BUTTON,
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
                            <span className="text-xs text-muted-foreground">
                                Type is locked: this PR has been forwarded from
                                the Mode of Procurement stage or has a purchase
                                order.
                            </span>
                        )}
                        {isEdit && canConvertType && conversionNeedsConfirm && (
                            <span className="text-xs text-amber-700 dark:text-amber-400">
                                This PR already has Mode of Procurement data.
                                Switching to Per Item deletes it.
                            </span>
                        )}
                        {errors.procurement_type && (
                            <span
                                data-field-error
                                className="text-sm text-red-600"
                            >
                                {errors.procurement_type}
                            </span>
                        )}
                    </div>

                    {isPerItem && showTable && (
                        <div className="overflow-hidden rounded-lg border border-(--pmis-card-border) bg-card">
                            <div className="flex items-center justify-between gap-4 border-b border-(--pmis-card-border) px-4 py-3">
                                <h4 className="text-sm font-semibold text-pmis-head-foreground">
                                    Item List
                                </h4>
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
                                            className="h-8 w-full max-w-xs rounded-lg border px-3 text-sm text-foreground"
                                        />
                                    )}
                                    <Button
                                        ref={addButton}
                                        type="button"
                                        size="sm"
                                        onClick={() => {
                                            const item = newItem();
                                            pendingFocus.current = item.uid;
                                            setData(
                                                'items',
                                                renumber([...data.items, item]),
                                            );
                                            // A search would hide the new row.
                                            setSearch('');
                                            setPage(1);
                                        }}
                                        variant="soft"
                                        className={cn('h-8', SOFT_GREEN)}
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
                                onRemove={(index) => {
                                    // To the row that takes its place, or
                                    // the one above the last.
                                    const at = indexed.findIndex(
                                        (row) => row.index === index,
                                    );
                                    pendingFocus.current =
                                        (indexed[at + 1] ?? indexed[at - 1])
                                            ?.item.uid ?? '';
                                    const gone = data.items[index];

                                    if (gone) {
                                        setRemoved((rows) => [
                                            ...rows,
                                            { item: gone, index },
                                        ]);
                                    }

                                    setData(
                                        'items',
                                        renumber(
                                            data.items.filter(
                                                (_, i) => i !== index,
                                            ),
                                        ),
                                    );
                                }}
                            />

                            {lastRemoved && (
                                <div className="mx-4 my-2 flex items-center justify-between gap-3 rounded-lg bg-pmis-deep px-3 py-2 text-sm text-white">
                                    <span role="status" className="truncate">
                                        Removed{' '}
                                        {lastRemoved.item.description
                                            ? `“${lastRemoved.item.description}”`
                                            : `item ${lastRemoved.item.item_no}`}
                                        .
                                    </span>
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        onClick={undoRemove}
                                        className="shrink-0 text-foreground"
                                    >
                                        Undo
                                    </Button>
                                </div>
                            )}

                            {indexed.length > 0 && (
                                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-(--pmis-card-border) px-4 py-3 text-xs text-muted-foreground">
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
                                            className="rounded-lg border px-2 py-1 text-foreground"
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
                                            offset + rowsPerPage,
                                            indexed.length,
                                        )}{' '}
                                        of {indexed.length} items
                                    </span>
                                    <div className="flex items-center gap-1">
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="icon"
                                            className={cn(
                                                'size-7',
                                                OUTLINE_BUTTON,
                                            )}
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
                                            className={cn(
                                                'size-7',
                                                OUTLINE_BUTTON,
                                            )}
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
            <Box title="Classification and Office">
                <div className="grid grid-cols-2 gap-3 md:grid-cols-8">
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
                        maxLength={255}
                        error={errors.dtrack_no}
                    />
                    <PmisInput
                        id="unicode"
                        label="UniCode"
                        value={data.unicode}
                        onChange={(v) => setData('unicode', v)}
                        maxLength={255}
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
            <Box title="Venue and Planning">
                <div className="grid grid-cols-4 gap-3">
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
                        error={errors.venue_specific_id}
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
                        error={errors.venue_province_huc_id}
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
            <Box title="Schedule and End-User">
                <div className="grid grid-cols-4 gap-3">
                    <div className="col-span-4 flex flex-col gap-4 sm:flex-row md:col-span-3">
                        <PmisTextarea
                            id="immediate_date_needed"
                            label="Immediate Date Needed"
                            value={data.immediate_date_needed}
                            onChange={(v) =>
                                setData('immediate_date_needed', v)
                            }
                            required
                            maxLength={255}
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
                            maxLength={255}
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

            {/* Box 5: Source of Funds / Expense Class / ABC / 50k / Approved PR Document, one row */}
            <Box title="Funding and Document">
                <div className="grid grid-cols-2 gap-3 md:grid-cols-25">
                    {/* Wider: fund source names are long. */}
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
                        colspan="col-span-2 md:col-span-8"
                        error={errors.fund_source_id}
                    />
                    <PmisInput
                        id="expense_class"
                        label="Expense Class"
                        value={data.expense_class}
                        onChange={(v) => setData('expense_class', v)}
                        maxLength={255}
                        textAlign="right"
                        colspan="col-span-1 md:col-span-4"
                        error={errors.expense_class}
                    />
                    {isPerItem ? (
                        <PmisReadonlyInput
                            id="abc"
                            label="ABC Amount"
                            value={`₱ ${peso(itemsTotal)}`}
                            textAlign="right"
                            colspan="col-span-1 md:col-span-4"
                        />
                    ) : (
                        <PmisCurrencyInput
                            id="abc"
                            label="ABC Amount"
                            value={data.abc}
                            onChange={(v) => setData('abc', v)}
                            required
                            colspan="col-span-1 md:col-span-4"
                            error={errors.abc}
                        />
                    )}
                    <PmisReadonlyInput
                        id="abc_50k"
                        label="ABC ⇔ 50k"
                        value={abc50k(abc)}
                        colspan="col-span-1 md:col-span-3"
                    />
                    <PmisDocument
                        id="document"
                        label="Approved PR Document (PDF)"
                        currentUrl={approvedPrUrl}
                        file={data.document}
                        onChange={(f) => setData('document', f)}
                        maxMb={maxUploadMb}
                        error={errors.document}
                        colspan="col-span-2 md:col-span-6"
                    />
                </div>
            </Box>
        </div>
    );

    const review = (
        <ReviewPanel
            data={data}
            abc={abc}
            options={options}
            categoryVenue={categoryVenue}
            converting={converting}
            previousAbc={toAmount(procurement.abc)}
            schedules={lotSchedules}
        />
    );

    const buttons = reviewing ? (
        <>
            <Button
                type="button"
                variant="outline"
                onClick={() => setReviewing(false)}
                disabled={form.processing}
            >
                <ArrowLeft />
                Go Back &amp; Edit
            </Button>
            <Button
                type="button"
                onClick={() =>
                    converting ? setConfirmingConvert(true) : submit(false)
                }
                disabled={form.processing}
            >
                {form.processing ? <Spinner /> : <Check />}
                {form.processing ? 'Saving…' : 'Confirm & Save'}
            </Button>
        </>
    ) : (
        <>
            <ErrorCount key={errorRound} rootRef={formRef} />
            {onCancel && (
                <Button
                    type="button"
                    variant="outline"
                    onClick={requestCancel}
                    disabled={form.processing}
                >
                    Cancel
                </Button>
            )}
            <Button
                type="button"
                onClick={() => submit(true)}
                disabled={form.processing}
            >
                {form.processing ? <Spinner /> : <Check />}
                {form.processing ? 'Checking…' : 'Save'}
            </Button>
        </>
    );

    // Not form fields (sent only with the conversion), so not in useForm's error type.
    const extraErrors: Record<string, string | undefined> = errors;

    const convertDialog = isEdit && storedType === 'perLot' && (
        <>
            <ChangeToPerItemDialog
                open={askingPerItem}
                summary={conversionNeedsConfirm ? lotMopSummary : []}
                schedules={lotSchedules}
                onCancel={() => setAskingPerItem(false)}
                onConfirm={applyPerItem}
            />
            <ConvertPerItemDialog
                open={confirmingConvert}
                version={conversionVersion}
                summary={conversionNeedsConfirm ? lotMopSummary : []}
                schedules={lotSchedules}
                itemCount={data.items.length}
                processing={form.processing}
                error={extraErrors.current_password}
                confirmError={extraErrors.confirm_conversion}
                staleError={extraErrors.conversion_version}
                onCancel={() => setConfirmingConvert(false)}
                onConfirm={(password) =>
                    // From the props, so it matches the list on screen.
                    submit(false, {
                        confirm_conversion: true,
                        conversion_version: conversionVersion,
                        current_password: password,
                    })
                }
            />
        </>
    );

    const reviewIntro = (
        <>
            Please double-check the details below. Once you confirm, this record
            will be saved.
        </>
    );

    if (inModal) {
        return (
            <Dialog open onOpenChange={(open) => !open && requestCancel()}>
                <DialogContent className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-7xl">
                    <ModalHeader
                        icon={
                            reviewing
                                ? ClipboardCheck
                                : isEdit
                                  ? Pencil
                                  : undefined
                        }
                        title={
                            reviewing
                                ? 'Review before saving'
                                : isEdit
                                  ? 'Edit Procurement'
                                  : 'New Procurement'
                        }
                        description={
                            reviewing ? (
                                reviewIntro
                            ) : isEdit ? (
                                <>
                                    PR No.{' '}
                                    <span className="font-semibold text-foreground">
                                        {procurement.pr_number || '—'}
                                    </span>{' '}
                                    · Fields marked * are required.
                                </>
                            ) : (
                                'Fields marked * are required.'
                            )
                        }
                    />
                    {/* Keyed, so switching to the review (and back) starts at the top. */}
                    <div
                        key={reviewing ? 'review' : 'form'}
                        ref={formRef}
                        className="pmis-scrollbar min-h-0 flex-1 overflow-y-auto bg-pmis-page p-4"
                    >
                        {reviewing ? review : fields}
                    </div>
                    <ModalFooter>{buttons}</ModalFooter>

                    <DiscardChangesDialog
                        open={confirmingClose}
                        onKeepEditing={() => setConfirmingClose(false)}
                        onDiscard={() => onCancel?.()}
                    />
                    {convertDialog}
                </DialogContent>
            </Dialog>
        );
    }

    return (
        <>
            <div ref={formRef} className="space-y-5 pb-4">
                {reviewing && (
                    <div className="rounded-xl border border-pmis-head-border bg-pmis-head p-4">
                        <h2 className="flex items-center gap-2 font-semibold text-pmis-head-foreground">
                            <ClipboardCheck className="size-5" />
                            Review before saving
                        </h2>
                        <p className="text-sm text-pmis-head-foreground">
                            {reviewIntro}
                        </p>
                    </div>
                )}
                {reviewing ? review : fields}
            </div>

            {/* Above the fixed PMIS footer (v1 pinned its Save bar the same way). */}
            <div className="pmis-modal-footer sticky bottom-10 z-40 -mx-4 flex justify-end gap-3 border-t border-border bg-card/95 px-4 py-3 backdrop-blur md:-mx-6 md:px-6">
                {buttons}
            </div>
            {convertDialog}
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
                    clickable ? 'text-foreground/80' : 'text-muted-foreground',
                )}
            >
                Type:
            </span>
            {clickable ? (
                // Native radios: Tab reaches the chosen side, arrows switch.
                <div
                    role="radiogroup"
                    aria-label="Procurement type"
                    className="inline-flex gap-0.5 rounded-lg bg-[#eef1ef] p-0.5 dark:bg-[#29312d]"
                >
                    {(['perLot', 'perItem'] as const).map((type) => (
                        <label key={type} className="relative cursor-pointer">
                            <input
                                type="radio"
                                name="procurement_type"
                                value={type}
                                className="peer sr-only"
                                checked={value === type}
                                onChange={() => onChange(type)}
                            />
                            <span className="block rounded-md px-3.5 py-1 text-sm text-muted-foreground transition-colors peer-checked:bg-pmis-mid peer-checked:font-semibold peer-checked:text-white peer-focus-visible:ring-[3px] peer-focus-visible:ring-[#50a684]/60 dark:peer-checked:bg-[#2f6e5b]">
                                {type === 'perItem' ? 'Per Item' : 'Per Lot'}
                            </span>
                        </label>
                    ))}
                </div>
            ) : (
                <span className="text-sm font-semibold text-foreground">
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
    onAmount: (index: number, value: number | '') => void;
    onRemove: (index: number) => void;
}) {
    return (
        <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-border">
                <thead className={THEAD}>
                    <tr className="text-xs font-semibold text-muted-foreground">
                        <th className="w-20 px-3 py-2 text-center">Item #</th>
                        <th className="min-w-96 px-3 py-2 text-left">
                            Description
                        </th>
                        <th className="w-48 px-3 py-2 text-right">Amount</th>
                        <th className="w-16 px-3 py-2">
                            <span className="sr-only">Remove</span>
                        </th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-border">
                    {rows.length === 0 ? (
                        <tr>
                            <td colSpan={4}>
                                <EmptyState
                                    compact
                                    title="No items added yet"
                                    message='Click the "Add Item" button to get started'
                                />
                            </td>
                        </tr>
                    ) : (
                        rows.map(({ item, index }) => (
                            <tr key={item.uid} className="hover:bg-pmis-hover">
                                <td className="px-3 py-2">
                                    <input
                                        type="text"
                                        value={item.item_no}
                                        disabled
                                        aria-label="Item number"
                                        className="block w-full cursor-not-allowed rounded-lg border border-input bg-muted/40 px-3 py-1.5 text-center text-sm text-foreground/80"
                                    />
                                </td>
                                <td className="px-3 py-2">
                                    <textarea
                                        data-item={item.uid}
                                        value={item.description ?? ''}
                                        onChange={(e) =>
                                            onDescription(index, e.target.value)
                                        }
                                        rows={1}
                                        placeholder="Enter item description"
                                        aria-label={`Item ${item.item_no} description`}
                                        className={cn(
                                            'w-full resize-none rounded-lg border px-3 py-1.5 text-sm',
                                            errors[`items.${index}.description`]
                                                ? 'border-red-500'
                                                : 'border-input',
                                        )}
                                    />
                                    {errors[`items.${index}.description`] && (
                                        <span
                                            data-field-error
                                            className="text-xs text-red-600"
                                        >
                                            {
                                                errors[
                                                    `items.${index}.description`
                                                ]
                                            }
                                        </span>
                                    )}
                                </td>
                                <td className="px-3 py-2">
                                    <AmountInput
                                        value={item.amount}
                                        label={`Item ${item.item_no} amount`}
                                        onChange={(v) => onAmount(index, v)}
                                        error={errors[`items.${index}.amount`]}
                                    />
                                    {errors[`items.${index}.amount`] && (
                                        <span
                                            data-field-error
                                            className="text-xs text-red-600"
                                        >
                                            {errors[`items.${index}.amount`]}
                                        </span>
                                    )}
                                </td>
                                <td className="px-3 py-2 text-center">
                                    <button
                                        type="button"
                                        onClick={() => onRemove(index)}
                                        // Out of the Tab order: Tab then Enter
                                        // must not delete a row by accident.
                                        tabIndex={-1}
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
    error,
}: {
    value: number | string;
    label: string;
    onChange: (value: number | '') => void;
    error?: string;
}) {
    // An empty amount shows the "0.00" placeholder instead of a real 0.00.
    const [display, setDisplay] = useState(
        value === '' ? '' : peso(toAmount(value)),
    );

    return (
        <div className="relative">
            <span className="absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">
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
                    if (display.trim() === '') {
                        onChange('');

                        return;
                    }

                    const amount = toAmount(display);
                    setDisplay(peso(amount));
                    onChange(amount);
                }}
                className={cn(
                    'w-full rounded-lg border bg-background py-1.5 pr-3 pl-8 text-right text-sm text-foreground',
                    error ? 'border-red-500' : 'border-input',
                )}
            />
        </div>
    );
}

/** x-forms.procurement-review-modal: "Review before saving" (shown in the form's place). */
function ReviewPanel({
    data,
    abc,
    options,
    categoryVenue,
    converting,
    previousAbc,
    schedules,
}: {
    data: ProcurementForm;
    abc: number;
    options: ProcurementFormData['options'];
    categoryVenue: string | null;
    converting: boolean;
    /** The saved Per Lot ABC, which the item total replaces. */
    previousAbc: number;
    schedules: LotSchedule[];
}) {
    // In centavos, so floating point sums do not count as a difference.
    const abcDifference =
        (Math.round(abc * 100) - Math.round(previousAbc * 100)) / 100;
    const label = (list: Option[], id: number | null) =>
        list.find((o) => o.value === id)?.label ?? '—';
    const category = options.categories.find(
        (c) => c.value === data.category_id,
    );
    const text = (v: string | null | undefined) => (v ? v : '—');
    const yesNo = (v: boolean) => (v ? 'Yes' : 'No');
    const date = formatDate(data.date_receipt) ?? '—';

    return (
        <div className="space-y-3">
            {converting && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-900/20 dark:text-amber-200">
                    <span className="font-semibold">
                        This PR will be converted from Per Lot to Per Item.
                    </span>{' '}
                    {data.items.length} item(s) will be created, each starting
                    at Stage 1. Tracking will move from the lot to the
                    individual items, and the procurement type cannot be changed
                    back.
                </div>
            )}
            {converting && abcDifference !== 0 && (
                <div
                    role="alert"
                    className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-900/20 dark:text-amber-200"
                >
                    <span className="font-semibold">The ABC will change.</span>{' '}
                    Old: ₱ {peso(previousAbc)} · New (item total): ₱ {peso(abc)}{' '}
                    · {abcDifference > 0 ? 'Higher' : 'Lower'} by ₱{' '}
                    {peso(Math.abs(abcDifference))}
                </div>
            )}
            {converting && <LotScheduleWarning schedules={schedules} />}

            <ReviewBox title="Purchase Request" className="md:grid-cols-10">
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
                            <h4 className="mb-2 text-sm font-semibold text-foreground/80">
                                Items ({data.items.length})
                            </h4>
                            <div className="overflow-hidden rounded-lg border border-border">
                                <table className="min-w-full divide-y divide-border text-sm">
                                    <thead
                                        className={cn(
                                            THEAD,
                                            'text-xs font-medium',
                                        )}
                                    >
                                        <tr>
                                            <th className="px-2.5 py-1.5 text-left">
                                                #
                                            </th>
                                            <th className="px-2.5 py-1.5 text-left">
                                                Description
                                            </th>
                                            <th className="px-2.5 py-1.5 text-right">
                                                Amount
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-border">
                                        {data.items.map((item) => (
                                            <tr key={item.uid}>
                                                <td className="px-2.5 py-1.5">
                                                    {item.item_no}
                                                </td>
                                                <td className="px-2.5 py-1.5">
                                                    {text(item.description)}
                                                </td>
                                                <td className="px-2.5 py-1.5 text-right font-medium">
                                                    ₱{' '}
                                                    {peso(
                                                        toAmount(item.amount),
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

            <ReviewBox
                title="Classification and Office"
                className="md:grid-cols-8"
            >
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
                <Cell label="BAC Category" value={text(category?.bac)} />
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
                    value={label(options.clusters, data.cluster_committees_id)}
                    span="col-span-2"
                />
            </ReviewBox>

            <ReviewBox title="Venue and Planning" className="md:grid-cols-4">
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

            <ReviewBox title="Schedule and End-User" className="md:grid-cols-4">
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
                        value={label(options.end_users, data.end_users_id)}
                    />
                    <Cell
                        label="Early Procurement"
                        value={yesNo(data.early_procurement)}
                    />
                </div>
            </ReviewBox>

            <ReviewBox title="Funding and Document" className="md:grid-cols-4">
                <Cell
                    label="Source of Funds"
                    value={label(options.fund_sources, data.fund_source_id)}
                />
                <Cell label="Expense Class" value={text(data.expense_class)} />
                <Cell label="ABC Amount" value={`₱ ${peso(abc)}`} />
                <Cell label="ABC ⇔ 50k" value={abc50k(abc)} />
            </ReviewBox>
        </div>
    );
}

function ReviewBox({
    title,
    className,
    children,
}: {
    title: SectionName;
    className?: string;
    children: ReactNode;
}) {
    return (
        <div className="rounded-xl border border-border bg-card p-4">
            <SectionTitle title={title} />
            <dl className={cn('grid grid-cols-2 gap-3', className)}>
                {children}
            </dl>
        </div>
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
            <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                {label}
            </dt>
            <dd className="mt-0.5 text-sm font-medium break-words whitespace-pre-line text-foreground">
                {value}
            </dd>
        </div>
    );
}
