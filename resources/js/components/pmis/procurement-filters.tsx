import type { ReactNode } from 'react';
import type { DataTableApi } from '@/components/data-table';
import type { FilterField, FilterOption } from '@/components/pmis/filter-panel';
import { FilterPanel, PR_TYPE_FIELD } from '@/components/pmis/filter-panel';

export type ProcurementFilterOptions = {
    divisions: FilterOption[];
    clusters: FilterOption[];
    end_users: FilterOption[];
    fund_sources: FilterOption[];
    remarks: FilterOption[];
};

const EARLY_OPTIONS: FilterOption[] = [
    { value: '1', label: 'Yes' },
    { value: '0', label: 'No' },
];

/**
 * v1's filters for PR lists (Procurements, BAC Approved PR): Division,
 * Cluster, End User, Fund Source, Remarks and Early Procurement, in the
 * shared <FilterPanel>. Render it from a DataTable `toolbar`.
 */
export function ProcurementFilters({
    api,
    options,
    trailing,
    withPrType = false,
}: {
    api: DataTableApi;
    options: ProcurementFilterOptions;
    /** Pinned to the right end of the toolbar row (the page's "New …" button). */
    trailing?: ReactNode;
    /** Adds PR Type (Per Lot / Per Item); Procurements only. */
    withPrType?: boolean;
}) {
    const fields: FilterField[] = [
        {
            key: 'division',
            label: 'Division',
            type: 'select',
            options: options.divisions,
        },
        {
            key: 'cluster',
            label: 'Cluster',
            type: 'select',
            options: options.clusters,
        },
        {
            key: 'end_user',
            label: 'End User',
            type: 'select',
            options: options.end_users,
        },
        {
            key: 'fund_source',
            label: 'Fund Source',
            type: 'select',
            options: options.fund_sources,
        },
        {
            key: 'remark',
            label: 'Remarks',
            type: 'select',
            options: options.remarks,
        },
        {
            key: 'early',
            label: 'Early Procurement',
            type: 'segmented',
            options: EARLY_OPTIONS,
        },
        ...(withPrType ? [PR_TYPE_FIELD] : []),
    ];

    return <FilterPanel api={api} fields={fields} trailing={trailing} />;
}
