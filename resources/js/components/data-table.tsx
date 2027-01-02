import { EmptyState } from '@/components/pmis/empty-state';
import { router } from '@inertiajs/react';
import type {
    ColumnDef,
    RowData,
    SortingState,
    Updater,
} from '@tanstack/react-table';
import {
    rowSortingFeature,
    tableFeatures,
    useTable,
} from '@tanstack/react-table';
import {
    IconArrowDown as ArrowDown,
    IconArrowUp as ArrowUp,
    IconChevronLeft as ChevronLeft,
    IconChevronRight as ChevronRight,
    IconChevronsLeft as ChevronsLeft,
    IconChevronsRight as ChevronsRight,
    IconSelector as ChevronsUpDown,
    IconSearchOff as SearchX,
} from '@tabler/icons-react';
import type { ReactNode } from 'react';
import {
    Fragment,
    useEffect,
    useEffectEvent,
    useLayoutEffect,
    useRef,
    useState,
} from 'react';
import type { CSSProperties } from 'react';
import { Button } from '@/components/ui/button';
import { FilterSlotProvider } from '@/components/pmis/filter-slot';
import SearchInput from '@/components/pmis/search-input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { rememberRowsPerPage } from '@/lib/rows-per-page';
import { cn } from '@/lib/utils';
import type { Paginated, TableState } from '@/types';

type Query = {
    filter?: Record<string, string>;
    sort?: string | null;
    per_page?: number;
    page?: number;
};

export type DataTableApi = {
    state: TableState;
    setFilter: (name: string, value: string | null) => void;
    /** Several filters in one visit (null or "" removes one). */
    setFilters: (changes: Record<string, string | null>) => void;
    loading: boolean;
};

/** Table features every DataTable registers (server-side sorting only). */
export const dataTableFeatures = tableFeatures({ rowSortingFeature });

/** Column definition for a DataTable; set enableSorting: true on server-sortable columns. */
export type DataTableColumn<T extends RowData> = ColumnDef<
    typeof dataTableFeatures,
    T
>;

type Props<T extends RowData> = {
    /** Mark server-sortable columns with `enableSorting: true` (ids must match the server's allowedSorts). */
    columns: DataTableColumn<T>[];
    rows: Paginated<T>;
    state: TableState;
    /** Props to re-request on change (Inertia partial reload), e.g. ['users', 'table']. */
    only: string[];
    searchPlaceholder?: string;
    /** Extra filter controls, rendered next to the search box. */
    toolbar?: (api: DataTableApi) => ReactNode;
    getRowId?: (row: T) => string;
    /** Extra full-width content under a row (e.g. expanded items); null for none. */
    renderSubRow?: (row: T) => ReactNode;
    /**
     * Columns pinned to the left while the table scrolls sideways: column id →
     * CSS `left` offset (e.g. { actions: "0", pr_number: "3rem" }), so the
     * offset of each is the combined width of the pinned columns before it.
     */
    stickyColumns?: Record<string, string>;
    /** Column ids whose header is right-aligned (numeric columns; set the cell's own alignment too). */
    rightAlignedColumns?: string[];
    /** Shown in the empty state when nothing is filtered, e.g. a "New …" button. */
    emptyAction?: ReactNode;
    /**
     * Whether the page shows a title row above the table. Only used for the
     * height guess before the screen is measured (server render); a page
     * without one (false) gets about 3.5rem more.
     */
    hasTitleRow?: boolean;
    /**
     * Rows shown first, above the page's rows and outside its paging and
     * sorting (e.g. the ticked rows, which stay while the search changes). A
     * page row with the same id is left out of the page's own list.
     */
    pinnedRows?: T[];
    /** The band above the pinned rows. */
    pinnedLabel?: ReactNode;
    /** Colours a row: "selected" (green) or "warning" (amber); undefined for none. */
    rowTone?: (row: T) => 'selected' | 'warning' | undefined;
};

/** Pinned cells need an opaque background (rows tint with a translucent hover). */
/* A page may restyle its header with the --th-* variables (app.css). */
const HEAD_BG = 'bg-(--th-bg,var(--pmis-head))';
/** Header cells stick to the top of the table viewport, above every body cell. */
const HEAD_CELL = `sticky top-0 z-20 shadow-[inset_0_calc(-1*var(--th-line-w,1px))_0_var(--th-line,var(--pmis-head-border))] ${HEAD_BG}`;
/** Pinned header cells also stick left, above the other header cells. */
const STICKY_HEAD = `sticky top-0 md:z-30 ${HEAD_BG}`;
// Columns pin sideways from `md` up: on a phone they would fill the screen.
const STICKY_CELL =
    'md:sticky md:z-10 bg-card group-hover/row:bg-pmis-hover group-focus-within/row:bg-pmis-hover group-data-[open]/row:bg-[color-mix(in_oklab,var(--muted)_40%,var(--card))] group-data-[tone=selected]/row:bg-pmis-head group-data-[tone=warning]/row:bg-amber-50 dark:group-data-[tone=warning]/row:bg-amber-950';

const SEARCH_DEBOUNCE_MS = 350;

/** Page numbers to show: first, last, and a window around the current page (null = gap). */
function pageWindow(current: number, last: number): (number | null)[] {
    const pages = new Set(
        [1, last, current - 1, current, current + 1].filter(
            (p) => p >= 1 && p <= last,
        ),
    );
    const sorted = [...pages].sort((a, b) => a - b);
    const out: (number | null)[] = [];

    sorted.forEach((p, i) => {
        const prev = sorted[i - 1];

        if (prev !== undefined && p - prev > 1) {
            out.push(p - prev === 2 ? p - 1 : null);
        }

        out.push(p);
    });

    return out;
}

function toSorting(sort: string | null): SortingState {
    if (!sort) {
        return [];
    }

    return sort.startsWith('-')
        ? [{ id: sort.slice(1), desc: true }]
        : [{ id: sort, desc: false }];
}

function fromSorting(sorting: SortingState): string | null {
    const first = sorting[0];

    if (!first) {
        return null;
    }

    return first.desc ? `-${first.id}` : first.id;
}

/**
 * The height that makes the table's scroll area fill what is left of the
 * screen: the window, less everything above it and everything below it in
 * <main> (pager, selection bar, padding). Null until measured.
 */
function useFillHeight() {
    const ref = useRef<HTMLDivElement>(null);
    const [height, setHeight] = useState<number | null>(null);

    useLayoutEffect(() => {
        const card = ref.current;
        const box = card?.querySelector('[data-slot="table-container"]');
        const main = card?.closest('main');

        if (!box || !main) {
            return;
        }

        const measure = () => {
            const rect = box.getBoundingClientRect();
            const above = rect.top + window.scrollY;
            const below = main.getBoundingClientRect().bottom - rect.bottom;

            setHeight(Math.floor(window.innerHeight - above - below));
        };

        // <main> grows when filters open, chips show or a selection bar appears.
        const observer = new ResizeObserver(measure);
        observer.observe(main);
        window.addEventListener('resize', measure);
        measure();

        return () => {
            observer.disconnect();
            window.removeEventListener('resize', measure);
        };
    }, []);

    return { ref, height };
}

/**
 * A table whose paging, sorting and filtering all run on the server:
 * every change is a GET with ?filter[..]&sort&page&per_page that
 * re-requests only the `only` props, so the database does the work.
 */
export function DataTable<T extends RowData>({
    columns,
    rows,
    state,
    only,
    searchPlaceholder = 'Search...',
    toolbar,
    getRowId,
    renderSubRow,
    stickyColumns,
    rightAlignedColumns,
    emptyAction,
    hasTitleRow = true,
    pinnedRows,
    pinnedLabel,
    rowTone,
}: Props<T>) {
    // The right edge line goes on the last pinned column only.
    const stickyIds = Object.keys(stickyColumns ?? {});
    const lastStickyId = stickyIds[stickyIds.length - 1];
    const stickyProps = (columnId: string, base: string) => {
        const left = stickyColumns?.[columnId];

        return left === undefined
            ? {}
            : {
                  className: cn(
                      base,
                      'md:left-(--pin-left)',
                      columnId === lastStickyId &&
                          'md:shadow-[1px_0_0_var(--border)]',
                  ),
                  style: { '--pin-left': left } as CSSProperties,
              };
    };

    const fill = useFillHeight();
    const [loading, setLoading] = useState(false);
    const [search, setSearch] = useState(state.filter.search ?? '');
    const lastSentSearch = useRef(state.filter.search ?? '');

    const visit = (changes: Query) => {
        const query: Query = {
            filter: state.filter,
            sort: state.sort,
            per_page: state.per_page,
            page: rows.meta.current_page,
            ...changes,
        };

        router.get(window.location.pathname, query, {
            only,
            preserveState: true,
            preserveScroll: true,
            replace: true,
            onStart: () => setLoading(true),
            onFinish: () => setLoading(false),
        });
    };

    const setFilters = (changes: Record<string, string | null>) => {
        const filter = { ...state.filter };

        for (const [name, value] of Object.entries(changes)) {
            if (value === null || value === '') {
                delete filter[name];
            } else {
                filter[name] = value;
            }
        }

        visit({ filter, page: 1 });
    };

    const setFilter = (name: string, value: string | null) =>
        setFilters({ [name]: value });

    const sendSearch = useEffectEvent((value: string) => {
        lastSentSearch.current = value;
        setFilter('search', value.trim());
    });

    useEffect(() => {
        if (search === lastSentSearch.current) {
            return;
        }

        const timer = window.setTimeout(
            () => sendSearch(search),
            SEARCH_DEBOUNCE_MS,
        );

        return () => window.clearTimeout(timer);
    }, [search]);

    const sorting = toSorting(state.sort);

    const pinned = pinnedRows ?? [];
    const pinnedIds = new Set(pinned.map((r) => getRowId?.(r)));
    const table = useTable({
        features: dataTableFeatures,
        data:
            pinned.length > 0 && getRowId
                ? rows.data.filter((r) => !pinnedIds.has(getRowId(r)))
                : rows.data,
        columns,
        getRowId,
        state: { sorting },
        defaultColumn: { enableSorting: false },
        manualSorting: true,
        enableMultiSort: false,
        onSortingChange: (updater: Updater<SortingState>) => {
            const next =
                typeof updater === 'function' ? updater(sorting) : updater;
            visit({ sort: fromSorting(next), page: 1 });
        },
    });

    const pinnedTable = useTable({
        features: dataTableFeatures,
        data: pinned,
        columns,
        getRowId,
        manualSorting: true,
    });
    type BodyRow = (
        typeof table.getRowModel extends () => infer M ? M : never
    ) extends { rows: (infer R)[] }
        ? R
        : never;
    const bodyRow = (
        t: typeof table,
        row: BodyRow,
        position: number,
        keyPrefix = '',
    ) => {
        const sub = renderSubRow?.(row.original);
        // Striped by position, so expanded panels don't upset the pattern.
        const alt = position % 2 === 1 && 'bg-pmis-alt';

        return (
            <Fragment key={`${keyPrefix}${row.id}`}>
                <TableRow
                    data-open={sub != null || undefined}
                    data-tone={rowTone?.(row.original)}
                    className={cn(
                        'group/row border-border/60 transition-colors focus-within:bg-pmis-hover hover:bg-pmis-hover',
                        alt,
                        'data-[tone=selected]:bg-pmis-head data-[tone=warning]:bg-amber-50 dark:data-[tone=warning]:bg-amber-950',
                        // An expanded row joins the panel under it.
                        sub != null &&
                            'border-b-0 bg-muted/40 focus-within:bg-muted/40 hover:bg-muted/40',
                    )}
                >
                    {row.getAllCells().map((cell, index) => (
                        <TableCell
                            key={cell.id}
                            {...stickyProps(
                                cell.column.id,
                                cn(STICKY_CELL, alt),
                            )}
                            className={cn(
                                'py-1.5',
                                // Left accent bar on hover / focus / expanded (first cell).
                                index === 0 &&
                                    'relative before:absolute before:inset-y-0 before:left-0 before:w-0.5 before:bg-muted-foreground/40 before:opacity-0 before:transition-opacity group-focus-within/row:before:opacity-100 group-hover/row:before:opacity-100 group-data-[open]/row:before:bg-pmis-accent group-data-[open]/row:before:opacity-100 group-data-[tone]/row:before:opacity-100 group-data-[tone=selected]/row:before:bg-pmis-accent group-data-[tone=warning]/row:before:bg-amber-500',
                                stickyProps(
                                    cell.column.id,
                                    cn(STICKY_CELL, alt),
                                ).className,
                            )}
                        >
                            <t.FlexRender cell={cell} />
                        </TableCell>
                    ))}
                </TableRow>
                {sub != null && (
                    <TableRow className="hover:bg-transparent">
                        <TableCell colSpan={columns.length} className="p-0">
                            {sub}
                        </TableCell>
                    </TableRow>
                )}
            </Fragment>
        );
    };

    const { meta } = rows;
    const hasFilters = Object.values(state.filter).some((v) => v !== '');

    return (
        <div className="space-y-3">
            <FilterSlotProvider>
                <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card p-2 shadow-xs">
                    <SearchInput
                        value={search}
                        onChange={setSearch}
                        placeholder={searchPlaceholder}
                        label="Search"
                        loading={loading}
                        // Only once the server's answer matches what is typed.
                        resultCount={
                            search.trim() === (state.filter.search ?? '')
                                ? meta.total
                                : undefined
                        }
                        className="w-full flex-1 sm:max-w-md"
                    />
                    {toolbar?.({ state, setFilter, setFilters, loading })}
                </div>
            </FilterSlotProvider>

            {/* overflow-clip (not hidden) keeps the rounded corners without
                making the card a scroll container, so the footer can stick to
                the viewport. */}
            <div
                ref={fill.ref}
                className="overflow-clip rounded-xl border bg-card"
                style={
                    fill.height === null
                        ? undefined
                        : ({
                              '--table-max-h': `${fill.height}px`,
                          } as CSSProperties)
                }
            >
                {/* The table scrolls in its own viewport (about one screen tall),
                    so its horizontal scrollbar and header stay on screen. */}
                <Table
                    // 14px, the standard body size.
                    className="text-sm"
                    containerClassName={cn(
                        // min-height wins on a short screen: the page scrolls.
                        'min-h-80 overflow-auto',
                        // Full class names, so Tailwind can see all three.
                        fill.height !== null
                            ? 'max-h-(--table-max-h)'
                            : hasTitleRow
                              ? 'max-h-[calc(100dvh-16.5rem)]'
                              : 'max-h-[calc(100dvh-13.5rem)]',
                    )}
                >
                    <TableHeader
                        className={cn(
                            HEAD_BG,
                            '[&_tr]:border-pmis-head-border',
                        )}
                    >
                        {table.getHeaderGroups().map((headerGroup) => (
                            <TableRow key={headerGroup.id}>
                                {headerGroup.headers.map((header) => {
                                    const canSort = header.column.getCanSort();
                                    const direction =
                                        header.column.getIsSorted();
                                    const label =
                                        header.isPlaceholder ? null : (
                                            <table.FlexRender header={header} />
                                        );

                                    return (
                                        <TableHead
                                            key={header.id}
                                            {...stickyProps(
                                                header.column.id,
                                                STICKY_HEAD,
                                            )}
                                            className={cn(
                                                HEAD_CELL,
                                                'h-9 text-xs font-medium whitespace-nowrap text-(--th-fg,var(--pmis-head-foreground))',
                                                direction && 'font-semibold',
                                                rightAlignedColumns?.includes(
                                                    header.column.id,
                                                ) && 'text-right',
                                                stickyProps(
                                                    header.column.id,
                                                    STICKY_HEAD,
                                                ).className,
                                                // Keep the header's bottom line on the last pinned column too.
                                                header.column.id ===
                                                    lastStickyId &&
                                                    'md:shadow-[1px_0_0_var(--pmis-head-border),inset_0_calc(-1*var(--th-line-w,1px))_0_var(--th-line,var(--pmis-head-border))]',
                                            )}
                                            aria-sort={
                                                direction === 'asc'
                                                    ? 'ascending'
                                                    : direction === 'desc'
                                                      ? 'descending'
                                                      : undefined
                                            }
                                        >
                                            {canSort ? (
                                                <button
                                                    type="button"
                                                    className={cn(
                                                        'group/sort inline-flex items-center gap-1 rounded px-1 py-0.5 transition-colors hover:bg-black/5 dark:hover:bg-white/10',
                                                        rightAlignedColumns?.includes(
                                                            header.column.id,
                                                        )
                                                            ? '-mr-1'
                                                            : '-ml-1',
                                                    )}
                                                    onClick={header.column.getToggleSortingHandler()}
                                                >
                                                    {label}
                                                    {direction === 'asc' ? (
                                                        <ArrowUp className="size-3" />
                                                    ) : direction === 'desc' ? (
                                                        <ArrowDown className="size-3" />
                                                    ) : (
                                                        <ChevronsUpDown className="size-3 opacity-40 transition-opacity group-hover/sort:opacity-100" />
                                                    )}
                                                </button>
                                            ) : (
                                                label
                                            )}
                                        </TableHead>
                                    );
                                })}
                            </TableRow>
                        ))}
                    </TableHeader>
                    <TableBody
                        className={
                            loading ? 'opacity-60 transition-opacity' : ''
                        }
                    >
                        {pinned.length > 0 && (
                            <>
                                <TableRow className="hover:bg-transparent">
                                    <TableCell
                                        colSpan={columns.length}
                                        className="bg-pmis-band p-0"
                                    >
                                        <div className="sticky left-0 w-[100cqw] px-4 py-2 text-xs font-semibold text-pmis-head-foreground">
                                            {pinnedLabel}
                                        </div>
                                    </TableCell>
                                </TableRow>
                                {pinnedTable
                                    .getRowModel()
                                    .rows.map((row, i) =>
                                        bodyRow(
                                            pinnedTable as unknown as typeof table,
                                            row as BodyRow,
                                            i,
                                            'pin-',
                                        ),
                                    )}
                            </>
                        )}
                        {table.getRowModel().rows.length > 0 ? (
                            table
                                .getRowModel()
                                .rows.map((row, i) => bodyRow(table, row, i))
                        ) : (
                            <TableRow>
                                <TableCell
                                    colSpan={columns.length}
                                    className="p-0"
                                >
                                    {/* Centred in the visible width, not the full scrolling width. */}
                                    <EmptyState
                                        className="sticky left-0 w-[100cqw]"
                                        icon={SearchX}
                                        title={
                                            hasFilters
                                                ? 'No matching records'
                                                : 'No records yet'
                                        }
                                        message={
                                            hasFilters
                                                ? 'Nothing fits the current search and filters. Try removing one, or clear them all.'
                                                : 'Records will show up here once they are added.'
                                        }
                                    >
                                        {!hasFilters && emptyAction}
                                        {hasFilters && (
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={() => {
                                                    setSearch('');
                                                    lastSentSearch.current = '';
                                                    setFilters(
                                                        Object.fromEntries(
                                                            Object.keys(
                                                                state.filter,
                                                            ).map((k) => [
                                                                k,
                                                                null,
                                                            ]),
                                                        ),
                                                    );
                                                }}
                                            >
                                                Clear filters
                                            </Button>
                                        )}
                                    </EmptyState>
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>

                {/* Pinned to the bottom of the screen so paging is always in reach. */}
                <div className="sticky bottom-0 z-20 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t bg-[color-mix(in_oklab,var(--muted)_20%,var(--card))] px-4 py-2 text-sm text-muted-foreground">
                    <div>
                        {meta.total > 0 ? (
                            <>
                                Showing{' '}
                                <span className="font-medium text-foreground">
                                    {meta.from}–{meta.to}
                                </span>{' '}
                                of{' '}
                                <span className="font-medium text-foreground">
                                    {meta.total.toLocaleString('en-US')}
                                </span>
                            </>
                        ) : (
                            'No records'
                        )}
                    </div>
                    <div className="flex items-center gap-4">
                        <div className="flex items-center gap-2">
                            <span>Rows</span>
                            <Select
                                value={String(state.per_page)}
                                onValueChange={(value) => {
                                    rememberRowsPerPage(Number(value));
                                    visit({ per_page: Number(value), page: 1 });
                                }}
                            >
                                <SelectTrigger className="h-7 w-20 bg-background">
                                    <SelectValue />
                                </SelectTrigger>
                                {/* The pager is pinned to the bottom of the screen, so open
                                    upward and let Radix flip or shift if there is no room. */}
                                <SelectContent side="top" avoidCollisions>
                                    {state.per_page_options.map((option) => (
                                        <SelectItem
                                            key={option}
                                            value={String(option)}
                                        >
                                            {option}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        {meta.last_page > 1 && (
                            <nav
                                className="flex items-center gap-1"
                                aria-label="Pagination"
                            >
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    className="size-7"
                                    disabled={meta.current_page <= 1 || loading}
                                    onClick={() => visit({ page: 1 })}
                                    aria-label="First page"
                                >
                                    <ChevronsLeft />
                                </Button>
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    className="size-7"
                                    disabled={meta.current_page <= 1 || loading}
                                    onClick={() =>
                                        visit({ page: meta.current_page - 1 })
                                    }
                                    aria-label="Previous page"
                                >
                                    <ChevronLeft />
                                </Button>
                                {pageWindow(
                                    meta.current_page,
                                    Math.max(meta.last_page, 1),
                                ).map((p, i) =>
                                    p === null ? (
                                        <span
                                            key={`gap-${i}`}
                                            className="px-1"
                                            aria-hidden
                                        >
                                            …
                                        </span>
                                    ) : (
                                        <Button
                                            key={p}
                                            variant="ghost"
                                            size="icon"
                                            className={cn(
                                                'size-7 text-xs tabular-nums',
                                                p === meta.current_page &&
                                                    'bg-primary font-semibold text-primary-foreground hover:bg-primary hover:text-primary-foreground',
                                            )}
                                            disabled={loading}
                                            aria-current={
                                                p === meta.current_page
                                                    ? 'page'
                                                    : undefined
                                            }
                                            onClick={() => visit({ page: p })}
                                        >
                                            {p}
                                        </Button>
                                    ),
                                )}
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    className="size-7"
                                    disabled={
                                        meta.current_page >= meta.last_page ||
                                        loading
                                    }
                                    onClick={() =>
                                        visit({ page: meta.current_page + 1 })
                                    }
                                    aria-label="Next page"
                                >
                                    <ChevronRight />
                                </Button>
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    className="size-7"
                                    disabled={
                                        meta.current_page >= meta.last_page ||
                                        loading
                                    }
                                    onClick={() =>
                                        visit({ page: meta.last_page })
                                    }
                                    aria-label="Last page"
                                >
                                    <ChevronsRight />
                                </Button>
                            </nav>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
