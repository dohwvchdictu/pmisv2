import { router, usePage } from '@inertiajs/react';
import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { PmisBreadcrumb } from '@/components/pmis/pmis-breadcrumb';
import { PmisFooter } from '@/components/pmis/pmis-footer';
import { PmisNavbar } from '@/components/pmis/pmis-navbar';
import { PmisProgressBar } from '@/components/pmis/pmis-progress-bar';
import { PmisSidebar } from '@/components/pmis/pmis-sidebar';
import { cn } from '@/lib/utils';

/** Same cookie the server reads into the `sidebarOpen` shared prop. */
const SIDEBAR_COOKIE = 'sidebar_state';

function rememberSidebar(open: boolean): void {
    document.cookie = `${SIDEBAR_COOKIE}=${open};path=/;max-age=${60 * 60 * 24 * 365};SameSite=Lax`;
}

/**
 * PMIS v1's application layout (resources/views/components/layouts/app.blade.php):
 * DOH banner + emerald navbar (fixed, 124px), breadcrumb bar (to 152px),
 * collapsible sidebar (12rem / 3.5rem), content and a fixed footer.
 */
export default function PmisLayout({ children }: { children: ReactNode }) {
    const { sidebarOpen } = usePage().props;
    const [collapsed, setCollapsed] = useState(!sidebarOpen);
    const [mobileOpen, setMobileOpen] = useState(false);

    // Close the mobile overlay on navigation.
    useEffect(() => router.on('navigate', () => setMobileOpen(false)), []);

    const toggleCollapsed = () => {
        setCollapsed((was) => {
            rememberSidebar(was);

            return !was;
        });
    };

    return (
        <div className="min-h-dvh bg-gray-50 text-gray-800 dark:bg-neutral-800 dark:text-neutral-200">
            <PmisProgressBar collapsed={collapsed} />
            <PmisNavbar
                onToggleMobileSidebar={() => setMobileOpen((open) => !open)}
            />
            <PmisBreadcrumb collapsed={collapsed} />
            <PmisSidebar
                collapsed={collapsed}
                onToggleCollapsed={toggleCollapsed}
                mobileOpen={mobileOpen}
                onCloseMobile={() => setMobileOpen(false)}
            />

            <div
                id="main-content-wrapper"
                className={cn(
                    'w-full pt-[152px] pb-12 transition-[padding-left] duration-[250ms] ease-in-out',
                    collapsed ? 'lg:pl-[3.5rem]' : 'lg:pl-[12rem]',
                )}
            >
                <main className="page-content p-4 md:p-6">{children}</main>
            </div>

            <PmisFooter />
        </div>
    );
}
