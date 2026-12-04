import { Link, router, usePage } from '@inertiajs/react';
import { useState } from 'react';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useAppearance } from '@/hooks/use-appearance';
import { dashboard, logout } from '@/routes';
import exports from '@/routes/exports';

/** v1's inline fallback avatar (white silhouette). */
const DEFAULT_AVATAR =
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='%23ffffff'%3E%3Cpath d='M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z'/%3E%3C/svg%3E";

type Props = {
    onToggleMobileSidebar: () => void;
};

/**
 * PMIS v1 top bar (resources/views/livewire/partials/navbar.blade.php):
 * the 80px DOH banner above a 44px emerald bar with the "PMIS" title,
 * dark-mode toggle and the user menu.
 */
export function PmisNavbar({ onToggleMobileSidebar }: Props) {
    const { auth } = usePage().props;
    const { resolvedAppearance, updateAppearance } = useAppearance();
    const [avatarFailed, setAvatarFailed] = useState(false);

    const avatar =
        !avatarFailed && typeof auth.user?.avatar === 'string'
            ? auth.user.avatar
            : DEFAULT_AVATAR;

    return (
        <div className="fixed inset-x-0 top-0 z-60 pt-20">
            {/* Banner (v1 components/partials/header.blade.php) */}
            <div
                aria-hidden="true"
                className="fixed inset-x-0 top-0 z-60 flex h-20 bg-gradient-to-r from-cyan-500 to-blue-500 bg-cover bg-center pl-4"
                style={{ backgroundImage: "url('/img/doh-wv-banner.jpg')" }}
            />

            <header
                id="app-topbar"
                className="top-0 z-50 flex h-11 w-full flex-wrap border-gray-200 bg-emerald-600 py-2.5 text-sm md:flex-nowrap md:justify-start dark:bg-emerald-600"
            >
                <nav className="mx-auto flex w-full basis-full items-center gap-x-3 ps-2 pe-4 sm:pe-6">
                    {/* Hamburger (mobile only) */}
                    <div className="lg:hidden">
                        <button
                            type="button"
                            onClick={onToggleMobileSidebar}
                            className="inline-flex size-9 items-center justify-center gap-x-2 rounded-full border border-transparent text-sm font-semibold text-white hover:bg-emerald-700 focus:outline-hidden"
                            aria-controls="app-sidebar"
                            aria-label="Toggle navigation"
                        >
                            <svg
                                className="size-5"
                                xmlns="http://www.w3.org/2000/svg"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                                strokeWidth="2"
                            >
                                <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    d="M4 6h16M4 12h16M4 18h16"
                                />
                            </svg>
                        </button>
                    </div>

                    {/* System title */}
                    <Link
                        href={dashboard()}
                        aria-label="PMIS"
                        className="inline-flex flex-col justify-center leading-none focus:opacity-80 focus:outline-hidden"
                    >
                        <span className="text-center text-base leading-none font-bold text-white sm:text-lg">
                            PMIS
                        </span>
                        <span className="text-[9px] leading-tight whitespace-nowrap text-white/90">
                            Procurement Monitoring Information System
                        </span>
                    </Link>

                    <div className="ms-auto flex items-center gap-x-1 md:gap-x-3">
                        <div className="flex items-center gap-x-2">
                            {/* Dark mode toggle */}
                            <button
                                type="button"
                                onClick={() =>
                                    updateAppearance(
                                        resolvedAppearance === 'dark'
                                            ? 'light'
                                            : 'dark',
                                    )
                                }
                                className="inline-flex size-9 items-center justify-center gap-x-2 rounded-full border border-transparent text-sm font-semibold text-white hover:bg-emerald-700 focus:outline-hidden dark:hover:bg-neutral-700"
                                aria-label="Toggle Dark Mode"
                            >
                                <svg
                                    className="hidden size-5 dark:block"
                                    xmlns="http://www.w3.org/2000/svg"
                                    fill="none"
                                    viewBox="0 0 24 24"
                                    stroke="currentColor"
                                    strokeWidth="2"
                                >
                                    <path
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z"
                                    />
                                </svg>
                                <svg
                                    className="block size-5 dark:hidden"
                                    xmlns="http://www.w3.org/2000/svg"
                                    fill="none"
                                    viewBox="0 0 24 24"
                                    stroke="currentColor"
                                    strokeWidth="2"
                                >
                                    <path
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"
                                    />
                                </svg>
                            </button>

                            {/* User menu */}
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <button
                                        type="button"
                                        className="inline-flex size-9.5 items-center justify-center gap-x-2 rounded-full border border-transparent text-sm font-semibold text-gray-800 focus:outline-hidden dark:text-white"
                                        aria-label="Dropdown"
                                    >
                                        <img
                                            className="h-8 w-8 shrink-0 rounded-full object-cover"
                                            src={avatar}
                                            alt="Avatar"
                                            onError={() =>
                                                setAvatarFailed(true)
                                            }
                                        />
                                    </button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent
                                    align="end"
                                    className="min-w-60 overflow-hidden rounded-lg bg-white p-0 shadow-md dark:border dark:border-neutral-700 dark:bg-neutral-800"
                                >
                                    <div className="rounded-t-lg bg-gray-100 px-5 py-3 dark:bg-neutral-700">
                                        <p className="text-sm text-gray-500 dark:text-neutral-500">
                                            Signed in as
                                        </p>
                                        <p className="text-sm font-medium text-gray-800 dark:text-neutral-200">
                                            {auth.user?.name}
                                        </p>
                                    </div>
                                    <div className="p-1.5">
                                        {/* v2 addition: queued Excel files. */}
                                        <DropdownMenuItem asChild>
                                            <Link
                                                href={exports.index()}
                                                className="flex w-full cursor-pointer items-center gap-x-3.5 rounded-lg px-3 py-2 text-sm text-gray-800 hover:bg-gray-100 dark:text-neutral-200 dark:hover:bg-neutral-700"
                                            >
                                                <svg
                                                    className="size-4 shrink-0"
                                                    xmlns="http://www.w3.org/2000/svg"
                                                    fill="none"
                                                    viewBox="0 0 24 24"
                                                    stroke="currentColor"
                                                    strokeWidth="2"
                                                >
                                                    <path
                                                        strokeLinecap="round"
                                                        strokeLinejoin="round"
                                                        d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
                                                    />
                                                </svg>
                                                My Exports
                                            </Link>
                                        </DropdownMenuItem>
                                        <DropdownMenuItem
                                            onSelect={() =>
                                                router.post(logout())
                                            }
                                            className="flex w-full cursor-pointer items-center gap-x-3.5 rounded-lg px-3 py-2 text-sm text-red-600 hover:bg-red-50 focus:bg-red-50 focus:text-red-600 dark:hover:bg-neutral-700 dark:hover:text-red-400 dark:focus:bg-neutral-700 dark:focus:text-red-400"
                                        >
                                            <svg
                                                className="size-4 shrink-0"
                                                xmlns="http://www.w3.org/2000/svg"
                                                fill="none"
                                                viewBox="0 0 24 24"
                                                stroke="currentColor"
                                                strokeWidth="2"
                                            >
                                                <path
                                                    strokeLinecap="round"
                                                    strokeLinejoin="round"
                                                    d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1m0-10V5m0 0a2 2 0 00-2-2H5a2 2 0 00-2 2v14a2 2 0 002 2h6a2 2 0 002-2v-1"
                                                />
                                            </svg>
                                            Logout
                                        </DropdownMenuItem>
                                    </div>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </div>
                    </div>
                </nav>
            </header>
        </div>
    );
}
