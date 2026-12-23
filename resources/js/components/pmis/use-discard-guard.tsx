import { useState } from 'react';
import { DiscardChangesDialog } from '@/components/pmis/discard-changes-dialog';

/**
 * "Discard changes?" for a modal form: close it (X, Esc, outside click,
 * Cancel) through `requestClose` and render `dialog` inside its
 * DialogContent. It asks only when `dirty`, and never while a save is in
 * flight (`busy`). A successful save calls the real close, not this.
 */
export function useDiscardGuard(
    dirty: boolean,
    onClose: () => void,
    busy = false,
) {
    const [asking, setAsking] = useState(false);

    return {
        requestClose: () => (dirty && !busy ? setAsking(true) : onClose()),
        dialog: (
            <DiscardChangesDialog
                open={asking}
                onKeepEditing={() => setAsking(false)}
                onDiscard={() => {
                    setAsking(false);
                    onClose();
                }}
            />
        ),
    };
}

/** Field by field; null, undefined and '' all read as empty. */
export function sameValues(a: object, b: object): boolean {
    const x = a as Record<string, unknown>;
    const y = b as Record<string, unknown>;

    return Object.keys({ ...x, ...y }).every(
        (key) => (x[key] ?? '') === (y[key] ?? ''),
    );
}
