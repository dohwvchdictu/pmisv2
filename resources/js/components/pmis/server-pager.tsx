import { rememberRowsPerPage } from '@/lib/rows-per-page';
import { PageButtons } from '@/components/pmis/page-buttons';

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

/**
 * A list's footer (ddms): "Showing 1–25 of 312", rows per page, the page
 * and the page buttons. Same props as before.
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
                <PageButtons
                    page={page.current_page}
                    pages={page.last_page}
                    onPage={onPage}
                />
            </div>
        </div>
    );
}
