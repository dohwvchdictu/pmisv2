import { Filter } from 'lucide-react';
import { useState } from 'react';
import type { DataTableApi } from '@/components/data-table';
import { PmisSearchableSelect } from '@/components/pmis/forms/pmis-select';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type Option = { value: string; label: string };

export type ProcurementFilterOptions = {
    divisions: Option[];
    clusters: Option[];
    end_users: Option[];
    fund_sources: Option[];
    remarks: Option[];
};

const FILTERS = [
    { key: 'division', label: 'Division', options: 'divisions' },
    { key: 'cluster', label: 'Cluster', options: 'clusters' },
    { key: 'end_user', label: 'End User', options: 'end_users' },
    { key: 'fund_source', label: 'Fund Source', options: 'fund_sources' },
    { key: 'remark', label: 'Remarks', options: 'remarks' },
] as const;

const EARLY_OPTIONS: Option[] = [
    { value: '1', label: 'Yes' },
    { value: '0', label: 'No' },
];

const KEYS = [...FILTERS.map((f) => f.key), 'early'] as const;

/**
 * v1's expandable filter row for PR lists (Procurements, BAC Approved PR):
 * Division, Cluster, End User, Fund Source, Remarks and Early Procurement.
 * Render it from a DataTable `toolbar`.
 */
export function ProcurementFilters({
    api,
    options,
}: {
    api: DataTableApi;
    options: ProcurementFilterOptions;
}) {
    const { state, setFilter, setFilters } = api;
    const active = KEYS.filter((key) => state.filter[key]).length;
    const [open, setOpen] = useState(active > 0);

    const select = (key: string, label: string, list: Option[]) => (
        <div key={key}>
            <span className="mb-2 block text-xs font-semibold text-gray-700 dark:text-gray-400">
                {label}
            </span>
            <PmisSearchableSelect
                value={state.filter[key]}
                options={list}
                placeholder="All"
                onChange={(value) =>
                    setFilter(key, value === null ? null : String(value))
                }
            />
        </div>
    );

    return (
        <>
            <Button
                variant="outline"
                onClick={() => setOpen((o) => !o)}
                aria-expanded={open}
                className={cn(
                    open &&
                        'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-600 dark:bg-emerald-900/20 dark:text-emerald-300',
                )}
            >
                <Filter />
                Filters
                {active > 0 && (
                    <span className="rounded-full bg-emerald-600 px-1.5 text-xs text-white">
                        {active}
                    </span>
                )}
            </Button>
            {active > 0 && (
                <Button
                    variant="ghost"
                    onClick={() =>
                        setFilters(
                            Object.fromEntries(KEYS.map((key) => [key, null])),
                        )
                    }
                >
                    Clear filters
                </Button>
            )}
            {open && (
                <div className="grid basis-full grid-cols-1 gap-3 rounded-xl border border-gray-200 bg-gray-50 p-4 md:grid-cols-3 lg:grid-cols-6 dark:border-neutral-700 dark:bg-neutral-900/50">
                    {FILTERS.map((f) =>
                        select(f.key, f.label, options[f.options]),
                    )}
                    {select('early', 'Early Procurement', EARLY_OPTIONS)}
                </div>
            )}
        </>
    );
}
