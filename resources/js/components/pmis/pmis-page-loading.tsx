import { router } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

/** Quick navigations finish before this, so they never flash the skeleton. */
const SHOW_AFTER_MS = 150;

/**
 * The path being navigated to while a page loads, otherwise null. Partial
 * reloads (filters, sorting, paging, polling, deferred props) and form
 * submissions are left out, since those pages show their own loading state.
 */
export function usePageLoading(): string | null {
    const [target, setTarget] = useState<string | null>(null);

    useEffect(() => {
        let timer: number | undefined;

        const offStart = router.on('start', (event) => {
            const { visit } = event.detail;

            if (
                visit.method !== 'get' ||
                visit.prefetch ||
                visit.only.length > 0
            ) {
                return;
            }

            const path = visit.url.pathname;
            window.clearTimeout(timer);
            timer = window.setTimeout(() => setTarget(path), SHOW_AFTER_MS);
        });

        const offFinish = router.on('finish', () => {
            window.clearTimeout(timer);
            setTarget(null);
        });

        return () => {
            window.clearTimeout(timer);
            offStart();
            offFinish();
        };
    }, []);

    return target;
}

function TitleSkeleton({ action = false }: { action?: boolean }) {
    return (
        <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
                <Skeleton className="size-8 rounded-lg" />
                <Skeleton className="h-5 w-48" />
            </div>
            {action && <Skeleton className="h-8 w-36" />}
        </div>
    );
}

function DashboardSkeleton() {
    return (
        <>
            <TitleSkeleton />
            <Skeleton className="h-12 rounded-xl" />
            <Card className="overflow-hidden p-0">
                <div className="grid grid-cols-[repeat(auto-fit,minmax(14rem,1fr))] gap-px bg-border">
                    {Array.from({ length: 4 }, (_, i) => (
                        <div
                            key={i}
                            className="flex flex-col gap-2 bg-card p-4"
                        >
                            <Skeleton className="h-4 w-28" />
                            <Skeleton className="h-8 w-32" />
                            <Skeleton className="h-3 w-24" />
                            <Skeleton className="mt-2 h-7 w-full" />
                        </div>
                    ))}
                </div>
            </Card>
            <div className="grid gap-4 lg:grid-cols-3">
                <Skeleton className="h-[22rem] rounded-xl lg:col-span-2" />
                <Skeleton className="h-[22rem] rounded-xl" />
            </div>
            <div className="grid gap-4 lg:grid-cols-3">
                <Skeleton className="h-56 rounded-xl lg:col-span-2" />
                <Skeleton className="h-56 rounded-xl" />
            </div>
        </>
    );
}

/** Column shapes of a typical list row: [width, kind]. Mirrors DataTable (ID chip, long text, badges, amounts, dates). */
const LIST_COLUMNS: { w: string; pill?: boolean; hide?: string }[] = [
    { w: 'w-28', pill: true },
    { w: 'w-64 flex-1' },
    { w: 'w-24', pill: true, hide: 'hidden sm:block' },
    { w: 'w-28', hide: 'hidden md:block' },
    { w: 'w-20', pill: true, hide: 'hidden md:block' },
    { w: 'w-24', hide: 'hidden lg:block' },
    { w: 'w-20', hide: 'hidden lg:block' },
];

function ListSkeleton() {
    return (
        <>
            <TitleSkeleton action />
            {/* Toolbar: search box + filter button */}
            <div className="flex items-center gap-2 rounded-xl border bg-card p-2">
                <Skeleton className="h-8 w-full max-w-sm" />
                <Skeleton className="h-8 w-24" />
            </div>
            <Card className="gap-0 overflow-hidden p-0">
                <div className="flex items-center gap-6 bg-muted/40 px-4 py-3">
                    {LIST_COLUMNS.map((c, i) => (
                        <Skeleton
                            key={i}
                            className={`h-3 ${c.w} ${c.hide ?? ''}`}
                        />
                    ))}
                </div>
                {Array.from({ length: 8 }, (_, r) => (
                    <div
                        key={r}
                        className="flex items-center gap-6 border-t px-4 py-2"
                    >
                        {LIST_COLUMNS.map((c, i) => (
                            <Skeleton
                                key={i}
                                className={`${c.pill ? 'h-5 rounded-full' : 'h-4'} ${c.w} ${c.hide ?? ''}`}
                            />
                        ))}
                    </div>
                ))}
                {/* Footer: count + pager */}
                <div className="flex items-center justify-between border-t px-4 py-2">
                    <Skeleton className="h-4 w-40" />
                    <Skeleton className="h-7 w-56" />
                </div>
            </Card>
        </>
    );
}

const FIELD_ROWS = [3, 4, 2];

/** A labelled field: small label over an input-height block. */
function FieldSkeleton() {
    return (
        <div className="space-y-1.5">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-8 w-full" />
        </div>
    );
}

function FormSkeleton() {
    return (
        <>
            <TitleSkeleton />
            {FIELD_ROWS.map((rows, i) => (
                <Card key={i} className="gap-4 p-4">
                    <Skeleton className="h-5 w-44" />
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        {Array.from({ length: rows * 2 }, (_, n) => (
                            <FieldSkeleton key={n} />
                        ))}
                    </div>
                </Card>
            ))}
            <div className="flex justify-end gap-2">
                <Skeleton className="h-8 w-24" />
                <Skeleton className="h-8 w-32" />
            </div>
        </>
    );
}

/** A card of label / value pairs, as on the detail pages. */
function InfoCardSkeleton() {
    return (
        <Card className="gap-4 p-4">
            <Skeleton className="h-5 w-40" />
            <div className="grid grid-cols-2 gap-3">
                {Array.from({ length: 6 }, (_, n) => (
                    <div key={n} className="space-y-1.5">
                        <Skeleton className="h-3 w-20" />
                        <Skeleton className="h-4 w-32" />
                    </div>
                ))}
            </div>
        </Card>
    );
}

function DetailSkeleton() {
    return (
        <>
            <TitleSkeleton action />
            <Card className="gap-4 p-4">
                <div className="flex flex-wrap items-center gap-3">
                    <Skeleton className="h-8 w-40" />
                    <Skeleton className="h-5 w-24 rounded-full" />
                    <Skeleton className="h-5 w-28 rounded-full" />
                </div>
                <Skeleton className="h-4 w-2/3" />
            </Card>
            <div className="grid gap-6 lg:grid-cols-2">
                <InfoCardSkeleton />
                <InfoCardSkeleton />
                <InfoCardSkeleton />
                <InfoCardSkeleton />
            </div>
            <ListSkeleton />
        </>
    );
}

type Shape = 'dashboard' | 'form' | 'detail' | 'list';

/**
 * v1 page URLs that now redirect to their list with a modal open
 * (docs/modal-pattern.md): they load the list, so show the list skeleton.
 * Add one line per converted module.
 */
const OPENS_A_MODAL_ON_THE_LIST: RegExp[] = [
    /^\/procurements\/create\/?$/,
    /^\/procurements\/[^/]+\/(view|edit|update_status)\/?$/,
    /^\/bac-approved-pr\/create\/?$/,
    /^\/bac-approved-pr\/[^/]+(\/edit)?\/?$/,
    /^\/schedule-for-procurement\/create\/?$/,
    /^\/schedule-for-procurement\/\d+\/edit\/?$/,
    /^\/mode-of-procurement\/[^/]+\/(update-per-lot|update-per-item|update|edit|view)\/?$/,
    /^\/mode-of-procurement\/bulk-edit\/?$/,
    /^\/pmu\/[^/]+\/edit\/?$/,
    /^\/supply\/\d+\/edit\/?$/,
];

/** Which skeleton fits the page at this path (routes follow v1's URLs). */
function shapeFor(path: string): Shape {
    if (path === '/dashboard') {
        return 'dashboard';
    }

    if (OPENS_A_MODAL_ON_THE_LIST.some((pattern) => pattern.test(path))) {
        return 'list';
    }

    if (/\/view\/?$/.test(path)) {
        return 'detail';
    }

    if (
        /\/(create|edit|update_status|update-per-lot|update-per-item|bulk-edit)(\/|$)/.test(
            path,
        ) ||
        path.startsWith('/settings/')
    ) {
        return 'form';
    }

    return 'list';
}

/**
 * Covers the page body with a skeleton of the page being loaded (dashboard, form, detail or list shaped). The old page stays mounted
 * underneath, so a cancelled visit loses nothing.
 */
export function PageLoadingSkeleton({ target }: { target: string | null }) {
    if (target === null) {
        return null;
    }

    const shape = shapeFor(target);

    return (
        <div
            className="absolute inset-0 z-30 bg-background"
            role="status"
            aria-label="Loading page"
        >
            <div className="min-h-full space-y-4 bg-muted/40 p-4 sm:p-5 lg:p-6">
                {shape === 'dashboard' && <DashboardSkeleton />}
                {shape === 'form' && <FormSkeleton />}
                {shape === 'detail' && <DetailSkeleton />}
                {shape === 'list' && <ListSkeleton />}
            </div>
        </div>
    );
}
