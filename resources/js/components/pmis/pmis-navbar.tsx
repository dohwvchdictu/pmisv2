import { Link, router, usePage } from '@inertiajs/react';
import {
    IconLogout as LogOut,
    IconMenu2 as Menu,
    IconDeviceDesktop as Monitor,
    IconMoon as Moon,
    IconSun as Sun,
    IconUser as User,
} from '@tabler/icons-react';
import type { Icon as TablerIcon } from '@tabler/icons-react';
import { useState } from 'react';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { Appearance } from '@/hooks/use-appearance';
import { useAppearance } from '@/hooks/use-appearance';
import { cn } from '@/lib/utils';
import { dashboard, logout } from '@/routes';
import { edit } from '@/routes/profile';

const THEMES: { value: Appearance; label: string; icon: TablerIcon }[] = [
    { value: 'light', label: 'Light theme', icon: Sun },
    { value: 'dark', label: 'Dark theme', icon: Moon },
    { value: 'system', label: 'Use system theme', icon: Monitor },
];

function initials(name: string): string {
    return name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase())
        .join('');
}

type Props = {
    onToggleSidebar: () => void;
    sidebarExpanded: boolean;
};

/**
 * ddms-style top bar: sidebar toggle, both seals and the system name on the
 * left, greeting and user menu on the right.
 */
export function PmisNavbar({ onToggleSidebar, sidebarExpanded }: Props) {
    const { auth } = usePage().props;
    const { appearance, updateAppearance } = useAppearance();
    const [avatarFailed, setAvatarFailed] = useState(false);
    const user = auth.user;
    const firstName = user?.firstName ?? user?.name?.split(/\s+/)[0] ?? '';
    const avatar =
        !avatarFailed && typeof user?.avatar === 'string' ? user.avatar : null;

    return (
        <header
            id="app-topbar"
            className="fixed inset-x-0 top-0 z-40 h-14 bg-emerald-700 text-white shadow-sm"
        >
            <div className="flex h-full items-center gap-3 px-3 sm:px-4">
                <button
                    type="button"
                    onClick={onToggleSidebar}
                    className="flex size-8 shrink-0 items-center justify-center rounded-md hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:outline-none"
                    aria-label={
                        sidebarExpanded ? 'Collapse sidebar' : 'Expand sidebar'
                    }
                    aria-controls="app-sidebar"
                    title={
                        sidebarExpanded ? 'Collapse sidebar' : 'Expand sidebar'
                    }
                >
                    <Menu className="size-[1.1rem]" />
                </button>

                <Link
                    href={dashboard()}
                    className="flex min-w-0 shrink-0 items-center gap-2 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-white/70"
                >
                    <img
                        src="/img/doh.png"
                        alt="Department of Health"
                        className="size-7 shrink-0"
                    />
                    <img
                        src="/img/bagongpilipinas.png"
                        alt="Bagong Pilipinas"
                        className="size-7 shrink-0 scale-[1.2]"
                    />
                    <span
                        aria-hidden="true"
                        className="mx-1 h-7 w-px shrink-0 bg-white/50"
                    />

                    <span className="hidden min-w-0 lg:grid">
                        <span className="text-sm leading-5 font-bold tracking-tight">
                            Procurement Monitoring Information System
                        </span>
                        <span className="text-xs leading-4 text-white/85">
                            Department of Health · Western Visayas Center for
                            Health Development
                        </span>
                    </span>
                    <span className="grid lg:hidden">
                        <span className="text-sm leading-5 font-bold tracking-tight">
                            PMIS
                        </span>
                        <span className="text-xs leading-4 text-white/85">
                            DOH WVCHD
                        </span>
                    </span>
                </Link>

                <div className="ms-auto flex shrink-0 items-center gap-2 sm:gap-3">
                    {user && (
                        <span className="hidden text-sm whitespace-nowrap md:inline">
                            Hi,{' '}
                            <span className="font-semibold">{firstName}</span>
                        </span>
                    )}

                    <DropdownMenu>
                        <DropdownMenuTrigger
                            className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-offset-2 focus-visible:ring-offset-emerald-700"
                            aria-label="Open user menu"
                        >
                            <span className="flex size-8 items-center justify-center overflow-hidden rounded-full bg-emerald-900 text-xs text-white ring-2 ring-white/40">
                                {avatar ? (
                                    <img
                                        className="size-full object-cover"
                                        src={avatar}
                                        alt=""
                                        onError={() => setAvatarFailed(true)}
                                    />
                                ) : (
                                    initials(user?.name ?? '')
                                )}
                            </span>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent
                            align="end"
                            sideOffset={6}
                            className="w-56"
                        >
                            <DropdownMenuLabel className="font-normal">
                                <p className="text-xs text-muted-foreground">
                                    Signed in as
                                </p>
                                <p className="truncate text-sm font-medium">
                                    {user?.name}
                                </p>
                            </DropdownMenuLabel>
                            <DropdownMenuSeparator />

                            {/* Plain buttons, so picking a theme keeps the menu open. */}
                            <div
                                role="radiogroup"
                                aria-label="Theme"
                                className="flex gap-1 p-1"
                            >
                                {THEMES.map(({ value, label, icon: Icon }) => (
                                    <button
                                        key={value}
                                        type="button"
                                        role="radio"
                                        aria-checked={appearance === value}
                                        aria-label={label}
                                        title={label}
                                        onClick={() => updateAppearance(value)}
                                        className={cn(
                                            'flex h-7 flex-1 items-center justify-center rounded-md text-muted-foreground transition-colors outline-none hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring/50',
                                            appearance === value &&
                                                'bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground',
                                        )}
                                    >
                                        <Icon className="size-3.5" />
                                    </button>
                                ))}
                            </div>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem asChild>
                                <Link href={edit()}>
                                    <User />
                                    Profile
                                </Link>
                            </DropdownMenuItem>
                            <DropdownMenuItem
                                onSelect={() => router.post(logout())}
                            >
                                <LogOut />
                                Logout
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
            </div>
        </header>
    );
}
