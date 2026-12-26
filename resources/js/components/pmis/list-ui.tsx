import { IconX as X } from '@tabler/icons-react';

/** Table tokens shared by the list pages (tinted header, striped rows). */
export const THEAD =
    'pmis-thead border-pmis-head-border bg-pmis-head text-pmis-head-foreground [&_tr]:border-pmis-head-border [&_th]:text-pmis-head-foreground [&_th]:shadow-[inset_0_-1px_0_var(--pmis-head-border)]';
export const TH =
    'h-9 px-2.5 text-left text-xs font-medium whitespace-nowrap text-muted-foreground';
export const TD = 'px-2.5 py-2 text-sm';
export const TROW =
    'border-b transition-colors last:border-0 hover:bg-pmis-hover';

export type FilterChip = {
    key: string;
    /** What the filter is, e.g. "PO Status". */
    label: string;
    /** What it is set to. */
    value: string;
    onRemove: () => void;
};

/** The filters in effect, one removable chip each, and a reset. */
export function FilterChips({
    chips,
    onReset,
}: {
    chips: FilterChip[];
    onReset: () => void;
}) {
    if (chips.length === 0) {
        return null;
    }

    return (
        <div
            className="flex flex-wrap items-center gap-1.5 border-t bg-muted/20 px-3 py-2.5"
            aria-label="Active filters"
        >
            <span className="mr-1 text-xs font-medium text-muted-foreground">
                Filtered by
            </span>
            {chips.map((chip) => (
                <span
                    key={chip.key}
                    className="inline-flex max-w-full items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 py-0.5 pr-1 pl-2.5 text-xs text-emerald-900 dark:border-emerald-700/60 dark:bg-emerald-900/30 dark:text-emerald-100"
                >
                    <span className="text-emerald-700/80 dark:text-emerald-300/80">
                        {chip.label}:
                    </span>
                    <span
                        className="max-w-56 truncate font-semibold"
                        title={chip.value}
                    >
                        {chip.value}
                    </span>
                    <button
                        type="button"
                        onClick={chip.onRemove}
                        className="flex size-5 items-center justify-center rounded-full text-emerald-700 transition-colors hover:bg-emerald-200/70 hover:text-emerald-950 dark:text-emerald-300 dark:hover:bg-emerald-500/20 dark:hover:text-white"
                        aria-label={`Remove the ${chip.label.toLowerCase()} filter`}
                    >
                        <X className="size-3" />
                    </button>
                </span>
            ))}
            <button
                type="button"
                onClick={onReset}
                className="ml-1 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
                <X className="size-3" />
                Reset all
            </button>
        </div>
    );
}
