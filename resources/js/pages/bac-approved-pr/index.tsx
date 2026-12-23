import { Head, router } from '@inertiajs/react';
import {
    IconExternalLink as ExternalLink,
    IconDotsVertical as MoreVertical,
    IconPencil as Pencil,
    IconPlus as Plus,
} from '@tabler/icons-react';
import type { DataTableColumn } from '@/components/data-table';
import { DataTable } from '@/components/data-table';
import type { ApprovedPrFormData } from '@/components/pmis/bac-approved-pr/approved-pr-dialog';
import { ApprovedPrDialog } from '@/components/pmis/bac-approved-pr/approved-pr-dialog';
import type {
    HistoryRow,
    ViewData,
} from '@/components/pmis/procurement/procurement-details';
import { ProcurementDetailsDialog } from '@/components/pmis/procurement/procurement-details-dialog';
import {
    Amount,
    formatDate,
    LastUpdated,
    relativeDay,
} from '@/components/pmis/cells';
import { PageHeader } from '@/components/pmis/page-header';
import type { ProcurementFilterOptions } from '@/components/pmis/procurement-filters';
import { ProcurementFilters } from '@/components/pmis/procurement-filters';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useCan } from '@/hooks/use-can';
import { cn } from '@/lib/utils';
import type { Paginated, TableState } from '@/types';

type Row = {
    procID: string;
    pr_number: string;
    procurement_program_project: string;
    cluster: string | null;
    division: string | null;
    bac_category: string;
    category: string | null;
    abc: number;
    filepath: string;
    date_receipt: string | null;
    last_updated: string | null;
};

type Props = {
    approvedPrs: Paginated<Row>;
    table: TableState;
    options: ProcurementFilterOptions;
    /** The form modal, while the URL has ?create=1, ?edit= or ?view=procID. */
    form: ApprovedPrFormData | null;
    /** The Procurements View Details modal, while the URL has ?pr=procID. */
    details: ViewData | null;
    /** Its stage history, loaded on demand (?history=lot|prItemID). */
    stageHistory?: HistoryRow[];
};

const PERM = 'b::a::c::approved::p::r';

/** URL param that opens a modal over the list, and the prop it fills. */
const DIALOGS = {
    edit: 'form',
    create: 'form',
    view: 'form',
    // The PR number: the Procurements View Details modal.
    pr: 'details',
} as const;
type DialogParam = keyof typeof DIALOGS;

/** The current query without any modal params. */
function listQuery(): Record<string, string> {
    const query = Object.fromEntries(
        new URLSearchParams(window.location.search),
    );
    for (const param of [...Object.keys(DIALOGS), 'history']) {
        delete query[param];
    }

    return query;
}

/** Open a modal: the URL gets ?{param}=id and only its prop is fetched. */
function openDialog(param: DialogParam, id: string): void {
    router.get(
        window.location.pathname,
        { ...listQuery(), [param]: id },
        { only: [DIALOGS[param]], preserveState: true, preserveScroll: true },
    );
}

/** Close it: drop the param (replacing the history entry). */
function closeDialog(param: DialogParam): void {
    router.get(window.location.pathname, listQuery(), {
        only: [DIALOGS[param]],
        preserveState: true,
        preserveScroll: true,
        replace: true,
    });
}

/** v1 BacApprovedPrIndexPage. */
export default function BacApprovedPrIndex({
    approvedPrs,
    table,
    options,
    form,
    details,
    stageHistory,
}: Props) {
    const can = useCan();

    const columns: DataTableColumn<Row>[] = [
        {
            id: 'actions',
            header: () => <span className="sr-only">Actions</span>,
            cell: ({ row }) => (
                <div className="w-8">
                    <RowMenu
                        procID={row.original.procID}
                        filepath={row.original.filepath}
                        can={can}
                    />
                </div>
            ),
        },
        {
            id: 'pr_number',
            accessorKey: 'pr_number',
            header: 'PR Number',
            enableSorting: true,
            cell: ({ row }) => {
                const chip =
                    'inline-flex rounded-md border border-border bg-muted/60 px-1.5 py-px tabular-nums text-sm leading-5 font-bold whitespace-nowrap text-foreground';
                const procID = row.original.procID;

                return can('view_procurement') ? (
                    // A click opens the Procurements View Details modal here;
                    // Ctrl/Cmd/middle-click still open the link in a new tab.
                    <a
                        href={`/bac-approved-pr?pr=${encodeURIComponent(procID)}`}
                        onClick={(e) => {
                            if (
                                e.button !== 0 ||
                                e.ctrlKey ||
                                e.metaKey ||
                                e.shiftKey ||
                                e.altKey
                            ) {
                                return;
                            }
                            e.preventDefault();
                            openDialog('pr', procID);
                        }}
                        className={cn(
                            chip,
                            'hover:border-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300',
                        )}
                    >
                        {row.original.pr_number}
                    </a>
                ) : (
                    <span className={chip}>{row.original.pr_number}</span>
                );
            },
        },
        {
            id: 'project',
            header: 'Procurement Program / Project',
            cell: ({ row }) => (
                <div
                    className="line-clamp-2 max-w-md min-w-64 text-sm leading-snug font-medium whitespace-normal text-foreground"
                    title={row.original.procurement_program_project ?? ''}
                >
                    {row.original.procurement_program_project || (
                        <span className="font-normal text-muted-foreground">
                            —
                        </span>
                    )}
                </div>
            ),
        },
        {
            id: 'date_receipt',
            accessorKey: 'date_receipt',
            header: 'Date Receipt',
            enableSorting: true,
            cell: ({ row }) => {
                const date = formatDate(row.original.date_receipt);

                return date ? (
                    <div className="leading-tight whitespace-nowrap">
                        <div className="text-sm font-medium">{date}</div>
                        <div className="text-xs text-muted-foreground">
                            {relativeDay(date)}
                        </div>
                    </div>
                ) : (
                    <span className="text-muted-foreground">—</span>
                );
            },
        },
        {
            id: 'classification',
            header: 'Classification',
            cell: ({ row }) => {
                const p = row.original;
                const bac =
                    p.bac_category && p.bac_category !== 'N/A'
                        ? p.bac_category
                        : null;

                return (
                    <div className="min-w-40 space-y-0.5 whitespace-normal">
                        <div className="flex flex-wrap items-center gap-x-1 gap-y-0.5">
                            <span className="text-sm leading-snug font-medium">
                                {p.cluster || '—'}
                            </span>
                            {p.division && (
                                <span className="text-xs text-muted-foreground">
                                    <span aria-hidden="true">&middot; </span>
                                    {p.division}
                                </span>
                            )}
                        </div>
                        {(bac || p.category) && (
                            <div className="flex flex-wrap items-center gap-x-1 gap-y-0.5 text-xs text-muted-foreground">
                                {bac && (
                                    <span className="font-medium">{bac}</span>
                                )}
                                {bac && p.category && (
                                    <span aria-hidden="true">&middot;</span>
                                )}
                                {p.category}
                            </div>
                        )}
                    </div>
                );
            },
        },
        {
            id: 'abc',
            accessorKey: 'abc',
            header: 'ABC Amount',
            enableSorting: true,
            cell: ({ row }) => <Amount value={row.original.abc} />,
        },
        {
            id: 'last_updated_at',
            accessorKey: 'last_updated',
            header: 'Last Updated',
            enableSorting: true,
            cell: ({ row }) =>
                row.original.last_updated ? (
                    <LastUpdated value={row.original.last_updated} />
                ) : (
                    <span className="text-muted-foreground">—</span>
                ),
        },
    ];

    return (
        <>
            <Head title="BAC Approved PR" />
            {/* No title row: the New button lives in the toolbar. */}
            <PageHeader fullWidth />
            <div className="space-y-4">
                <DataTable
                    columns={columns}
                    rows={approvedPrs}
                    state={table}
                    only={['approvedPrs', 'table', 'options']}
                    searchPlaceholder="Search by PR No. or Project..."
                    getRowId={(row) => row.procID}
                    hasTitleRow={false}
                    rightAlignedColumns={['abc']}
                    emptyAction={
                        can(`create_${PERM}`) ? (
                            <Button
                                size="sm"
                                onClick={() => openDialog('create', '1')}
                                className="mt-2 bg-primary text-primary-foreground hover:bg-primary/90"
                            >
                                <Plus />
                                New Approved PR
                            </Button>
                        ) : undefined
                    }
                    stickyColumns={{ actions: '0', pr_number: '3rem' }}
                    toolbar={(api) => (
                        <ProcurementFilters
                            api={api}
                            options={options}
                            trailing={
                                can(`create_${PERM}`) ? (
                                    <Button
                                        onClick={() =>
                                            openDialog('create', '1')
                                        }
                                        className="h-8 bg-primary text-primary-foreground hover:bg-primary/90"
                                    >
                                        <Plus />
                                        New Approved PR
                                    </Button>
                                ) : undefined
                            }
                        />
                    )}
                />
            </div>

            {form && (
                <ApprovedPrDialog
                    key={`${form.mode}-${form.procID ?? 'new'}`}
                    data={form}
                    // The list's query rides along: saving returns to the same page.
                    submitUrl={
                        form.mode === 'create'
                            ? `/bac-approved-pr${window.location.search}`
                            : `/bac-approved-pr/${form.procID}${window.location.search}`
                    }
                    // The mode is also the URL param (create / edit / view).
                    onClose={() => closeDialog(form.mode)}
                />
            )}

            {details && (
                <ProcurementDetailsDialog
                    details={details}
                    stageHistory={stageHistory}
                    onClose={() => closeDialog('pr')}
                />
            )}
        </>
    );
}

function RowMenu({
    procID,
    filepath,
    can,
}: {
    procID: string;
    filepath: string;
    can: (permission: string) => boolean;
}) {
    // "View PR" opens the document (external); Edit opens the modal.
    const links: {
        label: string;
        icon: typeof ExternalLink;
        tone: string;
        href?: string;
        onSelect?: () => void;
    }[] = [
        can(`view_${PERM}`) && {
            href: filepath,
            label: 'View PR',
            icon: ExternalLink,
            tone: 'text-blue-600 dark:text-blue-400',
        },
        can(`edit_${PERM}`) && {
            onSelect: () => openDialog('edit', procID),
            label: 'Edit',
            icon: Pencil,
            tone: 'text-amber-600 dark:text-amber-400',
        },
    ].filter((link) => link !== false);

    if (links.length === 0) {
        return null;
    }

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button
                    variant="ghost"
                    size="icon"
                    className="size-7 text-muted-foreground hover:text-foreground data-[state=open]:bg-accent data-[state=open]:text-foreground"
                    aria-label="Row actions"
                >
                    <MoreVertical />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="min-w-48">
                {links.map((link) =>
                    link.href ? (
                        <DropdownMenuItem key={link.label} asChild>
                            <a
                                href={link.href}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="cursor-pointer gap-2.5 font-medium"
                            >
                                <link.icon
                                    className={cn('size-4', link.tone)}
                                />
                                {link.label}
                            </a>
                        </DropdownMenuItem>
                    ) : (
                        <DropdownMenuItem
                            key={link.label}
                            onSelect={link.onSelect}
                            className="cursor-pointer gap-2.5 font-medium"
                        >
                            <link.icon className={cn('size-4', link.tone)} />
                            {link.label}
                        </DropdownMenuItem>
                    ),
                )}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
