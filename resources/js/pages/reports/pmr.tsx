import { Head, router } from '@inertiajs/react';
import { FileSpreadsheet } from 'lucide-react';
import { DataTable } from '@/components/data-table';
import type { FilterField, FilterOption } from '@/components/pmis/filter-panel';
import type {
    HistoryRow,
    ViewData,
} from '@/components/pmis/procurement/procurement-details';
import { ProcurementDetailsDialog } from '@/components/pmis/procurement/procurement-details-dialog';
import { useReportExport } from '@/components/pmis/export-progress-dialog';
import { FilterPanel } from '@/components/pmis/filter-panel';
import { PageHeader } from '@/components/pmis/page-header';
import type { ReportColumn, ReportRow } from '@/components/pmis/report-table';
import { reportDataColumns } from '@/components/pmis/report-table';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import type { Paginated, TableState } from '@/types';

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
    rows: Paginated<ReportRow>;
    table: TableState;
    filters: Filters;
    /** The Procurements View Details modal, while the URL has ?pr=procID. */
    details: ViewData | null;
    /** Its stage history, loaded on demand (?history=lot|prItemID). */
    stageHistory?: HistoryRow[];
    options: {
        clusters: FilterOption[];
        modes: FilterOption[];
        fund_sources: FilterOption[];
    };
};

/** The current query without the PR modal's params. */
function queryWithout(...drop: string[]): Record<string, string> {
    const query = Object.fromEntries(
        new URLSearchParams(window.location.search),
    );

    for (const key of drop) {
        delete query[key];
    }

    return query;
}

/** Open a PR's View Details modal: ?pr=procID, fetching only its props. */
function openPr(procID: string): void {
    router.get(
        window.location.pathname,
        { ...queryWithout('pr', 'history'), pr: procID },
        {
            only: ['details', 'stageHistory'],
            preserveState: true,
            preserveScroll: true,
        },
    );
}

/** Close it: drop ?pr= and ?history= (replacing the history entry). */
function closePr(): void {
    router.get(window.location.pathname, queryWithout('pr', 'history'), {
        only: ['details', 'stageHistory'],
        preserveState: true,
        preserveScroll: true,
        replace: true,
    });
}

const ONLY = ['rows', 'table', 'filters'];

/** v1 PmrCatAPage / PmrCatBPage: Procurement Monitoring Report (CAT A / CAT B). */
export default function Pmr({
    category,
    columns,
    rows,
    table,
    filters,
    details,
    stageHistory,
    options,
}: Props) {
    // The export takes the filters flat, as v1's did.
    // The export runs in the background: a loading overlay waits for it on
    // this page and downloads the file when it is ready.
    const { exporting, start, dialog } = useReportExport(
        `/reports/pmr-cat-${category.toLowerCase()}/export`,
        `PMR (CAT ${category}) ${filters.year}`,
    );
    // The export takes the filters flat, as v1's did.
    const exportExcel = () =>
        start(
            Object.fromEntries(
                Object.entries({
                    search: filters.search,
                    year: filters.year,
                    cluster: filters.cluster,
                    fund_source: filters.fund_source,
                    mode: filters.mode,
                }).filter(([, v]) => v !== null && v !== ''),
            ) as Record<string, string | number>,
        );

    const fields: FilterField[] = [
        {
            key: 'cluster',
            label: 'Unit / Cluster',
            type: 'select',
            options: options.clusters,
        },
        {
            key: 'mode',
            label: 'Mode of Procurement',
            type: 'select',
            options: options.modes,
        },
        {
            key: 'fund_source',
            label: 'Fund Source',
            type: 'select',
            options: options.fund_sources,
        },
    ];

    return (
        <>
            <Head title={`PMR (CAT ${category})`} />
            <PageHeader fullWidth />
            <div className="space-y-4">
                <DataTable
                    columns={reportDataColumns(
                        columns,
                        category === 'B' ? 'blue' : 'emerald',
                        openPr,
                    )}
                    rows={rows}
                    state={table}
                    only={ONLY}
                    searchPlaceholder="Search PR Number or Program/Project..."
                    getRowId={(row) => String(row.row_key)}
                    hasTitleRow={false}
                    stickyColumns={{ pr_number: '0' }}
                    rightAlignedColumns={[
                        'abc',
                        'awarded_amount',
                        'contract_amount',
                    ]}
                    toolbar={(api) => (
                        <>
                            <label className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                                Year
                                <input
                                    type="number"
                                    min={2000}
                                    max={2099}
                                    defaultValue={filters.year}
                                    onChange={(e) => {
                                        const year = Number(e.target.value);

                                        if (year >= 2000 && year <= 2099) {
                                            api.setFilter('year', String(year));
                                        }
                                    }}
                                    className="h-8 w-24 rounded-lg border border-input bg-background px-3 text-sm text-foreground focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                                />
                            </label>
                            <FilterPanel
                                api={api}
                                fields={fields}
                                trailing={
                                    <Button
                                        onClick={exportExcel}
                                        disabled={exporting}
                                        className="h-8 bg-primary text-primary-foreground hover:bg-primary/90"
                                    >
                                        {exporting ? (
                                            <Spinner />
                                        ) : (
                                            <FileSpreadsheet />
                                        )}
                                        Export
                                    </Button>
                                }
                            />
                        </>
                    )}
                />
            </div>

            {dialog}

            {details && (
                <ProcurementDetailsDialog
                    details={details}
                    stageHistory={stageHistory}
                    onClose={closePr}
                />
            )}
        </>
    );
}
