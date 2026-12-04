import { Head, Link } from '@inertiajs/react';
import { AdminIcon } from '@/components/admin/admin-icon';

type Tile = { label: string; href: string; icon: string; count: number | null };
type Group = { label: string; items: Tile[] };

/**
 * Administrator overview: every table the user may manage, grouped as in
 * v1's panel navigation, with record counts. The breadcrumb names the page.
 */
export default function AdminOverview({ groups }: { groups: Group[] }) {
    return (
        <>
            <Head title="Administrator" />
            <h1 className="sr-only">Administrator</h1>

            <div className="space-y-6">
                {groups.length === 0 && (
                    <p className="rounded-xl border border-dashed border-gray-300 p-8 text-center text-sm text-gray-500 dark:border-neutral-600 dark:text-neutral-400">
                        You don't have access to any administrator tables.
                    </p>
                )}

                {groups.map((group) => (
                    <section key={group.label} className="space-y-3">
                        <h2 className="text-sm font-semibold tracking-wide text-gray-500 uppercase dark:text-neutral-400">
                            {group.label.replace('⚙️ ', '')}
                        </h2>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                            {group.items.map((tile) => (
                                <Link
                                    key={tile.href}
                                    href={tile.href}
                                    className="group flex items-center gap-3 rounded-xl border border-gray-200 bg-white p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:border-emerald-400 hover:shadow-md dark:border-neutral-600 dark:bg-neutral-700 dark:hover:border-emerald-500"
                                >
                                    <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white dark:bg-emerald-500/15 dark:text-emerald-300">
                                        <AdminIcon
                                            name={tile.icon}
                                            className="size-5"
                                        />
                                    </span>
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate text-sm font-semibold text-gray-900 dark:text-white">
                                            {tile.label}
                                        </span>
                                        {tile.count !== null && (
                                            <span className="block text-xs text-gray-500 dark:text-neutral-400">
                                                {tile.count.toLocaleString()}{' '}
                                                {tile.count === 1
                                                    ? 'record'
                                                    : 'records'}
                                            </span>
                                        )}
                                    </span>
                                </Link>
                            ))}
                        </div>
                    </section>
                ))}
            </div>
        </>
    );
}
