import { Head, router } from '@inertiajs/react';
import { FileSpreadsheet } from 'lucide-react';
import { DataTable } from '@/components/data-table';
import { useReportExport } from '@/components/pmis/export-progress-dialog';
import type { FilterField, FilterOption } from '@/components/pmis/filter-panel';
import { FilterPanel } from '@/components/pmis/filter-panel';
import { PageHeader } from '@/components/pmis/page-header';
import type {
    HistoryRow,
    ViewData,
} from '@/components/pmis/procurement/procurement-details';
import { ProcurementDetailsDialog } from '@/components/pmis/procurement/procurement-details-dialog';
import type { ReportColumn, ReportRow } from '@/components/pmis/report-table';
import { reportDataColumns } from '@/components/pmis/report-table';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import type { Paginated, TableState } from '@/types';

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
    options: Record<
        | 'clusters'
        | 'stages'
        | 'fund_sources'
        | 'fund_source_groups'
        | 'modes'
        | 'remarks',
        FilterOption[]
    >;
};

const ONLY = ['rows', 'table', 'filters'];

const DATE =
    'h-8 w-36 rounded-lg border border-input bg-background px-2.5 text-[13px] text-foreground focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500 focus:outline-none dark:[color-scheme:dark]';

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

/** v1 BacPrsReceivedPage / BacPrsReceivedBPage: PR's Received (Category A / B) Report. */
export default function BacPrsReceived({
    category,
    columns,
    rows,
    table,
    filters,
    details,
    stageHistory,
    options,
}: Props) {
    const { exporting, start, dialog } = useReportExport(
        `/reports/bac/prs-received${category === 'B' ? '-b' : ''}/export`,
        `PR's Received (CAT ${category})`,
    );

    // The export takes the filters flat, as v1's did.
    const exportExcel = () =>
        start(
            Object.fromEntries(
                Object.entries(filters).filter(
                    ([k, v]) =>
                        k !== 'per_page' &&
                        v !== null &&
                        v !== undefined &&
                        v !== '',
                ),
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
            key: 'stage',
            label: 'PR Stage',
            type: 'select',
            options: options.stages,
        },
        {
            key: 'fund_source',
            label: 'Fund Source',
            type: 'select',
            options: options.fund_sources,
        },
        {
            key: 'fund_source_group',
            label: 'Fund Source Group',
            type: 'select',
            options: options.fund_source_groups,
        },
        {
            key: 'mode',
            label: 'Current Mode',
            type: 'select',
            options: options.modes,
        },
        {
            key: 'remark',
            label: 'Remarks',
            type: 'select',
            options: options.remarks,
        },
    ];

    return (
        <>
            <Head title={`PR's Received (${category})`} />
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
                    rightAlignedColumns={columns
                        .filter((c) => c.kind === 'money')
                        .map((c) => c.key)}
                    toolbar={(api) => (
                        <>
                            <div className="flex items-center gap-2 text-[13px] font-medium text-muted-foreground">
                                Date received
                                <input
                                    type="date"
                                    aria-label="Date received from"
                                    value={filters.from ?? ''}
                                    onChange={(e) =>
                                        api.setFilter(
                                            'from',
                                            e.target.value || null,
                                        )
                                    }
                                    className={DATE}
                                />
                                to
                                <input
                                    type="date"
                                    aria-label="Date received to"
                                    value={filters.to ?? ''}
                                    onChange={(e) =>
                                        api.setFilter(
                                            'to',
                                            e.target.value || null,
                                        )
                                    }
                                    className={DATE}
                                />
                            </div>
                            <FilterPanel
                                api={api}
                                fields={fields}
                                trailing={
                                    <Button
                                        onClick={exportExcel}
                                        disabled={exporting}
                                        className="h-8 bg-emerald-600 text-white hover:bg-emerald-700"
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
