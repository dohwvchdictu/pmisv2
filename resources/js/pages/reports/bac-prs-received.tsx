import { Head, router } from '@inertiajs/react';
import { useState } from 'react';
import type { SelectOption } from '@/components/pmis/forms/pmis-select';
import { PmisSearchableSelect } from '@/components/pmis/forms/pmis-select';
import { FilterField, ReportFrame } from '@/components/pmis/report-frame';
import type { ReportColumn, ReportRow } from '@/components/pmis/report-table';
import { ReportTable } from '@/components/pmis/report-table';
import type { Page } from '@/components/pmis/server-pager';
import { ServerPager } from '@/components/pmis/server-pager';

type Filters = {
    search: string;
    from: string | null;
    to: string | null;
    mode: number | null;
    cluster: number | null;
    stage: number | null;
    fund_source: number | null;
    fund_source_group: number | null;
    remark: number | null;
    per_page: number;
};

type SelectKey =
    | 'cluster'
    | 'stage'
    | 'fund_source'
    | 'fund_source_group'
    | 'mode'
    | 'remark';

type Props = {
    category: 'A' | 'B';
    columns: ReportColumn[];
    rows: Page<ReportRow>;
    filters: Filters;
    options: Record<
        | 'clusters'
        | 'stages'
        | 'fund_sources'
        | 'fund_source_groups'
        | 'modes'
        | 'remarks',
        SelectOption[]
    >;
};

const DATE =
    'w-36 rounded-lg border border-gray-300 bg-white px-2.5 py-2 text-sm focus:border-transparent focus:ring-2 focus:ring-emerald-500 focus:outline-none dark:border-neutral-600 dark:bg-neutral-800 dark:text-white';

/** v1 BacPrsReceivedPage / BacPrsReceivedBPage: PR's Received (Category A / B) Report. */
export default function BacPrsReceived({
    category,
    columns,
    rows,
    filters,
    options,
}: Props) {
    const url = `/reports/bac/prs-received${category === 'B' ? '-b' : ''}`;
    const [exporting, setExporting] = useState(false);

    const visit = (changes: Partial<Filters> & { page?: number }) =>
        router.get(url, clean({ ...filters, page: 1, ...changes }), {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });

    const exportExcel = () =>
        router.post(`${url}/export`, clean(filters), {
            onStart: () => setExporting(true),
            onFinish: () => setExporting(false),
        });

    const selects: [SelectKey, string, SelectOption[]][] = [
        ['cluster', 'Unit / Cluster', options.clusters],
        ['stage', 'PR Stage', options.stages],
        ['fund_source', 'Fund Source', options.fund_sources],
        ['fund_source_group', 'Fund Source Group', options.fund_source_groups],
        ['mode', 'Current Mode', options.modes],
        ['remark', 'Remarks', options.remarks],
    ];
    const filtersActive = selects.some(([key]) => filters[key] !== null);
    const id = (v: string | number | null) =>
        v === null || v === '' ? null : Number(v);

    return (
        <>
            <Head title={`PR's Received (${category})`} />
            <ReportFrame
                title={`PR's Received (Category ${category}) Report`}
                onExport={exportExcel}
                exporting={exporting}
                search={filters.search}
                onSearch={(search) => visit({ search })}
                searchPlaceholder="Search PR Number or Program/Project..."
                toolbar={
                    <div className="shrink-0">
                        <span className="mb-1 block text-[10px] font-semibold tracking-wide text-gray-400 uppercase dark:text-gray-500">
                            Date Received
                        </span>
                        <div className="flex items-center gap-1.5 text-xs text-gray-400">
                            From
                            <input
                                type="date"
                                aria-label="Date received from"
                                value={filters.from ?? ''}
                                onChange={(e) =>
                                    visit({ from: e.target.value || null })
                                }
                                className={DATE}
                            />
                            To
                            <input
                                type="date"
                                aria-label="Date received to"
                                value={filters.to ?? ''}
                                onChange={(e) =>
                                    visit({ to: e.target.value || null })
                                }
                                className={DATE}
                            />
                        </div>
                    </div>
                }
                filtersActive={filtersActive}
                canClear={
                    filtersActive ||
                    filters.search !== '' ||
                    !!filters.from ||
                    !!filters.to
                }
                onClear={() =>
                    visit({
                        search: '',
                        from: null,
                        to: null,
                        ...Object.fromEntries(
                            selects.map(([key]) => [key, null]),
                        ),
                    })
                }
                filterPanel={
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                        {selects.map(([key, label, list]) => (
                            <FilterField key={key} label={label}>
                                <PmisSearchableSelect
                                    value={filters[key]}
                                    onChange={(v) => visit({ [key]: id(v) })}
                                    options={list}
                                    placeholder="All"
                                />
                            </FilterField>
                        ))}
                    </div>
                }
            >
                <ReportTable
                    columns={columns}
                    rows={rows.data}
                    empty="No PRs received found"
                />
                <ServerPager
                    page={rows}
                    perPage={filters.per_page}
                    options={[10, 25, 50, 100]}
                    noun="records"
                    onPage={(page) => visit({ page })}
                    onPerPage={(per_page) => visit({ per_page })}
                />
            </ReportFrame>
        </>
    );
}

/** Drop empty filters from the query string. */
function clean(
    values: Record<string, unknown>,
): Record<string, string | number> {
    return Object.fromEntries(
        Object.entries(values).filter(
            ([, v]) => v !== null && v !== undefined && v !== '',
        ),
    ) as Record<string, string | number>;
}
