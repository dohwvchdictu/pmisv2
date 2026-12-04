import type { ReactNode } from 'react';
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/utils';

function useEscape(open: boolean, onClose: () => void): void {
    useEffect(() => {
        if (!open) {
            return;
        }

        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                onClose();
            }
        };
        window.addEventListener('keydown', onKey);

        return () => window.removeEventListener('keydown', onKey);
    }, [open, onClose]);
}

function CloseButton({ onClick }: { onClick: () => void }) {
    return (
        <button
            type="button"
            onClick={onClick}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-red-500 transition hover:bg-gray-100 dark:bg-neutral-700 dark:text-red-500 dark:hover:bg-neutral-600"
        >
            ✕
        </button>
    );
}

/**
 * x-forms.modal: emerald title bar with a round ✕, content scrolls, max 85vh,
 * rendered on <body> above everything (v1 teleported it).
 */
export function PmisModal({
    open,
    onClose,
    title = 'Modal',
    size = 'max-w-6xl',
    children,
}: {
    open: boolean;
    onClose: () => void;
    title?: ReactNode;
    /** Tailwind max-width class, as v1's `size` prop. */
    size?: string;
    children: ReactNode;
}) {
    useEscape(open, onClose);

    if (!open || typeof document === 'undefined') {
        return null;
    }

    return createPortal(
        <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-[99999] flex animate-in items-center justify-center bg-emerald-700/50 p-4 duration-300 fade-in"
        >
            <div
                className={cn(
                    'my-8 flex max-h-[85vh] w-full animate-in flex-col overflow-hidden rounded-2xl bg-white shadow-xl duration-300 zoom-in-95 dark:bg-neutral-800',
                    size,
                )}
            >
                <div className="flex items-center justify-between bg-emerald-600 px-4 py-2 font-semibold text-white dark:bg-emerald-600 dark:text-neutral-200">
                    <h2 className="text-lg font-semibold">{title}</h2>
                    <CloseButton onClick={onClose} />
                </div>
                <div className="flex-1 overflow-y-auto">{children}</div>
            </div>
        </div>,
        document.body,
    );
}

/**
 * x-forms.flex-modal: top-aligned, blurred backdrop, page-height panel whose
 * content area is a flex column (for layouts with their own scrolling).
 */
export function PmisFlexModal({
    open,
    onClose,
    title = 'Modal',
    size = 'max-w-7xl',
    children,
}: {
    open: boolean;
    onClose: () => void;
    title?: ReactNode;
    size?: string;
    children: ReactNode;
}) {
    useEscape(open, onClose);

    if (!open || typeof document === 'undefined') {
        return null;
    }

    return createPortal(
        <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-[9999] flex min-h-screen items-start justify-center overflow-y-auto bg-emerald-700/50 backdrop-blur-sm"
        >
            <div
                className={cn(
                    'my-8 flex w-full flex-col overflow-hidden rounded-2xl bg-white shadow-xl dark:bg-neutral-800',
                    size,
                )}
                style={{ maxHeight: 'calc(100vh - 4rem)' }}
            >
                <div className="flex flex-shrink-0 items-center justify-between bg-emerald-600 px-4 py-2 font-semibold text-white dark:bg-neutral-900 dark:text-neutral-200">
                    <h2 className="text-lg font-semibold">{title}</h2>
                    <CloseButton onClick={onClose} />
                </div>
                <div className="flex flex-1 flex-col overflow-hidden">
                    {children}
                </div>
            </div>
        </div>,
        document.body,
    );
}

/**
 * x-forms.pdf-viewer: a PDF in an iframe over an emerald backdrop; closes
 * on Escape or a click outside, as v1.
 */
export function PmisPdfViewer({
    url,
    onClose,
}: {
    /** The PDF to show; null hides the viewer. */
    url: string | null;
    onClose: () => void;
}) {
    useEscape(url !== null, onClose);

    if (url === null || typeof document === 'undefined') {
        return null;
    }

    return createPortal(
        <div
            role="dialog"
            aria-modal="true"
            onClick={onClose}
            className="fixed inset-0 z-[100] flex items-center justify-center bg-emerald-700/50 p-4"
        >
            <div
                onClick={(e) => e.stopPropagation()}
                className="flex h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg bg-white shadow-xl dark:bg-neutral-800"
            >
                <div className="flex-grow">
                    <iframe
                        src={url}
                        title="PDF"
                        className="h-full w-full border-0"
                    />
                </div>
            </div>
        </div>,
        document.body,
    );
}
