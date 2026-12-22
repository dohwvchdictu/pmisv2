import { FileText } from 'lucide-react';
import type { DataTableColumn } from '@/components/data-table';
import { StatusBadge } from '@/components/pmis/status-badge';
import { useCan } from '@/hooks/use-can';
import { cn } from '@/lib/utils';

/**
 * How a report cell is drawn (sent by the server with each column):
 * text (one line), wrap (up to two lines), pr (PR number chip), money,
 * yes / epa (Yes-No pills), stage (procurement stage badge), remark
 * (status remark, coloured by its words), blank (a column v1 left empty),
 * project (a wide two-line title), ib / dtrack (amber / sky code chips),
 * mode (purple badge), ppmp (green "Yes", otherwise the stored value).
 * `empty` is v1's placeholder for a missing value ("N/A", "No Stage"...).
 */
export type ReportColumnKind =
    | 'text'
    | 'wrap'
    | 'pr'
    | 'money'
    | 'yes'
    | 'epa'
    | 'stage'
    | 'remark'
    | 'blank'
    | 'project'
    | 'ib'
    | 'dtrack'
    | 'mode'
    | 'ppmp';

export type ReportColumn = {
    key: string;
    label: string;
    kind: ReportColumnKind;
    empty?: string | null;
};

export type ReportValue = string | number | boolean | null;

export type ReportRow = Record<string, ReportValue>;

const peso = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
});

/** v1's remark badge colours, chosen by words in the remark. */
export function remarkTone(text: string): string {
    const r = text.toLowerCase();
    const has = (...words: string[]) => words.some((w) => r.includes(w));

    if (has('award', 'complet', 'approved', 'done')) {
        return 'bg-green-100 text-green-800 border-green-300 dark:bg-green-900/40 dark:text-green-300 dark:border-green-700';
    }
    if (has('cancel', 'terminat', 'reject', 'disapprov', 'failed', 'lapsed')) {
        return 'bg-red-100 text-red-800 border-red-300 dark:bg-red-900/40 dark:text-red-300 dark:border-red-700';
    }
    if (has('hold', 'suspend', 'defer', 'return', 'revert')) {
        return 'bg-orange-100 text-orange-800 border-orange-300 dark:bg-orange-900/40 dark:text-orange-300 dark:border-orange-700';
    }
    if (
        has('ongoing', 'in progress', 'active', 'proceed', 'posted', 'publish')
    ) {
        return 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-900/40 dark:text-amber-300 dark:border-amber-700';
    }
    if (
        has(
            'pending',
            'for eval',
            'for review',
            'for approval',
            'waiting',
            'endors',
        )
    ) {
        return 'bg-blue-100 text-blue-800 border-blue-300 dark:bg-blue-900/40 dark:text-blue-300 dark:border-blue-700';
    }
    if (has('rebid', 're-bid', 'repeat')) {
        return 'bg-purple-100 text-purple-800 border-purple-300 dark:bg-purple-900/40 dark:text-purple-300 dark:border-purple-700';
    }

    return 'bg-muted text-foreground/80 border-border';
}

export type ReportTone = 'emerald' | 'blue';

const TONE = {
    emerald: {
        chip: 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300',
        money: 'text-emerald-700 dark:text-emerald-400',
        hover: 'hover:bg-emerald-50 dark:hover:bg-emerald-900/20',
        sticky: 'group-hover:bg-emerald-50 dark:group-hover:bg-emerald-950',
    },
    blue: {
        chip: 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-700 dark:bg-blue-900/30 dark:text-blue-300',
        money: 'text-blue-700 dark:text-blue-400',
        hover: 'hover:bg-blue-50 dark:hover:bg-blue-900/20',
        sticky: 'group-hover:bg-blue-50 dark:group-hover:bg-blue-950',
    },
} as const;

export function Cell({
    column,
    value,
    tone,
    procID,
    onOpenPr,
}: {
    column: ReportColumn;
    value: ReportValue;
    tone: ReportTone;
    /** The PR behind the row; makes a PR number a link. */
    procID?: string | null;
    /** Opens its View Details modal over the page (without it: a new tab). */
    onOpenPr?: (procID: string) => void;
}) {
    const canViewPr = useCan()('view_procurement');
    const text = value === null || value === false ? '' : String(value);
    const chip =
        'inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-xs whitespace-nowrap';

    if (
        text === '' &&
        column.empty &&
        column.kind !== 'yes' &&
        column.kind !== 'epa'
    ) {
        return (
            <span className="text-xs text-muted-foreground italic">
                {column.empty}
            </span>
        );
    }

    switch (column.kind) {
        case 'ib':
            return (
                <span
                    className={cn(
                        chip,
                        'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-700 dark:bg-amber-900/30 dark:text-amber-300',
                    )}
                >
                    {text}
                </span>
            );
        case 'dtrack':
            return (
                <span
                    className={cn(
                        chip,
                        'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-700 dark:bg-sky-900/30 dark:text-sky-300',
                    )}
                >
                    {text}
                </span>
            );
        case 'mode':
            return <StatusBadge tone="blue">{text}</StatusBadge>;
        case 'ppmp':
            return (
                <StatusBadge tone={text === 'Yes' ? 'emerald' : 'muted'}>
                    {text}
                </StatusBadge>
            );
        case 'project':
            return (
                <div
                    className="line-clamp-2 text-left font-medium break-words"
                    title={text}
                >
                    {text}
                </div>
            );
        case 'pr': {
            const chipClass = cn(
                'inline-flex items-center rounded-md border px-1.5 py-px font-mono text-[11px] leading-4 font-bold whitespace-nowrap',
                TONE[tone].chip,
            );

            // A PR link needs view_procurement; without it, a plain chip.
            return procID && canViewPr ? (
                <a
                    href={`/procurements/${procID}/view`}
                    target="_blank"
                    rel="noreferrer"
                    title="View the PR's details"
                    onClick={(e) => {
                        // Ctrl / Cmd / middle-click still open a new tab.
                        if (
                            !onOpenPr ||
                            e.button !== 0 ||
                            e.ctrlKey ||
                            e.metaKey ||
                            e.shiftKey ||
                            e.altKey
                        ) {
                            return;
                        }

                        e.preventDefault();
                        onOpenPr(procID);
                    }}
                    className={cn(chipClass, 'hover:underline')}
                >
                    {text}
                </a>
            ) : (
                <span className={chipClass}>{text}</span>
            );
        }
        case 'money':
            return typeof value === 'number' ? (
                <span className="inline-flex items-baseline gap-0.5 font-bold whitespace-nowrap">
                    <span className="font-normal text-muted-foreground">₱</span>
                    <span className={TONE[tone].money}>
                        {peso.format(value)}
                    </span>
                </span>
            ) : null;
        case 'yes':
        case 'epa': {
            const on = value === true || value === 'Yes';

            return (
                <StatusBadge
                    tone={
                        on
                            ? column.kind === 'yes'
                                ? 'emerald'
                                : 'blue'
                            : 'muted'
                    }
                >
                    {on ? 'Yes' : 'No'}
                </StatusBadge>
            );
        }
        case 'stage':
            return text ? <StatusBadge tone="blue">{text}</StatusBadge> : null;
        case 'remark':
            return text ? (
                <span
                    title={text}
                    className={cn(
                        'inline-flex items-center rounded-full border px-1.5 py-px text-[11px] leading-3.5 font-semibold',
                        remarkTone(text),
                    )}
                >
                    {text}
                </span>
            ) : null;
        case 'wrap':
            return (
                <div className="line-clamp-2 break-words" title={text}>
                    {text}
                </div>
            );
        default:
            return <>{text}</>;
    }
}

const align = (kind: ReportColumnKind) =>
    kind === 'money'
        ? 'text-right'
        : kind === 'wrap' || kind === 'project'
          ? 'text-left'
          : 'text-center';

const width = (column: ReportColumn) =>
    column.key === 'project' || column.kind === 'project'
        ? 'min-w-96'
        : column.kind === 'wrap' ||
            column.kind === 'stage' ||
            column.kind === 'remark' ||
            column.kind === 'mode'
          ? 'min-w-48'
          : 'min-w-28';

/**
 * A server `ReportColumn[]` as DataTable columns (the list-page look): each
 * cell is drawn by <Cell>, money is right-aligned and the width follows the
 * column's kind. The page pins a column with DataTable's `stickyColumns`.
 */
export function reportDataColumns(
    columns: ReportColumn[],
    tone: ReportTone = 'emerald',
    onOpenPr?: (procID: string) => void,
): DataTableColumn<ReportRow>[] {
    return columns.map((c) => ({
        id: c.key,
        header: c.label,
        cell: ({ row }) => (
            <div
                className={cn(
                    width(c),
                    align(c.kind),
                    c.kind === 'text' && 'whitespace-nowrap',
                )}
            >
                <Cell
                    column={c}
                    value={row.original[c.key] ?? null}
                    tone={tone}
                    procID={
                        row.original.proc_id === undefined
                            ? null
                            : String(row.original.proc_id)
                    }
                    onOpenPr={onOpenPr}
                />
            </div>
        ),
    }));
}

/**
 * A wide v1 report table: sticky header and PR column, zebra rows, every
 * column in the server's order.
 */
export function ReportTable({
    columns,
    rows,
    empty,
    tone = 'emerald',
}: {
    columns: ReportColumn[];
    rows: ReportRow[];
    empty: string;
    tone?: ReportTone;
}) {
    return (
        <div className="max-h-[70vh] overflow-auto rounded-lg border border-border">
            <table className="w-max min-w-full divide-y divide-border text-xs">
                <thead className="sticky top-0 z-20 bg-[color-mix(in_oklab,var(--muted)_40%,var(--card))]">
                    <tr>
                        {columns.map((c, i) => (
                            <th
                                key={c.key}
                                className={cn(
                                    'px-2.5 py-1.5 text-center text-xs font-bold tracking-wider text-foreground/80 uppercase',
                                    c.kind === 'money' && 'text-right',
                                    width(c),
                                    i === 0 &&
                                        'sticky left-0 z-30 bg-[color-mix(in_oklab,var(--muted)_40%,var(--card))]',
                                )}
                            >
                                {c.label}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {rows.length === 0 ? (
                        <tr>
                            <td
                                colSpan={columns.length}
                                className="px-6 py-8 text-muted-foreground"
                            >
                                <div className="sticky left-0 flex w-[min(100%,90vw)] flex-col items-center gap-3">
                                    <FileText className="size-12 text-muted-foreground/50" />
                                    <p className="text-[13px] font-medium">
                                        {empty}
                                    </p>
                                    <p className="text-xs text-muted-foreground">
                                        Try adjusting your search or filters
                                    </p>
                                </div>
                            </td>
                        </tr>
                    ) : (
                        rows.map((row, r) => (
                            <tr
                                key={`${String(row[columns[0]?.key ?? ''] ?? '')}-${r}`}
                                className={cn(
                                    'group border-b border-border',
                                    TONE[tone].hover,
                                    r % 2 === 1
                                        ? 'bg-[color-mix(in_oklab,var(--muted)_40%,var(--card))]'
                                        : 'bg-card',
                                )}
                            >
                                {columns.map((c, i) => (
                                    <td
                                        key={c.key}
                                        className={cn(
                                            'px-2.5 py-1.5 align-middle text-foreground/80',
                                            align(c.kind),
                                            c.kind === 'text' &&
                                                'whitespace-nowrap',
                                            width(c),
                                            i === 0 &&
                                                cn(
                                                    'sticky left-0 z-10 bg-inherit',
                                                    TONE[tone].sticky,
                                                ),
                                        )}
                                    >
                                        <Cell
                                            column={c}
                                            value={row[c.key] ?? null}
                                            tone={tone}
                                        />
                                    </td>
                                ))}
                            </tr>
                        ))
                    )}
                </tbody>
            </table>
        </div>
    );
}
