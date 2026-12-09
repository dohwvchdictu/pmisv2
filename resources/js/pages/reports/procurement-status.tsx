import { Head, router } from '@inertiajs/react';
import { BarChart3, FileSpreadsheet, Filter, Search } from 'lucide-react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { Page } from '@/components/pmis/server-pager';
import { ServerPager } from '@/components/pmis/server-pager';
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
    'rounded-lg border border-border bg-card px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none dark:[color-scheme:dark]';
const LABEL =
    'mb-1 block text-[10px] font-semibold tracking-wide text-muted-foreground uppercase';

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
    quarterName,
    years,
    options,
}: Props) {
    const [exporting, setExporting] = useState(false);
    const [showFilters, setShowFilters] = useState(
        !!(filters.end_user || filters.fund_source || filters.category),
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

    const exportExcel = () =>
        router.post('/reports/bac/procurement-status/export', clean(filters), {
            onStart: () => setExporting(true),
            onFinish: () => setExporting(false),
        });

    return (
        <>
            <Head title="Procurement Status Report" />
            <div className="space-y-6">
                <section className="overflow-hidden rounded-xl border border-emerald-200 bg-card shadow-sm dark:border-emerald-800">
                    <div className="flex items-center justify-between gap-2 border-b border-border px-6 py-3">
                        <div>
                            <div className="flex items-center gap-2">
                                <BarChart3 className="size-6 text-emerald-600 dark:text-emerald-400" />
                                <h1 className="text-lg font-bold text-foreground">
                                    Procurement Status Report
                                </h1>
                            </div>
                            <p className="mt-0.5 pl-8 text-xs text-muted-foreground">
                                As of {quarterName} Quarter {filters.year} —
                                DEPARTMENT OF HEALTH –WESTERN VISAYAS CENTER FOR
                                HEALTH DEVELOPMENT
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={exportExcel}
                            disabled={exporting}
                            className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {exporting ? (
                                <Spinner className="size-4" />
                            ) : (
                                <FileSpreadsheet className="size-4" />
                            )}
                            Export
                        </button>
                    </div>

                    <div className="border-b border-border bg-muted/40 px-4 py-3">
                        <div className="flex flex-wrap items-end gap-2">
                            <label className="relative min-w-[180px] flex-1">
                                <span className={LABEL}>Search</span>
                                <Search className="pointer-events-none absolute bottom-2.5 left-3 size-4 text-muted-foreground" />
                                <input
                                    type="search"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder="PR Number or Program/Project..."
                                    className={cn(SELECT, 'w-full pl-9')}
                                />
                            </label>
                            <label className="shrink-0">
                                <span className={LABEL}>Year</span>
                                <select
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
                            </label>
                            <label className="shrink-0">
                                <span className={LABEL}>Quarter</span>
                                <select
                                    value={filters.quarter}
                                    onChange={(e) =>
                                        visit({
                                            quarter: Number(e.target.value),
                                        })
                                    }
                                    className={SELECT}
                                >
                                    <option value={1}>
                                        1st Quarter (Jan – Mar)
                                    </option>
                                    <option value={2}>
                                        2nd Quarter (Apr – Jun)
                                    </option>
                                    <option value={3}>
                                        3rd Quarter (Jul – Sep)
                                    </option>
                                    <option value={4}>
                                        4th Quarter (Oct – Dec)
                                    </option>
                                </select>
                            </label>
                            <button
                                type="button"
                                onClick={() => setShowFilters((s) => !s)}
                                aria-expanded={showFilters}
                                aria-label={
                                    showFilters
                                        ? 'Hide filters'
                                        : 'Show filters'
                                }
                                title={
                                    showFilters
                                        ? 'Hide Filters'
                                        : 'Show Filters'
                                }
                                className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg border border-emerald-300 bg-card text-emerald-600 hover:bg-emerald-50 dark:border-emerald-600 dark:text-emerald-400"
                            >
                                <Filter className="size-5" />
                            </button>
                        </div>
                        {showFilters && (
                            <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-border pt-3">
                                {(
                                    [
                                        [
                                            'end_user',
                                            'PMO/End-User',
                                            'All PMO/End-Users',
                                            options.end_users,
                                        ],
                                        [
                                            'fund_source',
                                            'Source of Funds',
                                            'All Sources',
                                            options.fund_sources,
                                        ],
                                        [
                                            'category',
                                            'Category',
                                            'All Categories',
                                            options.categories,
                                        ],
                                    ] as const
                                ).map(([key, label, all, list]) => (
                                    <label key={key} className="shrink-0">
                                        <span className={LABEL}>{label}</span>
                                        <select
                                            value={filters[key]}
                                            onChange={(e) =>
                                                visit({ [key]: e.target.value })
                                            }
                                            className={cn(SELECT, 'max-w-72')}
                                        >
                                            <option value="">{all}</option>
                                            {list.map((o) => (
                                                <option key={o} value={o}>
                                                    {o}
                                                </option>
                                            ))}
                                        </select>
                                    </label>
                                ))}
                            </div>
                        )}
                    </div>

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
        'border px-2 py-2 text-center font-semibold',
        tone === 'emerald' ? 'border-emerald-900' : 'border-amber-900',
    );
    const cell = 'border border-border px-2 py-2';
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
                                'min-w-[90px] whitespace-nowrap',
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
                            className="border border-border bg-muted px-3 py-2 text-xs font-bold tracking-widest text-foreground/80 uppercase"
                        >
                            {title}
                        </td>
                    </tr>
                    {rows.length === 0 ? (
                        <tr>
                            <td
                                colSpan={23}
                                className="px-6 py-12 text-center text-sm text-muted-foreground"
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
                                        'text-center whitespace-nowrap',
                                    )}
                                >
                                    {can('view_procurement') ? (
                                        <a
                                            href={`/procurements/${r.proc_id}/view`}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="inline-flex items-center rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-mono text-xs text-emerald-700 hover:border-emerald-400 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
                                        >
                                            {r.code_pap}
                                        </a>
                                    ) : (
                                        <span className="inline-flex items-center rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-mono text-xs text-emerald-700 dark:border-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">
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
                <strong className={cn('ml-1 font-mono', className)}>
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
                                    <span className="font-mono text-xs text-muted-foreground">
                                        {peso(amount)}
                                    </span>
                                    <span
                                        className={cn(
                                            'w-14 text-right font-mono text-xs font-bold',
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
                            <span className="font-mono text-sm font-bold text-emerald-700 dark:text-emerald-300">
                                {peso(totals.total_abc)}
                            </span>
                            <span className="w-14 text-right font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400">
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
