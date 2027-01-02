import { Link, usePage } from '@inertiajs/react';
import { IconChevronRight as ChevronRight } from '@tabler/icons-react';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
    HoverCard,
    HoverCardContent,
    HoverCardTrigger,
} from '@/components/ui/hover-card';
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from '@/components/ui/tooltip';
import { useCan } from '@/hooks/use-can';
import {
    administratorGroup,
    isActiveUrl,
    isGroup,
    links,
    main,
    reports,
} from '@/lib/navigation';
import type { NavGroup, NavLinkItem } from '@/lib/navigation';
import { cn } from '@/lib/utils';

type Props = {
    /** Icon-only rail (desktop). Ignored inside the mobile sheet. */
    collapsed?: boolean;
    /** Leaves room above Dashboard for the toggle on the sidebar's edge. */
    toggleGap?: boolean;
    /** Called after a link is chosen, so the mobile sheet can close. */
    onNavigate?: () => void;
};

const OPEN_GROUPS_KEY = 'sidebarOpenGroups';

function readOpenGroups(): Record<string, boolean> {
    try {
        const saved = JSON.parse(localStorage.getItem(OPEN_GROUPS_KEY) ?? '{}');

        return saved && typeof saved === 'object' && !Array.isArray(saved)
            ? saved
            : {};
    } catch {
        return {};
    }
}

function CountBadge({ count }: { count: number }) {
    return count > 0 ? (
        <span className="ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-pmis-gold px-1.5 text-[0.7rem] leading-none font-bold text-pmis-deep tabular-nums">
            {count}
        </span>
    ) : null;
}

/** Sits on the corner of the icon; ringed in the colour behind it. */
function RailBadge({ count, active }: { count: number; active: boolean }) {
    return count > 0 ? (
        <span
            className={cn(
                'absolute -top-1.5 -right-1.5 inline-flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-pmis-gold px-1 text-[0.55rem] leading-none font-bold text-pmis-deep tabular-nums ring-2',
                active ? 'ring-pmis-mid' : 'ring-card',
            )}
        >
            {count > 99 ? '99+' : count}
        </span>
    ) : null;
}

const rowBase =
    'group/row relative flex w-full cursor-pointer items-center gap-2.5 text-sm outline-none transition-[color,background-color,scale] duration-150 focus-visible:ring-2 active:scale-[0.98] motion-reduce:active:scale-100';

/** Rows on the white sidebar; the current page is raised. */
const sideRow = {
    base: 'rounded-xl px-1.5 focus-visible:ring-ring/50',
    idle: 'text-foreground/75 hover:bg-pmis-hover hover:text-foreground',
    active: 'bg-pmis-mid font-semibold text-white shadow-[0_4px_10px_rgb(27_64_52/0.35)] focus-visible:ring-offset-2 focus-visible:ring-offset-card',
};

/** Rows in the rail's flyouts, which keep the light popover look. */
const flyoutRow = {
    base: 'rounded-lg px-2.5 focus-visible:ring-ring/50',
    idle: 'text-foreground/75 hover:text-foreground hover:bg-pmis-hover',
    active: 'bg-pmis-mid font-semibold text-white shadow-[0_4px_10px_rgb(27_64_52/0.35)] dark:shadow-none',
};

const ICON_TONES = {
    idle: 'text-muted-foreground group-hover/row:text-pmis-accent',
    /** Inside the green pill that marks the current page. */
    onPill: 'text-white',
    /** An open or closed group holding the current page: no pill. */
    section: 'text-pmis-accent',
};

/** The box a top-level icon sits in; no background of its own. */
function IconSlot({
    tone,
    children,
}: {
    tone: keyof typeof ICON_TONES;
    children: ReactNode;
}) {
    return (
        <span
            className={cn(
                'relative flex size-6.5 shrink-0 items-center justify-center',
                ICON_TONES[tone],
            )}
        >
            {children}
        </span>
    );
}

/**
 * How far a row's left side is from the sidebar's edge: a top-level row, a row
 * in a group, and a row in a group inside a group.
 */
const EDGE_OFFSETS = ['-left-3', '-left-[39.5px]', '-left-[45.5px]'];

/** The line on the sidebar's edge that marks where you are. */
function EdgeLine({ depth }: { depth: number }) {
    return (
        <span
            aria-hidden="true"
            className={cn(
                'absolute inset-y-[5px] w-1 rounded-r-sm bg-pmis-accent',
                EDGE_OFFSETS[depth],
            )}
        />
    );
}

function RailTip({
    show,
    label,
    children,
}: {
    show: boolean;
    label: string;
    children: ReactNode;
}) {
    if (!show) {
        return <>{children}</>;
    }

    return (
        <Tooltip>
            <TooltipTrigger asChild>{children}</TooltipTrigger>
            <TooltipContent side="right" sideOffset={10}>
                {label}
            </TooltipContent>
        </Tooltip>
    );
}

export function PmisSidebar({
    collapsed = false,
    toggleGap = false,
    onNavigate,
}: Props) {
    const { url, props } = usePage();
    const can = useCan();
    const path = (url ?? '').split('?')[0] ?? '';
    const counts = props.sidebarCounts;
    const count = (key?: string) => (key && counts ? (counts[key] ?? 0) : 0);

    // Read after mount so server and first client render agree (SSR-safe).
    const [flyout, setFlyout] = useState<string | null>(null);
    const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
    useEffect(() => setOpenGroups(readOpenGroups()), []);
    // Groups closed by hand on this page, even though they hold it.
    const [shut, setShut] = useState({ path: '', titles: [] as string[] });

    // A long menu can leave the current page below the fold.
    const navRef = useRef<HTMLElement>(null);
    useEffect(() => {
        navRef.current
            ?.querySelector('[aria-current="page"]')
            ?.scrollIntoView({ block: 'nearest' });
    }, []);

    const visible = (item: NavLinkItem) =>
        !item.permission || can(item.permission);
    const withVisibleItems = (g: NavGroup): NavGroup | null => {
        if (g.permission && !can(g.permission)) {
            return null;
        }

        const items = g.items
            .map((e) =>
                isGroup(e) ? withVisibleItems(e) : visible(e) ? e : null,
            )
            .filter((e) => e !== null);

        return items.length > 0 ? { ...g, items } : null;
    };
    const mainEntries = main
        .map((e) => (isGroup(e) ? withVisibleItems(e) : visible(e) ? e : null))
        .filter((e) => e !== null);

    const reportsGroup = withVisibleItems(reports);
    const adminGroup = withVisibleItems(
        administratorGroup(props.adminNav ?? []),
    );

    const groupActive = (g: NavGroup) =>
        links(g.items).some((i) => isActiveUrl(path, i));
    const shutHere = shut.path === path ? shut.titles : [];
    const isOpen = (g: NavGroup) =>
        !shutHere.includes(g.title) &&
        (groupActive(g) || (openGroups[g.title] ?? g.defaultOpen ?? false));

    const toggleGroup = (g: NavGroup) => {
        const open = !isOpen(g);
        const next = { ...openGroups, [g.title]: open };
        setOpenGroups(next);
        setShut({
            path,
            titles: open
                ? shutHere.filter((title) => title !== g.title)
                : [...shutHere, g.title],
        });

        try {
            localStorage.setItem(OPEN_GROUPS_KEY, JSON.stringify(next));
        } catch {
            // Storage blocked: the choice lasts for this page only.
        }
    };

    const renderItem = (item: NavLinkItem, depth = 0, inFlyout = false) => {
        const nested = depth > 0;
        const active = isActiveUrl(path, item);
        const Icon = active ? item.activeIcon : item.icon;
        const n = count(item.badge);
        const rail = collapsed && !nested && !inFlyout;
        const row = inFlyout ? flyoutRow : sideRow;

        return (
            <li key={item.href}>
                <RailTip
                    show={rail}
                    label={n > 0 ? `${item.title} · ${n}` : item.title}
                >
                    <Link
                        href={item.href}
                        onClick={() => {
                            setFlyout(null);
                            onNavigate?.();
                        }}
                        aria-current={active ? 'page' : undefined}
                        aria-label={rail ? item.title : undefined}
                        className={cn(
                            rowBase,
                            row.base,
                            nested ? 'min-h-8 gap-2 px-2 py-1' : 'h-9',
                            rail && 'justify-center px-0',
                            active ? row.active : row.idle,
                        )}
                    >
                        {/* A flyout is not on the sidebar's edge. */}
                        {active && !inFlyout && <EdgeLine depth={depth} />}
                        {/* Links under a group are told apart by name alone. */}
                        {!nested && (
                            <IconSlot tone={active ? 'onPill' : 'idle'}>
                                <Icon className="size-5" />
                                {rail && (
                                    <RailBadge count={n} active={active} />
                                )}
                            </IconSlot>
                        )}
                        {!rail && (
                            <>
                                <span
                                    className={
                                        nested ? 'leading-tight' : 'truncate'
                                    }
                                >
                                    {item.title}
                                </span>
                                <CountBadge count={n} />
                            </>
                        )}
                    </Link>
                </RailTip>
            </li>
        );
    };

    const renderGroup = (g: NavGroup, depth = 0) => {
        const nested = depth > 0;
        const active = groupActive(g);
        const Icon = active ? g.activeIcon : g.icon;

        if (collapsed && !nested) {
            return (
                <li key={g.title}>
                    <HoverCard
                        open={flyout === g.title}
                        onOpenChange={(o) => setFlyout(o ? g.title : null)}
                        openDelay={60}
                        closeDelay={120}
                    >
                        <HoverCardTrigger asChild>
                            <button
                                type="button"
                                onClick={() =>
                                    setFlyout((c) =>
                                        c === g.title ? null : g.title,
                                    )
                                }
                                aria-label={g.title}
                                aria-haspopup="menu"
                                aria-expanded={flyout === g.title}
                                className={cn(
                                    rowBase,
                                    sideRow.base,
                                    'h-9 justify-center px-0',
                                    active ? sideRow.active : sideRow.idle,
                                    flyout === g.title &&
                                        !active &&
                                        'bg-pmis-hover',
                                )}
                            >
                                {active && <EdgeLine depth={0} />}
                                <IconSlot tone={active ? 'onPill' : 'idle'}>
                                    <Icon className="size-5" />
                                    <RailBadge
                                        count={count(g.badge)}
                                        active={active}
                                    />
                                </IconSlot>
                            </button>
                        </HoverCardTrigger>
                        <HoverCardContent
                            side="right"
                            align="start"
                            sideOffset={10}
                            className="max-h-(--radix-hover-card-content-available-height) w-52 overflow-y-auto p-1.5"
                        >
                            <p className="px-2 pt-0.5 pb-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                                {g.title}
                            </p>
                            <ul className="space-y-0.5">
                                {g.items.map((e) =>
                                    isGroup(e) ? (
                                        <li key={e.title}>
                                            <p className="px-2 pt-1.5 pb-1 text-xs font-medium text-muted-foreground">
                                                {e.title}
                                            </p>
                                            <ul className="space-y-0.5">
                                                {links(e.items).map((item) =>
                                                    renderItem(item, 1, true),
                                                )}
                                            </ul>
                                        </li>
                                    ) : (
                                        renderItem(e, 1, true)
                                    ),
                                )}
                            </ul>
                        </HoverCardContent>
                    </HoverCard>
                </li>
            );
        }

        const open = isOpen(g);
        const panelId = `sidebar-group-${g.title.toLowerCase().replace(/\s+/g, '-')}`;

        return (
            <li key={g.title}>
                <button
                    type="button"
                    onClick={() => toggleGroup(g)}
                    aria-expanded={open}
                    aria-controls={panelId}
                    className={cn(
                        rowBase,
                        sideRow.base,
                        nested
                            ? 'min-h-8 gap-2 px-2 py-1 text-xs font-semibold'
                            : 'h-9',
                        sideRow.idle,
                        active && 'font-semibold text-foreground',
                    )}
                >
                    {/* Closed over the current page, the group marks it. */}
                    {active && !open && <EdgeLine depth={depth} />}
                    {/* A group inside a group is told apart by its name alone. */}
                    {!nested && (
                        <IconSlot tone={active ? 'section' : 'idle'}>
                            <Icon className="size-5" />
                        </IconSlot>
                    )}
                    <span
                        className={
                            nested ? 'text-left leading-tight' : 'truncate'
                        }
                    >
                        {g.title}
                    </span>
                    {!open && <CountBadge count={count(g.badge)} />}
                    <ChevronRight
                        className={cn(
                            'size-3.5 shrink-0 text-muted-foreground/70 transition-transform duration-200',
                            (open || !count(g.badge)) && 'ml-auto',
                            open && 'rotate-90',
                        )}
                        aria-hidden="true"
                    />
                </button>

                <div
                    id={panelId}
                    className={cn(
                        'grid transition-[grid-template-rows,opacity] duration-200 ease-out',
                        open
                            ? 'grid-rows-[1fr] opacity-100'
                            : 'grid-rows-[0fr] opacity-0',
                    )}
                    inert={!open}
                >
                    {/* Clipped top and bottom only: the edge line sticks out. */}
                    <div className="min-h-0 min-w-0 overflow-y-clip">
                        <ul
                            className={cn(
                                'mt-0.5 space-y-0.5',
                                // A group inside a group indents less: the sidebar is narrow.
                                nested
                                    ? 'pl-1.5'
                                    : 'ml-[18.5px] border-l border-border pl-2',
                            )}
                        >
                            {g.items.map((e) =>
                                isGroup(e)
                                    ? renderGroup(e, depth + 1)
                                    : renderItem(e, depth + 1),
                            )}
                        </ul>
                    </div>
                </div>
            </li>
        );
    };

    return (
        <nav
            ref={navRef}
            id="app-sidebar"
            aria-label="Main"
            className="flex h-full flex-col"
        >
            <div className="flex-1 [scrollbar-width:thin] [scrollbar-color:var(--border)_transparent] space-y-4 overflow-x-hidden overflow-y-auto px-3 pt-3 pb-4">
                <ul className={cn('space-y-0.5', toggleGap && 'mt-5')}>
                    {mainEntries.map((e) =>
                        isGroup(e) ? renderGroup(e) : renderItem(e),
                    )}
                </ul>

                {reportsGroup && (
                    <>
                        <hr
                            className={cn(
                                'border-border',
                                collapsed ? 'mx-2' : 'mx-1',
                            )}
                        />
                        <div>
                            {/* A label, not a button: its offices sit under it. */}
                            {!collapsed && (
                                <p className="px-1.5 pb-1 text-xs font-medium text-muted-foreground">
                                    {reportsGroup.title}
                                </p>
                            )}
                            <ul className="space-y-0.5">
                                {reportsGroup.items.map((e) =>
                                    isGroup(e) ? renderGroup(e) : renderItem(e),
                                )}
                            </ul>
                        </div>
                    </>
                )}

                {adminGroup && (
                    <>
                        <hr
                            className={cn(
                                'border-border',
                                collapsed ? 'mx-2' : 'mx-1',
                            )}
                        />
                        <div>
                            {!collapsed && (
                                <p className="px-1.5 pb-1 text-xs font-medium text-muted-foreground">
                                    Manage
                                </p>
                            )}
                            <ul>{renderGroup(adminGroup)}</ul>
                        </div>
                    </>
                )}
            </div>
        </nav>
    );
}
