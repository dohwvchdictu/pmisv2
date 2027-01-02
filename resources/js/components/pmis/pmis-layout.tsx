import { router, usePage } from '@inertiajs/react';
import {
    IconChevronLeft as ChevronLeft,
    IconChevronRight as ChevronRight,
} from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import {
    PageHeaderContext,
    usePageHeaderState,
} from '@/components/pmis/page-header';
import { PmisBreadcrumb } from '@/components/pmis/pmis-breadcrumb';
import { PmisNavbar } from '@/components/pmis/pmis-navbar';
import {
    PageLoadingSkeleton,
    usePageLoading,
} from '@/components/pmis/pmis-page-loading';
import { PmisSidebar } from '@/components/pmis/pmis-sidebar';
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetTitle,
} from '@/components/ui/sheet';
import { findNavItem } from '@/lib/navigation';
import { cn } from '@/lib/utils';
import { ModalLoading } from '@/components/pmis/modal-visit';

/** Same cookie the server reads into the `sidebarOpen` shared prop. */
const SIDEBAR_COOKIE = 'sidebar_state';

/** Tailwind's `lg` breakpoint, where the sidebar is always on screen. */
const DESKTOP_QUERY = '(min-width: 64rem)';

function rememberSidebar(open: boolean): void {
    document.cookie = `${SIDEBAR_COOKIE}=${open};path=/;max-age=${60 * 60 * 24 * 365};SameSite=Lax`;
}

/**
 * Application shell (ddms style): fixed deep green header (h-14), sidebar
 * (w-56, icon rail w-14; a sheet below `lg`) and the page content with an
 * optional page header (breadcrumbs, title, icon, actions).
 */
export default function PmisLayout({ children }: { children: ReactNode }) {
    const page = usePage();
    const { sidebarOpen } = page.props;
    const [collapsed, setCollapsed] = useState(!sidebarOpen);
    const [mobileOpen, setMobileOpen] = useState(false);
    const { state, ctx, setActionsSlot } = usePageHeaderState();
    const loadingTarget = usePageLoading();

    // Close the mobile sheet on navigation.
    useEffect(() => router.on('navigate', () => setMobileOpen(false)), []);

    const toggleSidebar = () => {
        if (window.matchMedia(DESKTOP_QUERY).matches) {
            setCollapsed((was) => {
                rememberSidebar(was);

                return !was;
            });
        } else {
            setMobileOpen(true);
        }
    };

    const path = (page.url ?? '').split('?')[0] ?? '';
    const crumbs = page.props.breadcrumbs ?? [];
    const title = state.title ?? undefined;
    const TitleIcon = state.icon ?? findNavItem(path)?.icon;
    // With neither a trail nor a title the header is empty; hide it so it
    // doesn't leave a gap above the page (main's space-y still counts it).
    const hasHeader = crumbs.length > 1 || Boolean(title);
    // List pages show no title; screen readers still get one, from the trail.
    const hiddenTitle = title ? undefined : crumbs.at(-1)?.label;

    return (
        <PageHeaderContext.Provider value={ctx}>
            <div className="min-h-dvh bg-pmis-page text-foreground">
                <PmisNavbar onToggleSidebar={toggleSidebar} />

                <aside
                    className={cn(
                        'group/aside fixed top-14 bottom-0 left-0 z-35 hidden bg-card shadow-[4px_0_16px_rgb(27_64_52/0.14)] transition-[width] duration-200 lg:block dark:border-r dark:border-(--pmis-card-border)',
                        collapsed ? 'w-14' : 'w-56',
                    )}
                >
                    {/* On the sidebar's edge, in the space above Dashboard. Quiet
                        until the pointer is on the sidebar or it has focus. */}
                    <button
                        type="button"
                        onClick={toggleSidebar}
                        className="absolute top-[2px] -right-[14px] z-10 flex size-7 scale-[0.857] items-center justify-center rounded-full border border-pmis-head-border bg-card text-muted-foreground transition-[color,background-color,border-color,box-shadow,scale] duration-150 outline-none group-hover/aside:scale-100 group-hover/aside:border-pmis-mid group-hover/aside:bg-pmis-mid group-hover/aside:text-white group-hover/aside:shadow-md focus-visible:scale-100 focus-visible:border-pmis-mid focus-visible:bg-pmis-mid focus-visible:text-white focus-visible:ring-2 focus-visible:ring-ring/50"
                        aria-label={
                            collapsed ? 'Expand sidebar' : 'Collapse sidebar'
                        }
                        title={
                            collapsed ? 'Expand sidebar' : 'Collapse sidebar'
                        }
                        aria-controls="app-sidebar"
                    >
                        {collapsed ? (
                            <ChevronRight className="size-4" />
                        ) : (
                            <ChevronLeft className="size-4" />
                        )}
                    </button>
                    <PmisSidebar collapsed={collapsed} toggleGap />
                </aside>

                <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
                    <SheetContent
                        side="left"
                        className="w-56 gap-0 bg-card p-0 [&>button]:top-5 [&>button]:text-white [&>button]:focus:ring-white/70"
                    >
                        <SheetTitle className="sr-only">Navigation</SheetTitle>
                        <SheetDescription className="sr-only">
                            Main menu
                        </SheetDescription>
                        <div className="flex h-14 shrink-0 items-center gap-2 bg-pmis-chrome px-3 text-white">
                            <img src="/img/doh.png" alt="" className="size-7" />
                            <img
                                src="/img/bagongpilipinas.png"
                                alt=""
                                className="size-7 scale-[1.2]"
                            />
                            <span className="ml-1 text-sm font-bold">PMIS</span>
                        </div>
                        <div className="min-h-0 flex-1">
                            <PmisSidebar
                                onNavigate={() => setMobileOpen(false)}
                            />
                        </div>
                    </SheetContent>
                </Sheet>

                <div
                    id="main-content-wrapper"
                    className={cn(
                        'pt-14 transition-[padding] duration-200',
                        collapsed ? 'lg:pl-14' : 'lg:pl-56',
                    )}
                >
                    <main
                        className={cn(
                            'page-content relative mx-auto space-y-4 p-4 sm:p-5 lg:p-6',
                            state.fullWidth ? 'max-w-none' : 'max-w-[85rem]',
                            crumbs.length > 1 && 'lg:pt-1.5',
                        )}
                    >
                        {hiddenTitle && (
                            // Drops out when the page brings its own h1.
                            <h1
                                data-fallback-title
                                className="sr-only [main:has(h1:not([data-fallback-title]))_&]:hidden"
                            >
                                {hiddenTitle}
                            </h1>
                        )}
                        <header
                            className={cn('space-y-1', !hasHeader && 'hidden')}
                        >
                            <PmisBreadcrumb />
                            <div
                                className={cn(
                                    'flex-wrap items-center justify-between gap-x-4 gap-y-2',
                                    title ? 'flex' : 'hidden',
                                )}
                            >
                                {title && (
                                    <h1 className="flex items-center gap-2.5 text-lg font-semibold tracking-tight">
                                        {TitleIcon && (
                                            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-pmis-head text-pmis-head-foreground dark:bg-pmis-mid">
                                                <TitleIcon
                                                    className="size-4"
                                                    aria-hidden="true"
                                                />
                                            </span>
                                        )}
                                        {title}
                                    </h1>
                                )}
                                <div
                                    ref={setActionsSlot}
                                    className="flex flex-wrap items-center gap-2"
                                />
                            </div>
                        </header>
                        {children}
                        <PageLoadingSkeleton target={loadingTarget} />
                    </main>
                </div>
                <ModalLoading />
            </div>
        </PageHeaderContext.Provider>
    );
}
