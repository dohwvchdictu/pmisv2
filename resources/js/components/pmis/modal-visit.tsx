import { router } from '@inertiajs/react';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Spinner } from '@/components/ui/spinner';

/** Quick opens finish before this, so they never flash the indicator. */
const SHOW_AFTER_MS = 150;

type Data = Parameters<typeof router.get>[1];

let opening = false;
const listeners = new Set<() => void>();

function setOpening(value: boolean): void {
    opening = value;
    listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
    listeners.add(listener);

    return () => listeners.delete(listener);
}

/**
 * Open a modal over the current page: a partial visit that fetches only its
 * prop(s), with <ModalLoading /> while the server answers. A second open is
 * ignored until the first has finished. Closing stays a plain router.get, so
 * it is never blocked.
 */
export function openModal(
    data: Data,
    only: string[],
    options: { replace?: boolean } = {},
): void {
    if (opening) {
        return;
    }

    router.get(window.location.pathname, data, {
        ...options,
        only,
        preserveState: true,
        preserveScroll: true,
        onStart: () => setOpening(true),
        // Also runs on errors and when another visit cancels this one.
        onFinish: () => setOpening(false),
    });
}

/**
 * The one "Loading…" indicator for openModal(), rendered once in PmisLayout.
 * Above any open dialog, and click-through so it can't count as a click
 * outside (which would close that dialog).
 */
export function ModalLoading() {
    const pending = useSyncExternalStore(
        subscribe,
        () => opening,
        () => false,
    );
    const [late, setLate] = useState(false);

    useEffect(() => {
        if (!pending) {
            return;
        }

        const timer = window.setTimeout(() => setLate(true), SHOW_AFTER_MS);

        return () => {
            window.clearTimeout(timer);
            setLate(false);
        };
    }, [pending]);

    if (!pending || !late) {
        return null;
    }

    return (
        <div className="pointer-events-none fixed inset-0 z-[90] flex items-center justify-center">
            <div className="flex items-center gap-2 rounded-lg border bg-card px-4 py-3 text-sm font-medium text-foreground shadow-lg">
                <Spinner aria-hidden className="text-emerald-600" />
                <span role="status">Loading…</span>
            </div>
        </div>
    );
}
