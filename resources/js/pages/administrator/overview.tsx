import { Head, Link } from '@inertiajs/react';
import { IconSearch as Search } from '@tabler/icons-react';
import { useState } from 'react';
import { AdminIcon } from '@/components/admin/admin-icon';
import { PageHeader } from '@/components/pmis/page-header';
import { Input } from '@/components/ui/input';

type Tile = { label: string; href: string; icon: string };
type Group = { label: string; items: Tile[] };

/** Show the filter box once there are more tables than fit at a glance. */
const FILTER_FROM = 8;

/** Group labels carry a leading emoji ("⚙️ Settings"); show the words only. */
function cleanLabel(label: string): string {
    return label.replace(/^[^\p{L}\p{N}]+/u, '');
}

/**
 * Administrator overview: every table the user may manage, grouped as in
 * v1's panel navigation.
 */
export default function AdminOverview({ groups }: { groups: Group[] }) {
    const [query, setQuery] = useState('');

    const total = groups.reduce((sum, group) => sum + group.items.length, 0);
    const term = query.trim().toLowerCase();
    const visible = groups
        .map((group) => ({
            ...group,
            items: group.items.filter((tile) =>
                tile.label.toLowerCase().includes(term),
            ),
        }))
        .filter((group) => group.items.length > 0);

    return (
        <>
            <Head title="Administrator" />
            <PageHeader title="Administrator" />

            <div className="space-y-4">
                {groups.length === 0 && (
                    <p className="rounded-xl border border-dashed p-5 text-center text-sm text-muted-foreground">
                        You don't have access to any administrator tables.
                    </p>
                )}

                {total >= FILTER_FROM && (
                    <div className="relative max-w-sm">
                        <Search
                            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                            aria-hidden="true"
                        />
                        <Input
                            type="search"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="Find a table..."
                            aria-label="Find a table"
                            className="pl-9"
                        />
                    </div>
                )}

                {term !== '' && visible.length === 0 && (
                    <p className="rounded-xl border border-dashed p-5 text-center text-sm text-muted-foreground">
                        No tables match "{query.trim()}".
                    </p>
                )}

                {visible.map((group) => (
                    <section key={group.label} className="space-y-3">
                        <h2 className="text-base font-semibold">
                            {cleanLabel(group.label)}
                        </h2>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                            {group.items.map((tile) => (
                                <Link
                                    key={tile.href}
                                    href={tile.href}
                                    className="group flex items-center gap-3 rounded-xl border bg-card p-3 transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50"
                                >
                                    <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-pmis-head text-pmis-head-foreground group-hover:bg-pmis-mid group-hover:text-white dark:bg-pmis-mid dark:group-hover:bg-[#387f6a]">
                                        <AdminIcon
                                            name={tile.icon}
                                            className="size-[1.1rem]"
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
