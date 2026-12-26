import { Deferred, Head, router } from '@inertiajs/react';
import {
    IconBuilding as Building2,
    IconCalendar as Calendar,
    IconClock as Clock,
    IconFilter as Funnel,
    IconRotate as RotateCcw,
} from '@tabler/icons-react';
import {
    BarRow,
    BreakdownCard,
    KpiStrip,
    StatCard,
    TrendCard,
    toNumber,
} from '@/components/pmis/dashboard-parts';
import type { Count, MonthlyPoint } from '@/components/pmis/dashboard-parts';
import { PageHeader } from '@/components/pmis/page-header';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetTitle,
} from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { dashboard } from '@/routes';

/*
 * Dashboard (ddms layout). The procurement figures keep PMIS v1's filters
 * (App\Support\HomeDashboard); mode and monthly trend are additions to it.
 */

const compactPeso = new Intl.NumberFormat('en-PH', {
    notation: 'compact',
    maximumFractionDigits: 1,
});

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
    /** Monthly PR counts per BAC category (by full name), aligned to `monthly`. */
    bacMonthly?: Record<string, number[]>;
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
        <div className="space-y-4" aria-hidden="true">
            <Card className="overflow-hidden p-0">
                <div className="grid grid-cols-[repeat(auto-fit,minmax(14rem,1fr))] gap-px bg-border">
                    {Array.from({ length: 4 }, (_, i) => (
                        <div
                            key={i}
                            className="flex flex-col gap-2 bg-card p-4"
                        >
                            <Skeleton className="h-4 w-28" />
                            <Skeleton className="h-8 w-32" />
                            <Skeleton className="h-3 w-24" />
                            <Skeleton className="mt-2 h-7 w-full" />
                        </div>
                    ))}
                </div>
            </Card>
            <div className="grid gap-4 lg:grid-cols-3">
                <Skeleton className="h-[22rem] rounded-xl lg:col-span-2" />
                <Skeleton className="h-[22rem] rounded-xl" />
            </div>
            <div className="grid gap-4 lg:grid-cols-3">
                <Skeleton className="h-64 rounded-xl lg:col-span-2" />
                <Skeleton className="h-64 rounded-xl" />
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

    // The server defaults to the current year, all quarters, all divisions.
    const isDefault =
        filters.selectedYear === String(new Date().getFullYear()) &&
        filters.selectedQuarter === 'all' &&
        filters.selectedDivision === 'all';

    const resetFilters = () =>
        router.get(
            dashboard.url(),
            {},
            {
                preserveState: true,
                preserveScroll: true,
                replace: true,
                only: ['filters', 'stats', 'divisionDetail'],
            },
        );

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
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                        }).format(new Date())}
                    </p>
                }
            />

            <div className="top-18 z-20 flex flex-wrap items-center gap-2 rounded-xl border bg-background/90 p-2 backdrop-blur sm:sticky">
                <Funnel className="mx-2 size-4 text-muted-foreground" />

                <Select
                    value={filters.selectedYear}
                    onValueChange={(selectedYear) => visit({ selectedYear })}
                >
                    <SelectTrigger
                        aria-label="Filter by year"
                        className="w-full sm:w-40"
                    >
                        <Calendar className="size-4 text-muted-foreground" />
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
                        <Clock className="size-4 text-muted-foreground" />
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
                        <Building2 className="size-4 text-muted-foreground" />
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

                {!isDefault && (
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={resetFilters}
                        className="text-muted-foreground"
                    >
                        <RotateCcw className="size-4" />
                        Reset
                    </Button>
                )}

                <p className="ml-auto hidden px-2 text-sm text-muted-foreground md:block">
                    {periodLabel}
                </p>
            </div>

            <Deferred data="stats" fallback={<DashboardSkeleton />}>
                {stats && (
                    <div className="space-y-4">
                        <KpiStrip>
                            <StatCard
                                label="Total procurements"
                                value={stats.summary.total.toLocaleString()}
                                hint="PRs received in this period"
                                tone="emerald"
                                spark={stats.monthly.map((m) => m.count)}
                                help="PRs received in this period, for the selected division."
                            />
                            <StatCard
                                label="Total ABC"
                                value={`₱${compactPeso.format(toNumber(stats.summary.totalAbc))}`}
                                hint={`₱${stats.summary.totalAbc}`}
                                tone="indigo"
                                spark={stats.monthly.map((m) => m.abc)}
                                help="Total approved budget for the contract (ABC) of those PRs."
                            />
                            {stats.summary.bacCategories.map((bac) => (
                                <StatCard
                                    key={bac.name + bac.fullName}
                                    label={bac.fullName}
                                    value={bac.count.toLocaleString()}
                                    hint={`ABC ₱${bac.totalAbc}`}
                                    tone="sky"
                                    spark={stats.bacMonthly?.[bac.fullName]}
                                    help="PRs under this BAC category in this period."
                                />
                            ))}
                        </KpiStrip>

                        <section className="grid gap-4 lg:grid-cols-3">
                            <TrendCard
                                className="lg:col-span-2"
                                data={stats.monthly}
                                withYear={
                                    new Set(
                                        stats.monthly.map((m) =>
                                            m.month.slice(0, 4),
                                        ),
                                    ).size > 1
                                }
                            />
                            <BreakdownCard
                                views={[
                                    {
                                        key: 'mode',
                                        tab: 'Mode',
                                        title: 'Mode of procurement',
                                        description:
                                            'Current mode of each PR and item',
                                        data: stats.modes,
                                        empty: 'No mode data available',
                                    },
                                    {
                                        key: 'category',
                                        tab: 'Category',
                                        title: 'Procurement by category',
                                        description:
                                            'Share of procurements per category',
                                        data: stats.categoryCounts,
                                        empty: 'No category data available',
                                    },
                                    {
                                        key: 'fund',
                                        tab: 'Fund',
                                        title: 'Procurement by fund source',
                                        description:
                                            'Share of procurements per fund source',
                                        data: stats.fundSourceCounts,
                                        empty: 'No fund source data available',
                                    },
                                ]}
                            />
                        </section>

                        <section className="grid items-start gap-4 lg:grid-cols-3">
                            <Card className="gap-4 p-4 lg:col-span-2">
                                <div>
                                    <h2 className="text-base font-semibold">
                                        Divisions
                                    </h2>
                                    <p className="text-sm text-muted-foreground">
                                        Procurements per division. Select one
                                        for its cluster/committee breakdown.
                                    </p>
                                </div>
                                <ul className="grid gap-1">
                                    {(() => {
                                        const top = Math.max(
                                            1,
                                            ...stats.divisionCounts.map(
                                                (d) => d.count,
                                            ),
                                        );

                                        return stats.divisionCounts.map(
                                            (div) => (
                                                <li key={div.id}>
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            toggleDivision(
                                                                div.id,
                                                            )
                                                        }
                                                        aria-pressed={
                                                            divisionDetail?.id ===
                                                            div.id
                                                        }
                                                        className={cn(
                                                            'grid w-full gap-1.5 rounded-lg px-3 py-2.5 text-left transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50',
                                                            divisionDetail?.id ===
                                                                div.id &&
                                                                'bg-emerald-50 dark:bg-emerald-500/10',
                                                        )}
                                                    >
                                                        <span className="flex items-baseline justify-between gap-3">
                                                            <span className="truncate text-sm font-medium">
                                                                {div.name}
                                                            </span>
                                                            <span className="text-sm font-semibold tabular-nums">
                                                                {div.count.toLocaleString()}
                                                            </span>
                                                        </span>
                                                        <span
                                                            className="h-1.5 overflow-hidden rounded-full bg-muted"
                                                            aria-hidden="true"
                                                        >
                                                            <span
                                                                className="block h-full rounded-full bg-emerald-600 dark:bg-emerald-500"
                                                                style={{
                                                                    width: `${(div.count / top) * 100}%`,
                                                                }}
                                                            />
                                                        </span>
                                                    </button>
                                                </li>
                                            ),
                                        );
                                    })()}
                                </ul>
                            </Card>

                            <Card className="gap-4 p-4">
                                <div>
                                    <h2 className="text-base font-semibold">
                                        ABC by division
                                    </h2>
                                    <p className="text-sm text-muted-foreground">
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

                                        const sum =
                                            stats.summary.divisionAbc.reduce(
                                                (t, d) =>
                                                    t + toNumber(d.totalAbc),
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
                    </div>
                )}
            </Deferred>

            <Sheet
                open={divisionDetail !== null}
                onOpenChange={(open) => {
                    if (!open && divisionDetail) {
                        toggleDivision(divisionDetail.id);
                    }
                }}
            >
                <SheetContent side="right" className="w-full sm:max-w-sm">
                    <div className="border-b p-4 pr-10">
                        <SheetTitle className="text-base">
                            {divisionDetail?.division}
                        </SheetTitle>
                        <SheetDescription>
                            Cluster/Committee breakdown · {periodLabel}
                        </SheetDescription>
                    </div>
                    <ul className="pmis-scrollbar grid flex-1 content-start gap-2 overflow-y-auto p-4">
                        {divisionDetail?.clusters.length === 0 && (
                            <li className="text-sm text-muted-foreground">
                                No clusters for this period.
                            </li>
                        )}
                        {divisionDetail?.clusters.map((cluster) => (
                            <li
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
                                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-indigo-100 text-sm font-semibold text-indigo-600 tabular-nums dark:bg-indigo-500/20 dark:text-indigo-400">
                                    {cluster.count}
                                </span>
                            </li>
                        ))}
                    </ul>
                </SheetContent>
            </Sheet>
        </>
    );
}
