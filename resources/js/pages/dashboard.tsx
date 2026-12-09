import { Deferred, Head, router } from '@inertiajs/react';
import {
    BuildingsIcon,
    CalendarBlankIcon,
    ClockIcon,
    FunnelIcon,
    ListChecksIcon,
    SealCheckIcon,
    XIcon,
} from '@phosphor-icons/react';
import {
    BarRow,
    DonutCard,
    SectionHeading,
    StatCard,
    TrendCard,
    toNumber,
} from '@/components/pmis/dashboard-parts';
import type {
    Count,
    MonthlyPoint,
} from '@/components/pmis/dashboard-parts';
import { PageHeader } from '@/components/pmis/page-header';
import { Card } from '@/components/ui/card';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { dashboard } from '@/routes';

/*
 * Dashboard (ddms layout). The procurement figures keep PMIS v1's filters
 * (App\Support\HomeDashboard); mode and monthly trend are additions to it.
 */

type Filters = {
    selectedYear: string;
    selectedQuarter: string;
    selectedDivision: string;
};

type Stats = {
    summary: {
        total: number;
        totalAbc: string;
        bacCategories: {
            name: string;
            fullName: string;
            count: number;
            totalAbc: string;
        }[];
        divisionAbc: {
            abbreviation: string;
            fullName: string;
            totalAbc: string;
        }[];
    };
    divisionCounts: {
        id: number;
        division: string;
        name: string;
        count: number;
    }[];
    categoryCounts: Count[];
    fundSourceCounts: Count[];
    monthly: MonthlyPoint[];
    modes: Count[];
};

type DivisionDetail = {
    id: number;
    division: string;
    clusters: { name: string; count: number; totalAbc: string }[];
};

type Props = {
    filters: Filters;
    availableYears: string[];
    divisions: { id: number; label: string }[];
    stats?: Stats;
    divisionDetail: DivisionDetail | null;
};

function DashboardSkeleton() {
    return (
        <div className="space-y-6" aria-hidden="true">
            <div className="grid grid-cols-[repeat(auto-fit,minmax(13rem,1fr))] gap-4">
                {Array.from({ length: 4 }, (_, i) => (
                    <Card key={i} className="gap-3 p-4">
                        <Skeleton className="h-4 w-28" />
                        <div className="flex items-center justify-between">
                            <Skeleton className="h-8 w-24" />
                            <Skeleton className="size-10 rounded-lg" />
                        </div>
                    </Card>
                ))}
            </div>
            <div className="grid gap-4 lg:grid-cols-3">
                <Skeleton className="h-72 rounded-xl lg:col-span-2" />
                <Skeleton className="h-72 rounded-xl" />
            </div>
        </div>
    );
}

export default function Dashboard({
    filters,
    availableYears,
    divisions,
    stats,
    divisionDetail,
}: Props) {
    const visit = (
        changes: Partial<Filters> & { division_detail?: number | null },
    ) => {
        const next: Record<string, string | number> = { ...filters };
        Object.entries(changes).forEach(([key, value]) => {
            if (value !== null && value !== undefined) {
                next[key] = value;
            }
        });

        // v1: picking "All Years" clears the quarter.
        if (next.selectedYear === 'all') {
            next.selectedQuarter = 'all';
        }

        const isDetail = 'division_detail' in changes;
        if (!isDetail && divisionDetail) {
            next.division_detail = divisionDetail.id;
        }

        router.get(dashboard.url(), next, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
            only: isDetail
                ? ['divisionDetail']
                : ['filters', 'stats', 'divisionDetail'],
        });
    };

    const toggleDivision = (id: number) =>
        visit({ division_detail: divisionDetail?.id === id ? null : id });

    const periodLabel = [
        filters.selectedYear === 'all' ? 'All years' : filters.selectedYear,
        filters.selectedQuarter === 'all'
            ? null
            : `Q${filters.selectedQuarter}`,
        filters.selectedDivision === 'all'
            ? 'all divisions'
            : divisions.find((d) => String(d.id) === filters.selectedDivision)
                  ?.label,
    ]
        .filter(Boolean)
        .join(' · ');

    return (
        <>
            <Head title="Dashboard" />
            <PageHeader
                title="Dashboard"
                actions={
                    <p className="text-sm text-muted-foreground">
                        {new Intl.DateTimeFormat('en-PH', {
                            weekday: 'long',
                            month: 'long',
                            day: 'numeric',
                            year: 'numeric',
                        }).format(new Date())}
                    </p>
                }
            />

            <Card className="flex-row flex-wrap items-center gap-3 p-3">
                <span className="flex size-9 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                    <FunnelIcon weight="fill" className="size-4" />
                </span>

                <Select
                    value={filters.selectedYear}
                    onValueChange={(selectedYear) => visit({ selectedYear })}
                >
                    <SelectTrigger
                        aria-label="Filter by year"
                        className="w-full sm:w-40"
                    >
                        <CalendarBlankIcon className="size-4 text-muted-foreground" />
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">All Years</SelectItem>
                        {availableYears.map((year) => (
                            <SelectItem key={year} value={year}>
                                {year}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>

                <Select
                    value={filters.selectedQuarter}
                    disabled={filters.selectedYear === 'all'}
                    onValueChange={(selectedQuarter) =>
                        visit({ selectedQuarter })
                    }
                >
                    <SelectTrigger
                        aria-label="Filter by quarter"
                        className="w-full sm:w-44"
                    >
                        <ClockIcon className="size-4 text-muted-foreground" />
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">All Quarters</SelectItem>
                        <SelectItem value="1">1st Quarter</SelectItem>
                        <SelectItem value="2">2nd Quarter</SelectItem>
                        <SelectItem value="3">3rd Quarter</SelectItem>
                        <SelectItem value="4">4th Quarter</SelectItem>
                    </SelectContent>
                </Select>

                <Select
                    value={filters.selectedDivision}
                    onValueChange={(selectedDivision) =>
                        visit({ selectedDivision })
                    }
                >
                    <SelectTrigger
                        aria-label="Filter by division"
                        className="w-full sm:w-56"
                    >
                        <BuildingsIcon className="size-4 text-muted-foreground" />
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">All Divisions</SelectItem>
                        {divisions.map((division) => (
                            <SelectItem
                                key={division.id}
                                value={String(division.id)}
                            >
                                {division.label}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </Card>

            <Deferred data="stats" fallback={<DashboardSkeleton />}>
                {stats && (
                    <div className="space-y-6">
                        <section>
                            <SectionHeading
                                title="Overview"
                                description={periodLabel}
                            />
                            <div className="grid grid-cols-[repeat(auto-fit,minmax(13rem,1fr))] gap-4">
                                <StatCard
                                    label="Total Procurements"
                                    value={stats.summary.total.toLocaleString()}
                                    hint={`ABC ₱${stats.summary.totalAbc}`}
                                    icon={ListChecksIcon}
                                    tone="emerald"
                                    help="PRs received in this period, for the selected division, with their total approved budget for the contract (ABC)."
                                />
                                {stats.summary.bacCategories.map((bac) => (
                                    <StatCard
                                        key={bac.name + bac.fullName}
                                        label={bac.fullName}
                                        value={bac.count.toLocaleString()}
                                        hint={`ABC ₱${bac.totalAbc}`}
                                        icon={SealCheckIcon}
                                        tone="sky"
                                        help="PRs under this BAC category in this period."
                                    />
                                ))}
                            </div>
                        </section>

                        <section className="grid gap-4 lg:grid-cols-3">
                            <TrendCard
                                data={stats.monthly}
                                withYear={filters.selectedYear === 'all'}
                            />
                            <DonutCard
                                title="Mode of procurement"
                                description="Current mode of each PR and item"
                                data={stats.modes}
                                empty="No mode data available"
                                stacked
                            />
                        </section>

                        <section className="grid gap-4 lg:grid-cols-3">
                            <Card className="gap-4 p-5 lg:col-span-2">
                                <div>
                                    <h2 className="text-sm font-semibold">
                                        Divisions
                                    </h2>
                                    <p className="text-xs text-muted-foreground">
                                        Number of procurements per division.
                                        Select one for its cluster/committee
                                        breakdown.
                                    </p>
                                </div>
                                <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                                    {stats.divisionCounts.map((div) => (
                                        <button
                                            key={div.id}
                                            type="button"
                                            onClick={() =>
                                                toggleDivision(div.id)
                                            }
                                            aria-pressed={
                                                divisionDetail?.id === div.id
                                            }
                                            className={cn(
                                                'flex items-center gap-3 rounded-lg border p-3 text-left transition-colors outline-none hover:border-emerald-500/40 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50',
                                                divisionDetail?.id === div.id &&
                                                    'border-emerald-600 bg-emerald-50 dark:bg-emerald-500/10',
                                            )}
                                        >
                                            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-base font-semibold text-emerald-700 tabular-nums dark:bg-emerald-500/20 dark:text-emerald-400">
                                                {div.count}
                                            </span>
                                            <span className="line-clamp-2 text-sm leading-tight font-medium">
                                                {div.name}
                                            </span>
                                        </button>
                                    ))}
                                </div>
                            </Card>

                            <Card className="gap-4 p-5">
                                <div>
                                    <h2 className="text-sm font-semibold">
                                        ABC by division
                                    </h2>
                                    <p className="text-xs text-muted-foreground">
                                        Share of the combined ABC
                                    </p>
                                </div>
                                <ul className="pmis-scrollbar grid max-h-96 gap-1 overflow-y-auto pr-1">
                                    {(() => {
                                        const max = Math.max(
                                            1,
                                            ...stats.summary.divisionAbc.map(
                                                (d) => toNumber(d.totalAbc),
                                            ),
                                        );

                                        const sum = stats.summary.divisionAbc.reduce(
                                            (t, d) => t + toNumber(d.totalAbc),
                                            0,
                                        );

                                        return stats.summary.divisionAbc.map(
                                            (div) => (
                                                <BarRow
                                                    key={
                                                        div.abbreviation +
                                                        div.fullName
                                                    }
                                                    label={div.abbreviation}
                                                    title={div.fullName}
                                                    value={toNumber(
                                                        div.totalAbc,
                                                    )}
                                                    max={max}
                                                    share={
                                                        sum > 0
                                                            ? toNumber(
                                                                  div.totalAbc,
                                                              ) / sum
                                                            : 0
                                                    }
                                                    right={`₱${div.totalAbc}`}
                                                />
                                            ),
                                        );
                                    })()}
                                </ul>
                            </Card>
                        </section>

                        {divisionDetail && (
                            <Card className="pmis-fade-in gap-4 p-5">
                                <div className="flex items-start justify-between gap-3">
                                    <div>
                                        <h2 className="text-base font-semibold">
                                            {divisionDetail.division}
                                        </h2>
                                        <p className="text-xs text-muted-foreground">
                                            Cluster/Committee breakdown
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        aria-label="Close"
                                        onClick={() =>
                                            toggleDivision(divisionDetail.id)
                                        }
                                        className="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                                    >
                                        <XIcon className="size-4" />
                                    </button>
                                </div>
                                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                                    {divisionDetail.clusters.map((cluster) => (
                                        <div
                                            key={cluster.name}
                                            className="flex items-start justify-between gap-3 rounded-lg border p-3"
                                        >
                                            <div className="min-w-0">
                                                <p className="line-clamp-2 text-sm font-medium">
                                                    {cluster.name}
                                                </p>
                                                <p className="mt-1 truncate text-xs text-muted-foreground">
                                                    ABC ₱{cluster.totalAbc}
                                                </p>
                                            </div>
                                            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-indigo-100 text-sm font-semibold text-indigo-600 tabular-nums dark:bg-indigo-500/20 dark:text-indigo-400">
                                                {cluster.count}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </Card>
                        )}

                        <section className="grid gap-4 xl:grid-cols-2">
                            <DonutCard
                                title="Procurement by category"
                                description="Share of procurements per category"
                                data={stats.categoryCounts}
                                empty="No category data available"
                            />
                            <DonutCard
                                title="Procurement by fund source"
                                description="Share of procurements per fund source"
                                data={stats.fundSourceCounts}
                                empty="No fund source data available"
                            />
                        </section>
                    </div>
                )}
            </Deferred>

        </>
    );
}
