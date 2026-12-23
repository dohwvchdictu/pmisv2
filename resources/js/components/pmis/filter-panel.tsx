import {
    IconChevronDown as ChevronDown,
    IconFilter as Filter,
    IconX as X,
} from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { useState } from 'react';
import type { DataTableApi } from '@/components/data-table';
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

/** Field label; an emerald dot marks a filter that is currently applied. */
function FieldLabel({
    active,
    children,
}: {
    active: boolean;
    children: ReactNode;
}) {
    return (
        <span className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            {children}
            {active && (
                <span
                    className="size-1.5 rounded-full bg-emerald-500"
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
            className="inline-flex h-8 w-full overflow-hidden rounded-md border border-input bg-background"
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
                            'flex-1 border-r text-sm transition-colors last:border-r-0',
                            !on && 'text-muted-foreground hover:bg-muted',
                            on &&
                                (o.value
                                    ? 'bg-primary font-medium text-primary-foreground'
                                    : 'bg-muted font-medium text-foreground'),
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
 * filters and a "Clear all"), an expandable panel holding every filter, and
 * the applied filters as removable chips. Render it from a DataTable
 * `toolbar`; `trailing` (e.g. a "New …" button) pins to the right of the row.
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

    return (
        <>
            <Button
                variant="outline"
                onClick={() => setOpen((o) => !o)}
                aria-expanded={open}
                className={cn(
                    'h-8 gap-2 rounded-lg',
                    (open || active > 0) && 'bg-accent text-accent-foreground',
                )}
            >
                <Filter />
                Filters
                {active > 0 && (
                    <span className="min-w-5 rounded-full bg-primary px-1.5 text-center text-xs font-semibold text-white">
                        {active}
                    </span>
                )}
                <ChevronDown
                    className={cn(
                        'size-4 text-muted-foreground transition-transform',
                        open && 'rotate-180',
                    )}
                />
            </Button>
            {active > 0 && (
                <Button
                    variant="ghost"
                    onClick={clearAll}
                    className="h-8 gap-1.5 rounded-lg text-muted-foreground hover:text-foreground"
                >
                    <X />
                    Clear all
                </Button>
            )}
            {trailing && <div className="ml-auto">{trailing}</div>}
            {open && (
                <div
                    className={cn(
                        'grid basis-full grid-cols-1 gap-x-3 gap-y-4 rounded-lg bg-muted/40 p-3',
                        MD_COLUMNS[Math.min(fields.length, 3)],
                        LG_COLUMNS[Math.min(fields.length, 6)],
                    )}
                >
                    {fields.map((f) => (
                        <div key={f.key}>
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
            {chips.length > 0 && (
                <div className="-mx-2 -mb-2 basis-full overflow-hidden rounded-b-xl">
                    <FilterChips chips={chips} onReset={clearAll} />
                </div>
            )}
        </>
    );
}
