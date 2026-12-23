import { Head, router } from '@inertiajs/react';
import {
    IconCalendarPlus as CalendarPlus,
    IconExternalLink as ExternalLink,
    IconDotsVertical as MoreVertical,
    IconPencil as Pencil,
} from '@tabler/icons-react';
import { useState } from 'react';
import type { DataTableColumn } from '@/components/data-table';
import { DataTable } from '@/components/data-table';
import { Amount, LastUpdated } from '@/components/pmis/cells';
import {
    ColumnsMenu,
    useHiddenColumns,
} from '@/components/pmis/column-visibility';
import type { FilterOption } from '@/components/pmis/filter-panel';
import { FilterPanel } from '@/components/pmis/filter-panel';
import { PageHeader } from '@/components/pmis/page-header';
import type {
    ScheduleFormData,
    SchedulePicker,
} from '@/components/pmis/schedule/schedule-form-dialog';
import { ModalHeader } from '@/components/pmis/modal-frame';
import { ScheduleFormDialog } from '@/components/pmis/schedule/schedule-form-dialog';
import type { StatusTone } from '@/components/pmis/status-badge';
import { StatusBadge } from '@/components/pmis/status-badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useCan } from '@/hooks/use-can';
import { cn } from '@/lib/utils';
import type { Paginated, TableState } from '@/types';
import { openModal } from '@/components/pmis/modal-visit';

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
    options: { statuses: FilterOption[] };
    /** The form modal, while the URL has ?create=1&type=… or ?edit=id. */
    form: ScheduleFormData | null;
    /** Its Select picker's results, loaded on demand. */
    picker?: SchedulePicker;
};

const PERM = 'schedule::for::procurement';

/**
 * Columns the user may hide, in table order; the row menu, IB Number and Name
 * of Project always show.
 */
const HIDEABLE_COLUMNS = [
    { id: 'opening_of_bids', label: 'Opening of Bids' },
    { id: 'is_framework', label: 'Framework' },
    { id: 'status', label: 'Bidding Status' },
    { id: 'abc', label: 'ABC Amount' },
    { id: 'two_percent', label: '2%' },
    { id: 'five_percent', label: '5%' },
    { id: 'thirty_percent', label: '30%' },
    { id: 'action_taken', label: 'Action Taken' },
    { id: 'next_bidding_schedule', label: 'Next Bidding' },
    { id: 'last_updated_at', label: 'Last Updated' },
];

/** Hidden until the user picks their own columns. */
const HIDDEN_BY_DEFAULT = ['two_percent', 'five_percent', 'thirty_percent'];

const FRAMEWORK_OPTIONS = [
    { value: '1', label: 'Yes' },
    { value: '0', label: 'No' },
];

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
    openModal({ ...listQuery(), [param]: id, ...extra }, [DIALOGS[param]]);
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
    options,
    form,
    picker,
}: Props) {
    const can = useCan();
    const columnVisibility = useHiddenColumns(
        'scheduleForPrHiddenColumns',
        HIDDEN_BY_DEFAULT,
    );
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
                <span className="inline-flex items-center rounded-md border border-border bg-muted/60 px-1.5 py-px text-sm leading-5 font-bold whitespace-nowrap text-foreground tabular-nums">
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
                    <span className="text-sm font-medium whitespace-nowrap">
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
                    className="line-clamp-2 max-w-md min-w-64 text-sm leading-snug font-medium whitespace-normal text-foreground"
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
                    <StatusBadge tone="emerald">Yes</StatusBadge>
                ) : (
                    <StatusBadge>No</StatusBadge>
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
                    <span className="text-sm font-medium whitespace-nowrap">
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
                    columns={columns.filter(
                        (c) => !columnVisibility.isHidden(c.id ?? ''),
                    )}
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
                                className="mt-2 bg-primary text-primary-foreground hover:bg-primary/90"
                            >
                                <CalendarPlus />
                                Schedule
                            </Button>
                        ) : undefined
                    }
                    stickyColumns={{ actions: '0', ib_number: '3rem' }}
                    toolbar={(api) => (
                        <FilterPanel
                            api={api}
                            fields={[
                                {
                                    key: 'status',
                                    label: 'Bidding Status',
                                    type: 'select',
                                    options: options.statuses,
                                },
                                {
                                    key: 'framework',
                                    label: 'Framework',
                                    type: 'segmented',
                                    options: FRAMEWORK_OPTIONS,
                                },
                            ]}
                            trailing={
                                <div className="flex items-center gap-2">
                                    <ColumnsMenu
                                        columns={HIDEABLE_COLUMNS}
                                        visibility={columnVisibility}
                                    />
                                    {can(`create_${PERM}`) && (
                                        <Button
                                            onClick={() => setChoosing(true)}
                                            className="h-8 bg-primary text-primary-foreground hover:bg-primary/90"
                                        >
                                            <CalendarPlus />
                                            Schedule
                                        </Button>
                                    )}
                                </div>
                            }
                        />
                    )}
                />
            </div>

            {/* v1: choose the procurement type before scheduling. */}
            <Dialog open={choosing} onOpenChange={setChoosing}>
                <DialogContent className="border-t-2 border-t-emerald-600 sm:max-w-md">
                    <ModalHeader
                        padded
                        title="Select Procurement Type"
                        description="Please choose the type of procurement you are creating schedule for."
                    />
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
