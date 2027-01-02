import { IconX as X } from '@tabler/icons-react';

/** Table tokens shared by the list pages (tinted header, striped rows). */
export const THEAD =
    'pmis-thead border-pmis-head-border bg-pmis-head text-pmis-head-foreground [&_tr]:border-pmis-head-border [&_th]:text-pmis-head-foreground [&_th]:shadow-[inset_0_-1px_0_var(--pmis-head-border)]';
/** A table opened under a list row: quieter than the list's header above it. */
export const SUB_THEAD = 'pmis-thead border-b bg-[#f0f6ec] dark:bg-pmis-alt';
/** A list's identifying number (PR, NOA, PO): plain bold, green when it opens something. */
export const ROW_NUMBER = 'text-sm font-bold whitespace-nowrap tabular-nums';
export const ROW_LINK = `${ROW_NUMBER} text-pmis-accent hover:underline dark:text-pmis-akapulko`;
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
        <>
            {chips.map((chip) => (
                <span
                    key={chip.key}
                    className="inline-flex max-w-full items-center gap-1 rounded-full border border-pmis-head-border bg-card py-0.5 pr-1 pl-2.5 text-xs text-pmis-head-foreground"
                >
                    <span className="opacity-80">{chip.label}:</span>
                    <span
                        className="max-w-56 truncate font-semibold"
                        title={chip.value}
                    >
                        {chip.value}
                    </span>
                    <button
                        type="button"
                        onClick={chip.onRemove}
                        className="flex size-5 items-center justify-center rounded-full transition-colors hover:bg-pmis-hover"
                        aria-label={`Remove the ${chip.label.toLowerCase()} filter`}
                    >
                        <X className="size-3" />
                    </button>
                </span>
            ))}
            <button
                type="button"
                onClick={onReset}
                className="ml-auto inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium transition-colors hover:bg-black/5 dark:hover:bg-white/10"
            >
                <X className="size-3" />
                Reset all
            </button>
        </>
    );
}
