import { CircleCheck, Clock, XCircle } from 'lucide-react';
import { StatusBadge } from '@/components/pmis/status-badge';
import { manilaToday } from '@/lib/manila';
import { cn } from '@/lib/utils';

/** v1 remark colours: Ongoing yellow, Awarded green, Cancelled red. */
export function RemarkBadge({ remark }: { remark: string }) {
    if (remark.includes('Ongoing')) {
        return (
            <StatusBadge
                tone="amber"
                icon={Clock}
                className="min-w-24 justify-center"
            >
                {remark}
            </StatusBadge>
        );
    }

    if (remark.includes('Awarded')) {
        return (
            <StatusBadge
                tone="emerald"
                icon={CircleCheck}
                className="min-w-24 justify-center"
            >
                {remark}
            </StatusBadge>
        );
    }

    if (remark.includes('Cancelled')) {
        return (
            <StatusBadge
                tone="red"
                icon={XCircle}
                className="min-w-24 justify-center"
            >
                {remark}
            </StatusBadge>
        );
    }

    return (
        <StatusBadge className="min-w-24 justify-center">{remark}</StatusBadge>
    );
}

/** A PR (or item) with no remark yet: a dashed, empty-looking pill. */
export function NoRemark({ children = 'No Remark' }: { children?: string }) {
    return (
        <span className="inline-flex min-w-24 items-center justify-center rounded-full border border-dashed px-2.5 py-0.5 text-xs text-muted-foreground">
            {children}
        </span>
    );
}

export function Muted({ children }: { children: string }) {
    return (
        <span className="text-xs text-muted-foreground italic">{children}</span>
    );
}

/**
 * Stage names run up to ~45 characters ("Returned to Bac for compliance of
 * document/s"), so the stage is plain wrapping text with a small blue dot;
 * the coloured badge is kept for Remarks, the status users scan for.
 */
export function StageBadge({ stage }: { stage: string }) {
    return (
        <span className="flex min-w-44 items-start gap-2 text-left text-sm leading-snug whitespace-normal">
            <span
                className="mt-1.5 size-2 shrink-0 rounded-full bg-blue-500"
                aria-hidden
            />
            {stage}
        </span>
    );
}

/** 1234567.5 → "1,234,567.50" (the "₱" is rendered separately). */
const AMOUNT_FORMAT = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
});

const MONTHS = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
];

/** "Dec 9, 2026" or "2026-12-09" → [year, month (1-12), day]; null when it is neither. */
function dayParts(value: string): [number, number, number] | null {
    const text = /^([A-Za-z]{3}) (\d{1,2}), (\d{4})$/.exec(value.trim());

    if (text) {
        const month = MONTHS.indexOf(text[1] ?? '') + 1;

        return month ? [Number(text[3]), month, Number(text[2])] : null;
    }

    const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());

    return iso ? [Number(iso[1]), Number(iso[2]), Number(iso[3])] : null;
}

/** Whole days since 1970-01-01 for a calendar day, in no timezone at all. */
function dayNumber([y, m, d]: [number, number, number]): number {
    return Date.UTC(y, m - 1, d) / 86_400_000;
}

/**
 * "Dec 9, 2026" → "Today", "3 days ago", "2 months ago" (dates carry no time).
 * Both days are plain calendar dates, and "today" is Manila's, as the server's
 * dates are, whatever the browser's timezone.
 */
export function relativeDay(value: string): string | null {
    const then = dayParts(value);
    const today = dayParts(manilaToday());

    if (!then || !today) {
        return null;
    }

    const days = dayNumber(today) - dayNumber(then);

    if (days <= 0) {
        return 'Today';
    }

    if (days === 1) {
        return 'Yesterday';
    }

    if (days < 30) {
        return `${days} days ago`;
    }

    if (days < 365) {
        const months = Math.floor(days / 30);

        return `${months} ${months === 1 ? 'month' : 'months'} ago`;
    }

    const years = Math.floor(days / 365);

    return `${years} ${years === 1 ? 'year' : 'years'} ago`;
}

/** Quiet secondary column: the date, with how long ago under it (emerald when today). */
export function LastUpdated({ value }: { value: string }) {
    const ago = relativeDay(value);

    return (
        <div className="leading-tight whitespace-nowrap">
            <div className="text-xs text-muted-foreground">{value}</div>
            {ago && (
                <div
                    className={cn(
                        'text-[11px]',
                        ago === 'Today'
                            ? 'font-medium text-emerald-600 dark:text-emerald-400'
                            : 'text-muted-foreground/70',
                    )}
                >
                    {ago}
                </div>
            )}
        </div>
    );
}

/** ₱ muted, whole pesos bold, centavos light; digits line up down the column. */
export function Amount({ value }: { value: number }) {
    if (!value) {
        return <div className="text-right text-muted-foreground">—</div>;
    }

    const [whole, cents] = AMOUNT_FORMAT.format(value).split('.');

    return (
        <div className="text-right whitespace-nowrap text-emerald-700 tabular-nums dark:text-emerald-400">
            <span className="mr-1 text-xs text-muted-foreground">₱</span>
            <span className="text-sm font-semibold">{whole}</span>
            <span className="text-xs opacity-70">.{cents}</span>
        </div>
    );
}

/** "HFPPD 2026" → code in medium weight, fiscal year muted; "SAA 2025-04-002505" stays whole. */
export function FundSource({ value }: { value: string }) {
    if (!value || value === 'N/A') {
        return <span className="text-muted-foreground">—</span>;
    }

    const match = /^(.+?)\s+(\d{4})$/.exec(value);

    return (
        <span
            className="block min-w-28 text-xs whitespace-normal"
            title={value}
        >
            <span className="font-medium">{match ? match[1] : value}</span>
            {match && (
                <span className="ml-1.5 text-muted-foreground">{match[2]}</span>
            )}
        </span>
    );
}

const DATE_FORMAT = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
});

/** ISO date (YYYY-MM-DD…) → "Dec 1, 2026", matching the Last Updated column. */
export function formatDate(value: string | null): string | null {
    if (!value) {
        return null;
    }

    const [y, m, d] = value.slice(0, 10).split('-').map(Number);

    return y && m && d ? DATE_FORMAT.format(new Date(y, m - 1, d)) : value;
}
