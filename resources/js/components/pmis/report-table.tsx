import type { DataTableColumn } from '@/components/data-table';
import { useCan } from '@/hooks/use-can';
import { cn } from '@/lib/utils';

/**
 * What a report column holds (sent by the server with each column). Every
 * value is drawn as plain text; the kind only decides alignment, width, line
 * clamping and formatting: money is a peso amount, yes / epa read Yes or No,
 * pr opens the PR's details.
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

export function Cell({
    column,
    value,
    procID,
    onOpenPr,
}: {
    column: ReportColumn;
    value: ReportValue;
    /** The PR behind the row; makes a PR number a link. */
    procID?: string | null;
    /** Opens its View Details modal over the page (without it: a new tab). */
    onOpenPr?: (procID: string) => void;
}) {
    const canViewPr = useCan()('view_procurement');
    const text = value === null || value === false ? '' : String(value);

    if (
        text === '' &&
        column.empty &&
        column.kind !== 'yes' &&
        column.kind !== 'epa'
    ) {
        return <>{column.empty}</>;
    }

    switch (column.kind) {
        case 'project':
        case 'wrap':
            return (
                <div className="line-clamp-2 break-words" title={text}>
                    {text}
                </div>
            );
        case 'pr':
            // A PR link needs view_procurement.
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
                    className="whitespace-nowrap hover:underline"
                >
                    {text}
                </a>
            ) : (
                <>{text}</>
            );
        case 'money':
            return typeof value === 'number' ? (
                <span className="whitespace-nowrap">
                    ₱ {peso.format(value)}
                </span>
            ) : null;
        case 'yes':
        case 'epa':
            return <>{value === true || value === 'Yes' ? 'Yes' : 'No'}</>;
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
                    ['text', 'pr', 'ib', 'dtrack'].includes(c.kind) &&
                        'whitespace-nowrap',
                )}
            >
                <Cell
                    column={c}
                    value={row.original[c.key] ?? null}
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
