import { IconAlertTriangle as TriangleAlert } from '@tabler/icons-react';
import { useRef } from 'react';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';

/**
 * "Discard changes?" over an open modal form. A Radix dialog (not a
 * SweetAlert), so it works on top of another dialog. "Keep editing" has the
 * focus, and Esc / a click outside also keep editing: nothing is lost by
 * accident.
 */
export function DiscardChangesDialog({
    open,
    onKeepEditing,
    onDiscard,
}: {
    open: boolean;
    onKeepEditing: () => void;
    onDiscard: () => void;
}) {
    const keep = useRef<HTMLButtonElement>(null);

    return (
        <Dialog open={open} onOpenChange={(o) => !o && onKeepEditing()}>
            <DialogContent
                className="sm:max-w-md"
                onOpenAutoFocus={(e) => {
                    e.preventDefault();
                    keep.current?.focus();
                }}
            >
                <DialogHeader className="flex-row items-start gap-3 text-left">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400">
                        <TriangleAlert className="size-5" />
                    </span>
                    <div className="space-y-1.5">
                        <DialogTitle>Discard changes?</DialogTitle>
                        <DialogDescription>
                            You have unsaved changes. They will be lost if you
                            close this form.
                        </DialogDescription>
                    </div>
                </DialogHeader>
                <DialogFooter className="pmis-brand-buttons">
                    <Button
                        ref={keep}
                        type="button"
                        variant="outline"
                        onClick={onKeepEditing}
                    >
                        Keep editing
                    </Button>
                    <Button
                        type="button"
                        variant="destructive"
                        onClick={onDiscard}
                    >
                        Discard
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
