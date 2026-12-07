import { Link, usePage } from '@inertiajs/react';
import type { ComponentType, ReactNode, SVGProps } from 'react';
import { useState } from 'react';
import {
    AdministratorIcon,
    ApprovedPrIcon,
    ChartIcon,
    DashboardIcon,
    DocumentIcon,
    ModeOfProcurementIcon,
    PmuIcon,
    ProcurementIcon,
    ReportsIcon,
    ScheduleIcon,
    SupplyIcon,
    TableIcon,
} from '@/components/pmis/pmis-icons';
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from '@/components/ui/tooltip';
import { useCan } from '@/hooks/use-can';
import { cn } from '@/lib/utils';

type Icon = ComponentType<SVGProps<SVGSVGElement>>;

type MenuLink = {
    label: string;
    /** v1 URL (kept so bookmarks carry over). */
    href: string;
    icon: Icon;
    /** Spatie permission v1 checks with @can; omitted = always shown. */
    permission?: string;
};

/** v1 sidebar order (components/partials/sidebar.blade.php). */
const MAIN: MenuLink[] = [
    { label: 'Dashboard', href: '/dashboard', icon: DashboardIcon },
    {
        label: 'Procurement',
        href: '/procurements',
        icon: ProcurementIcon,
        permission: 'view_any_procurement',
    },
    {
        label: 'BAC Approved PR',
        href: '/bac-approved-pr',
        icon: ApprovedPrIcon,
        permission: 'view_any_b::a::c::approved::p::r',
    },
    {
        label: 'Schedule for PR',
        href: '/schedule-for-procurement',
        icon: ScheduleIcon,
        permission: 'view_any_schedule::for::procurement',
    },
    {
        label: 'Mode of PR',
        href: '/mode-of-procurement',
        icon: ModeOfProcurementIcon,
        permission: 'view_any_mode::of::procurement',
    },
    { label: 'PMU', href: '/pmu', icon: PmuIcon, permission: 'view_any_pmu' },
    {
        label: 'Supply',
        href: '/supply',
        icon: SupplyIcon,
        permission: 'view_any_supply',
    },
];

const PMR_REPORTS: MenuLink[] = [
    { label: 'PMR (CAT A)', href: '/reports/pmr-cat-a', icon: TableIcon },
    { label: 'PMR (CAT B)', href: '/reports/pmr-cat-b', icon: TableIcon },
];

const BAC_REPORTS: MenuLink[] = [
    {
        label: "PR's Received (A)",
        href: '/reports/bac/prs-received',
        icon: DocumentIcon,
    },
    {
        label: "PR's Received (B)",
        href: '/reports/bac/prs-received-b',
        icon: DocumentIcon,
    },
    {
        label: 'Procurement Status',
        href: '/reports/bac/procurement-status',
        icon: ChartIcon,
    },
];

const ITEM =
    'flex w-full items-center gap-x-3 rounded-lg border-l-4 px-3 py-2 text-xs font-medium transition-all duration-200';
const ITEM_ACTIVE =
    'border-l-emerald-600 bg-emerald-50 text-emerald-600 dark:border-l-emerald-600 dark:bg-emerald-600/30 dark:text-white';
const ITEM_IDLE =
    'border-l-transparent bg-transparent text-gray-700 hover:bg-gray-100 dark:text-white dark:hover:bg-emerald-600/50';
const SUB_ITEM =
    'flex items-center gap-x-3 rounded-lg px-3 py-2 text-xs font-medium transition-all duration-200';
const SUB_ACTIVE =
    'bg-emerald-100 text-emerald-700 dark:bg-emerald-600/20 dark:text-emerald-300';
const SUB_IDLE =
    'text-gray-600 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-emerald-600/20';

type Props = {
    collapsed: boolean;
    onToggleCollapsed: () => void;
    mobileOpen: boolean;
    onCloseMobile: () => void;
};

/** Tooltip with the label, shown only while the sidebar is collapsed (as v1). */
function WithTip({
    label,
    collapsed,
    children,
}: {
    label: string;
    collapsed: boolean;
    children: ReactNode;
}) {
    if (!collapsed) {
        return children;
    }

    return (
        <Tooltip>
            <TooltipTrigger asChild>{children}</TooltipTrigger>
            <TooltipContent side="right" className="text-[11px]">
                {label}
            </TooltipContent>
        </Tooltip>
    );
}

/**
 * PMIS v1 sidebar: same items, order, permissions, icons and active styles;
 * collapsible to icons on desktop, an overlay on mobile.
 */
export function PmisSidebar({
    collapsed,
    onToggleCollapsed,
    mobileOpen,
    onCloseMobile,
}: Props) {
    const can = useCan();
    const path = new URL(
        usePage().url,
        typeof window === 'undefined'
            ? 'http://localhost'
            : window.location.origin,
    ).pathname;

    const isActive = (href: string, exact = false) =>
        exact ? path === href : path === href || path.startsWith(`${href}/`);

    const bacOpenByRoute = BAC_REPORTS.some((r) => isActive(r.href, true));
    const [bacOpen, setBacOpen] = useState(bacOpenByRoute);

    const label = (text: string) => (
        <span
            className={cn(
                'overflow-hidden whitespace-nowrap transition-[max-width,opacity] duration-[250ms] ease-in-out',
                collapsed ? 'lg:max-w-0 lg:opacity-0' : 'max-w-[200px]',
            )}
        >
            {text}
        </span>
    );

    const link = (item: MenuLink, exact = false) => (
        <li key={item.href}>
            <WithTip label={item.label} collapsed={collapsed}>
                <Link
                    href={item.href}
                    onClick={onCloseMobile}
                    className={cn(
                        ITEM,
                        isActive(item.href, exact) ? ITEM_ACTIVE : ITEM_IDLE,
                        collapsed && 'lg:justify-center lg:gap-0 lg:px-0',
                    )}
                >
                    <item.icon className="size-5 flex-shrink-0" />
                    {label(item.label)}
                </Link>
            </WithTip>
        </li>
    );

    return (
        <>
            {/* Mobile backdrop */}
            {mobileOpen && (
                <div
                    className="fixed inset-0 z-[69] bg-gray-900/50 lg:hidden"
                    onClick={onCloseMobile}
                    aria-hidden="true"
                />
            )}

            <div
                id="app-sidebar"
                role="dialog"
                aria-label="Sidebar"
                className={cn(
                    'fixed start-0 top-[124px] bottom-0 z-70 w-48 bg-white transition-[width,transform] duration-[250ms] ease-in-out dark:bg-neutral-700',
                    mobileOpen ? 'translate-x-0' : '-translate-x-full',
                    'lg:translate-x-0',
                    collapsed ? 'lg:w-14' : 'lg:w-48',
                )}
            >
                <div className="flex h-full flex-col">
                    {/* Collapse toggle (desktop only) */}
                    <button
                        type="button"
                        onClick={onToggleCollapsed}
                        id="sidebar-collapse-btn"
                        title="Toggle Sidebar"
                        className={cn(
                            'hidden h-7 w-full items-center justify-between bg-white px-4 text-[9px] font-semibold tracking-widest text-gray-400 uppercase transition-colors duration-200 hover:bg-gray-100 focus:outline-none lg:flex dark:bg-neutral-700 dark:text-neutral-500 dark:hover:bg-neutral-600',
                            collapsed && 'lg:justify-center lg:gap-0 lg:px-0',
                        )}
                    >
                        <span
                            className={cn(
                                'overflow-hidden whitespace-nowrap opacity-70 transition-[max-width,opacity] duration-[250ms]',
                                collapsed
                                    ? 'max-w-0 opacity-0'
                                    : 'max-w-[100px]',
                            )}
                        >
                            Menu
                        </span>
                        <svg
                            className="size-3 flex-shrink-0 transition-transform duration-300"
                            style={{
                                transform: collapsed
                                    ? 'rotate(180deg)'
                                    : 'rotate(0deg)',
                            }}
                            xmlns="http://www.w3.org/2000/svg"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                            strokeWidth="2.5"
                            aria-hidden="true"
                        >
                            <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M11 19l-7-7 7-7M18 19l-7-7 7-7"
                            />
                        </svg>
                    </button>

                    {/* Scrollable menu */}
                    <div className="flex-1 overflow-x-hidden overflow-y-auto [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-gray-300 dark:[&::-webkit-scrollbar-thumb]:bg-neutral-500 [&::-webkit-scrollbar-track]:bg-gray-100 dark:[&::-webkit-scrollbar-track]:bg-neutral-700">
                        <nav className="flex w-full flex-col flex-wrap p-4">
                            <ul className="flex flex-col space-y-2">
                                {MAIN.filter(
                                    (item) =>
                                        !item.permission ||
                                        can(item.permission),
                                ).map((item) =>
                                    link(item, item.href === '/dashboard'),
                                )}

                                {can('view_reports') && (
                                    <>
                                        <li className="mt-4 border-t border-gray-200 pt-4 dark:border-neutral-600">
                                            <WithTip
                                                label="Reports"
                                                collapsed={collapsed}
                                            >
                                                <div
                                                    className={cn(
                                                        'flex items-center gap-x-2 px-3 py-2 text-xs font-bold tracking-wider text-gray-500 uppercase dark:text-gray-400',
                                                        collapsed &&
                                                            'lg:justify-center lg:gap-0 lg:px-0',
                                                    )}
                                                >
                                                    <ReportsIcon className="size-4" />
                                                    {label('Reports')}
                                                </div>
                                            </WithTip>
                                        </li>

                                        {PMR_REPORTS.map((item) =>
                                            link(item, true),
                                        )}

                                        {can('view_bac_reports') && (
                                            <li>
                                                <WithTip
                                                    label="BAC"
                                                    collapsed={collapsed}
                                                >
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setBacOpen(
                                                                (open) => !open,
                                                            )
                                                        }
                                                        aria-expanded={bacOpen}
                                                        aria-controls="reports-bac-accordion-child"
                                                        className={cn(
                                                            ITEM,
                                                            bacOpenByRoute
                                                                ? ITEM_ACTIVE
                                                                : ITEM_IDLE,
                                                            collapsed &&
                                                                'lg:justify-center lg:gap-0 lg:px-0',
                                                        )}
                                                    >
                                                        <ChartIcon className="size-5 flex-shrink-0" />
                                                        <span
                                                            className={cn(
                                                                'flex-1 overflow-hidden text-left whitespace-nowrap transition-[max-width,opacity] duration-[250ms]',
                                                                collapsed
                                                                    ? 'lg:max-w-0 lg:opacity-0'
                                                                    : 'max-w-[200px]',
                                                            )}
                                                        >
                                                            BAC
                                                        </span>
                                                        <svg
                                                            className={cn(
                                                                'size-4 transition-transform duration-200',
                                                                bacOpen &&
                                                                    'rotate-180',
                                                                collapsed &&
                                                                    'lg:hidden',
                                                            )}
                                                            xmlns="http://www.w3.org/2000/svg"
                                                            fill="none"
                                                            viewBox="0 0 24 24"
                                                            stroke="currentColor"
                                                            aria-hidden="true"
                                                        >
                                                            <path
                                                                strokeLinecap="round"
                                                                strokeLinejoin="round"
                                                                strokeWidth="2"
                                                                d="M19 9l-7 7-7-7"
                                                            />
                                                        </svg>
                                                    </button>
                                                </WithTip>

                                                <div
                                                    id="reports-bac-accordion-child"
                                                    role="region"
                                                    className={cn(
                                                        'w-full overflow-hidden',
                                                        !bacOpen && 'hidden',
                                                        // v1 hides the children while collapsed (desktop).
                                                        collapsed &&
                                                            'lg:hidden',
                                                    )}
                                                >
                                                    <ul className="space-y-1 ps-1 pt-1">
                                                        {BAC_REPORTS.map(
                                                            (item) => (
                                                                <li
                                                                    key={
                                                                        item.href
                                                                    }
                                                                >
                                                                    <Link
                                                                        href={
                                                                            item.href
                                                                        }
                                                                        onClick={
                                                                            onCloseMobile
                                                                        }
                                                                        className={cn(
                                                                            SUB_ITEM,
                                                                            isActive(
                                                                                item.href,
                                                                                true,
                                                                            )
                                                                                ? SUB_ACTIVE
                                                                                : SUB_IDLE,
                                                                        )}
                                                                    >
                                                                        <item.icon className="size-5 flex-shrink-0" />
                                                                        <span>
                                                                            {
                                                                                item.label
                                                                            }
                                                                        </span>
                                                                    </Link>
                                                                </li>
                                                            ),
                                                        )}
                                                    </ul>
                                                </div>
                                            </li>
                                        )}
                                    </>
                                )}

                                {/* Administrator: the last menu item (v1 pinned it to
                                    the bottom of the sidebar and opened a new tab). */}
                                {can('view_any_administrator') && (
                                    <li className="mt-4 border-t border-gray-200 pt-4 dark:border-neutral-600">
                                        <WithTip
                                            label="Administrator"
                                            collapsed={collapsed}
                                        >
                                            <Link
                                                href="/administrator"
                                                title="Administrator"
                                                onClick={onCloseMobile}
                                                className={cn(
                                                    ITEM,
                                                    isActive('/administrator')
                                                        ? ITEM_ACTIVE
                                                        : ITEM_IDLE,
                                                    collapsed &&
                                                        'lg:justify-center lg:gap-0 lg:px-0',
                                                )}
                                            >
                                                <AdministratorIcon className="size-5 flex-shrink-0" />
                                                {label('Administrator')}
                                            </Link>
                                        </WithTip>
                                    </li>
                                )}
                            </ul>
                        </nav>
                    </div>
                </div>
            </div>
        </>
    );
}
