import { Head, Link } from '@inertiajs/react';
import { ExternalLink, MoreVertical, Pencil, Plus } from 'lucide-react';
import type { DataTableColumn } from '@/components/data-table';
import { DataTable } from '@/components/data-table';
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
};

const PERM = 'b::a::c::approved::p::r';

/** v1 BacApprovedPrIndexPage. */
export default function BacApprovedPrIndex({
    approvedPrs,
    table,
    options,
}: Props) {
    const can = useCan();
    // v1 passes the list state to Edit so Save/Cancel return here.
    const listQuery =
        typeof window === 'undefined' ? '' : window.location.search;

    const columns: DataTableColumn<Row>[] = [
        {
            id: 'actions',
            header: () => <span className="sr-only">Actions</span>,
            cell: ({ row }) => (
                <div className="w-8">
                    <RowMenu
                        filepath={row.original.filepath}
                        editHref={`/bac-approved-pr/${row.original.procID}/edit${listQuery}`}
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
            cell: ({ row }) => (
                <span className="inline-flex rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-mono text-sm font-bold whitespace-nowrap text-emerald-700 dark:border-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">
                    {row.original.pr_number}
                </span>
            ),
        },
        {
            id: 'project',
            header: 'Procurement Program / Project',
            cell: ({ row }) => (
                <div
                    className="line-clamp-2 max-w-md min-w-72 text-[13px] leading-snug font-medium whitespace-normal text-foreground"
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
                        <div className="text-[11px] text-muted-foreground">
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
                    <div className="min-w-48 space-y-1 whitespace-normal">
                        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                            <span className="text-[13px] leading-snug font-medium">
                                {p.cluster || '—'}
                            </span>
                            {p.division && (
                                <span className="rounded bg-muted px-1.5 py-px text-[11px] font-medium text-muted-foreground">
                                    {p.division}
                                </span>
                            )}
                        </div>
                        {(bac || p.category) && (
                            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">
                                {bac && (
                                    <span className="rounded border px-1.5 py-px text-[11px] font-medium">
                                        {bac}
                                    </span>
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
            <div className="space-y-5">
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
                                asChild
                                size="sm"
                                className="mt-2 bg-emerald-600 text-white hover:bg-emerald-700"
                            >
                                <Link href="/bac-approved-pr/create">
                                    <Plus />
                                    New Approved PR
                                </Link>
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
                                        asChild
                                        className="h-10 bg-emerald-600 text-white hover:bg-emerald-700"
                                    >
                                        <Link href="/bac-approved-pr/create">
                                            <Plus />
                                            New Approved PR
                                        </Link>
                                    </Button>
                                ) : undefined
                            }
                        />
                    )}
                />
            </div>
        </>
    );
}

function RowMenu({
    filepath,
    editHref,
    can,
}: {
    filepath: string;
    editHref: string;
    can: (permission: string) => boolean;
}) {
    const links = [
        can(`view_${PERM}`) && {
            href: filepath,
            label: 'View PR',
            icon: ExternalLink,
            tone: 'text-blue-600 dark:text-blue-400',
            external: true,
        },
        can(`edit_${PERM}`) && {
            href: editHref,
            label: 'Edit',
            icon: Pencil,
            tone: 'text-amber-600 dark:text-amber-400',
            external: false,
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
                    className="size-8 text-muted-foreground hover:text-foreground data-[state=open]:bg-accent data-[state=open]:text-foreground"
                    aria-label="Row actions"
                >
                    <MoreVertical />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="min-w-48">
                {links.map((link) => (
                    <DropdownMenuItem key={link.label} asChild>
                        {link.external ? (
                            <a
                                href={link.href}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="cursor-pointer gap-2.5 font-medium"
                            >
                                <link.icon className={cn('size-4', link.tone)} />
                                {link.label}
                            </a>
                        ) : (
                            <Link
                                href={link.href}
                                className="cursor-pointer gap-2.5 font-medium"
                            >
                                <link.icon className={cn('size-4', link.tone)} />
                                {link.label}
                            </Link>
                        )}
                    </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
