import { Head, Link } from '@inertiajs/react';
import { ExternalLink, MoreVertical, Pencil, Plus } from 'lucide-react';
import type { DataTableColumn } from '@/components/data-table';
import { DataTable } from '@/components/data-table';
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
import type { Paginated, TableState } from '@/types';

type Row = {
    procID: string;
    pr_number: string;
    procurement_program_project: string;
    cluster: string;
    abc: string;
    filepath: string;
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
            cell: ({ row }) =>
                can(`view_${PERM}`) || can(`edit_${PERM}`) ? (
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button
                                variant="outline"
                                size="icon"
                                className="size-8"
                                aria-label="Actions"
                            >
                                <MoreVertical />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="start" className="min-w-40">
                            {can(`view_${PERM}`) && (
                                <DropdownMenuItem asChild>
                                    <a
                                        href={row.original.filepath}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="font-medium text-blue-600 dark:text-blue-400"
                                    >
                                        <ExternalLink className="size-4 text-blue-600" />
                                        View PR
                                    </a>
                                </DropdownMenuItem>
                            )}
                            {can(`edit_${PERM}`) && (
                                <DropdownMenuItem asChild>
                                    <Link
                                        href={`/bac-approved-pr/${row.original.procID}/edit${listQuery}`}
                                        className="font-medium text-amber-600 dark:text-amber-400"
                                    >
                                        <Pencil className="size-4 text-amber-600" />
                                        Edit
                                    </Link>
                                </DropdownMenuItem>
                            )}
                        </DropdownMenuContent>
                    </DropdownMenu>
                ) : null,
        },
        {
            id: 'pr_number',
            header: 'PR Number',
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
                    className="min-w-72 text-sm whitespace-normal"
                    title={row.original.procurement_program_project}
                >
                    {row.original.procurement_program_project}
                </div>
            ),
        },
        {
            id: 'cluster',
            header: 'Cluster / Committee',
            cell: ({ row }) => (
                <span className="block min-w-32 whitespace-normal">
                    {row.original.cluster}
                </span>
            ),
        },
        {
            id: 'abc',
            header: () => <div className="text-right">ABC Amount</div>,
            cell: ({ row }) => (
                <div className="text-right font-bold whitespace-nowrap text-emerald-700 dark:text-emerald-400">
                    <span className="text-xs font-normal text-gray-500">₱</span>{' '}
                    {row.original.abc}
                </div>
            ),
        },
    ];

    return (
        <>
            <Head title="BAC Approved PR" />
            <div className="space-y-5">
                <header className="flex flex-wrap items-center justify-between gap-3">
                    <h1 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-white">
                        BAC Approved PR
                    </h1>
                    {can(`create_${PERM}`) && (
                        <Button
                            asChild
                            className="bg-emerald-600 text-white hover:bg-emerald-700"
                        >
                            <Link href="/bac-approved-pr/create">
                                <Plus />
                                New Approved PR
                            </Link>
                        </Button>
                    )}
                </header>

                <DataTable
                    columns={columns}
                    rows={approvedPrs}
                    state={table}
                    only={['approvedPrs', 'table', 'options']}
                    searchPlaceholder="Search by PR No. or Project..."
                    getRowId={(row) => row.procID}
                    toolbar={(api) => (
                        <ProcurementFilters api={api} options={options} />
                    )}
                />
            </div>
        </>
    );
}
