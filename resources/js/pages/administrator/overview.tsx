import { Head, Link } from '@inertiajs/react';
import { AdminIcon } from '@/components/admin/admin-icon';
import { PageHeader } from '@/components/pmis/page-header';

type Tile = { label: string; href: string; icon: string };
type Group = { label: string; items: Tile[] };

/**
 * Administrator overview: every table the user may manage, grouped as in
 * v1's panel navigation.
 */
export default function AdminOverview({ groups }: { groups: Group[] }) {
    return (
        <>
            <Head title="Administrator" />
            <PageHeader title="Administrator" />

            <div className="space-y-6">
                {groups.length === 0 && (
                    <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
                        You don't have access to any administrator tables.
                    </p>
                )}

                {groups.map((group) => (
                    <section key={group.label} className="space-y-3">
                        <h2 className="text-base font-semibold">
                            {group.label.replace('⚙️ ', '')}
                        </h2>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                            {group.items.map((tile) => (
                                <Link
                                    key={tile.href}
                                    href={tile.href}
                                    className="group flex items-center gap-3 rounded-xl border bg-card p-4 transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50"
                                >
                                    <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white dark:bg-emerald-500/15 dark:text-emerald-300">
                                        <AdminIcon
                                            name={tile.icon}
                                            className="size-5"
                                        />
                                    </span>
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate text-sm font-medium">
                                            {tile.label}
                                        </span>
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
