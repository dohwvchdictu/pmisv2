import {
    IconChevronDown as ChevronDown,
    IconFilter as Filter,
} from '@tabler/icons-react';
import { useContext, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { DataTableApi } from '@/components/data-table';
import { FilterSlot } from '@/components/pmis/filter-slot';
import { PmisSearchableSelect } from '@/components/pmis/forms/pmis-select';
import type { FilterChip } from '@/components/pmis/list-ui';
import { FilterChips } from '@/components/pmis/list-ui';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export type FilterOption = { value: string; label: string };

/**
 * One filter in the panel. The key is the `filter[key]` query-string name.
 * - `select`: a searchable dropdown ("All" when empty).
 * - `segmented`: a small All / option / option toggle (e.g. Yes / No).
 */
export type FilterField = {
    key: string;
    label: string;
    type: 'select' | 'segmented';
    options: FilterOption[];
    /** Filters to clear whenever this one changes (e.g. a category list that depends on it). */
    resets?: string[];
};

export const PR_TYPE_FIELD: FilterField = {
    key: 'pr_type',
    label: 'PR Type',
    type: 'segmented',
    options: [
        { value: 'perLot', label: 'Per Lot' },
        { value: 'perItem', label: 'Per Item' },
    ],
};

/** Static class names, so Tailwind can see every column count. */
const LG_COLUMNS: Record<number, string> = {
    1: 'lg:grid-cols-1',
    2: 'lg:grid-cols-2',
    3: 'lg:grid-cols-3',
    4: 'lg:grid-cols-4',
    5: 'lg:grid-cols-5',
    6: 'lg:grid-cols-6',
};
const MD_COLUMNS: Record<number, string> = {
    1: 'md:grid-cols-1',
    2: 'md:grid-cols-2',
    3: 'md:grid-cols-3',
};

/** Field label; a green dot marks a filter that is currently applied. */
function FieldLabel({
    active,
    children,
}: {
    active: boolean;
    children: ReactNode;
}) {
    return (
        <span
            className={cn(
                'mb-1.5 flex items-center gap-1.5 text-xs font-medium',
                active ? 'text-pmis-head-foreground' : 'text-muted-foreground',
            )}
        >
            {children}
            {active && (
                <span
                    className="size-1.5 rounded-full bg-[#50a684]"
                    aria-label="Filter applied"
                />
            )}
        </span>
    );
}

function Segmented({
    field,
    value,
    onChange,
}: {
    field: FilterField;
    value: string | undefined;
    onChange: (value: string | null) => void;
}) {
    return (
        <div
            role="group"
            aria-label={field.label}
            className="inline-flex h-8 w-full overflow-hidden rounded-lg border border-[#cbd5ce] bg-card dark:border-[#46554d]"
        >
            {[{ value: '', label: 'All' }, ...field.options].map((o) => {
                const on = (value ?? '') === o.value;

                return (
                    <button
                        key={o.label}
                        type="button"
                        aria-pressed={on}
                        onClick={() => onChange(o.value || null)}
                        className={cn(
                            'flex-1 border-r px-2.5 text-sm whitespace-nowrap transition-colors last:border-r-0',
                            !on && 'text-muted-foreground hover:bg-pmis-hover',
                            on &&
                                (o.value
                                    ? 'bg-pmis-mid font-medium text-white dark:bg-[#2f6e5b]'
                                    : 'bg-pmis-head font-medium text-pmis-head-foreground'),
                        )}
                    >
                        {o.label}
                    </button>
                );
            })}
        </div>
    );
}

/**
 * The shared list-filter pattern: a "Filters" button (with a count of applied
 * filters), and a card under the search row whose green heading lists the
 * applied filters as removable chips, with every filter below it while open.
 * Render it from a DataTable `toolbar`; `trailing` (e.g. a "New …" button)
 * pins to the right of the row.
 */
export function FilterPanel({
    api,
    fields,
    trailing,
}: {
    api: DataTableApi;
    fields: FilterField[];
    trailing?: ReactNode;
}) {
    const { state, setFilter, setFilters } = api;
    const slot = useContext(FilterSlot);
    const active = fields.filter((f) => state.filter[f.key]).length;
    // Open by default when a filter is already applied (e.g. a shared URL).
    const [open, setOpen] = useState(active > 0);

    const clearAll = () =>
        setFilters(Object.fromEntries(fields.map((f) => [f.key, null])));

    /** Set one filter (null clears it), also clearing any it resets. */
    const change = (field: FilterField, value: string | null) =>
        field.resets?.length
            ? setFilters({
                  [field.key]: value,
                  ...Object.fromEntries(field.resets.map((k) => [k, null])),
              })
            : setFilter(field.key, value);

    const chips: FilterChip[] = fields.flatMap((f) => {
        const value = state.filter[f.key];

        return value
            ? [
                  {
                      key: f.key,
                      label: f.label,
                      value:
                          f.options.find((o) => o.value === value)?.label ??
                          value,
                      onRemove: () => setFilter(f.key, null),
                  },
              ]
            : [];
    });

    const card = (open || chips.length > 0) && (
        // No overflow-hidden: the dropdown lists reach past the card.
        <div className="rounded-xl border bg-card shadow-xs">
            <div
                data-slot="filters-header"
                className={cn(
                    'flex flex-wrap items-center gap-1.5 rounded-t-xl bg-pmis-head px-3 py-2 text-pmis-head-foreground',
                    !open && 'rounded-b-xl',
                )}
            >
                <span className="mr-2 flex items-center gap-2 text-sm font-semibold">
                    <Filter className="size-3.5" aria-hidden="true" />
                    Filters
                </span>
                <FilterChips chips={chips} onReset={clearAll} />
            </div>
            {open && (
                <div
                    className={cn(
                        'grid grid-cols-1 gap-x-3 gap-y-4 p-3',
                        MD_COLUMNS[Math.min(fields.length, 3)],
                        // More than six: one row on a wide screen, where the
                        // buttons take what they need and the lists share the rest.
                        fields.length > 6
                            ? 'lg:grid-cols-4 xl:flex'
                            : LG_COLUMNS[fields.length],
                    )}
                >
                    {fields.map((f) => (
                        <div
                            key={f.key}
                            className={cn(
                                f.type === 'segmented'
                                    ? 'xl:shrink-0'
                                    : 'xl:min-w-0 xl:flex-1 xl:[&>div]:min-w-0',
                            )}
                        >
                            <FieldLabel active={Boolean(state.filter[f.key])}>
                                {f.label}
                            </FieldLabel>
                            {f.type === 'segmented' ? (
                                <Segmented
                                    field={f}
                                    value={state.filter[f.key]}
                                    onChange={(value) => change(f, value)}
                                />
                            ) : (
                                <PmisSearchableSelect
                                    value={state.filter[f.key]}
                                    options={f.options}
                                    placeholder="All"
                                    onChange={(value) =>
                                        change(
                                            f,
                                            value === null
                                                ? null
                                                : String(value),
                                        )
                                    }
                                />
                            )}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );

    return (
        <>
            <Button
                variant="outline"
                onClick={() => setOpen((o) => !o)}
                aria-expanded={open}
                className={cn(
                    'h-8 gap-2 rounded-lg border-[#cbd5ce] dark:border-[#46554d]',
                    (open || active > 0) &&
                        'border-pmis-mid bg-pmis-head text-pmis-head-foreground hover:bg-pmis-head hover:text-pmis-head-foreground dark:border-pmis-akapulko',
                )}
            >
                <Filter />
                Filters
                {active > 0 && (
                    <span className="min-w-5 rounded-full bg-pmis-mid px-1.5 text-center text-xs font-semibold text-white dark:bg-[#2f6e5b]">
                        {active}
                    </span>
                )}
                <ChevronDown
                    className={cn(
                        'size-4 transition-transform',
                        open && 'rotate-180',
                    )}
                />
            </Button>
            {trailing && <div className="ml-auto">{trailing}</div>}
            {card &&
                (slot ? (
                    createPortal(card, slot)
                ) : (
                    <div className="basis-full">{card}</div>
                ))}
        </>
    );
}
