import { IconCheck as Check } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { ModalFooter, ModalHeader } from '@/components/pmis/modal-frame';
import { useDiscardGuard } from '@/components/pmis/use-discard-guard';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Spinner } from '@/components/ui/spinner';
import { cn } from '@/lib/utils';

/**
 * The administrator's create / edit / view modal: the shared header and footer
 * (Cancel / Save). The body is the form, submitted through `formId`. With
 * `dirty`, closing asks before discarding.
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
    dirty = false,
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
    /** The form holds unsaved changes. */
    dirty?: boolean;
    onClose: () => void;
    children: ReactNode;
}) {
    const readOnly = mode === 'view';
    const discard = useDiscardGuard(dirty && !readOnly, onClose, processing);

    return (
        <Dialog open onOpenChange={(open) => !open && discard.requestClose()}>
            <DialogContent
                onOpenAutoFocus={
                    autoFocus ? undefined : (event) => event.preventDefault()
                }
                className={cn(
                    'bg-pmis-page',
                    wide ? 'sm:max-w-5xl' : 'sm:max-w-2xl',
                    scroll &&
                        'max-h-[90dvh] grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden',
                )}
            >
                <ModalHeader
                    padded
                    title={title}
                    description={
                        description ??
                        (readOnly
                            ? 'Viewing this record.'
                            : 'Fields marked * are required.')
                    }
                />

                <div
                    className={cn(
                        scroll &&
                            'pmis-scrollbar -mx-5 min-h-0 overflow-y-auto px-5 pb-1',
                    )}
                >
                    <div className="pmis-brand-fields pmis-brand-buttons rounded-xl border border-border bg-card p-4">
                        {children}
                    </div>
                </div>

                <ModalFooter padded>
                    <Button
                        variant="outline"
                        type="button"
                        onClick={discard.requestClose}
                    >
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
                </ModalFooter>
                {discard.dialog}
            </DialogContent>
        </Dialog>
    );
}
