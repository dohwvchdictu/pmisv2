import { FileSpreadsheet, FileText, Filter, Search, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Spinner } from '@/components/ui/spinner';
import { cn } from '@/lib/utils';

const LABEL =
    'mb-1 block text-[10px] font-semibold tracking-wide text-gray-400 uppercase dark:text-gray-500';

/**
 * The frame of a v1 report page: title with Export, a toolbar (search,
 * optional year and extra controls, Filters toggle, Clear) and a filter
 * panel that stays open while any filter is set.
 */
export function ReportFrame({
    title,
    onExport,
    exporting,
    search,
    onSearch,
    searchPlaceholder,
    year,
    onYear,
    toolbar,
    filtersActive,
    filterPanel,
    onClear,
    canClear,
    children,
}: {
    title: string;
    onExport: () => void;
    exporting: boolean;
    search: string;
    onSearch: (value: string) => void;
    searchPlaceholder: string;
    year?: number;
    onYear?: (year: number) => void;
    toolbar?: ReactNode;
    filtersActive: boolean;
    filterPanel?: ReactNode;
    onClear?: () => void;
    /** Show Clear (default: a filter or the search is set). */
    canClear?: boolean;
    children: ReactNode;
}) {
    const [showFilters, setShowFilters] = useState(false);
    const [text, setText] = useState(search);
    const sent = useRef(search);

    const send = useEffectEvent((value: string) => {
        sent.current = value;
        onSearch(value);
    });

    // v1: wire:model.live.debounce.300ms
    useEffect(() => {
        if (text === sent.current) {
            return;
        }
        const timer = window.setTimeout(() => send(text), 300);

        return () => window.clearTimeout(timer);
    }, [text]);

    // Clear (or a reload) can reset the search from outside.
    useEffect(() => {
        if (search !== sent.current) {
            sent.current = search;
            setText(search);
        }
    }, [search]);

    const panelOpen =
        filterPanel !== undefined && (showFilters || filtersActive);

    return (
        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm dark:border-neutral-700 dark:bg-neutral-800">
            <div className="flex items-center justify-between gap-2 border-b border-gray-200 px-6 py-3 dark:border-neutral-700">
                <div className="flex items-center gap-2">
                    <FileText className="size-6 text-emerald-600 dark:text-emerald-400" />
                    <h1 className="text-lg font-bold text-gray-800 dark:text-white">
                        {title}
                    </h1>
                </div>
                <button
                    type="button"
                    onClick={onExport}
                    disabled={exporting}
                    className="inline-flex items-center gap-2 rounded-lg bg-green-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                    {exporting ? (
                        <Spinner className="size-4" />
                    ) : (
                        <FileSpreadsheet className="size-4" />
                    )}
                    Export
                </button>
            </div>

            <div className="border-b border-gray-100 bg-gray-50 px-4 py-3 dark:border-neutral-700 dark:bg-neutral-900/50">
                <div className="flex flex-wrap items-end gap-2">
                    <label className="relative min-w-[200px] flex-1">
                        <span className={LABEL}>Search</span>
                        <Search className="pointer-events-none absolute bottom-2.5 left-3 size-4 text-gray-400" />
                        <input
                            type="search"
                            value={text}
                            onChange={(e) => setText(e.target.value)}
                            placeholder={searchPlaceholder}
                            className="w-full rounded-lg border border-gray-300 bg-white py-2 pr-3 pl-9 text-sm focus:border-transparent focus:ring-2 focus:ring-emerald-500 focus:outline-none dark:border-neutral-600 dark:bg-neutral-800 dark:text-white"
                        />
                    </label>

                    {year !== undefined && onYear && (
                        <label className="shrink-0">
                            <span className={LABEL}>Year</span>
                            <input
                                type="number"
                                min={2000}
                                max={2099}
                                value={year}
                                onChange={(e) => {
                                    const y = Number(e.target.value);
                                    if (y >= 2000 && y <= 2099) {
                                        onYear(y);
                                    }
                                }}
                                className="w-24 rounded-lg border border-gray-300 bg-white px-2.5 py-2 text-sm focus:border-transparent focus:ring-2 focus:ring-emerald-500 focus:outline-none dark:border-neutral-600 dark:bg-neutral-800 dark:text-white"
                            />
                        </label>
                    )}

                    {toolbar}

                    {filterPanel !== undefined && (
                        <>
                            <div className="h-8 w-px shrink-0 self-end bg-gray-300 dark:bg-neutral-600" />
                            <div className="shrink-0">
                                <span className={LABEL}>Filters</span>
                                <button
                                    type="button"
                                    onClick={() => setShowFilters((s) => !s)}
                                    aria-expanded={panelOpen}
                                    className={cn(
                                        'inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold',
                                        panelOpen
                                            ? 'border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700'
                                            : 'border-gray-300 bg-white text-gray-600 hover:bg-gray-100 dark:border-neutral-600 dark:bg-neutral-800 dark:text-gray-300',
                                    )}
                                >
                                    <Filter className="size-3.5" />
                                    Filters
                                </button>
                            </div>
                        </>
                    )}

                    {onClear &&
                        (canClear ?? (filtersActive || search !== '')) && (
                            <div className="shrink-0">
                                <span className={cn(LABEL, 'text-transparent')}>
                                    Clear
                                </span>
                                <button
                                    type="button"
                                    onClick={onClear}
                                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-2 text-xs font-semibold text-red-500 hover:bg-red-100 dark:border-red-800 dark:bg-red-900/20 dark:text-red-400"
                                >
                                    <X className="size-3.5" />
                                    Clear
                                </button>
                            </div>
                        )}
                </div>
            </div>

            {panelOpen && (
                <div className="border-b border-gray-200 px-4 py-3 dark:border-neutral-700">
                    {filterPanel}
                </div>
            )}

            <div className="space-y-3 p-4">{children}</div>
        </div>
    );
}

export function FilterField({
    label,
    children,
}: {
    label: string;
    children: ReactNode;
}) {
    return (
        <div>
            <span className="mb-1 block text-[11px] font-semibold tracking-wide text-gray-400 uppercase dark:text-gray-500">
                {label}
            </span>
            {children}
        </div>
    );
}
