import { IconHelpCircle as CircleHelp } from '@tabler/icons-react';
import type { Icon as TablerIcon } from '@tabler/icons-react';
import { useState } from 'react';
import type { ReactNode } from 'react';
import {
    Area,
    AreaChart,
    CartesianGrid,
    Cell,
    Pie,
    PieChart,
    ReferenceDot,
    XAxis,
    YAxis,
} from 'recharts';
import { EmptyState } from '@/components/pmis/empty-state';
import { Rings } from '@/components/pmis/rings';
import { Card } from '@/components/ui/card';
import {
    ChartContainer,
    ChartTooltip,
    ChartTooltipContent,
} from '@/components/ui/chart';
import type { ChartConfig } from '@/components/ui/chart';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

export type Count = { name: string; count: number };
export type MonthlyPoint = { month: string; count: number; abc: number };

export const SERIES_COLORS = [
    '#059669',
    '#2563eb',
    '#7c3aed',
    '#d97706',
    '#db2777',
    '#0891b2',
    '#65a30d',
    '#ea580c',
    '#dc2626',
    '#0d9488',
    '#4f46e5',
    '#9333ea',
    '#0ea5e9',
    '#ca8a04',
    '#e11d48',
];

export const toNumber = (formatted: string): number =>
    Number.parseFloat(formatted.replace(/,/g, '')) || 0;

const number = new Intl.NumberFormat('en-PH');
const percent = new Intl.NumberFormat('en-PH', {
    style: 'percent',
    maximumFractionDigits: 0,
});

/**
 * Icon tile and sparkline colours per KPI tone. `featured` is the solid green
 * card; the others stay white with a coloured tile.
 */
const TONES = {
    featured: {
        tile: 'bg-pmis-gold text-pmis-deep',
        spark: 'text-pmis-akapulko',
    },
    brand: {
        tile: 'bg-pmis-band text-pmis-accent',
        spark: 'text-pmis-accent',
    },
    sky: {
        tile: 'bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300',
        spark: 'text-sky-700 dark:text-sky-400',
    },
    amber: {
        tile: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300',
        spark: 'text-amber-700 dark:text-amber-400',
    },
    violet: {
        tile: 'bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300',
        spark: 'text-violet-700 dark:text-violet-400',
    },
} as const;

export type Tone = keyof typeof TONES;

export function SectionHeading({
    title,
    description,
}: {
    title: string;
    description?: string;
}) {
    return (
        <div className="mb-3">
            <h2 className="text-base font-semibold">{title}</h2>
            {description && (
                <p className="text-sm text-muted-foreground">{description}</p>
            )}
        </div>
    );
}

/** The KPI cards, wrapping to as many columns as fit. */
export function KpiStrip({ children }: { children: ReactNode }) {
    return (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(14rem,1fr))] gap-3">
            {children}
        </div>
    );
}

/** One KPI card: icon and label, large figure, supporting line, sparkline. */
export function StatCard({
    label,
    value,
    hint,
    help,
    tone,
    icon: Icon,
    spark,
}: {
    label: string;
    value: string | number;
    hint?: string;
    help?: string;
    tone: Tone;
    icon: TablerIcon;
    /** Optional trend values drawn as a sparkline under the figure. */
    spark?: number[];
}) {
    const featured = tone === 'featured';
    const quiet = featured ? 'text-white/85' : 'text-muted-foreground';

    return (
        <Card
            className={cn(
                'relative min-w-0 gap-1 overflow-hidden p-4',
                featured && 'border-pmis-mid bg-pmis-mid text-white',
            )}
        >
            {featured && (
                <Rings
                    width={200}
                    height={130}
                    cx={180}
                    cy={20}
                    opacity={0.06}
                    className="absolute top-0 right-0"
                />
            )}
            <div className="relative flex items-center gap-2.5">
                <span
                    className={cn(
                        'flex size-8 shrink-0 items-center justify-center rounded-xl',
                        TONES[tone].tile,
                    )}
                >
                    <Icon className="size-4" aria-hidden="true" />
                </span>
                <p
                    title={label}
                    className={cn(
                        'min-w-0 flex-1 truncate text-sm font-medium',
                        quiet,
                    )}
                >
                    {label}
                </p>
                {help && (
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <span className={quiet} aria-label={help}>
                                <CircleHelp
                                    className="size-3.5"
                                    aria-hidden="true"
                                />
                            </span>
                        </TooltipTrigger>
                        <TooltipContent side="top" className="max-w-60">
                            {help}
                        </TooltipContent>
                    </Tooltip>
                )}
            </div>
            <p className="relative mt-1 truncate text-2xl font-semibold tracking-tight tabular-nums">
                {value}
            </p>
            <p className={cn('relative min-h-4 truncate text-xs', quiet)}>
                {hint}
            </p>
            <div className="relative mt-2 h-7">
                {spark && spark.length > 1 && (
                    <Sparkline values={spark} className={TONES[tone].spark} />
                )}
            </div>
        </Card>
    );
}

/** Minimal inline sparkline; decorative, the figures live in the trend card. */
function Sparkline({
    values,
    className,
}: {
    values: number[];
    className?: string;
}) {
    const max = Math.max(...values, 1);
    const min = Math.min(...values, 0);
    const span = max - min || 1;
    const points = values
        .map(
            (v, i) =>
                `${(i / (values.length - 1)) * 100},${
                    28 - ((v - min) / span) * 26
                }`,
        )
        .join(' ');

    return (
        <svg
            viewBox="0 0 100 30"
            preserveAspectRatio="none"
            className={cn('h-7 w-full', className)}
            aria-hidden="true"
        >
            <polygon
                points={`0,30 ${points} 100,30`}
                fill="currentColor"
                fillOpacity="0.16"
            />
            <polyline
                points={points}
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
            />
        </svg>
    );
}

/** A donut with its own legend list, one colour per row. */
export function DonutCard({
    title,
    description,
    data,
    empty,
    stacked = false,
    className,
    action,
}: {
    title: string;
    description: string;
    data: Count[];
    empty: string;
    /** Legend under the donut instead of beside it (narrow columns). */
    stacked?: boolean;
    className?: string;
    /** Rendered at the header's right (e.g. a view switcher). */
    action?: ReactNode;
}) {
    const total = data.reduce((sum, d) => sum + d.count, 0);
    const config: ChartConfig = Object.fromEntries(
        data.map((d, i) => [
            d.name,
            { label: d.name, color: SERIES_COLORS[i % SERIES_COLORS.length] },
        ]),
    );

    return (
        <Card className={cn('gap-4 p-4', className)}>
            <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                    <h2 className="text-base font-semibold">{title}</h2>
                    <p className="text-xs text-muted-foreground">
                        {description}
                    </p>
                </div>
                {action}
            </div>
            {data.length === 0 ? (
                <EmptyState
                    compact
                    title={empty}
                    className="h-56 justify-center"
                />
            ) : (
                <div
                    className={cn(
                        'grid items-center gap-4',
                        !stacked && 'sm:grid-cols-[minmax(0,14rem)_1fr]',
                    )}
                >
                    <div className="relative mx-auto w-full max-w-48">
                        {/* Before the chart, so its tooltip paints on top. */}
                        <div className="absolute inset-0 flex flex-col items-center justify-center">
                            <span className="text-2xl leading-7 font-bold tabular-nums">
                                {number.format(total)}
                            </span>
                            <span className="text-xs text-muted-foreground">
                                total
                            </span>
                        </div>
                        <ChartContainer
                            config={config}
                            className="relative aspect-square h-48 w-full"
                        >
                            <PieChart>
                                <ChartTooltip
                                    content={<ChartTooltipContent hideLabel />}
                                />
                                <Pie
                                    data={data}
                                    dataKey="count"
                                    nameKey="name"
                                    innerRadius="62%"
                                    strokeWidth={2}
                                    isAnimationActive={false}
                                >
                                    {data.map((d, i) => (
                                        <Cell
                                            key={d.name}
                                            fill={
                                                SERIES_COLORS[
                                                    i % SERIES_COLORS.length
                                                ]
                                            }
                                        />
                                    ))}
                                </Pie>
                            </PieChart>
                        </ChartContainer>
                    </div>
                    <ul className="pmis-scrollbar grid max-h-48 gap-0.5 overflow-y-auto pr-1 text-sm">
                        {data.map((d, i) => (
                            <li
                                key={d.name}
                                className="flex items-center gap-2 rounded-md px-2 py-1"
                            >
                                <span
                                    className="size-2.5 shrink-0 rounded-full"
                                    style={{
                                        background:
                                            SERIES_COLORS[
                                                i % SERIES_COLORS.length
                                            ],
                                    }}
                                    aria-hidden="true"
                                />
                                <span className="min-w-0 flex-1 truncate">
                                    {d.name}
                                </span>
                                <span className="font-semibold tabular-nums">
                                    {number.format(d.count)}
                                </span>
                                <span className="w-9 text-right text-xs text-muted-foreground tabular-nums">
                                    {total > 0
                                        ? percent.format(d.count / total)
                                        : ''}
                                </span>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </Card>
    );
}

export type Breakdown = {
    key: string;
    tab: string;
    title: string;
    description: string;
    data: Count[];
    empty: string;
};

/** One donut card that switches between several breakdowns. */
export function BreakdownCard({
    views,
    className,
}: {
    views: Breakdown[];
    className?: string;
}) {
    const [key, setKey] = useState(views[0]?.key);
    const view = views.find((v) => v.key === key) ?? views[0];

    if (!view) {
        return null;
    }

    return (
        <DonutCard
            className={className}
            title={view.title}
            description={view.description}
            data={view.data}
            empty={view.empty}
            stacked
            action={
                <ToggleGroup
                    type="single"
                    variant="outline"
                    size="sm"
                    value={view.key}
                    onValueChange={(v) => v && setKey(v)}
                    aria-label="Breakdown"
                >
                    {views.map((v) => (
                        <ToggleGroupItem key={v.key} value={v.key}>
                            {v.tab}
                        </ToggleGroupItem>
                    ))}
                </ToggleGroup>
            }
        />
    );
}

const monthLabel = (ym: string, withYear: boolean): string =>
    new Date(`${ym}-01T00:00:00`).toLocaleString('en-PH', {
        month: 'short',
        ...(withYear ? { year: '2-digit' } : {}),
    });

const config = {
    count: { label: 'PRs received', color: 'var(--pmis-accent)' },
    abc: { label: 'ABC', color: 'var(--chart-series-2)' },
} satisfies ChartConfig;

const compact = new Intl.NumberFormat('en-PH', {
    notation: 'compact',
    maximumFractionDigits: 1,
});

/**
 * PRs received per month, as ddms' activity chart: totals at the top right,
 * a line on the chart tokens, a crosshair tooltip and an sr-only table.
 */
export function TrendCard({
    data,
    withYear,
    className,
}: {
    data: MonthlyPoint[];
    withYear: boolean;
    className?: string;
}) {
    const [metric, setMetric] = useState<'count' | 'abc'>('count');
    // The highest month gets a dot and its figure; the first one on a tie.
    const peak = data.reduce<MonthlyPoint | undefined>(
        (best, m) => (m[metric] > (best?.[metric] ?? 0) ? m : best),
        undefined,
    );
    const totals = data.reduce(
        (sum, m) => ({ count: sum.count + m.count, abc: sum.abc + m.abc }),
        { count: 0, abc: 0 },
    );

    return (
        <Card className={cn('gap-4 p-4', className)}>
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h2 className="text-base font-semibold">
                        PRs received per month
                    </h2>
                    <p className="text-xs text-muted-foreground">
                        By date received
                    </p>
                    <ToggleGroup
                        type="single"
                        variant="outline"
                        size="sm"
                        value={metric}
                        onValueChange={(v) =>
                            v && setMetric(v as 'count' | 'abc')
                        }
                        aria-label="Trend metric"
                        className="mt-2"
                    >
                        <ToggleGroupItem value="count">PRs</ToggleGroupItem>
                        <ToggleGroupItem value="abc">ABC</ToggleGroupItem>
                    </ToggleGroup>
                </div>
                <dl className="flex gap-5 text-right">
                    <div>
                        <dt className="text-xs text-muted-foreground">PRs</dt>
                        <dd className="text-base font-semibold tabular-nums">
                            {number.format(totals.count)}
                        </dd>
                    </div>
                    <div>
                        <dt className="text-xs text-muted-foreground">ABC</dt>
                        <dd className="text-base font-semibold tabular-nums">
                            ₱{compact.format(totals.abc)}
                        </dd>
                    </div>
                </dl>
            </div>

            {data.length === 0 ? (
                <EmptyState
                    compact
                    title="No PRs received in this period"
                    className="h-56 justify-center"
                />
            ) : (
                <>
                    <ChartContainer
                        config={config}
                        className="aspect-auto h-60 w-full"
                        aria-hidden="true"
                    >
                        <AreaChart
                            data={data}
                            margin={{ top: 24, right: 32, bottom: 0, left: 0 }}
                        >
                            <CartesianGrid
                                vertical={false}
                                stroke="var(--chart-grid)"
                            />
                            <XAxis
                                dataKey="month"
                                tickLine={false}
                                axisLine={{ stroke: 'var(--chart-grid)' }}
                                tickMargin={8}
                                minTickGap={28}
                                tickFormatter={(m: string) =>
                                    monthLabel(m, withYear)
                                }
                                tick={{ fill: 'var(--chart-axis)' }}
                            />
                            <YAxis
                                tickLine={false}
                                axisLine={false}
                                width={metric === 'abc' ? 56 : 40}
                                allowDecimals={false}
                                tickFormatter={(v: number) =>
                                    metric === 'abc'
                                        ? `₱${compact.format(v)}`
                                        : String(v)
                                }
                                tick={{ fill: 'var(--chart-axis)' }}
                            />
                            <ChartTooltip
                                cursor={{
                                    stroke: 'var(--chart-axis)',
                                    strokeDasharray: '3 3',
                                }}
                                content={({ active, payload }) => {
                                    const row = payload?.[0]?.payload as
                                        | MonthlyPoint
                                        | undefined;

                                    if (!active || !row) {
                                        return null;
                                    }

                                    return (
                                        <div className="grid min-w-32 gap-1 rounded-lg border bg-background px-2.5 py-1.5 text-xs shadow-md">
                                            <p className="font-medium">
                                                {monthLabel(row.month, true)}
                                            </p>
                                            <p className="flex justify-between gap-4 tabular-nums">
                                                <span className="text-muted-foreground">
                                                    PRs
                                                </span>
                                                {number.format(row.count)}
                                            </p>
                                            <p className="flex justify-between gap-4 tabular-nums">
                                                <span className="text-muted-foreground">
                                                    ABC
                                                </span>
                                                ₱
                                                {number.format(
                                                    Math.round(row.abc),
                                                )}
                                            </p>
                                        </div>
                                    );
                                }}
                            />
                            <Area
                                key={metric}
                                dataKey={metric}
                                type="monotone"
                                stroke={`var(--color-${metric})`}
                                strokeWidth={2}
                                fill={`var(--color-${metric})`}
                                fillOpacity={0.13}
                                dot={false}
                                activeDot={{
                                    r: 4,
                                    strokeWidth: 2,
                                    stroke: 'var(--background)',
                                }}
                                isAnimationActive={false}
                            />
                            {peak && (
                                <ReferenceDot
                                    x={peak.month}
                                    y={peak[metric]}
                                    r={5}
                                    fill={`var(--color-${metric})`}
                                    stroke="var(--card)"
                                    strokeWidth={2}
                                    label={{
                                        value:
                                            metric === 'abc'
                                                ? `₱${compact.format(peak.abc)}`
                                                : number.format(peak.count),
                                        position: 'top',
                                        fill: 'var(--foreground)',
                                        fontSize: 12,
                                        fontWeight: 700,
                                    }}
                                />
                            )}
                        </AreaChart>
                    </ChartContainer>

                    <table className="sr-only">
                        <caption>PRs received per month</caption>
                        <thead>
                            <tr>
                                <th scope="col">Month</th>
                                <th scope="col">PRs</th>
                                <th scope="col">ABC</th>
                            </tr>
                        </thead>
                        <tbody>
                            {data.map((m) => (
                                <tr key={m.month}>
                                    <th scope="row">
                                        {monthLabel(m.month, true)}
                                    </th>
                                    <td>{m.count}</td>
                                    <td>{Math.round(m.abc)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </>
            )}
        </Card>
    );
}

/**
 * A ddms "deadline breakdown" row: label, figure, share and a bar on a
 * shared scale.
 */
export function BarRow({
    label,
    value,
    max,
    share,
    right,
    title,
    leading,
}: {
    label: string;
    value: number;
    max: number;
    /** 0-1; omitted = no percentage column. */
    share?: number;
    right?: string;
    title?: string;
    /** Shown left of the label and bar. */
    leading?: ReactNode;
}) {
    return (
        <li
            title={title}
            className="flex items-center gap-2.5 rounded-md px-2 py-2"
        >
            {leading}
            <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-sm">
                    <span className="truncate font-medium">{label}</span>
                    <span className="ml-auto font-semibold whitespace-nowrap tabular-nums">
                        {right ?? number.format(value)}
                    </span>
                    {share !== undefined && (
                        <span className="w-9 text-right text-xs text-muted-foreground tabular-nums">
                            {percent.format(share)}
                        </span>
                    )}
                </div>
                <div
                    className="mt-1.5 h-2 overflow-hidden rounded-full bg-pmis-head-foreground/10"
                    aria-hidden="true"
                >
                    <div
                        className="h-full rounded-full bg-pmis-accent"
                        style={{
                            width: `${(value / Math.max(1, max)) * 100}%`,
                        }}
                    />
                </div>
            </div>
        </li>
    );
}
