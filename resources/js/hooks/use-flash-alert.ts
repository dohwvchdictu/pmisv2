import { router } from '@inertiajs/react';
import { useEffect } from 'react';
import { showAlert } from '@/lib/pmis-alert';
import type { PmisAlert } from '@/lib/pmis-alert';

/**
 * Shows alerts flashed by the server (App\Support\Alert -> Inertia::flash('alert')),
 * the way v1 showed LivewireAlert messages.
 */
export function useFlashAlert(): void {
    useEffect(
        () =>
            router.on('flash', (event) => {
                const alert = event.detail.flash.alert as PmisAlert | undefined;

                if (alert?.title) {
                    showAlert(alert);
                }
            }),
        [],
    );
}
