import type { Icon } from '@phosphor-icons/react';
import { CircleHelp } from 'lucide-react';
import {
    CartesianGrid,
    Cell,
    Line,
    LineChart,
    Pie,
    PieChart,
    XAxis,
    YAxis,
} from 'recharts';
import { Card } from '@/components/ui/card';
import {
    ChartContainer,
    ChartTooltip,
    ChartTooltipContent,
} from '@/components/ui/chart';
import type { ChartConfig } from '@/components/ui/chart';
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
 * Card accents as in ddms: the label takes the 700 shade (small uppercase
 * text needs the contrast), the icon tile a soft tint.
 */
const TONES = {
    emerald: {
        label: 'text-emerald-700 dark:text-emerald-400',
        tile: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-400',
    },
    indigo: {
        label: 'text-indigo-700 dark:text-indigo-400',
        tile: 'bg-indigo-100 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-400',
    },
    sky: {
        label: 'text-sky-700 dark:text-sky-400',
        tile: 'bg-sky-100 text-sky-600 dark:bg-sky-500/20 dark:text-sky-400',
    },
} as const;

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

/** A figure card: coloured uppercase label, help tooltip, icon tile. */
export function StatCard({
    label,
    value,
    hint,
    help,
    icon: IconComponent,
    tone,
}: {
    label: string;
    value: string | number;
    hint?: string;
    help?: string;
    icon: Icon;
    tone: keyof typeof TONES;
}) {
    return (
        <Card className="h-full gap-3 p-4">
            <div className="flex items-center justify-between gap-2">
                <p
                    className={cn(
                        'truncate text-xs font-medium tracking-wide uppercase',
                        TONES[tone].label,
                    )}
                >
                    {label}
                </p>
                {help && (
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <span
                                className="text-muted-foreground"
                                aria-label={help}
                            >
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
            <div className="flex items-center justify-between gap-3">
                <p className="truncate text-2xl font-semibold tabular-nums">
                    {value}
                </p>
                <span
                    className={cn(
                        'flex size-10 shrink-0 items-center justify-center rounded-lg',
                        TONES[tone].tile,
                    )}
                >
                    <IconComponent
                        weight="fill"
                        className="size-5"
                        aria-hidden="true"
                    />
                </span>
            </div>
            {hint && (
                <p className="truncate text-xs text-muted-foreground">{hint}</p>
            )}
        </Card>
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
}: {
    title: string;
    description: string;
    data: Count[];
    empty: string;
    /** Legend under the donut instead of beside it (narrow columns). */
    stacked?: boolean;
    className?: string;
}) {
    const total = data.reduce((sum, d) => sum + d.count, 0);
    const config: ChartConfig = Object.fromEntries(
        data.map((d, i) => [
            d.name,
            { label: d.name, color: SERIES_COLORS[i % SERIES_COLORS.length] },
        ]),
    );

    return (
        <Card className={cn('gap-4 p-5', className)}>
            <div>
                <h2 className="text-sm font-semibold">{title}</h2>
                <p className="text-xs text-muted-foreground">{description}</p>
            </div>
            {data.length === 0 ? (
                <p className="flex h-64 items-center justify-center text-sm text-muted-foreground">
                    {empty}
                </p>
            ) : (
                <div
                    className={cn(
                        'grid items-center gap-4',
                        !stacked && 'sm:grid-cols-[minmax(0,14rem)_1fr]',
                    )}
                >
                    <ChartContainer
                        config={config}
                        className="mx-auto aspect-square h-56 w-full max-w-56"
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
                    <ul className="pmis-scrollbar grid max-h-56 gap-0.5 overflow-y-auto pr-1 text-sm">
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

const monthLabel = (ym: string, withYear: boolean): string =>
    new Date(`${ym}-01T00:00:00`).toLocaleString('en-PH', {
        month: 'short',
        ...(withYear ? { year: '2-digit' } : {}),
    });

const config = {
    count: { label: 'PRs received', color: 'var(--chart-series-1)' },
} satisfies ChartConfig;

/**
 * PRs received per month, as ddms' activity chart: totals at the top right,
 * a line on the chart tokens, a crosshair tooltip and an sr-only table.
 */
export function TrendCard({
    data,
    withYear,
}: {
    data: MonthlyPoint[];
    withYear: boolean;
}) {
    const totals = data.reduce(
        (sum, m) => ({ count: sum.count + m.count, abc: sum.abc + m.abc }),
        { count: 0, abc: 0 },
    );

    return (
        <Card className="gap-4 p-5 lg:col-span-2">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h2 className="text-sm font-semibold">
                        PRs received per month
                    </h2>
                    <p className="text-xs text-muted-foreground">
                        By date received
                    </p>
                </div>
                <dl className="flex gap-5 text-right">
                    <div>
                        <dt className="text-xs text-muted-foreground">PRs</dt>
                        <dd className="text-lg font-semibold tabular-nums">
                            {number.format(totals.count)}
                        </dd>
                    </div>
                    <div>
                        <dt className="text-xs text-muted-foreground">ABC</dt>
                        <dd className="text-lg font-semibold tabular-nums">
                            ₱
                            {new Intl.NumberFormat('en-PH', {
                                notation: 'compact',
                                maximumFractionDigits: 1,
                            }).format(totals.abc)}
                        </dd>
                    </div>
                </dl>
            </div>

            {data.length === 0 ? (
                <p className="flex h-64 items-center justify-center text-sm text-muted-foreground">
                    No PRs received in this period
                </p>
            ) : (
                <>
                    <ChartContainer
                        config={config}
                        className="aspect-auto h-64 w-full"
                        aria-hidden="true"
                    >
                        <LineChart
                            data={data}
                            margin={{ top: 8, right: 12, bottom: 0, left: 0 }}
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
                                width={40}
                                allowDecimals={false}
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
                                        <div className="grid min-w-32 gap-1 rounded-lg border bg-background px-2.5 py-1.5 text-xs shadow-xl">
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
                            <Line
                                dataKey="count"
                                type="monotone"
                                stroke="var(--color-count)"
                                strokeWidth={2}
                                dot={false}
                                activeDot={{
                                    r: 4,
                                    strokeWidth: 2,
                                    stroke: 'var(--background)',
                                }}
                                isAnimationActive={false}
                            />
                        </LineChart>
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
}: {
    label: string;
    value: number;
    max: number;
    /** 0-1; omitted = no percentage column. */
    share?: number;
    right?: string;
    title?: string;
}) {
    return (
        <li title={title} className="rounded-md px-2 py-2">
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
                className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted"
                aria-hidden="true"
            >
                <div
                    className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500"
                    style={{ width: `${(value / Math.max(1, max)) * 100}%` }}
                />
            </div>
        </li>
    );
}
