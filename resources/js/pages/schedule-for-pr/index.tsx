import { Head, router } from '@inertiajs/react';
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
import { Amount, LastUpdated } from '@/components/pmis/cells';
import { PageHeader } from '@/components/pmis/page-header';
import type {
    ScheduleFormData,
    SchedulePicker,
} from '@/components/pmis/schedule/schedule-form-dialog';
import { ScheduleFormDialog } from '@/components/pmis/schedule/schedule-form-dialog';
import type { StatusTone } from '@/components/pmis/status-badge';
import { StatusBadge } from '@/components/pmis/status-badge';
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
    abc: number;
    two_percent: number;
    five_percent: number;
    thirty_percent: number;
    action_taken: string | null;
    next_bidding_schedule: string | null;
    google_drive_link: string | null;
    last_updated: string | null;
};

type Props = {
    schedules: Paginated<Row>;
    table: TableState;
    /** The form modal, while the URL has ?create=1&type=… or ?edit=id. */
    form: ScheduleFormData | null;
    /** Its Select picker's results, loaded on demand. */
    picker?: SchedulePicker;
};

const PERM = 'schedule::for::procurement';

/** URL param that opens a modal over the list, and the prop it fills. */
const DIALOGS = { edit: 'form', create: 'form' } as const;
type DialogParam = keyof typeof DIALOGS;

/** The current query without any modal params (or the picker's). */
function listQuery(): Record<string, string> {
    const query = Object.fromEntries(
        new URLSearchParams(window.location.search),
    );
    for (const param of [
        ...Object.keys(DIALOGS),
        'type',
        'picker_search',
        'picker_page',
    ]) {
        delete query[param];
    }

    return query;
}

/**
 * Open a modal: the URL gets ?{param}=id (plus `extra`, e.g. the chosen
 * type) and only its prop is fetched.
 */
function openDialog(
    param: DialogParam,
    id: string,
    extra: Record<string, string> = {},
): void {
    router.get(
        window.location.pathname,
        { ...listQuery(), [param]: id, ...extra },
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

/** v1 bidding status colours, folded into the shared badge tones. */
function statusTone(status: string): StatusTone {
    if (status.includes('Awarded') || status.includes('Post-Qualified')) {
        return 'emerald';
    }
    if (status.includes('Failed') || status.includes('For Checking')) {
        return 'red';
    }
    if (status === 'For Posting' || status === 'Posted') {
        return 'blue';
    }
    if (
        status.includes('Evaluation') ||
        status === 'For Bid Docs' ||
        status === 'For Biddocs'
    ) {
        return 'amber';
    }

    return 'muted';
}

/** v1 ScheduleForPrIndexPage. */
export default function ScheduleIndex({
    schedules,
    table,
    form,
    picker,
}: Props) {
    const can = useCan();
    const [choosing, setChoosing] = useState(false);

    const columns: DataTableColumn<Row>[] = [
        {
            id: 'actions',
            header: () => <span className="sr-only">Actions</span>,
            cell: ({ row }) => (
                <div className="w-8">
                    <RowMenu
                        id={row.original.id}
                        fileLink={row.original.google_drive_link}
                        can={can}
                    />
                </div>
            ),
        },
        {
            id: 'ib_number',
            accessorKey: 'ib_number',
            header: 'IB Number',
            enableSorting: true,
            cell: ({ row }) => (
                <span className="inline-flex items-center rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-px font-mono text-[11px] leading-4 font-bold whitespace-nowrap text-emerald-700 dark:border-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">
                    {row.original.ib_number}
                </span>
            ),
        },
        {
            id: 'opening_of_bids',
            accessorKey: 'opening_of_bids',
            header: 'Opening of Bids',
            enableSorting: true,
            cell: ({ row }) =>
                row.original.opening_of_bids ? (
                    <span className="text-xs font-medium whitespace-nowrap">
                        {row.original.opening_of_bids}
                    </span>
                ) : (
                    <span className="text-muted-foreground">—</span>
                ),
        },
        {
            id: 'project_name',
            header: 'Name of Project',
            cell: ({ row }) => (
                <div
                    className="line-clamp-2 max-w-md min-w-64 text-xs leading-snug font-medium whitespace-normal text-foreground"
                    title={row.original.project_name ?? ''}
                >
                    {row.original.project_name || (
                        <span className="font-normal text-muted-foreground">
                            —
                        </span>
                    )}
                </div>
            ),
        },
        {
            id: 'is_framework',
            header: 'Framework',
            cell: ({ row }) =>
                row.original.is_framework ? (
                    <StatusBadge tone="emerald" icon={CheckCircle2}>
                        Yes
                    </StatusBadge>
                ) : (
                    <StatusBadge icon={XCircle}>No</StatusBadge>
                ),
        },
        {
            id: 'status',
            header: 'Bidding Status',
            cell: ({ row }) =>
                row.original.status ? (
                    <StatusBadge
                        tone={statusTone(row.original.status)}
                        className="whitespace-nowrap"
                    >
                        {row.original.status}
                    </StatusBadge>
                ) : null,
        },
        {
            id: 'abc',
            accessorKey: 'abc',
            header: 'ABC Amount',
            enableSorting: true,
            cell: ({ row }) => <Amount value={row.original.abc} />,
        },
        {
            id: 'two_percent',
            header: '2%',
            cell: ({ row }) => <Amount value={row.original.two_percent} />,
        },
        {
            id: 'five_percent',
            header: '5%',
            cell: ({ row }) => <Amount value={row.original.five_percent} />,
        },
        {
            id: 'thirty_percent',
            header: '30%',
            cell: ({ row }) => <Amount value={row.original.thirty_percent} />,
        },
        {
            id: 'action_taken',
            accessorKey: 'action_taken',
            header: 'Action Taken',
        },
        {
            id: 'next_bidding_schedule',
            accessorKey: 'next_bidding_schedule',
            header: 'Next Bidding',
            enableSorting: true,
            cell: ({ row }) =>
                row.original.next_bidding_schedule ? (
                    <span className="text-xs font-medium whitespace-nowrap">
                        {row.original.next_bidding_schedule}
                    </span>
                ) : (
                    <span className="text-muted-foreground">—</span>
                ),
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
            <Head title="Schedule for PR" />
            <PageHeader fullWidth />
            <div className="space-y-4">
                <DataTable
                    columns={columns}
                    rows={schedules}
                    state={table}
                    only={['schedules', 'table']}
                    searchPlaceholder="Search by IB No. or Project Name..."
                    getRowId={(row) => String(row.id)}
                    hasTitleRow={false}
                    rightAlignedColumns={[
                        'abc',
                        'two_percent',
                        'five_percent',
                        'thirty_percent',
                    ]}
                    emptyAction={
                        can(`create_${PERM}`) ? (
                            <Button
                                size="sm"
                                onClick={() => setChoosing(true)}
                                className="mt-2 bg-emerald-600 text-white hover:bg-emerald-700"
                            >
                                <CalendarPlus />
                                Schedule
                            </Button>
                        ) : undefined
                    }
                    stickyColumns={{ actions: '0', ib_number: '3rem' }}
                    toolbar={() =>
                        can(`create_${PERM}`) ? (
                            <Button
                                onClick={() => setChoosing(true)}
                                className="ml-auto h-8 bg-emerald-600 text-white hover:bg-emerald-700"
                            >
                                <CalendarPlus />
                                Schedule
                            </Button>
                        ) : null
                    }
                />
            </div>

            {/* v1: choose the procurement type before scheduling. */}
            <Dialog open={choosing} onOpenChange={setChoosing}>
                <DialogContent className="border-t-2 border-t-emerald-600 sm:max-w-md">
                    <DialogHeader className="-mx-5 -mt-5 rounded-t-xl border-b border-emerald-100 bg-emerald-50 px-5 py-3 pr-12 dark:border-emerald-500/20 dark:bg-emerald-500/10">
                        <DialogTitle className="text-emerald-800 dark:text-emerald-200">
                            Select Procurement Type
                        </DialogTitle>
                        <DialogDescription>
                            Please choose the type of procurement you are
                            creating schedule for.
                        </DialogDescription>
                    </DialogHeader>
                    {/* The choice opens the New modal for that type. */}
                    <div className="grid grid-cols-2 gap-3">
                        {(
                            [
                                ['perLot', 'Per Lot'],
                                ['perItem', 'Per Item'],
                            ] as const
                        ).map(([type, label]) => (
                            <Button
                                key={type}
                                variant="outline"
                                className="h-12"
                                onClick={() => {
                                    setChoosing(false);
                                    openDialog('create', '1', { type });
                                }}
                            >
                                {label}
                            </Button>
                        ))}
                    </div>
                </DialogContent>
            </Dialog>

            {form && (
                <ScheduleFormDialog
                    key={`${form.mode}-${form.scheduleId ?? 'new'}`}
                    data={form}
                    picker={picker}
                    // The list's query rides along: saving returns to the same page.
                    submitUrl={
                        form.mode === 'edit'
                            ? `/schedule-for-procurement/${form.scheduleId}${window.location.search}`
                            : `/schedule-for-procurement${window.location.search}`
                    }
                    // The mode is also the URL param (create / edit).
                    onClose={() => closeDialog(form.mode)}
                />
            )}
        </>
    );
}

function RowMenu({
    id,
    fileLink,
    can,
}: {
    id: number;
    fileLink: string | null;
    can: (permission: string) => boolean;
}) {
    // "View File" opens the Drive link (external); Edit opens the modal.
    const links: {
        label: string;
        icon: typeof ExternalLink;
        tone: string;
        href?: string;
        onSelect?: () => void;
    }[] = [
        can(`view_${PERM}`) &&
            fileLink && {
                href: fileLink,
                label: 'View File',
                icon: ExternalLink,
                tone: 'text-blue-600 dark:text-blue-400',
            },
        can(`edit_${PERM}`) && {
            onSelect: () => openDialog('edit', String(id)),
            label: 'Edit',
            icon: Pencil,
            tone: 'text-amber-600 dark:text-amber-400',
        },
    ].filter((link) => !!link);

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
