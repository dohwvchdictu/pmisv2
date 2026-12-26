import {
    IconAlertCircle as AlertCircle,
    IconFileSpreadsheet as FileSpreadsheet,
} from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Spinner } from '@/components/ui/spinner';
import { showAlert } from '@/lib/pmis-alert';
import { cn } from '@/lib/utils';

const POLL_MS = 2000;

/** The XSRF token Laravel keeps in a cookie (for a plain fetch). */
function xsrfToken(): string {
    const match = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]*)/);

    return match ? decodeURIComponent(match[1] ?? '') : '';
}

/**
 * Starts a queued export from a report page and returns its id. The server
 * answers JSON (not a redirect to /exports) when asked for it.
 */
export async function startExport(
    url: string,
    data: Record<string, string | number>,
): Promise<number> {
    const response = await fetch(url, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
            'X-XSRF-TOKEN': xsrfToken(),
        },
        body: JSON.stringify(data),
    });

    if (!response.ok) {
        throw new Error(`Export request failed (${response.status})`);
    }

    return ((await response.json()) as { id: number }).id;
}

type Progress = {
    status: 'queued' | 'processing' | 'completed' | 'failed';
    rows: number | null;
    download: string | null;
};

/** Queued this long without starting: the background worker is probably off. */
const STALLED_MS = 15_000;

/**
 * A loading overlay while a queued export is generated. It shows the status
 * (Queued, then Processing) and the time taken, downloads the file as soon as
 * it is ready and closes. It can't be dismissed while the export runs; it
 * gets a Close button if the export fails or doesn't start.
 */
export function ExportProgressDialog({
    exportId,
    title,
    onClose,
}: {
    exportId: number;
    title: string;
    onClose: () => void;
}) {
    const [progress, setProgress] = useState<Progress>({
        status: 'queued',
        rows: null,
        download: null,
    });
    const [seconds, setSeconds] = useState(0);
    const failed = progress.status === 'failed';

    useEffect(() => {
        let stopped = false;
        let timer: number | undefined;

        const check = async () => {
            try {
                const response = await fetch(`/exports/${exportId}/status`, {
                    headers: { Accept: 'application/json' },
                    credentials: 'same-origin',
                });

                if (response.ok) {
                    const body = (await response.json()) as Progress;

                    if (stopped) {
                        return;
                    }

                    setProgress(body);

                    if (body.status === 'completed' && body.download) {
                        window.location.assign(body.download);
                        onClose();

                        return;
                    }

                    if (body.status === 'failed') {
                        return;
                    }
                } else if (
                    response.status >= 400 &&
                    response.status < 500 &&
                    response.status !== 429
                ) {
                    // Signed out, no access or gone: polling again won't help.
                    if (!stopped) {
                        setProgress((p) => ({ ...p, status: 'failed' }));
                    }

                    return;
                }
                // A server error or a restart: try again on the next tick.
            } catch {
                // A network blip: try again on the next tick.
            }

            timer = window.setTimeout(check, POLL_MS);
        };

        timer = window.setTimeout(check, 500);

        return () => {
            stopped = true;
            window.clearTimeout(timer);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [exportId]);

    useEffect(() => {
        if (failed) {
            return;
        }

        const tick = window.setInterval(() => setSeconds((n) => n + 1), 1000);

        return () => window.clearInterval(tick);
    }, [failed]);

    const stalled =
        progress.status === 'queued' && seconds * 1000 >= STALLED_MS;
    const closable = failed || stalled;
    const label = failed
        ? 'The export failed'
        : progress.status === 'processing'
          ? 'Generating the Excel file…'
          : 'Waiting for the background worker…';
    const clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

    return (
        <Dialog open onOpenChange={(open) => !open && closable && onClose()}>
            <DialogContent
                // Not dismissable while it runs (no X, Esc or outside click).
                onEscapeKeyDown={(e) => !closable && e.preventDefault()}
                onInteractOutside={(e) => !closable && e.preventDefault()}
                className={cn(
                    'gap-0 overflow-hidden p-0 sm:max-w-md',
                    !closable && '[&>button]:hidden',
                )}
            >
                <DialogHeader
                    data-modal-tone="brand"
                    className="bg-pmis-chrome px-5 py-3 pr-12 text-left"
                >
                    <DialogTitle className="text-white">
                        {failed ? 'Export failed' : 'Preparing your export'}
                    </DialogTitle>
                    <DialogDescription className="text-[#e7efe7]">
                        {title}
                    </DialogDescription>
                </DialogHeader>
                <div className="flex flex-col items-center gap-3 px-6 py-8 text-center">
                    <span
                        className={cn(
                            'flex size-16 items-center justify-center rounded-full',
                            failed
                                ? 'bg-red-50 dark:bg-red-900/30'
                                : 'bg-pmis-head',
                        )}
                    >
                        {failed ? (
                            <AlertCircle className="size-8 text-red-600" />
                        ) : (
                            <Spinner className="size-8 text-pmis-mid dark:text-pmis-akapulko" />
                        )}
                    </span>
                    <p className="text-sm font-semibold">{label}</p>
                    {!failed && (
                        <p className="flex items-center gap-1.5 text-xs text-muted-foreground tabular-nums">
                            <FileSpreadsheet className="size-3.5" />
                            {progress.rows !== null &&
                                `${progress.rows.toLocaleString()} rows · `}
                            {clock}
                        </p>
                    )}
                    <p className="max-w-xs text-xs text-muted-foreground">
                        {failed
                            ? 'Something went wrong while generating the file. Please try again.'
                            : 'It downloads automatically when it is ready.'}
                    </p>
                    {stalled && (
                        <p className="max-w-xs rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-200">
                            Still waiting to start. The background worker
                            (queue) may not be running; ask the administrator to
                            start it. You can close this and export again later.
                        </p>
                    )}
                </div>
                {closable && (
                    <DialogFooter className="border-t border-border p-3">
                        <Button variant="secondary" onClick={onClose}>
                            Close
                        </Button>
                    </DialogFooter>
                )}
            </DialogContent>
        </Dialog>
    );
}

/**
 * A report's Export button: `start(data)` posts the filters (flat) to
 * `url`, then `dialog` (render it once) shows the loading overlay and
 * downloads the file when it is ready.
 */
export function useReportExport(
    url: string,
    title: string,
): {
    exporting: boolean;
    start: (data: Record<string, string | number>) => Promise<void>;
    dialog: ReactNode;
} {
    const [exporting, setExporting] = useState(false);
    const [exportId, setExportId] = useState<number | null>(null);

    const start = async (data: Record<string, string | number>) => {
        setExporting(true);

        try {
            setExportId(await startExport(url, data));
        } catch {
            showAlert({
                title: 'Error',
                text: 'The export could not be started. Please try again.',
                icon: 'error',
                toast: true,
                position: 'top-end',
            });
        } finally {
            setExporting(false);
        }
    };

    return {
        exporting,
        start,
        dialog:
            exportId === null ? null : (
                <ExportProgressDialog
                    exportId={exportId}
                    title={title}
                    onClose={() => setExportId(null)}
                />
            ),
    };
}
