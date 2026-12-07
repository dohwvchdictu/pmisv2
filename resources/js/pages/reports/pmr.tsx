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
    year: number;
    cluster: number | null;
    fund_source: number | null;
    mode: number | null;
    per_page: number;
};

type Props = {
    category: 'A' | 'B';
    columns: ReportColumn[];
    rows: Page<ReportRow>;
    filters: Filters;
    options: {
        clusters: SelectOption[];
        modes: SelectOption[];
        fund_sources: SelectOption[];
    };
};

/** v1 PmrCatAPage / PmrCatBPage: Procurement Monitoring Report (CAT A / CAT B). */
export default function Pmr({
    category,
    columns,
    rows,
    filters,
    options,
}: Props) {
    const URL = `/reports/pmr-cat-${category.toLowerCase()}`;
    const [exporting, setExporting] = useState(false);

    const visit = (changes: Partial<Filters> & { page?: number }) =>
        router.get(URL, clean({ ...filters, page: 1, ...changes }), {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });

    const exportExcel = () =>
        router.post(`${URL}/export`, clean(filters), {
            onStart: () => setExporting(true),
            onFinish: () => setExporting(false),
        });

    const filtersActive = !!(
        filters.cluster ||
        filters.fund_source ||
        filters.mode
    );
    const id = (v: string | number | null) =>
        v === null || v === '' ? null : Number(v);

    return (
        <>
            <Head title={`PMR (CAT ${category})`} />
            <ReportFrame
                title={`Procurement Monitoring Report (CAT ${category})`}
                onExport={exportExcel}
                exporting={exporting}
                search={filters.search}
                onSearch={(search) => visit({ search })}
                searchPlaceholder="Search PR Number or Program/Project..."
                year={filters.year}
                onYear={(year) => visit({ year })}
                filtersActive={filtersActive}
                onClear={() =>
                    visit({
                        search: '',
                        cluster: null,
                        fund_source: null,
                        mode: null,
                    })
                }
                filterPanel={
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                        <FilterField label="Unit / Cluster">
                            <PmisSearchableSelect
                                value={filters.cluster}
                                onChange={(v) => visit({ cluster: id(v) })}
                                options={options.clusters}
                                placeholder="All"
                            />
                        </FilterField>
                        <FilterField label="Mode of Procurement">
                            <PmisSearchableSelect
                                value={filters.mode}
                                onChange={(v) => visit({ mode: id(v) })}
                                options={options.modes}
                                placeholder="All"
                            />
                        </FilterField>
                        <FilterField label="Fund Source">
                            <PmisSearchableSelect
                                value={filters.fund_source}
                                onChange={(v) => visit({ fund_source: id(v) })}
                                options={options.fund_sources}
                                placeholder="All"
                            />
                        </FilterField>
                    </div>
                }
            >
                <ReportTable
                    columns={columns}
                    rows={rows.data}
                    empty={`No records found for ${filters.year}`}
                    tone={category === 'B' ? 'blue' : 'emerald'}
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
