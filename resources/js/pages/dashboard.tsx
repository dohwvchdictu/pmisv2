import { Deferred, Head, router } from '@inertiajs/react';
import type { ReactNode } from 'react';
import { DoughnutChart } from '@/components/pmis/doughnut-chart';
import type { DoughnutDatum } from '@/components/pmis/doughnut-chart';
import { dashboard } from '@/routes';

/*
 * PMIS v1 dashboard (resources/views/livewire/home-page.blade.php), same
 * filters, cards, division drill-down and charts. Data: App\Support\HomeDashboard.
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
    categoryCounts: DoughnutDatum[];
    fundSourceCounts: DoughnutDatum[];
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

const CATEGORY_COLORS = [
    '#10B981',
    '#3B82F6',
    '#8B5CF6',
    '#F59E0B',
    '#EC4899',
    '#06B6D4',
    '#84CC16',
    '#F97316',
    '#EF4444',
    '#14B8A6',
    '#F43F5E',
    '#6366F1',
    '#A855F7',
    '#22D3EE',
    '#FACC15',
];
const FUND_SOURCE_COLORS = [
    '#8B5CF6',
    '#A78BFA',
    '#C4B5FD',
    '#7C3AED',
    '#6D28D9',
    '#DDD6FE',
    '#5B21B6',
    '#4C1D95',
    '#EDE9FE',
    '#F5F3FF',
];

const CARD =
    'rounded-2xl border border-gray-100 bg-white p-6 shadow-xl dark:border-neutral-700 dark:bg-neutral-700';
const FILTER_SELECT =
    'w-full cursor-pointer appearance-none rounded-xl border-2 border-gray-200 bg-gray-50 py-2.5 pr-9 pl-10 text-sm font-semibold text-gray-700 transition-all dark:border-neutral-600 dark:bg-neutral-800 dark:text-gray-100';

function Outline({
    d,
    className,
}: {
    d: string | string[];
    className: string;
}) {
    return (
        <svg
            className={className}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            aria-hidden="true"
        >
            {(Array.isArray(d) ? d : [d]).map((path) => (
                <path
                    key={path}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d={path}
                />
            ))}
        </svg>
    );
}

const CHEVRON = 'M19 9l-7 7-7-7';

/** Static class names per card tone (Tailwind cannot see built strings). */
const TONES = {
    blue: { box: 'bg-blue-500/10', icon: 'text-blue-600 dark:text-blue-400' },
    purple: {
        box: 'bg-purple-500/10',
        icon: 'text-purple-600 dark:text-purple-400',
    },
    emerald: {
        box: 'bg-emerald-500/10',
        icon: 'text-emerald-600 dark:text-emerald-400',
    },
    orange: {
        box: 'bg-orange-500/10',
        icon: 'text-orange-600 dark:text-orange-400',
    },
    violet: {
        box: 'bg-violet-500/10',
        icon: 'text-violet-600 dark:text-violet-400',
    },
} as const;

function FilterSelect({
    icon,
    iconClass,
    wrapperClass,
    selectClass,
    focusClass,
    label,
    value,
    disabled = false,
    onChange,
    children,
}: {
    icon: string;
    iconClass: string;
    wrapperClass: string;
    selectClass: string;
    focusClass: string;
    label: string;
    value: string;
    disabled?: boolean;
    onChange: (value: string) => void;
    children: ReactNode;
}) {
    return (
        <div className={`relative flex-1 sm:flex-none ${wrapperClass}`}>
            <span
                className={`pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 ${iconClass}`}
            >
                <Outline d={icon} className="h-5 w-5" />
            </span>
            <select
                aria-label={label}
                value={value}
                disabled={disabled}
                onChange={(e) => onChange(e.target.value)}
                className={`${FILTER_SELECT} ${selectClass} ${focusClass} disabled:cursor-not-allowed disabled:opacity-50`}
            >
                {children}
            </select>
            <span className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3 text-gray-400">
                <Outline d={CHEVRON} className="h-4 w-4" />
            </span>
        </div>
    );
}

function CardTitle({
    icon,
    tone,
    title,
    large = false,
}: {
    icon: string | string[];
    tone: keyof typeof TONES;
    title: string;
    large?: boolean;
}) {
    return (
        <div className={`flex items-center gap-3 ${large ? 'mb-6' : 'mb-5'}`}>
            <div className={`rounded-xl p-3 ${TONES[tone].box}`}>
                <Outline d={icon} className={`h-6 w-6 ${TONES[tone].icon}`} />
            </div>
            <h3
                className={`${large ? 'text-xl' : 'text-lg'} font-bold text-gray-800 dark:text-gray-100`}
            >
                {title}
            </h3>
        </div>
    );
}

/** v1 home-page-skeleton.blade.php, shown while the figures load. */
function Skeleton() {
    return (
        <div className="animate-pulse space-y-6">
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
                <div className="h-48 rounded-2xl bg-emerald-200 dark:bg-emerald-900/40" />
                <div className="h-48 rounded-2xl bg-gray-200 dark:bg-neutral-700" />
                <div className="h-48 rounded-2xl bg-gray-200 dark:bg-neutral-700" />
            </div>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
                <div className="h-64 rounded-2xl bg-white dark:bg-neutral-700" />
                <div className="h-64 rounded-2xl bg-white dark:bg-neutral-700" />
                <div className="h-64 rounded-2xl bg-white dark:bg-neutral-700" />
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

    return (
        <>
            <Head title="WVCHD PMIS" />

            <div className="space-y-6">
                {/* Filters */}
                <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-xl dark:border-neutral-700 dark:bg-neutral-700">
                    <div className="flex flex-wrap items-center gap-3">
                        <div className="rounded-xl bg-emerald-500/10 p-2.5">
                            <Outline
                                d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2a1 1 0 01-.293.707L15 13.414V19a1 1 0 01-.293.707l-2 2A1 1 0 0111 21v-7.586L3.293 6.707A1 1 0 013 6V4z"
                                className="h-5 w-5 text-emerald-600 dark:text-emerald-400"
                            />
                        </div>

                        <FilterSelect
                            label="Filter by year"
                            icon="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
                            iconClass="text-emerald-600 dark:text-emerald-400"
                            wrapperClass="min-w-[9rem]"
                            selectClass="sm:min-w-[10rem]"
                            focusClass="hover:border-emerald-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/30"
                            value={filters.selectedYear}
                            onChange={(selectedYear) => visit({ selectedYear })}
                        >
                            <option value="all">All Years</option>
                            {availableYears.map((year) => (
                                <option key={year} value={year}>
                                    {year}
                                </option>
                            ))}
                        </FilterSelect>

                        <FilterSelect
                            label="Filter by quarter"
                            icon="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                            iconClass="text-amber-600 dark:text-amber-400"
                            wrapperClass="min-w-[9rem]"
                            selectClass="sm:min-w-[10rem]"
                            focusClass="hover:border-amber-400 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/30"
                            value={filters.selectedQuarter}
                            disabled={filters.selectedYear === 'all'}
                            onChange={(selectedQuarter) =>
                                visit({ selectedQuarter })
                            }
                        >
                            <option value="all">All Quarters</option>
                            <option value="1">1st Quarter</option>
                            <option value="2">2nd Quarter</option>
                            <option value="3">3rd Quarter</option>
                            <option value="4">4th Quarter</option>
                        </FilterSelect>

                        <FilterSelect
                            label="Filter by division"
                            icon="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"
                            iconClass="text-purple-600 dark:text-purple-400"
                            wrapperClass="min-w-[10rem]"
                            selectClass="sm:min-w-[13rem]"
                            focusClass="hover:border-purple-400 focus:border-purple-500 focus:ring-2 focus:ring-purple-500/30"
                            value={filters.selectedDivision}
                            onChange={(selectedDivision) =>
                                visit({ selectedDivision })
                            }
                        >
                            <option value="all">All Divisions</option>
                            {divisions.map((division) => (
                                <option
                                    key={division.id}
                                    value={String(division.id)}
                                >
                                    {division.label}
                                </option>
                            ))}
                        </FilterSelect>
                    </div>
                </div>

                <Deferred data="stats" fallback={<Skeleton />}>
                    {stats && (
                        <>
                            {/* Hero summary */}
                            <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
                                <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-500 to-emerald-600 p-6 text-white shadow-xl">
                                    <div className="absolute top-0 right-0 -mt-16 -mr-16 h-32 w-32 rounded-full bg-white/10" />
                                    <div className="absolute bottom-0 left-0 -mb-12 -ml-12 h-24 w-24 rounded-full bg-white/5" />
                                    <div className="relative z-10">
                                        <div className="mb-4 flex items-center gap-3">
                                            <div className="rounded-xl bg-white/20 p-3 backdrop-blur-sm">
                                                <Outline
                                                    d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                                                    className="h-6 w-6"
                                                />
                                            </div>
                                            <h3 className="text-lg font-semibold opacity-90">
                                                Total Procurements
                                            </h3>
                                        </div>
                                        <div className="flex items-end justify-between">
                                            <div>
                                                <p className="mb-2 text-6xl font-bold">
                                                    {stats.summary.total}
                                                </p>
                                                <p className="text-sm opacity-80">
                                                    Total Procurements
                                                </p>
                                            </div>
                                        </div>
                                        <div className="mt-6 border-t border-white/20 pt-6">
                                            <p className="mb-2 text-sm opacity-80">
                                                Total ABC Value
                                            </p>
                                            <p className="text-3xl font-bold">
                                                ₱{stats.summary.totalAbc}
                                            </p>
                                        </div>
                                    </div>
                                </div>

                                <div className={CARD}>
                                    <CardTitle
                                        tone="blue"
                                        title="BAC Categories"
                                        icon="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"
                                    />
                                    <div className="pmis-scrollbar max-h-80 space-y-3 overflow-y-auto pr-2">
                                        {stats.summary.bacCategories.map(
                                            (bac) => (
                                                <div
                                                    key={
                                                        bac.name + bac.fullName
                                                    }
                                                    className="group rounded-xl border border-gray-100 bg-gradient-to-r from-gray-50 to-white p-4 transition-all duration-300 hover:shadow-md dark:border-neutral-600 dark:from-neutral-800 dark:to-neutral-800"
                                                >
                                                    <div className="mb-2 flex items-center justify-between">
                                                        <span className="flex-1 pr-3 text-sm font-semibold text-gray-700 dark:text-gray-200">
                                                            {bac.fullName}
                                                        </span>
                                                        <span className="min-w-[3rem] rounded-lg bg-blue-500 px-3 py-1 text-center text-sm font-bold text-white">
                                                            {bac.count}
                                                        </span>
                                                    </div>
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-xs text-gray-500 dark:text-gray-400">
                                                            ABC:
                                                        </span>
                                                        <span className="text-lg font-bold text-blue-600 dark:text-blue-400">
                                                            ₱{bac.totalAbc}
                                                        </span>
                                                    </div>
                                                </div>
                                            ),
                                        )}
                                    </div>
                                </div>

                                <div className={CARD}>
                                    <CardTitle
                                        tone="purple"
                                        title="Division Breakdown"
                                        icon="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"
                                    />
                                    <div className="pmis-scrollbar max-h-80 space-y-2 overflow-y-auto pr-2">
                                        {stats.summary.divisionAbc.map(
                                            (div) => (
                                                <div
                                                    key={
                                                        div.abbreviation +
                                                        div.fullName
                                                    }
                                                    className="flex items-center justify-between rounded-lg border border-purple-100 bg-gradient-to-r from-purple-50 to-white px-4 py-3 transition-all hover:shadow-sm dark:border-neutral-600 dark:from-neutral-800 dark:to-neutral-800"
                                                >
                                                    <span className="max-w-[60%] truncate text-sm font-semibold text-gray-700 dark:text-gray-200">
                                                        {div.abbreviation}
                                                    </span>
                                                    <span className="text-base font-bold whitespace-nowrap text-purple-600 dark:text-purple-400">
                                                        ₱{div.totalAbc}
                                                    </span>
                                                </div>
                                            ),
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Divisions overview */}
                            <div className={CARD}>
                                <CardTitle
                                    tone="emerald"
                                    title="Divisions Overview"
                                    large
                                    icon="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
                                />
                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
                                    {stats.divisionCounts.map((div) => (
                                        <div
                                            key={div.id}
                                            role="button"
                                            tabIndex={0}
                                            onClick={() =>
                                                toggleDivision(div.id)
                                            }
                                            onKeyDown={(e) => {
                                                if (
                                                    e.key === 'Enter' ||
                                                    e.key === ' '
                                                ) {
                                                    e.preventDefault();
                                                    toggleDivision(div.id);
                                                }
                                            }}
                                            className="group relative cursor-pointer rounded-xl border-2 border-gray-200 bg-gradient-to-br from-gray-50 to-white p-5 transition-all duration-300 hover:border-emerald-500 hover:shadow-lg dark:border-neutral-600 dark:from-neutral-800 dark:to-neutral-800 dark:hover:border-emerald-500"
                                        >
                                            <div className="absolute top-3 right-3 opacity-0 transition-opacity group-hover:opacity-100">
                                                <Outline
                                                    d="M9 5l7 7-7 7"
                                                    className="h-5 w-5 text-emerald-600 dark:text-emerald-400"
                                                />
                                            </div>
                                            <div className="flex items-start gap-4">
                                                <div className="flex-shrink-0">
                                                    <div className="flex h-16 w-16 transform items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-emerald-600 shadow-lg transition-all duration-300 group-hover:scale-110 group-hover:rotate-3">
                                                        <span className="text-2xl font-bold text-white">
                                                            {div.count}
                                                        </span>
                                                    </div>
                                                </div>
                                                <div className="mt-1 min-w-0 flex-1">
                                                    <p className="line-clamp-3 text-sm leading-tight font-bold text-gray-800 dark:text-gray-100">
                                                        {div.name}
                                                    </p>
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* Cluster/committee breakdown for the clicked division */}
                            {divisionDetail && (
                                <div className={`${CARD} pmis-fade-in`}>
                                    <div className="mb-6 flex items-center justify-between">
                                        <div className="flex items-center gap-3">
                                            <div className="rounded-xl bg-indigo-500/10 p-3">
                                                <Outline
                                                    d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"
                                                    className="h-6 w-6 text-indigo-600 dark:text-indigo-400"
                                                />
                                            </div>
                                            <div>
                                                <h3 className="text-xl font-bold text-gray-800 dark:text-gray-100">
                                                    {divisionDetail.division}
                                                </h3>
                                                <p className="text-sm text-gray-500 dark:text-gray-400">
                                                    Cluster/Committee Breakdown
                                                </p>
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            aria-label="Close"
                                            onClick={() =>
                                                toggleDivision(
                                                    divisionDetail.id,
                                                )
                                            }
                                            className="rounded-lg p-2 transition-colors hover:bg-gray-100 dark:hover:bg-neutral-700"
                                        >
                                            <Outline
                                                d="M6 18L18 6M6 6l12 12"
                                                className="h-6 w-6 text-gray-500 dark:text-gray-400"
                                            />
                                        </button>
                                    </div>
                                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                                        {divisionDetail.clusters.map(
                                            (cluster) => (
                                                <div
                                                    key={cluster.name}
                                                    className="rounded-xl border-2 border-indigo-100 bg-gradient-to-br from-indigo-50 to-white p-5 transition-all hover:border-indigo-500 hover:shadow-md dark:border-neutral-600 dark:from-neutral-700 dark:to-neutral-700"
                                                >
                                                    <div className="mb-3 flex items-start justify-between">
                                                        <p className="line-clamp-2 flex-1 pr-3 text-sm font-bold text-gray-800 dark:text-gray-100">
                                                            {cluster.name}
                                                        </p>
                                                        <span className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-indigo-600 text-lg font-bold text-white shadow-md">
                                                            {cluster.count}
                                                        </span>
                                                    </div>
                                                    <div className="border-t border-indigo-200 pt-3 dark:border-neutral-600">
                                                        <div className="flex items-center gap-2">
                                                            <Outline
                                                                d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1"
                                                                className="h-4 w-4 flex-shrink-0 text-purple-500"
                                                            />
                                                            <span className="text-xs text-gray-600 dark:text-gray-400">
                                                                ABC:
                                                            </span>
                                                            <span className="truncate text-sm font-bold text-purple-600 dark:text-purple-400">
                                                                ₱
                                                                {
                                                                    cluster.totalAbc
                                                                }
                                                            </span>
                                                        </div>
                                                    </div>
                                                </div>
                                            ),
                                        )}
                                    </div>
                                </div>
                            )}

                            {/* Category & fund source charts */}
                            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
                                <div className={CARD}>
                                    <CardTitle
                                        tone="orange"
                                        title="Procurement by Category"
                                        large
                                        icon={[
                                            'M11 3.055A9.001 9.001 0 1020.945 13H11V3.055z',
                                            'M20.488 9H15V3.512A9.025 9.025 0 0120.488 9z',
                                        ]}
                                    />
                                    <div className="h-80">
                                        {stats.categoryCounts.length > 0 ? (
                                            <DoughnutChart
                                                data={stats.categoryCounts}
                                                colors={CATEGORY_COLORS}
                                            />
                                        ) : (
                                            <div className="flex h-80 items-center justify-center">
                                                <p className="text-gray-400 dark:text-gray-500">
                                                    No category data available
                                                </p>
                                            </div>
                                        )}
                                    </div>
                                </div>
                                <div className={CARD}>
                                    <CardTitle
                                        tone="violet"
                                        title="Procurement by Fund Source"
                                        large
                                        icon="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1"
                                    />
                                    <div className="h-80">
                                        {stats.fundSourceCounts.length > 0 ? (
                                            <DoughnutChart
                                                data={stats.fundSourceCounts}
                                                colors={FUND_SOURCE_COLORS}
                                            />
                                        ) : (
                                            <div className="flex h-80 items-center justify-center">
                                                <p className="text-gray-400 dark:text-gray-500">
                                                    No fund source data
                                                    available
                                                </p>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </>
                    )}
                </Deferred>
            </div>
        </>
    );
}
