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

/**
 * Per Lot -> Per Item on a PR that already has Mode of Procurement data: that
 * data is deleted, so the PR restarts as a fresh Per Item PR. The user must tick
 * the box and enter their password. A Radix dialog, so it works over the form's
 * modal; the server checks both again and returns any error here.
 */
export function ConvertPerItemDialog({
    open,
    summary,
    itemCount,
    processing,
    error,
    confirmError,
    onCancel,
    onConfirm,
}: {
    open: boolean;
    summary: LotMopSummary[];
    itemCount: number;
    processing: boolean;
    error?: string;
    confirmError?: string;
    onCancel: () => void;
    onConfirm: (password: string) => void;
}) {
    const [password, setPassword] = useState('');
    const [understood, setUnderstood] = useState(false);
    const field = useRef<HTMLInputElement>(null);

    // Start empty every time it opens; never keep a password around.
    useEffect(() => {
        if (open) {
            setPassword('');
            setUnderstood(false);
        }
    }, [open]);

    const ready = understood && password !== '' && !processing;

    return (
        <Dialog
            open={open}
            onOpenChange={(o) => !o && !processing && onCancel()}
        >
            <DialogContent
                className="pmis-brand-fields sm:max-w-lg"
                onOpenAutoFocus={(e) => {
                    e.preventDefault();
                    field.current?.focus();
                }}
            >
                <DialogHeader className="flex-row items-start gap-3 text-left">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-600 dark:bg-red-500/15 dark:text-red-400">
                        <TriangleAlert className="size-5" />
                    </span>
                    <div className="space-y-1.5">
                        <DialogTitle>
                            Delete Mode of Procurement data?
                        </DialogTitle>
                        <DialogDescription>
                            This PR is Per Lot and already has Mode of
                            Procurement data. Converting it to Per Item deletes
                            that data, and {itemCount} item(s) will be created
                            at Mode Pending, Stage 1. This cannot be undone.
                        </DialogDescription>
                    </div>
                </DialogHeader>

                {summary.length > 0 && (
                    <ul className="space-y-1 rounded-lg border border-border bg-muted/40 p-3 text-sm">
                        {summary.map((row) => (
                            <li
                                key={row.label}
                                className="flex justify-between gap-4"
                            >
                                <span>{row.label}</span>
                                <span className="font-semibold tabular-nums">
                                    {row.count}
                                </span>
                            </li>
                        ))}
                    </ul>
                )}

                <label className="flex cursor-pointer items-start gap-2 text-sm">
                    <Checkbox
                        checked={understood}
                        onCheckedChange={(c) => setUnderstood(c === true)}
                        className="mt-0.5"
                    />
                    <span>
                        I understand this data will be permanently deleted.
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
                        {processing ? 'Converting…' : 'Delete data & convert'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
