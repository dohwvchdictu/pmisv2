import { Link, router } from '@inertiajs/react';
import { IconFilterOff as FilterX } from '@tabler/icons-react';
import { AdminPage } from '@/components/admin/admin-page';
import type { DataTableColumn } from '@/components/data-table';
import { DataTable } from '@/components/data-table';
import { DateInput } from '@/components/pmis/forms/date-input';
import { PmisSearchableSelect } from '@/components/pmis/forms/pmis-select';
import { Button } from '@/components/ui/button';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { useCan } from '@/hooks/use-can';
import type { Paginated, TableState } from '@/types';

type Entry = {
    id: number;
    date: string;
    time: string;
    who: string;
    procID: string;
    pr_number: string;
    project: string;
    lines: { text: string; old: string | null; new: string | null }[];
};

type Option = { value: string; label: string };

type Props = {
    activity: Paginated<Entry>;
    table: TableState;
    options: { users: Option[]; types: Option[]; divisions: Option[] };
};

const FILTERS = ['user', 'type', 'division', 'from', 'until'];

/** A save can hold many changes (a PR with many items): show the first ones. */
const SHOWN = 6;

function Change({ line }: { line: Entry['lines'][number] }) {
    return (
        <li>
            {line.text}
            {line.new !== null && (
                <>
                    :{' '}
                    <span className="text-muted-foreground line-through">
                        {line.old}
                    </span>{' '}
                    → <span className="font-semibold">{line.new}</span>
                </>
            )}
        </li>
    );
}

/**
 * Monitoring > Activity Log: what changed on which PR, by whom, in plain words.
 * The technical record is the Audit Trail.
 */
export default function ActivityLog({ activity, table, options }: Props) {
    const can = useCan();

    const columns: DataTableColumn<Entry>[] = [
        {
            id: 'date',
            header: 'When',
            cell: ({ row }) => (
                <span className="block whitespace-nowrap">
                    {row.original.date}
                    <span className="block text-xs text-muted-foreground">
                        {row.original.time}
                    </span>
                </span>
            ),
        },
        { id: 'who', accessorKey: 'who', header: 'Who' },
        {
            id: 'pr',
            header: 'PR',
            cell: ({ row }) => (
                <div className="w-56 whitespace-normal">
                    {can('view_procurement') ? (
                        <Link
                            href={`/procurements/${row.original.procID}/view`}
                            className="font-semibold text-pmis-accent hover:underline"
                        >
                            {row.original.pr_number || 'No PR number'}
                        </Link>
                    ) : (
                        <span className="font-semibold">
                            {row.original.pr_number || 'No PR number'}
                        </span>
                    )}
                    <span
                        className="line-clamp-2 text-xs text-muted-foreground"
                        title={row.original.project}
                    >
                        {row.original.project}
                    </span>
                </div>
            ),
        },
        {
            id: 'changes',
            header: 'What changed',
            cell: ({ row }) => {
                const lines = row.original.lines;

                return (
                    <div className="min-w-80 break-words whitespace-normal">
                        <ul className="space-y-0.5">
                            {lines.slice(0, SHOWN).map((line, i) => (
                                <Change key={i} line={line} />
                            ))}
                        </ul>
                        {lines.length > SHOWN && (
                            <details className="mt-0.5">
                                <summary className="cursor-pointer text-xs font-medium text-pmis-accent">
                                    {lines.length - SHOWN} more
                                </summary>
                                <ul className="space-y-0.5">
                                    {lines.slice(SHOWN).map((line, i) => (
                                        <Change key={i} line={line} />
                                    ))}
                                </ul>
                            </details>
                        )}
                    </div>
                );
            },
        },
    ];

    return (
        <AdminPage
            title="Activity Log"
            description="Changes to Purchase Requests, newest first. Item changes made before recording began are not listed, and Supply records are not included."
            actions={
                <Button
                    variant="outline"
                    onClick={() => router.reload({ only: ['activity'] })}
                >
                    Refresh
                </Button>
            }
        >
            <DataTable
                columns={columns}
                rows={activity}
                state={table}
                only={['activity', 'table']}
                searchPlaceholder="Search PR number or project"
                getRowId={(row) => `${row.id}-${row.procID}`}
                toolbar={({ state, setFilter, setFilters }) => (
                    <>
                        <div className="w-56">
                            <PmisSearchableSelect
                                value={state.filter.user}
                                options={options.users}
                                placeholder="All users"
                                onChange={(v) =>
                                    setFilter('user', v ? String(v) : null)
                                }
                            />
                        </div>
                        <Choice
                            all="All changes"
                            options={options.types}
                            value={state.filter.type}
                            onChange={(v) => setFilter('type', v)}
                        />
                        <Choice
                            all="All divisions"
                            options={options.divisions}
                            value={state.filter.division}
                            onChange={(v) => setFilter('division', v)}
                        />
                        {(['from', 'until'] as const).map((key) => (
                            <label
                                key={key}
                                className="inline-flex items-center gap-1.5 text-sm text-muted-foreground"
                            >
                                {key === 'from' ? 'From' : 'Until'}
                                <DateInput
                                    value={state.filter[key] ?? ''}
                                    onChange={(e) =>
                                        setFilter(key, e.target.value || null)
                                    }
                                    wrapperClassName="w-36"
                                    className="h-8 rounded-md border border-input bg-transparent px-2 text-sm"
                                />
                            </label>
                        ))}
                        {FILTERS.some((k) => state.filter[k]) && (
                            <Button
                                variant="ghost"
                                size="sm"
                                className="text-muted-foreground"
                                onClick={() =>
                                    setFilters(
                                        Object.fromEntries(
                                            FILTERS.map((k) => [k, null]),
                                        ),
                                    )
                                }
                            >
                                <FilterX className="size-4" />
                                Reset filters
                            </Button>
                        )}
                    </>
                )}
            />
        </AdminPage>
    );
}

/** One choice of a filter, or everything. */
function Choice({
    all,
    options,
    value,
    onChange,
}: {
    all: string;
    options: Option[];
    value: string | undefined;
    onChange: (value: string | null) => void;
}) {
    return (
        <Select
            value={value ?? 'all'}
            onValueChange={(v) => onChange(v === 'all' ? null : v)}
        >
            <SelectTrigger className="h-8 w-44" aria-label={all}>
                <SelectValue />
            </SelectTrigger>
            <SelectContent>
                <SelectItem value="all">{all}</SelectItem>
                {options.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                        {option.label}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
}
