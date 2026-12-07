import { FileText } from 'lucide-react';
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

    return 'bg-gray-100 text-gray-700 border-gray-300 dark:bg-neutral-700 dark:text-gray-300 dark:border-neutral-600';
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

function Cell({
    column,
    value,
    tone,
}: {
    column: ReportColumn;
    value: ReportValue;
    tone: ReportTone;
}) {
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
            <span className="text-xs text-gray-400 italic">{column.empty}</span>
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
            return (
                <span className="inline-flex items-center rounded-lg border border-purple-300 bg-purple-100 px-2.5 py-1 text-xs font-semibold text-purple-800 dark:border-purple-700 dark:bg-purple-900/40 dark:text-purple-200">
                    {text}
                </span>
            );
        case 'ppmp':
            return (
                <span
                    className={cn(
                        'inline-flex items-center rounded-md border px-2.5 py-1 text-xs font-semibold',
                        text === 'Yes'
                            ? 'border-green-300 bg-green-100 text-green-700 dark:border-green-700 dark:bg-green-900/30 dark:text-green-300'
                            : 'border-gray-300 bg-gray-100 text-gray-600 dark:border-neutral-600 dark:bg-neutral-700 dark:text-gray-300',
                    )}
                >
                    {text}
                </span>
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
        case 'pr':
            return (
                <span
                    className={cn(
                        'inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-xs font-bold whitespace-nowrap',
                        TONE[tone].chip,
                    )}
                >
                    {text}
                </span>
            );
        case 'money':
            return typeof value === 'number' ? (
                <span className="inline-flex items-baseline gap-0.5 font-bold whitespace-nowrap">
                    <span className="font-normal text-gray-500 dark:text-gray-400">
                        ₱
                    </span>
                    <span className={TONE[tone].money}>
                        {peso.format(value)}
                    </span>
                </span>
            ) : null;
        case 'yes':
        case 'epa': {
            const on = value === true || value === 'Yes';

            return (
                <span
                    className={cn(
                        'inline-flex items-center rounded border px-2 py-0.5 text-xs font-semibold',
                        on
                            ? column.kind === 'yes'
                                ? 'border-green-300 bg-green-100 text-green-700 dark:border-green-700 dark:bg-green-900/30 dark:text-green-300'
                                : 'border-blue-300 bg-blue-100 text-blue-700 dark:border-blue-700 dark:bg-blue-900/30 dark:text-blue-300'
                            : 'border-gray-300 bg-gray-100 text-gray-600 dark:border-neutral-600 dark:bg-neutral-700 dark:text-gray-300',
                    )}
                >
                    {on ? 'Yes' : 'No'}
                </span>
            );
        }
        case 'stage':
            return text ? (
                <span className="inline-flex items-center rounded border border-blue-300 bg-blue-100 px-2 py-0.5 text-xs font-semibold text-blue-800 dark:border-blue-700 dark:bg-blue-900/40 dark:text-blue-200">
                    {text}
                </span>
            ) : null;
        case 'remark':
            return text ? (
                <span
                    title={text}
                    className={cn(
                        'inline-flex items-center rounded border px-2 py-0.5 text-xs font-medium',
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
        <div className="max-h-[70vh] overflow-auto rounded-lg border border-gray-200 dark:border-neutral-700">
            <table className="w-max min-w-full divide-y divide-gray-200 text-xs dark:divide-neutral-700">
                <thead className="sticky top-0 z-20 bg-gray-100 dark:bg-neutral-900">
                    <tr>
                        {columns.map((c, i) => (
                            <th
                                key={c.key}
                                className={cn(
                                    'px-3 py-3 text-center text-xs font-bold tracking-wider text-gray-700 uppercase dark:text-gray-200',
                                    c.kind === 'money' && 'text-right',
                                    width(c),
                                    i === 0 &&
                                        'sticky left-0 z-30 bg-gray-100 dark:bg-neutral-900',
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
                                className="px-6 py-12 text-gray-500 dark:text-gray-400"
                            >
                                <div className="sticky left-0 flex w-[min(100%,90vw)] flex-col items-center gap-3">
                                    <FileText className="size-12 text-gray-300 dark:text-gray-600" />
                                    <p className="text-sm font-medium">
                                        {empty}
                                    </p>
                                    <p className="text-xs text-gray-400">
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
                                    'group border-b border-gray-100 dark:border-neutral-700',
                                    TONE[tone].hover,
                                    r % 2 === 1
                                        ? 'bg-gray-50 dark:bg-neutral-900'
                                        : 'bg-white dark:bg-neutral-800',
                                )}
                            >
                                {columns.map((c, i) => (
                                    <td
                                        key={c.key}
                                        className={cn(
                                            'px-3 py-2 align-middle text-gray-700 dark:text-gray-300',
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
