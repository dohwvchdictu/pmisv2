import { Button } from '@/components/ui/button';

/** One page of a server-paginated list (PMU, Supply). */
export type Page<T> = {
    data: T[];
    current_page: number;
    last_page: number;
    from: number | null;
    to: number | null;
    total: number;
};

/** Pager for a server-paginated list: per page 10/25/50 (or `options`), previous / next. */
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

    return (
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-gray-600 dark:text-gray-300">
            <label className="flex items-center gap-2">
                Show
                <select
                    value={perPage}
                    onChange={(e) => onPerPage(Number(e.target.value))}
                    className="rounded-lg border border-gray-300 px-2 py-1 dark:border-neutral-600 dark:bg-neutral-700"
                >
                    {options.map((n) => (
                        <option key={n} value={n}>
                            {n}
                        </option>
                    ))}
                </select>
                per page
            </label>
            <span>
                Showing {page.from ?? 0} to {page.to ?? 0} of {page.total}{' '}
                {noun}
            </span>
            <div className="flex items-center gap-1">
                <Button
                    variant="outline"
                    size="sm"
                    disabled={page.current_page <= 1}
                    onClick={() => onPage(page.current_page - 1)}
                >
                    Previous
                </Button>
                <span className="px-2">
                    {page.current_page} / {page.last_page}
                </span>
                <Button
                    variant="outline"
                    size="sm"
                    disabled={page.current_page >= page.last_page}
                    onClick={() => onPage(page.current_page + 1)}
                >
                    Next
                </Button>
            </div>
        </div>
    );
}
