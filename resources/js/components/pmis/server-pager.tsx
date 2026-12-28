import {
    IconChevronLeft as ChevronLeft,
    IconChevronRight as ChevronRight,
} from '@tabler/icons-react';
import { rememberRowsPerPage } from '@/lib/rows-per-page';
import { cn } from '@/lib/utils';

/** One page of a server-paginated list (PMU, Supply, reports). */
export type Page<T> = {
    data: T[];
    current_page: number;
    last_page: number;
    from: number | null;
    to: number | null;
    total: number;
};

const number = new Intl.NumberFormat('en-PH');

const BTN =
    'flex size-7 items-center justify-center rounded-md border transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50';

/**
 * A list's footer (ddms): "Showing 1–25 of 312", rows per page, the page
 * and previous / next. Same props as before.
 */
export function ServerPager({
    page,
    perPage,
    onPage,
    onPerPage,
    options = [10, 25, 50],
    noun = 'items',
}: {
    page: Page<unknown>;
    perPage: number;
    onPage: (page: number) => void;
    onPerPage: (perPage: number) => void;
    options?: number[];
    noun?: string;
}) {
    if (page.total === 0) {
        return null;
    }

    const prev = page.current_page <= 1;
    const next = page.current_page >= page.last_page;

    return (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-2 text-sm">
            <p className="text-muted-foreground">
                Showing{' '}
                <span className="font-medium text-foreground">
                    {number.format(page.from ?? 0)}
                </span>
                –
                <span className="font-medium text-foreground">
                    {number.format(page.to ?? 0)}
                </span>{' '}
                of{' '}
                <span className="font-medium text-foreground">
                    {number.format(page.total)}
                </span>{' '}
                {noun}
            </p>
            <div className="flex items-center gap-3">
                <label className="flex items-center gap-2 text-muted-foreground">
                    Rows
                    <select
                        value={perPage}
                        onChange={(e) => {
                            rememberRowsPerPage(Number(e.target.value));
                            onPerPage(Number(e.target.value));
                        }}
                        className="h-7 rounded-md border bg-background px-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                    >
                        {options.map((n) => (
                            <option key={n} value={n}>
                                {n}
                            </option>
                        ))}
                    </select>
                </label>
                <span className="text-muted-foreground">
                    Page {number.format(page.current_page)} of{' '}
                    {number.format(page.last_page)}
                </span>
                <button
                    type="button"
                    disabled={prev}
                    onClick={() => onPage(page.current_page - 1)}
                    aria-label="Previous page"
                    className={cn(BTN, prev ? 'opacity-50' : 'hover:bg-accent')}
                >
                    <ChevronLeft className="size-3.5" />
                </button>
                <button
                    type="button"
                    disabled={next}
                    onClick={() => onPage(page.current_page + 1)}
                    aria-label="Next page"
                    className={cn(BTN, next ? 'opacity-50' : 'hover:bg-accent')}
                >
                    <ChevronRight className="size-3.5" />
                </button>
            </div>
        </div>
    );
}
