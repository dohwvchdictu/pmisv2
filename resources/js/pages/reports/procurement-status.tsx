import { Head, router } from '@inertiajs/react';
import { BarChart3, FileSpreadsheet } from 'lucide-react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { DataTableApi } from '@/components/data-table';
import { useReportExport } from '@/components/pmis/export-progress-dialog';
import type { FilterField } from '@/components/pmis/filter-panel';
import { FilterPanel } from '@/components/pmis/filter-panel';
import { PageHeader } from '@/components/pmis/page-header';
import type {
    HistoryRow,
    ViewData,
} from '@/components/pmis/procurement/procurement-details';
import { ProcurementDetailsDialog } from '@/components/pmis/procurement/procurement-details-dialog';
import SearchInput from '@/components/pmis/search-input';
import type { Page } from '@/components/pmis/server-pager';
import { ServerPager } from '@/components/pmis/server-pager';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { useCan } from '@/hooks/use-can';
import { cn } from '@/lib/utils';

type Row = {
    proc_id: string;
    code_pap: string;
    project: string;
    end_user: string;
    mode: string;
    fund_source: string;
    abc_total: number | null;
    abc_mooe: number | null;
    abc_co: number | null;
    contract_total: number | null;
    contract_mooe: number | null;
    contract_co: number | null;
} & Record<(typeof DATES)[number], string | null>;

type Totals = {
    completed_abc: number;
    completed_contract: number;
    savings: number;
    ongoing_abc: number;
    completed_rows: number;
    ongoing_rows: number;
    total_abc: number;
    pct_completed: number;
    pct_ongoing: number;
};

type Filters = {
    year: number;
    quarter: number;
    search: string;
    end_user: string;
    fund_source: string;
    category: string;
    per_page: number;
    ongoing_per_page: number;
};

type Props = {
    completed: Page<Row>;
    ongoing: Page<Row>;
    totals?: Totals;
    filters: Filters;
    /** The Procurements View Details modal, while the URL has ?pr=procID. */
    details: ViewData | null;
    /** Its stage history, loaded on demand (?history=lot|prItemID). */
    stageHistory?: HistoryRow[];
    quarterName: string;
    years: number[];
    options: {
        end_users: string[];
        fund_sources: string[];
        categories: string[];
    };
};

const DATES = [
    'pre_proc_conf',
    'ads_post_ib',
    'pre_bid_conf',
    'eligibility',
    'sub_open',
    'bid_eval',
    'post_qual',
    'notice_of_award',
    'contract_signing',
    'notice_to_proceed',
    'delivery_completion',
    'inspection_acceptance',
] as const;

const DATE_LABELS = [
    'Pre-Proc Conference',
    'Ads/Post of IB',
    'Pre-bid Conf',
    'Eligibility Check',
    'Sub/Open of Bids',
    'Bid Evaluation',
    'Post Qual',
    'Notice of Award',
    'Contract Signing',
    'Notice to Proceed',
    'Delivery/Completion',
    'Inspection & Acceptance',
];

const SELECT =
    'h-8 rounded-lg border border-input bg-background px-3 text-sm text-foreground focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500 focus:outline-none dark:[color-scheme:dark]';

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

const money = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
});
const peso = (n: number | undefined) => `₱ ${money.format(n ?? 0)}`;

/** v1 ProcurementStatusPage: Procurement Status Report. */
export default function ProcurementStatus({
    completed,
    ongoing,
    totals,
    filters,
    details,
    stageHistory,
    quarterName,
    years,
    options,
}: Props) {
    const { exporting, start, dialog } = useReportExport(
        '/reports/bac/procurement-status/export',
        'Procurement Status',
    );
    const [search, setSearch] = useState(filters.search);
    const sent = useRef(filters.search);

    const visit = (
        changes: Partial<Filters> & { page?: number; ongoing_page?: number },
    ) =>
        router.get(
            '/reports/bac/procurement-status',
            clean({ ...filters, page: 1, ongoing_page: 1, ...changes }),
            { preserveState: true, preserveScroll: true, replace: true },
        );

    const sendSearch = useEffectEvent((value: string) => {
        sent.current = value;
        visit({ search: value });
    });

    useEffect(() => {
        if (search === sent.current) {
            return;
        }
        const timer = window.setTimeout(() => sendSearch(search), 300);

        return () => window.clearTimeout(timer);
    }, [search]);

    const exportExcel = () => start(clean(filters));

    // FilterPanel is written for DataTable's toolbar; this page has its own
    // two tables, so it gets the same API over its flat query.
    const filterApi: DataTableApi = {
        state: {
            filter: Object.fromEntries(
                (['end_user', 'fund_source', 'category'] as const)
                    .filter((k) => filters[k] !== '')
                    .map((k) => [k, filters[k]]),
            ),
            sort: null,
            per_page: filters.per_page,
            per_page_options: [],
        },
        setFilter: (name, value) => visit({ [name]: value ?? '' }),
        setFilters: (changes) =>
            visit(
                Object.fromEntries(
                    Object.entries(changes).map(([k, v]) => [k, v ?? '']),
                ),
            ),
        loading: false,
    };
    const asOptions = (list: string[]) =>
        list.map((o) => ({ value: o, label: o }));
    const fields: FilterField[] = [
        {
            key: 'end_user',
            label: 'PMO/End-User',
            type: 'select',
            options: asOptions(options.end_users),
        },
        {
            key: 'fund_source',
            label: 'Source of Funds',
            type: 'select',
            options: asOptions(options.fund_sources),
        },
        {
            key: 'category',
            label: 'Category',
            type: 'select',
            options: asOptions(options.categories),
        },
    ];

    return (
        <>
            <Head title="Procurement Status Report" />
            <PageHeader fullWidth />
            <div className="space-y-4">
                <div>
                    <div className="flex items-center gap-2">
                        <BarChart3 className="size-6 text-emerald-600 dark:text-emerald-400" />
                        <h1 className="text-lg font-bold text-foreground">
                            Procurement Status Report
                        </h1>
                    </div>
                    <p className="mt-0.5 pl-8 text-xs text-muted-foreground">
                        As of {quarterName} Quarter {filters.year} — DEPARTMENT
                        OF HEALTH –WESTERN VISAYAS CENTER FOR HEALTH DEVELOPMENT
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card p-2 shadow-xs">
                    <SearchInput
                        value={search}
                        onChange={setSearch}
                        placeholder="PR Number or Program/Project..."
                        label="Search"
                        className="w-full flex-1 sm:max-w-md"
                    />
                    <select
                        aria-label="Year"
                        value={filters.year}
                        onChange={(e) =>
                            visit({ year: Number(e.target.value) })
                        }
                        className={SELECT}
                    >
                        {years.map((y) => (
                            <option key={y} value={y}>
                                {y}
                            </option>
                        ))}
                    </select>
                    <select
                        aria-label="Quarter"
                        value={filters.quarter}
                        onChange={(e) =>
                            visit({ quarter: Number(e.target.value) })
                        }
                        className={SELECT}
                    >
                        <option value={1}>1st Quarter (Jan – Mar)</option>
                        <option value={2}>2nd Quarter (Apr – Jun)</option>
                        <option value={3}>3rd Quarter (Jul – Sep)</option>
                        <option value={4}>4th Quarter (Oct – Dec)</option>
                    </select>
                    <FilterPanel
                        api={filterApi}
                        fields={fields}
                        trailing={
                            <Button
                                onClick={exportExcel}
                                disabled={exporting}
                                className="h-8 bg-primary text-primary-foreground hover:bg-primary/90"
                            >
                                {exporting ? <Spinner /> : <FileSpreadsheet />}
                                Export
                            </Button>
                        }
                    />
                </div>

                <section className="overflow-hidden rounded-xl border border-emerald-200 bg-card shadow-sm dark:border-emerald-800">
                    <StatusTable
                        rows={completed.data}
                        title="COMPLETED PROCUREMENT ACTIVITIES"
                        tone="emerald"
                        empty={`No procurement records found for ${quarterName} Quarter ${filters.year}.`}
                    />
                    <div className="border-t border-border p-4">
                        <ServerPager
                            page={{
                                ...completed,
                                total:
                                    totals?.completed_rows ?? completed.total,
                            }}
                            perPage={filters.per_page}
                            options={[5, 10, 25, 50, 100]}
                            onPage={(page) =>
                                visit({
                                    page,
                                    ongoing_page: ongoing.current_page,
                                })
                            }
                            onPerPage={(per_page) =>
                                visit({
                                    per_page,
                                    ongoing_page: ongoing.current_page,
                                })
                            }
                        />
                    </div>
                    <TotalsStrip tone="emerald">
                        <Amount
                            label="Total Allotted Budget"
                            value={totals?.completed_abc}
                            className="text-emerald-700 dark:text-emerald-300"
                        />
                        <Amount
                            label="Contract Price"
                            value={totals?.completed_contract}
                            className="text-blue-700 dark:text-blue-300"
                        />
                        <Amount
                            label="Total Savings"
                            value={totals?.savings}
                            className={
                                (totals?.savings ?? 0) >= 0
                                    ? 'text-teal-700 dark:text-teal-300'
                                    : 'text-red-600 dark:text-red-400'
                            }
                        />
                    </TotalsStrip>
                </section>

                <section className="overflow-hidden rounded-xl border border-amber-200 bg-card shadow-sm dark:border-amber-700">
                    <StatusTable
                        rows={ongoing.data}
                        title="ON-GOING PROCUREMENT ACTIVITIES"
                        tone="amber"
                        empty={`No procurement records found for ${quarterName} Quarter ${filters.year}.`}
                    />
                    <div className="border-t border-border p-4">
                        <ServerPager
                            page={{
                                ...ongoing,
                                total: totals?.ongoing_rows ?? ongoing.total,
                            }}
                            perPage={filters.ongoing_per_page}
                            options={[5, 10, 25, 50, 100]}
                            onPage={(ongoing_page) =>
                                visit({
                                    ongoing_page,
                                    page: completed.current_page,
                                })
                            }
                            onPerPage={(ongoing_per_page) =>
                                visit({
                                    ongoing_per_page,
                                    page: completed.current_page,
                                })
                            }
                        />
                    </div>
                    <TotalsStrip tone="amber">
                        <Amount
                            label="Total Allotted Budget of On-Going Procurement Activities"
                            value={totals?.ongoing_abc}
                            className="text-amber-700 dark:text-amber-300"
                        />
                    </TotalsStrip>
                </section>

                <Summary totals={totals} />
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

function StatusTable({
    rows,
    title,
    tone,
    empty,
}: {
    rows: Row[];
    title: string;
    tone: 'emerald' | 'amber';
    empty: string;
}) {
    const can = useCan();
    const head = cn(
        'border px-1.5 py-1.5 text-center font-semibold',
        tone === 'emerald' ? 'border-emerald-900' : 'border-amber-900',
    );
    const cell = 'border border-border px-1.5 py-1.5';
    const dash = <span className="text-muted-foreground/50">—</span>;
    const amount = (n: number | null, hideZero = false) =>
        n === null || (hideZero && n === 0) ? dash : money.format(n);

    return (
        <div className="overflow-x-auto">
            <table className="w-full min-w-[1800px] border-collapse text-xs">
                <thead>
                    <tr
                        className={cn(
                            'text-white',
                            tone === 'emerald'
                                ? 'bg-emerald-600'
                                : 'bg-amber-600',
                        )}
                    >
                        <th
                            rowSpan={2}
                            className={cn(
                                head,
                                'sticky left-0 z-20 min-w-[90px] whitespace-nowrap',
                                tone === 'emerald'
                                    ? 'bg-emerald-600'
                                    : 'bg-amber-600',
                            )}
                        >
                            Code (PAP)
                        </th>
                        <th rowSpan={2} className={cn(head, 'min-w-[180px]')}>
                            Procurement Project
                        </th>
                        <th rowSpan={2} className={cn(head, 'min-w-[120px]')}>
                            PMO/End-User
                        </th>
                        <th rowSpan={2} className={cn(head, 'min-w-[130px]')}>
                            Mode of Procurement
                        </th>
                        <th colSpan={12} className={head}>
                            Actual Procurement Activity
                        </th>
                        <th rowSpan={2} className={cn(head, 'min-w-[100px]')}>
                            Source of Funds
                        </th>
                        <th colSpan={3} className={head}>
                            ABC (PhP)
                        </th>
                        <th colSpan={3} className={head}>
                            Contract Cost (PhP)
                        </th>
                    </tr>
                    <tr
                        className={cn(
                            'text-white',
                            tone === 'emerald'
                                ? 'bg-emerald-600'
                                : 'bg-amber-600',
                        )}
                    >
                        {DATE_LABELS.map((l) => (
                            <th
                                key={l}
                                className={cn(
                                    head,
                                    'min-w-[90px] whitespace-nowrap',
                                )}
                            >
                                {l}
                            </th>
                        ))}
                        {['Total', 'MOOE', 'CO', 'Total', 'MOOE', 'CO'].map(
                            (l, i) => (
                                <th
                                    key={`${l}-${i}`}
                                    className={cn(head, 'min-w-[90px]')}
                                >
                                    {l}
                                </th>
                            ),
                        )}
                    </tr>
                </thead>
                <tbody className="divide-y divide-border">
                    <tr>
                        <td
                            colSpan={23}
                            className="border border-border bg-muted px-2.5 py-1.5 text-xs font-bold tracking-widest text-foreground/80 uppercase"
                        >
                            {title}
                        </td>
                    </tr>
                    {rows.length === 0 ? (
                        <tr>
                            <td
                                colSpan={23}
                                className="px-6 py-8 text-center text-sm text-muted-foreground"
                            >
                                {empty}
                            </td>
                        </tr>
                    ) : (
                        rows.map((r, i) => (
                            <tr
                                key={`${r.proc_id}-${i}`}
                                className="hover:bg-emerald-50/40 dark:hover:bg-emerald-900/10"
                            >
                                <td
                                    className={cn(
                                        cell,
                                        'sticky left-0 z-10 bg-card text-center whitespace-nowrap',
                                    )}
                                >
                                    {can('view_procurement') ? (
                                        <a
                                            href={`/procurements/${r.proc_id}/view`}
                                            target="_blank"
                                            rel="noreferrer"
                                            title="View the PR's details"
                                            onClick={(e) => {
                                                // Ctrl / Cmd / middle-click still open a new tab.
                                                if (
                                                    e.button !== 0 ||
                                                    e.ctrlKey ||
                                                    e.metaKey ||
                                                    e.shiftKey ||
                                                    e.altKey
                                                ) {
                                                    return;
                                                }

                                                e.preventDefault();
                                                openPr(r.proc_id);
                                            }}
                                            className="inline-flex items-center rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs text-emerald-700 tabular-nums hover:border-emerald-400 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
                                        >
                                            {r.code_pap}
                                        </a>
                                    ) : (
                                        <span className="inline-flex items-center rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs text-emerald-700 tabular-nums dark:border-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">
                                            {r.code_pap}
                                        </span>
                                    )}
                                </td>
                                <td className={cell}>{r.project}</td>
                                <td
                                    className={cn(
                                        cell,
                                        'text-center whitespace-nowrap text-muted-foreground',
                                    )}
                                >
                                    {r.end_user}
                                </td>
                                <td
                                    className={cn(
                                        cell,
                                        'text-center text-muted-foreground',
                                    )}
                                >
                                    {r.mode}
                                </td>
                                {DATES.map((d) => (
                                    <td
                                        key={d}
                                        className={cn(
                                            cell,
                                            'text-center whitespace-nowrap',
                                        )}
                                    >
                                        {r[d] ?? dash}
                                    </td>
                                ))}
                                <td
                                    className={cn(
                                        cell,
                                        'text-center whitespace-nowrap text-muted-foreground',
                                    )}
                                >
                                    {r.fund_source}
                                </td>
                                <td
                                    className={cn(
                                        cell,
                                        'text-right whitespace-nowrap',
                                    )}
                                >
                                    {amount(r.abc_total)}
                                </td>
                                <td
                                    className={cn(
                                        cell,
                                        'text-right whitespace-nowrap',
                                    )}
                                >
                                    {amount(r.abc_mooe, true)}
                                </td>
                                <td
                                    className={cn(
                                        cell,
                                        'text-right whitespace-nowrap',
                                    )}
                                >
                                    {amount(r.abc_co, true)}
                                </td>
                                <td
                                    className={cn(
                                        cell,
                                        'text-right whitespace-nowrap',
                                    )}
                                >
                                    {amount(r.contract_total)}
                                </td>
                                <td
                                    className={cn(
                                        cell,
                                        'text-right whitespace-nowrap',
                                    )}
                                >
                                    {amount(r.contract_mooe, true)}
                                </td>
                                <td
                                    className={cn(
                                        cell,
                                        'text-right whitespace-nowrap',
                                    )}
                                >
                                    {amount(r.contract_co, true)}
                                </td>
                            </tr>
                        ))
                    )}
                </tbody>
            </table>
        </div>
    );
}

function TotalsStrip({
    tone,
    children,
}: {
    tone: 'emerald' | 'amber';
    children: React.ReactNode;
}) {
    return (
        <div
            className={cn(
                'flex flex-wrap items-center justify-end gap-x-6 gap-y-1.5 border-t px-5 py-3',
                tone === 'emerald'
                    ? 'border-emerald-100 bg-emerald-50/60 dark:border-emerald-900/30 dark:bg-emerald-900/10'
                    : 'border-amber-100 bg-amber-50/60 dark:border-amber-900/30 dark:bg-amber-900/10',
            )}
        >
            {children}
        </div>
    );
}

function Amount({
    label,
    value,
    className,
}: {
    label: string;
    value: number | undefined;
    className: string;
}) {
    return (
        <span className="text-xs text-muted-foreground">
            {label}:
            {value === undefined ? (
                <Spinner className="ml-2 inline size-3" />
            ) : (
                <strong className={cn('ml-1 tabular-nums', className)}>
                    {peso(value)}
                </strong>
            )}
        </span>
    );
}

/** v1's Procurement Summary card. */
function Summary({ totals }: { totals?: Totals }) {
    const pct = (n: number | undefined) => `${money.format(n ?? 0)}%`;

    return (
        <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
            <div className="flex items-center gap-2 border-b border-border px-5 py-3">
                <BarChart3 className="size-5 text-emerald-600 dark:text-emerald-400" />
                <h3 className="text-sm font-bold text-foreground">
                    Procurement Summary
                </h3>
            </div>
            {!totals ? (
                <div className="flex justify-center py-8">
                    <Spinner />
                </div>
            ) : (
                <div className="space-y-3 p-5">
                    <div className="flex h-3 overflow-hidden rounded-full bg-muted">
                        <div
                            className="bg-emerald-500"
                            style={{ width: `${totals.pct_completed}%` }}
                        />
                        <div
                            className="bg-amber-400"
                            style={{ width: `${totals.pct_ongoing}%` }}
                        />
                    </div>
                    {(
                        [
                            [
                                'Completed',
                                totals.completed_abc,
                                totals.pct_completed,
                                'bg-emerald-500',
                                'text-emerald-600 dark:text-emerald-400',
                            ],
                            [
                                'On-Going',
                                totals.ongoing_abc,
                                totals.pct_ongoing,
                                'bg-amber-400',
                                'text-amber-500 dark:text-amber-400',
                            ],
                        ] as const
                    ).map(([label, amount, share, bar, text]) => (
                        <div key={label} className="space-y-1">
                            <div className="flex items-center justify-between gap-3">
                                <span className="text-xs font-semibold text-foreground/80">
                                    {label}
                                </span>
                                <span className="flex items-center gap-3">
                                    <span className="text-xs text-muted-foreground tabular-nums">
                                        {peso(amount)}
                                    </span>
                                    <span
                                        className={cn(
                                            'w-14 text-right text-xs font-bold tabular-nums',
                                            text,
                                        )}
                                    >
                                        {pct(share)}
                                    </span>
                                </span>
                            </div>
                            <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                                <div
                                    className={cn('h-full', bar)}
                                    style={{ width: `${share}%` }}
                                />
                            </div>
                        </div>
                    ))}
                    <div className="flex items-center justify-between gap-3 border-t border-border pt-3">
                        <span className="text-xs font-bold tracking-wide text-foreground/80 uppercase">
                            Total ABC (PhP)
                        </span>
                        <span className="flex items-center gap-3">
                            <span className="text-sm font-bold text-emerald-700 tabular-nums dark:text-emerald-300">
                                {peso(totals.total_abc)}
                            </span>
                            <span className="w-14 text-right text-xs font-bold text-emerald-600 tabular-nums dark:text-emerald-400">
                                {pct(totals.pct_completed + totals.pct_ongoing)}
                            </span>
                        </span>
                    </div>
                </div>
            )}
        </section>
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
