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
    ArrowDown,
    ArrowUp,
    ChevronLeft,
    ChevronRight,
    ChevronsUpDown,
    Search,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Fragment, useEffect, useEffectEvent, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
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
};

const SEARCH_DEBOUNCE_MS = 350;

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
}: Props<T>) {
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

    const table = useTable({
        features: dataTableFeatures,
        data: rows.data,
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

    const { meta } = rows;

    return (
        <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-full max-w-xs">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                        type="search"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder={searchPlaceholder}
                        className="pl-8"
                        aria-label="Search"
                    />
                </div>
                {toolbar?.({ state, setFilter, setFilters, loading })}
                {loading && <Spinner className="text-muted-foreground" />}
            </div>

            <div className="overflow-hidden rounded-xl border border-gray-200 dark:border-neutral-600">
                <Table>
                    <TableHeader className="bg-gray-50 dark:bg-neutral-800/60">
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
                                            className="h-10 text-xs font-semibold text-gray-600 dark:text-neutral-300"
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
                                                    className="-ml-1 inline-flex items-center gap-1 rounded px-1 py-0.5 hover:bg-muted"
                                                    onClick={header.column.getToggleSortingHandler()}
                                                >
                                                    {label}
                                                    {direction === 'asc' ? (
                                                        <ArrowUp className="size-3.5" />
                                                    ) : direction === 'desc' ? (
                                                        <ArrowDown className="size-3.5" />
                                                    ) : (
                                                        <ChevronsUpDown className="size-3.5 text-muted-foreground" />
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
                        {table.getRowModel().rows.length > 0 ? (
                            table.getRowModel().rows.map((row) => {
                                const sub = renderSubRow?.(row.original);

                                return (
                                    <Fragment key={row.id}>
                                        <TableRow className="hover:bg-emerald-50/60 dark:hover:bg-emerald-500/5">
                                            {row.getAllCells().map((cell) => (
                                                <TableCell
                                                    key={cell.id}
                                                    className="py-2.5"
                                                >
                                                    <table.FlexRender
                                                        cell={cell}
                                                    />
                                                </TableCell>
                                            ))}
                                        </TableRow>
                                        {sub != null && (
                                            <TableRow className="hover:bg-transparent">
                                                <TableCell
                                                    colSpan={columns.length}
                                                    className="p-0"
                                                >
                                                    {sub}
                                                </TableCell>
                                            </TableRow>
                                        )}
                                    </Fragment>
                                );
                            })
                        ) : (
                            <TableRow>
                                <TableCell
                                    colSpan={columns.length}
                                    className="h-24 text-center text-muted-foreground"
                                >
                                    No results.
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
                <div>
                    {meta.total > 0
                        ? `Showing ${meta.from}–${meta.to} of ${meta.total}`
                        : 'No records'}
                </div>
                <div className="flex items-center gap-4">
                    <div className="flex items-center gap-2">
                        <span>Rows per page</span>
                        <Select
                            value={String(state.per_page)}
                            onValueChange={(value) =>
                                visit({ per_page: Number(value), page: 1 })
                            }
                        >
                            <SelectTrigger className="h-8 w-[72px]">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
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
                    <span>
                        Page {meta.current_page} of{' '}
                        {Math.max(meta.last_page, 1)}
                    </span>
                    <div className="flex items-center gap-1">
                        <Button
                            variant="outline"
                            size="icon"
                            className="size-8"
                            disabled={meta.current_page <= 1 || loading}
                            onClick={() =>
                                visit({ page: meta.current_page - 1 })
                            }
                            aria-label="Previous page"
                        >
                            <ChevronLeft />
                        </Button>
                        <Button
                            variant="outline"
                            size="icon"
                            className="size-8"
                            disabled={
                                meta.current_page >= meta.last_page || loading
                            }
                            onClick={() =>
                                visit({ page: meta.current_page + 1 })
                            }
                            aria-label="Next page"
                        >
                            <ChevronRight />
                        </Button>
                    </div>
                </div>
            </div>
        </div>
    );
}
