import {
    IconActivity,
    IconCalendarEvent,
    IconCalendarEventFilled,
    IconChartDonut,
    IconChartDonutFilled,
    IconChartPie,
    IconChartPieFilled,
    IconCircleCheck,
    IconCircleCheckFilled,
    IconClipboardCheck,
    IconClipboardCheckFilled,
    IconClipboardList,
    IconClipboardListFilled,
    IconDatabase,
    IconFileAnalytics,
    IconFileAnalyticsFilled,
    IconInbox,
    IconInboxFilled,
    IconLayoutDashboard,
    IconLayoutDashboardFilled,
    IconLock,
    IconLockFilled,
    IconShieldCheck,
    IconShieldCheckFilled,
    IconStack2,
    IconStack2Filled,
    IconTable,
    IconTableFilled,
    IconTruck,
    IconTruckFilled,
    type Icon,
} from '@tabler/icons-react';

/** One sidebar link. `href` keeps the PMIS v1 URL so bookmarks carry over. */
export type NavLinkItem = {
    title: string;
    href: string;
    icon: Icon;
    /** Solid version, shown while the entry is selected. */
    activeIcon: Icon;
    /** Spatie permission v1 checks with @can; omitted = always shown. */
    permission?: string;
    /** Key of the optional shared `sidebarCounts` prop (red badge). */
    badge?: string;
    /** Match the URL exactly instead of by prefix. */
    exact?: boolean;
};

/** A collapsible set of links. */
export type NavGroup = {
    title: string;
    icon: Icon;
    /** Solid version, shown while the entry is selected. */
    activeIcon: Icon;
    /** Links, or sub-groups (the offices under Reports). */
    items: (NavLinkItem | NavGroup)[];
    defaultOpen?: boolean;
    /** Group-level permission (e.g. v1's `view_reports`). */
    permission?: string;
    badge?: string;
};

/** v1 sidebar order: plain links. */
export const main: (NavLinkItem | NavGroup)[] = [
    {
        title: 'Dashboard',
        href: '/dashboard',
        icon: IconLayoutDashboard,
        activeIcon: IconLayoutDashboardFilled,
        exact: true,
    },
    {
        title: 'Procurement',
        href: '/procurements',
        icon: IconClipboardList,
        activeIcon: IconClipboardListFilled,
        permission: 'view_any_procurement',
    },
    {
        title: 'BAC Approved PR',
        href: '/bac-approved-pr',
        icon: IconClipboardCheck,
        activeIcon: IconClipboardCheckFilled,
        permission: 'view_any_b::a::c::approved::p::r',
    },
    {
        title: 'Schedule for PR',
        href: '/schedule-for-procurement',
        icon: IconCalendarEvent,
        activeIcon: IconCalendarEventFilled,
        permission: 'view_any_schedule::for::procurement',
    },
    {
        title: 'Mode of PR',
        href: '/mode-of-procurement',
        icon: IconStack2,
        activeIcon: IconStack2Filled,
        permission: 'view_any_mode::of::procurement',
    },
    {
        title: 'PMU',
        href: '/pmu',
        icon: IconCircleCheck,
        activeIcon: IconCircleCheckFilled,
        permission: 'view_any_pmu',
    },
    {
        title: 'Supply',
        href: '/supply',
        icon: IconTruck,
        activeIcon: IconTruckFilled,
        permission: 'view_any_supply',
    },
];

/** Below a divider. Labels are v1's. */
export const reports: NavGroup = {
    title: 'Reports',
    icon: IconChartPie,
    activeIcon: IconChartPieFilled,
    permission: 'view_reports',
    // One sub-group per division; add Supply and Finance here later.
    items: [
        {
            title: 'BAC/PMU',
            icon: IconFileAnalytics,
            activeIcon: IconFileAnalyticsFilled,
            defaultOpen: true,
            items: [
                {
                    title: 'PMR (CAT A)',
                    href: '/reports/pmr-cat-a',
                    icon: IconTable,
                    activeIcon: IconTableFilled,
                    exact: true,
                },
                {
                    title: 'PMR (CAT B)',
                    href: '/reports/pmr-cat-b',
                    icon: IconTable,
                    activeIcon: IconTableFilled,
                    exact: true,
                },
                {
                    title: "PR's Received (A)",
                    href: '/reports/bac/prs-received',
                    permission: 'view_bac_reports',
                    icon: IconInbox,
                    activeIcon: IconInboxFilled,
                    exact: true,
                },
                {
                    title: "PR's Received (B)",
                    href: '/reports/bac/prs-received-b',
                    permission: 'view_bac_reports',
                    icon: IconInbox,
                    activeIcon: IconInboxFilled,
                    exact: true,
                },
                {
                    title: 'Procurement Status',
                    href: '/reports/bac/procurement-status',
                    permission: 'view_bac_reports',
                    icon: IconChartDonut,
                    activeIcon: IconChartDonutFilled,
                    exact: true,
                },
            ],
        },
    ],
};

export const isGroup = (entry: NavLinkItem | NavGroup): entry is NavGroup =>
    'items' in entry;

/** Pinned below the groups, behind a divider. */
export const administrator: NavLinkItem = {
    title: 'Administrator',
    href: '/administrator',
    icon: IconShieldCheck,
    activeIcon: IconShieldCheckFilled,
    permission: 'view_any_administrator',
};

/** Group labels carry a leading emoji ("⚙️ Settings"); show the words only. */
export function cleanLabel(label: string): string {
    return label.replace(/^[^\p{L}\p{N}]+/u, '');
}

/** Nested groups show no icon today; these satisfy the type and future use. */
const GROUP_ICONS: Record<string, [Icon, Icon]> = {
    Libraries: [IconDatabase, IconDatabase],
    'Access Control': [IconLock, IconLockFilled],
    Monitoring: [IconActivity, IconActivity],
};

/**
 * The Administrator entry as a sidebar group, from the server's `adminNav`.
 * Someone with tables in one group only gets them without the group heading.
 * All groups start closed.
 */
export function administratorGroup(
    nav: { label: string; items: { label: string; href: string }[] }[],
): NavGroup {
    const groups = nav.map((group) => {
        const title = cleanLabel(group.label);
        const [icon, activeIcon] = GROUP_ICONS[title] ?? [
            IconTable,
            IconTableFilled,
        ];

        return {
            title,
            icon,
            activeIcon,
            items: group.items.map((item) => ({
                title: item.label,
                href: item.href,
                icon: IconTable,
                activeIcon: IconTableFilled,
            })),
        };
    });

    return {
        title: administrator.title,
        icon: administrator.icon,
        activeIcon: administrator.activeIcon,
        permission: administrator.permission,
        items: groups.length === 1 ? (groups[0]?.items ?? []) : groups,
    };
}

export function isActiveUrl(
    path: string,
    item: Pick<NavLinkItem, 'href' | 'exact'>,
): boolean {
    return item.exact
        ? path === item.href
        : path === item.href || path.startsWith(`${item.href}/`);
}

/** Every link in the entries, including those inside groups. */
export const links = (entries: (NavLinkItem | NavGroup)[]): NavLinkItem[] =>
    entries.flatMap((e) => (isGroup(e) ? links(e.items) : [e]));

/** Nav item for a URL (used for the page title's default icon). */
export function findNavItem(path: string): NavLinkItem | undefined {
    return links([...main, reports, administrator]).find((i) =>
        isActiveUrl(path, i),
    );
}
