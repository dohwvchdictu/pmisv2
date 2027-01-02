import {
    IconChevronDown as ChevronDown,
    IconChevronRight as ChevronRight,
} from '@tabler/icons-react';
import { StatusBadge } from '@/components/pmis/status-badge';
import { cn } from '@/lib/utils';

/** v1 remark colours: Ongoing yellow, Awarded green, Cancelled red. */
export function RemarkBadge({ remark }: { remark: string }) {
    if (remark.includes('Ongoing')) {
        return (
            <StatusBadge tone="amber" className="min-w-20 justify-center">
                {remark}
            </StatusBadge>
        );
    }

    if (remark.includes('Awarded')) {
        return (
            <StatusBadge tone="emerald" className="min-w-20 justify-center">
                {remark}
            </StatusBadge>
        );
    }

    if (remark.includes('Cancelled')) {
        return (
            <StatusBadge tone="red" className="min-w-20 justify-center">
                {remark}
            </StatusBadge>
        );
    }

    return (
        <StatusBadge className="min-w-20 justify-center">{remark}</StatusBadge>
    );
}

/** A PR (or item) with no remark yet: a dashed, empty-looking pill. */
export function NoRemark({ children = 'No Remark' }: { children?: string }) {
    return (
        <span className="inline-flex min-w-20 items-center justify-center rounded-full border border-dashed px-1.5 py-px text-xs leading-3.5 text-muted-foreground">
            {children}
        </span>
    );
}

/**
 * The remark as plain text (Procurements list): v1's colours, no pill. With
 * `dot`, the text stays dark and the colour moves to a dot beside it.
 */
export function RemarkText({ remark, dot }: { remark: string; dot?: boolean }) {
    const [tone, mark] = remark.includes('Ongoing')
        ? ['text-amber-700 dark:text-amber-300', 'bg-amber-600']
        : remark.includes('Awarded')
          ? ['text-emerald-700 dark:text-emerald-400', 'bg-emerald-600']
          : remark.includes('Cancelled')
            ? ['text-red-600 dark:text-red-400', 'bg-red-600']
            : ['text-foreground/80', 'bg-muted-foreground'];

    return (
        <span
            className={cn(
                'text-sm font-medium whitespace-nowrap',
                dot ? 'inline-flex items-center gap-1.5 text-foreground' : tone,
            )}
        >
            {dot && (
                <span
                    aria-hidden="true"
                    className={cn('size-2 shrink-0 rounded-full', mark)}
                />
            )}
            {remark}
        </span>
    );
}

/** No remark yet, as plain muted text (Procurements list). */
export function NoRemarkText({
    children = 'No Remark',
}: {
    children?: string;
}) {
    return (
        <span className="text-xs whitespace-nowrap text-muted-foreground">
            {children}
        </span>
    );
}

export function Muted({ children }: { children: string }) {
    return (
        <span className="text-xs text-muted-foreground italic">{children}</span>
    );
}

/** The current mode's IB number (Mode of Procurement), or a muted N/A. */
export function Ib({ value }: { value: string | null }) {
    return value ? (
        <span className="text-sm whitespace-nowrap text-foreground/80 tabular-nums">
            {value}
        </span>
    ) : (
        <Muted>N/A</Muted>
    );
}

/**
 * Stage names run up to ~45 characters ("Returned to Bac for compliance of
 * document/s"), so the stage is plain wrapping text with a small blue dot;
 * the coloured badge is kept for Remarks, the status users scan for.
 */
export function StageBadge({ stage }: { stage: string }) {
    return (
        <span className="flex min-w-40 items-start gap-1.5 text-left text-sm leading-snug whitespace-normal">
            <span
                className="mt-1.25 size-1.5 shrink-0 rounded-full bg-blue-500"
                aria-hidden
            />
            {stage}
        </span>
    );
}

/** The stage as plain wrapping text, no dot (Procurements list). */
export function StageText({ stage }: { stage: string }) {
    return (
        <span className="block min-w-40 text-left text-sm leading-snug whitespace-normal text-foreground/80">
            {stage}
        </span>
    );
}

/** 1234567.5 → "1,234,567.50" (the "₱" is rendered separately). */
const AMOUNT_FORMAT = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
});

/** "Dec 9, 2026" → "Today", "3 days ago", "2 months ago" (dates carry no time). */
export function relativeDay(value: string): string | null {
    const then = new Date(value);

    if (Number.isNaN(then.getTime())) {
        return null;
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    then.setHours(0, 0, 0, 0);
    const days = Math.round((today.getTime() - then.getTime()) / 86_400_000);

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

/** Quiet secondary column: the date, with how long ago under it (brand green when today). */
export function LastUpdated({ value }: { value: string }) {
    const ago = relativeDay(value);

    return (
        <div className="leading-tight whitespace-nowrap">
            <div className="text-sm text-muted-foreground">{value}</div>
            {ago && (
                <div
                    className={cn(
                        'text-xs',
                        ago === 'Today'
                            ? 'font-medium text-pmis-accent'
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
        <div className="text-right whitespace-nowrap text-foreground tabular-nums">
            <span className="mr-0.5 text-xs text-muted-foreground">₱</span>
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
            className="block min-w-24 text-sm whitespace-normal"
            title={value}
        >
            <span className="font-medium">{match ? match[1] : value}</span>
            {match && (
                <span className="ml-1 text-muted-foreground">{match[2]}</span>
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

/** "YYYY-MM-DDTHH:mm" (datetime-local input) → "Dec 1, 2026 2:30 PM". */
export function formatDateTime(value: string): string {
    const [hour = NaN, minute = NaN] = value
        .slice(11, 16)
        .split(':')
        .map(Number);

    if (Number.isNaN(hour) || Number.isNaN(minute)) {
        return formatDate(value) ?? '';
    }

    const clock = `${hour % 12 || 12}:${String(minute).padStart(2, '0')}`;

    return `${formatDate(value)} ${clock} ${hour < 12 ? 'AM' : 'PM'}`;
}

/** Per Item rows: "N items" link that toggles the items panel. */
export function ItemsCount({
    count,
    open,
    onToggle,
}: {
    count: number;
    open: boolean;
    onToggle: () => void;
}) {
    return (
        <button
            type="button"
            onClick={onToggle}
            className="inline-flex items-center gap-0.5 text-sm font-medium text-pmis-head-foreground hover:underline"
        >
            {count} {count === 1 ? 'item' : 'items'}
            {open ? (
                <ChevronDown className="size-3" />
            ) : (
                <ChevronRight className="size-3" />
            )}
        </button>
    );
}
