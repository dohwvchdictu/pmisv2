import { Head, Link } from '@inertiajs/react';
import {
    CalendarPlus,
    CheckCircle2,
    ExternalLink,
    MoreVertical,
    Pencil,
    XCircle,
} from 'lucide-react';
import { useState } from 'react';
import type { DataTableColumn } from '@/components/data-table';
import { DataTable } from '@/components/data-table';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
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
    id: number;
    ib_number: string;
    opening_of_bids: string | null;
    project_name: string;
    is_framework: boolean;
    status: string;
    abc: string;
    two_percent: string;
    five_percent: string;
    thirty_percent: string;
    action_taken: string | null;
    next_bidding_schedule: string | null;
    google_drive_link: string | null;
};

type Props = { schedules: Paginated<Row>; table: TableState };

const PERM = 'schedule::for::procurement';

/** v1 bidding status colours. */
function statusTone(status: string): string {
    if (status === 'Awarded') {
        return 'border-lime-300 bg-lime-100 text-lime-800 dark:border-lime-700 dark:bg-lime-900/40 dark:text-lime-200';
    }
    if (status.includes('Failed')) {
        return 'border-red-300 bg-red-100 text-red-800 dark:border-red-700 dark:bg-red-900/40 dark:text-red-200';
    }
    if (status.includes('For Checking')) {
        return 'border-rose-300 bg-rose-100 text-rose-800 dark:border-rose-700 dark:bg-rose-900/40 dark:text-rose-200';
    }
    if (status.includes('On Hold') || status.includes('On-Hold')) {
        return 'border-slate-300 bg-slate-100 text-slate-800 dark:border-slate-700 dark:bg-slate-900/40 dark:text-slate-200';
    }
    if (status === 'For Posting') {
        return 'border-blue-300 bg-blue-100 text-blue-800 dark:border-blue-700 dark:bg-blue-900/40 dark:text-blue-200';
    }
    if (status === 'Posted') {
        return 'border-sky-300 bg-sky-100 text-sky-800 dark:border-sky-700 dark:bg-sky-900/40 dark:text-sky-200';
    }
    if (status.includes('Evaluation')) {
        return 'border-orange-300 bg-orange-100 text-orange-800 dark:border-orange-700 dark:bg-orange-900/40 dark:text-orange-200';
    }
    if (status === 'For Bid Docs' || status === 'For Biddocs') {
        return 'border-amber-300 bg-amber-100 text-amber-800 dark:border-amber-700 dark:bg-amber-900/40 dark:text-amber-200';
    }
    if (status.includes('Post-Qualified')) {
        return 'border-emerald-300 bg-emerald-100 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-200';
    }
    if (status === 'Partially Awarded') {
        return 'border-green-300 bg-green-100 text-green-800 dark:border-green-700 dark:bg-green-900/40 dark:text-green-200';
    }

    return 'border-gray-300 bg-gray-100 text-gray-800 dark:border-neutral-600 dark:bg-neutral-700 dark:text-gray-200';
}

const peso = (value: string) => (
    <div className="text-right whitespace-nowrap">
        <span className="text-xs text-gray-500">₱</span> {value}
    </div>
);

/** v1 ScheduleForPrIndexPage. */
export default function ScheduleIndex({ schedules, table }: Props) {
    const can = useCan();
    const [choosing, setChoosing] = useState(false);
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
                            {can(`view_${PERM}`) &&
                                row.original.google_drive_link && (
                                    <DropdownMenuItem asChild>
                                        <a
                                            href={
                                                row.original.google_drive_link
                                            }
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="font-medium text-blue-600 dark:text-blue-400"
                                        >
                                            <ExternalLink className="size-4 text-blue-600" />
                                            View File
                                        </a>
                                    </DropdownMenuItem>
                                )}
                            {can(`edit_${PERM}`) && (
                                <DropdownMenuItem asChild>
                                    <Link
                                        href={`/schedule-for-procurement/${row.original.id}/edit${listQuery}`}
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
            id: 'ib_number',
            header: 'IB Number',
            cell: ({ row }) => (
                <span className="font-semibold whitespace-nowrap text-emerald-700 dark:text-emerald-300">
                    {row.original.ib_number}
                </span>
            ),
        },
        {
            id: 'opening_of_bids',
            header: 'Opening of Bids',
            cell: ({ row }) => (
                <span className="whitespace-nowrap">
                    {row.original.opening_of_bids}
                </span>
            ),
        },
        {
            id: 'project_name',
            header: 'Name of Project',
            cell: ({ row }) => (
                <div
                    className="min-w-72 whitespace-normal"
                    title={row.original.project_name}
                >
                    {row.original.project_name}
                </div>
            ),
        },
        {
            id: 'is_framework',
            header: 'Framework',
            cell: ({ row }) =>
                row.original.is_framework ? (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                        <CheckCircle2 className="size-4" /> Yes
                    </span>
                ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700">
                        <XCircle className="size-4" /> No
                    </span>
                ),
        },
        {
            id: 'status',
            header: 'Bidding Status',
            cell: ({ row }) =>
                row.original.status ? (
                    <span
                        className={cn(
                            'inline-flex rounded-lg border px-2.5 py-1 text-xs font-semibold whitespace-nowrap',
                            statusTone(row.original.status),
                        )}
                    >
                        {row.original.status}
                    </span>
                ) : null,
        },
        {
            id: 'abc',
            header: () => <div className="text-right">ABC Amount</div>,
            cell: ({ row }) => peso(row.original.abc),
        },
        {
            id: 'two_percent',
            header: () => <div className="text-right">2%</div>,
            cell: ({ row }) => peso(row.original.two_percent),
        },
        {
            id: 'five_percent',
            header: () => <div className="text-right">5%</div>,
            cell: ({ row }) => peso(row.original.five_percent),
        },
        {
            id: 'thirty_percent',
            header: () => <div className="text-right">30%</div>,
            cell: ({ row }) => peso(row.original.thirty_percent),
        },
        {
            id: 'action_taken',
            accessorKey: 'action_taken',
            header: 'Action Taken',
        },
        {
            id: 'next_bidding_schedule',
            header: 'Next Bidding',
            cell: ({ row }) => (
                <span className="whitespace-nowrap">
                    {row.original.next_bidding_schedule}
                </span>
            ),
        },
    ];

    return (
        <>
            <Head title="Schedule for PR" />
            <div className="space-y-5">
                <header className="flex flex-wrap items-center justify-between gap-3">
                    <h1 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-white">
                        Schedule for PR
                    </h1>
                    {can(`create_${PERM}`) && (
                        <Button
                            onClick={() => setChoosing(true)}
                            className="bg-emerald-600 text-white hover:bg-emerald-700"
                        >
                            <CalendarPlus />
                            Schedule
                        </Button>
                    )}
                </header>

                <DataTable
                    columns={columns}
                    rows={schedules}
                    state={table}
                    only={['schedules', 'table']}
                    searchPlaceholder="Search by IB No. or Project Name..."
                    getRowId={(row) => String(row.id)}
                />
            </div>

            {/* v1: choose the procurement type before scheduling. */}
            <Dialog open={choosing} onOpenChange={setChoosing}>
                <DialogContent className="border-t-4 border-t-emerald-600 sm:max-w-md">
                    <DialogHeader className="-mx-6 -mt-6 rounded-t-xl border-b border-emerald-100 bg-emerald-50 px-6 py-4 pr-12 dark:border-emerald-500/20 dark:bg-emerald-500/10">
                        <DialogTitle className="text-emerald-800 dark:text-emerald-200">
                            Select Procurement Type
                        </DialogTitle>
                        <DialogDescription>
                            Please choose the type of procurement you are
                            creating schedule for.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid grid-cols-2 gap-3">
                        <Button asChild variant="outline" className="h-12">
                            <Link href="/schedule-for-procurement/create?type=perLot">
                                Per Lot
                            </Link>
                        </Button>
                        <Button asChild variant="outline" className="h-12">
                            <Link href="/schedule-for-procurement/create?type=perItem">
                                Per Item
                            </Link>
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
        </>
    );
}
