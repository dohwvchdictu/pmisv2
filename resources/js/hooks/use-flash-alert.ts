import { router } from '@inertiajs/react';
import { useEffect } from 'react';
import { dismissErrorAlert, showAlert } from '@/lib/pmis-alert';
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

    // A save or a move to another page makes an earlier error stale. Reloads
    // of the same page (e.g. polling) leave it open.
    useEffect(
        () =>
            router.on('start', (event) => {
                const { method, url } = event.detail.visit;

                if (
                    method !== 'get' ||
                    url.pathname !== window.location.pathname
                ) {
                    dismissErrorAlert();
                }
            }),
        [],
    );
}
