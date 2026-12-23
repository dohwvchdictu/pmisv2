import { IconCheck as Check } from '@tabler/icons-react';
import type { ReactNode } from 'react';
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
import { cn } from '@/lib/utils';

/**
 * The administrator's create / edit / view modal: simple, with an emerald
 * accent on top, a soft emerald header, rounded corners and a plain footer
 * (Cancel / Save). The body is the form, submitted through `formId`.
 */
export function AdminDialog({
    title,
    description,
    mode,
    formId,
    processing = false,
    scroll = false,
    autoFocus = true,
    wide = false,
    onClose,
    children,
}: {
    title: string;
    description?: ReactNode;
    mode: 'create' | 'edit' | 'view';
    formId: string;
    processing?: boolean;
    /**
     * Long forms scroll in the body only (title and footer stay put); short
     * ones stay open so dropdown lists are not clipped.
     */
    scroll?: boolean;
    /** Focus the first field on open; off when it is a select that opens on focus. */
    autoFocus?: boolean;
    /** Large forms (e.g. the role permissions) use a wider modal. */
    wide?: boolean;
    onClose: () => void;
    children: ReactNode;
}) {
    const readOnly = mode === 'view';

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent
                onOpenAutoFocus={
                    autoFocus ? undefined : (event) => event.preventDefault()
                }
                className={cn(
                    'border-t-2 border-t-emerald-600',
                    wide ? 'sm:max-w-5xl' : 'sm:max-w-2xl',
                    scroll &&
                        'max-h-[90dvh] grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden',
                )}
            >
                <DialogHeader className="-mx-5 -mt-5 rounded-t-xl border-b border-emerald-100 bg-emerald-50 px-5 py-3 pr-12 dark:border-emerald-500/20 dark:bg-emerald-500/10">
                    <DialogTitle className="text-emerald-800 dark:text-emerald-200">
                        {title}
                    </DialogTitle>
                    <DialogDescription>
                        {description ??
                            (readOnly
                                ? 'Viewing this record.'
                                : 'Fields marked * are required.')}
                    </DialogDescription>
                </DialogHeader>

                {scroll ? (
                    <div className="pmis-scrollbar -mx-5 min-h-0 overflow-y-auto px-5">
                        {children}
                    </div>
                ) : (
                    children
                )}

                <DialogFooter className="-mx-5 -mb-5 rounded-b-2xl border-t border-border bg-background px-5 py-3">
                    <Button variant="outline" type="button" onClick={onClose}>
                        {readOnly ? 'Close' : 'Cancel'}
                    </Button>
                    {!readOnly && (
                        <Button
                            type="submit"
                            form={formId}
                            disabled={processing}
                        >
                            {processing ? <Spinner /> : <Check />}
                            {mode === 'create' ? 'Save' : 'Save changes'}
                        </Button>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
