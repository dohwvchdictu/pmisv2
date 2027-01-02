import {
    IconChevronLeft as ChevronLeft,
    IconChevronRight as ChevronRight,
    IconChevronsLeft as ChevronsLeft,
    IconChevronsRight as ChevronsRight,
} from '@tabler/icons-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/** The pager's quiet outlined buttons. */
const PAGE_BUTTON =
    'size-7 border-(--pmis-card-border) bg-card shadow-none hover:bg-(--row-hover) dark:border-(--pmis-card-border) dark:bg-card dark:hover:bg-(--row-hover)';

const CURRENT =
    'border-pmis-accent bg-(--row-selected) font-bold text-(--th-fg) hover:bg-(--row-selected) hover:text-(--th-fg) dark:border-pmis-accent dark:bg-(--row-selected) dark:hover:bg-(--row-selected)';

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

/**
 * Previous, page numbers, next: the same buttons under every table. `ends`
 * adds first and last, for the main lists.
 */
export function PageButtons({
    page,
    pages,
    onPage,
    disabled = false,
    ends = false,
}: {
    page: number;
    pages: number;
    onPage: (page: number) => void;
    disabled?: boolean;
    ends?: boolean;
}) {
    const button = (
        label: string,
        to: number,
        off: boolean,
        icon: React.ReactNode,
    ) => (
        <Button
            type="button"
            variant="outline"
            size="icon"
            className={PAGE_BUTTON}
            disabled={off || disabled}
            onClick={() => onPage(to)}
            aria-label={label}
        >
            {icon}
        </Button>
    );

    return (
        <nav className="flex items-center gap-1" aria-label="Pagination">
            {ends && button('First page', 1, page <= 1, <ChevronsLeft />)}
            {button('Previous page', page - 1, page <= 1, <ChevronLeft />)}
            {pageWindow(page, Math.max(pages, 1)).map((p, i) =>
                p === null ? (
                    <span key={`gap-${i}`} className="px-1" aria-hidden>
                        …
                    </span>
                ) : (
                    <Button
                        key={p}
                        type="button"
                        variant="outline"
                        size="icon"
                        className={cn(
                            PAGE_BUTTON,
                            'text-xs tabular-nums',
                            p === page && CURRENT,
                        )}
                        disabled={disabled}
                        aria-current={p === page ? 'page' : undefined}
                        onClick={() => onPage(p)}
                    >
                        {p}
                    </Button>
                ),
            )}
            {button('Next page', page + 1, page >= pages, <ChevronRight />)}
            {ends &&
                button('Last page', pages, page >= pages, <ChevronsRight />)}
        </nav>
    );
}
