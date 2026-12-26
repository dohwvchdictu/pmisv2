import { Deferred, Head, router } from '@inertiajs/react';
import {
    IconBriefcase,
    IconBuilding as Building2,
    IconCalendar as Calendar,
    IconClipboardList,
    IconClock as Clock,
    IconCurrencyPeso,
    IconFilter as Funnel,
    IconPackage,
    IconRotate as RotateCcw,
    IconTools,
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

const CATEGORY_STYLES = [
    { tone: 'sky', icon: IconPackage },
    { tone: 'amber', icon: IconTools },
    { tone: 'violet', icon: IconBriefcase },
] as const;

/**
 * Picked from the abbreviation's last letter ("CAT A", "CAT B"), not the card's
 * position: the cards are ordered by count, so a filter can swap them.
 */
function categoryStyle(abbreviation: string) {
    const letter = abbreviation
        .toUpperCase()
        .charCodeAt(abbreviation.length - 1);
    const index = (((letter - 65) % 3) + 3) % 3;

    return CATEGORY_STYLES[index] ?? CATEGORY_STYLES[0];
}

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

/** Soft square colours, one per division. */
const DIVISION_COLORS = [
    'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300',
    'bg-blue-100 text-blue-800 dark:bg-blue-500/20 dark:text-blue-300',
    'bg-orange-100 text-orange-800 dark:bg-orange-500/20 dark:text-orange-300',
    'bg-violet-100 text-violet-800 dark:bg-violet-500/20 dark:text-violet-300',
    'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300',
    'bg-cyan-100 text-cyan-800 dark:bg-cyan-500/20 dark:text-cyan-300',
];

/**
 * Two letters from the abbreviation ("LHSD" -> "LH", "RD/ARD" -> "RD"), or
 * the first letters of the name's words when there is none.
 */
function divisionInitials(abbreviation: string, name: string): string {
    const letters = abbreviation.replace(/[^\p{L}\p{N}]/gu, '');

    return (
        letters ||
        name
            .trim()
            .split(/\s+/)
            .map((word) => word[0])
            .join('')
    )
        .slice(0, 2)
        .toUpperCase();
}

/** Decorative: the division is always named beside it. */
function DivisionSquare({
    initials,
    color,
}: {
    initials: string;
    color: string | undefined;
}) {
    return (
        <span
            aria-hidden="true"
            className={cn(
                'flex size-7.5 shrink-0 items-center justify-center rounded-lg text-xs font-bold',
                color ?? 'bg-muted text-muted-foreground',
            )}
        >
            {initials}
        </span>
    );
}

function DashboardSkeleton() {
    return (
        <div className="space-y-4" aria-hidden="true">
            <KpiStrip>
                {Array.from({ length: 4 }, (_, i) => {
                    // The first card is the solid green one.
                    const bar = i === 0 ? 'bg-white/15' : undefined;

                    return (
                        <Card
                            key={i}
                            className={cn(
                                'gap-2 p-4',
                                i === 0 && 'border-pmis-mid bg-pmis-mid',
                            )}
                        >
                            <div className="flex items-center gap-2.5">
                                <Skeleton
                                    className={cn('size-8 rounded-xl', bar)}
                                />
                                <Skeleton className={cn('h-4 w-28', bar)} />
                            </div>
                            <Skeleton className={cn('h-8 w-32', bar)} />
                            <Skeleton className={cn('h-3 w-24', bar)} />
                            <Skeleton className={cn('mt-2 h-7 w-full', bar)} />
                        </Card>
                    );
                })}
            </KpiStrip>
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

    // Coloured by place among all divisions (the list no filter changes), so a
    // division keeps its colour in both cards and under any filter.
    const colorByLabel = new Map(
        [...divisions]
            .sort((a, b) => a.id - b.id)
            .map((d, i) => [
                d.label,
                DIVISION_COLORS[i % DIVISION_COLORS.length],
            ]),
    );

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
                                tone="featured"
                                icon={IconClipboardList}
                                spark={stats.monthly.map((m) => m.count)}
                                help="PRs received in this period, for the selected division."
                            />
                            <StatCard
                                label="Total ABC"
                                value={`₱${compactPeso.format(toNumber(stats.summary.totalAbc))}`}
                                hint={`₱${stats.summary.totalAbc}`}
                                tone="indigo"
                                icon={IconCurrencyPeso}
                                spark={stats.monthly.map((m) => m.abc)}
                                help="Total approved budget for the contract (ABC) of those PRs."
                            />
                            {stats.summary.bacCategories.map((bac) => (
                                <StatCard
                                    key={bac.name + bac.fullName}
                                    label={bac.fullName}
                                    value={bac.count.toLocaleString()}
                                    hint={`ABC ₱${bac.totalAbc}`}
                                    {...categoryStyle(bac.name)}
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
                                <ul className="grid grid-cols-1 gap-1">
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
                                                            'flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50',
                                                            divisionDetail?.id ===
                                                                div.id &&
                                                                'bg-emerald-50 dark:bg-emerald-500/10',
                                                        )}
                                                    >
                                                        <DivisionSquare
                                                            initials={divisionInitials(
                                                                div.division,
                                                                div.name,
                                                            )}
                                                            color={colorByLabel.get(
                                                                div.division ||
                                                                    div.name,
                                                            )}
                                                        />
                                                        <span className="grid min-w-0 flex-1 grid-cols-1 gap-1.5">
                                                            <span className="flex items-baseline justify-between gap-3">
                                                                <span
                                                                    title={div.name.trim()}
                                                                    className="truncate text-sm font-medium"
                                                                >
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
                                <ul className="pmis-scrollbar grid max-h-96 grid-cols-1 gap-1 overflow-y-auto pr-1">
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
                                                    leading={
                                                        <DivisionSquare
                                                            initials={divisionInitials(
                                                                div.abbreviation,
                                                                div.fullName,
                                                            )}
                                                            color={colorByLabel.get(
                                                                div.abbreviation ||
                                                                    div.fullName,
                                                            )}
                                                        />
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
