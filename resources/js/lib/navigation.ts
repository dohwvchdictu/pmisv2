import {
    CalendarCheckIcon,
    ChartBarIcon,
    ClipboardTextIcon,
    FileTextIcon,
    HouseIcon,
    ListChecksIcon,
    PackageIcon,
    ShieldCheckIcon,
    StackIcon,
    TableIcon,
    type Icon,
} from '@phosphor-icons/react';
import { ClipboardCheckIcon } from '@/components/pmis/clipboard-check-icon';

/** One sidebar link. `href` keeps the PMIS v1 URL so bookmarks carry over. */
export type NavLinkItem = {
    title: string;
    href: string;
    icon: Icon;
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
    items: NavLinkItem[];
    defaultOpen?: boolean;
    /** Group-level permission (e.g. v1's `view_reports`). */
    permission?: string;
    badge?: string;
};

/** v1 sidebar order: plain links. */
export const main: (NavLinkItem | NavGroup)[] = [
    { title: 'Dashboard', href: '/dashboard', icon: HouseIcon, exact: true },
    {
        title: 'Procurement',
        href: '/procurements',
        icon: ClipboardTextIcon,
        permission: 'view_any_procurement',
    },
    {
        title: 'BAC Approved PR',
        href: '/bac-approved-pr',
        icon: ClipboardCheckIcon,
        permission: 'view_any_b::a::c::approved::p::r',
    },
    {
        title: 'Schedule for PR',
        href: '/schedule-for-procurement',
        icon: CalendarCheckIcon,
        permission: 'view_any_schedule::for::procurement',
    },
    {
        title: 'Mode of PR',
        href: '/mode-of-procurement',
        icon: StackIcon,
        permission: 'view_any_mode::of::procurement',
    },
    {
        title: 'PMU',
        href: '/pmu',
        icon: ListChecksIcon,
        permission: 'view_any_pmu',
    },
    {
        title: 'Supply',
        href: '/supply',
        icon: PackageIcon,
        permission: 'view_any_supply',
    },
];

/** Below a divider. Labels are v1's. */
export const reports: NavGroup = {
    title: 'Reports',
    icon: ChartBarIcon,
    permission: 'view_reports',
    items: [
        {
            title: 'PMR (CAT A)',
            href: '/reports/pmr-cat-a',
            icon: TableIcon,
            exact: true,
        },
        {
            title: 'PMR (CAT B)',
            href: '/reports/pmr-cat-b',
            icon: TableIcon,
            exact: true,
        },
        {
            title: "PR's Received (A)",
            href: '/reports/bac/prs-received',
            icon: FileTextIcon,
            permission: 'view_bac_reports',
            exact: true,
        },
        {
            title: "PR's Received (B)",
            href: '/reports/bac/prs-received-b',
            icon: FileTextIcon,
            permission: 'view_bac_reports',
            exact: true,
        },
        {
            title: 'Procurement Status',
            href: '/reports/bac/procurement-status',
            icon: ChartBarIcon,
            permission: 'view_bac_reports',
            exact: true,
        },
    ],
};

export const isGroup = (entry: NavLinkItem | NavGroup): entry is NavGroup =>
    'items' in entry;

/** Pinned below the groups, behind a divider. */
export const administrator: NavLinkItem = {
    title: 'Administrator',
    href: '/administrator',
    icon: ShieldCheckIcon,
    permission: 'view_any_administrator',
};

export function isActiveUrl(
    path: string,
    item: Pick<NavLinkItem, 'href' | 'exact'>,
): boolean {
    return item.exact
        ? path === item.href
        : path === item.href || path.startsWith(`${item.href}/`);
}

/** Nav item for a URL (used for the page title's default icon). */
export function findNavItem(path: string): NavLinkItem | undefined {
    const flat = [
        ...main.flatMap((e) => (isGroup(e) ? e.items : [e])),
        ...reports.items,
        administrator,
    ];
    return flat.find((i) => isActiveUrl(path, i));
}
