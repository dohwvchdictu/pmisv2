import { Head, usePoll } from '@inertiajs/react';
import { Download, FileSpreadsheet } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { PageHeader } from '@/components/pmis/page-header';
import type { StatusTone } from '@/components/pmis/status-badge';
import { StatusBadge } from '@/components/pmis/status-badge';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { download, index } from '@/routes/exports';

type ExportStatus = 'queued' | 'processing' | 'completed' | 'failed';

type ExportRow = {
    id: number;
    type: string;
    file_name: string;
    status: ExportStatus;
    row_count: number | null;
    error: string | null;
    created_at: string | null;
    finished_at: string | null;
};

type Props = {
    exports: ExportRow[];
    keepDays: number;
};

const POLL_MS = 3000;

const STATUS_LABEL: Record<ExportStatus, string> = {
    queued: 'Queued',
    processing: 'Processing',
    completed: 'Ready',
    failed: 'Failed',
};

const STATUS_TONE: Record<ExportStatus, StatusTone> = {
    queued: 'blue',
    processing: 'blue',
    completed: 'emerald',
    failed: 'red',
};

function ExportStatusBadge({ status }: { status: ExportStatus }) {
    return (
        <StatusBadge
            tone={STATUS_TONE[status]}
            className="min-w-24 justify-center"
        >
            {(status === 'queued' || status === 'processing') && (
                <Spinner className="size-3" />
            )}
            {STATUS_LABEL[status]}
        </StatusBadge>
    );
}

export default function ExportsIndex({ exports, keepDays }: Props) {
    const hasPending = exports.some(
        (row) => row.status === 'queued' || row.status === 'processing',
    );

    // Re-request only `exports` while something is still being generated.
    const { start, stop } = usePoll(
        POLL_MS,
        { only: ['exports'] },
        { autoStart: false },
    );

    useEffect(() => {
        if (hasPending) {
            start();
        } else {
            stop();
        }

        return stop;
    }, [hasPending, start, stop]);

    // A report's Export button lands here with ?new={id}: download that
    // file as soon as it is ready (v1 downloaded it straight away).
    const [newId, setNewId] = useState<number | null>(null);
    const downloaded = useRef(false);

    useEffect(() => {
        const id = Number(
            new URLSearchParams(window.location.search).get('new'),
        );
        setNewId(id > 0 ? id : null);
    }, []);

    const newRow = exports.find((row) => row.id === newId);

    useEffect(() => {
        if (newRow?.status === 'completed' && !downloaded.current) {
            downloaded.current = true;
            window.location.assign(download.url(newRow.id));
        }
    }, [newRow?.status, newRow?.id]);

    return (
        <>
            <Head title="Exports" />

            <PageHeader title="Exports" icon={FileSpreadsheet} />

            <div className="space-y-5">
                <p className="text-sm text-muted-foreground">
                    Excel files are generated in the background. Files are kept
                    for {keepDays} days.
                </p>

                {newRow &&
                    (newRow.status === 'queued' ||
                        newRow.status === 'processing') && (
                        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-800 dark:bg-emerald-900/20 dark:text-emerald-200">
                            <Spinner className="size-4" />
                            Preparing {newRow.file_name}. It will download
                            automatically when it is ready.
                        </div>
                    )}

                <div className="overflow-clip rounded-xl border bg-card">
                    <Table>
                        <TableHeader className="bg-muted/40">
                            <TableRow>
                                <TableHead>File</TableHead>
                                <TableHead>Rows</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead>Requested</TableHead>
                                <TableHead className="text-right">
                                    Download
                                </TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {exports.length === 0 && (
                                <TableRow>
                                    <TableCell
                                        colSpan={5}
                                        className="h-24 text-center text-muted-foreground"
                                    >
                                        No exports yet. Use "Export to Excel" on
                                        a list page.
                                    </TableCell>
                                </TableRow>
                            )}
                            {exports.map((row) => (
                                <TableRow key={row.id}>
                                    <TableCell className="font-medium">
                                        {row.file_name}
                                        {row.error && (
                                            <div className="text-xs font-normal text-destructive">
                                                {row.error}
                                            </div>
                                        )}
                                    </TableCell>
                                    <TableCell>
                                        {row.row_count?.toLocaleString() ?? '—'}
                                    </TableCell>
                                    <TableCell>
                                        <ExportStatusBadge
                                            status={row.status}
                                        />
                                    </TableCell>
                                    <TableCell>{row.created_at}</TableCell>
                                    <TableCell className="text-right">
                                        {row.status === 'completed' && (
                                            <Button
                                                asChild
                                                size="sm"
                                                variant="outline"
                                            >
                                                <a href={download.url(row.id)}>
                                                    <Download />
                                                    Download
                                                </a>
                                            </Button>
                                        )}
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>
            </div>
        </>
    );
}

ExportsIndex.layout = {
    breadcrumbs: [
        {
            title: 'Exports',
            href: index(),
        },
    ],
};
