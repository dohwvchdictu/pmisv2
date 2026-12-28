import {
    IconCheck as Check,
    IconAlertTriangle as TriangleAlert,
} from '@tabler/icons-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';

export type LotMopSummary = { label: string; count: number };

export type LotSchedule = { ib_number: string; project_name: string };

/** The PR is listed in Schedule for PR as a lot; converting leaves that entry. */
export function LotScheduleWarning({
    schedules,
}: {
    schedules: LotSchedule[];
}) {
    if (schedules.length === 0) {
        return null;
    }

    return (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-900/20 dark:text-amber-200">
            <p className="font-semibold">
                This PR is in a Schedule for PR as Per Lot.
            </p>
            <ul className="mt-1 list-inside list-disc">
                {schedules.map((schedule) => (
                    <li key={schedule.ib_number}>
                        IB No. {schedule.ib_number} — {schedule.project_name}
                    </li>
                ))}
            </ul>
            <p className="mt-1">
                The schedule is not changed: it keeps this PR and the old ABC
                until someone edits it.
            </p>
        </div>
    );
}

function Header({ title, children }: { title: string; children: string }) {
    return (
        <DialogHeader className="flex-row items-start gap-3 text-left">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-600 dark:bg-red-500/15 dark:text-red-400">
                <TriangleAlert className="size-5" />
            </span>
            <div className="space-y-1.5">
                <DialogTitle>{title}</DialogTitle>
                <DialogDescription>{children}</DialogDescription>
            </div>
        </DialogHeader>
    );
}

function DeletedRows({ summary }: { summary: LotMopSummary[] }) {
    if (summary.length === 0) {
        return null;
    }

    return (
        <div className="space-y-1.5">
            <p className="text-sm font-semibold">Will be deleted</p>
            <ul className="space-y-1 rounded-lg border border-border bg-muted/40 p-3 text-sm">
                {summary.map((row) => (
                    <li key={row.label} className="flex justify-between gap-4">
                        <span>{row.label}</span>
                        <span className="font-semibold tabular-nums">
                            {row.count}
                        </span>
                    </li>
                ))}
            </ul>
        </div>
    );
}

/**
 * Step 1, when the type toggle goes Per Lot -> Per Item: nothing has changed
 * yet, and Cancel leaves the PR Per Lot.
 */
export function ChangeToPerItemDialog({
    open,
    summary,
    schedules,
    onCancel,
    onConfirm,
}: {
    open: boolean;
    /** Empty when the PR has no Mode of Procurement data to delete. */
    summary: LotMopSummary[];
    schedules: LotSchedule[];
    onCancel: () => void;
    onConfirm: () => void;
}) {
    return (
        <Dialog open={open} onOpenChange={(o) => !o && onCancel()}>
            <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
                <Header title="Change to Per Item?">
                    The PR details are kept. Its items start fresh at Mode
                    Pending, Stage 1, and the PR cannot be changed back to Per
                    Lot once saved. Your password is asked when you save.
                </Header>
                <DeletedRows summary={summary} />
                <LotScheduleWarning schedules={schedules} />
                <DialogFooter className="pmis-brand-buttons">
                    <Button type="button" variant="outline" onClick={onCancel}>
                        Cancel
                    </Button>
                    <Button type="button" onClick={onConfirm}>
                        <Check />
                        Confirm
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

/**
 * Step 2, on "Confirm & Save": the user ticks the box and enters their
 * password. A PR with Mode of Procurement data loses it. A Radix dialog, so it
 * works over the form's modal; the server checks again and returns any error
 * here.
 */
export function ConvertPerItemDialog({
    open,
    version,
    summary,
    schedules,
    itemCount,
    processing,
    error,
    confirmError,
    staleError,
    onCancel,
    onConfirm,
}: {
    open: boolean;
    /** Changes when the Mode of Procurement data does. */
    version: string | null;
    summary: LotMopSummary[];
    schedules: LotSchedule[];
    itemCount: number;
    processing: boolean;
    error?: string;
    confirmError?: string;
    staleError?: string;
    onCancel: () => void;
    onConfirm: (password: string) => void;
}) {
    const [password, setPassword] = useState('');
    const [understood, setUnderstood] = useState(false);
    const field = useRef<HTMLInputElement>(null);
    const deletes = summary.length > 0;

    // Start empty every time it opens, and again if what it lists has changed;
    // never keep a password around.
    useEffect(() => {
        setPassword('');
        setUnderstood(false);
    }, [open, version]);

    const ready = understood && password !== '' && !processing;

    return (
        <Dialog
            open={open}
            onOpenChange={(o) => !o && !processing && onCancel()}
        >
            <DialogContent
                className="pmis-brand-fields max-h-[90dvh] overflow-y-auto sm:max-w-lg"
                onOpenAutoFocus={(e) => {
                    e.preventDefault();
                    field.current?.focus();
                }}
            >
                <Header
                    title={
                        deletes
                            ? 'Delete Mode of Procurement data?'
                            : 'Change to Per Item'
                    }
                >
                    {`${
                        deletes
                            ? 'This PR already has Mode of Procurement data, which is deleted. '
                            : ''
                    }${itemCount} item(s) will be created at Mode Pending, Stage 1. This cannot be undone.`}
                </Header>

                {staleError && (
                    <p role="alert" className="text-sm text-red-600">
                        {staleError}
                    </p>
                )}
                <DeletedRows summary={summary} />
                <LotScheduleWarning schedules={schedules} />

                <label className="flex cursor-pointer items-start gap-2 text-sm">
                    <Checkbox
                        checked={understood}
                        onCheckedChange={(c) => setUnderstood(c === true)}
                        className="mt-0.5"
                    />
                    <span>
                        {deletes
                            ? 'I understand this data will be permanently deleted.'
                            : 'I understand this PR cannot be changed back to Per Lot.'}
                    </span>
                </label>
                {confirmError && (
                    <p className="text-sm text-red-600">{confirmError}</p>
                )}

                <div className="space-y-1.5">
                    <Label htmlFor="convert-password">
                        Enter your password to confirm
                    </Label>
                    <Input
                        id="convert-password"
                        ref={field}
                        className="bg-card"
                        type="password"
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' && ready) {
                                e.preventDefault();
                                onConfirm(password);
                            }
                        }}
                        aria-invalid={error ? true : undefined}
                    />
                    {error && <p className="text-sm text-red-600">{error}</p>}
                </div>

                <DialogFooter className="pmis-brand-buttons">
                    <Button
                        type="button"
                        variant="outline"
                        onClick={onCancel}
                        disabled={processing}
                    >
                        Cancel
                    </Button>
                    <Button
                        type="button"
                        variant="destructive"
                        onClick={() => onConfirm(password)}
                        disabled={!ready}
                    >
                        {processing ? <Spinner /> : <Check />}
                        {processing
                            ? 'Converting…'
                            : deletes
                              ? 'Delete data & convert'
                              : 'Change to Per Item'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
