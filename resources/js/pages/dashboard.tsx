import { Deferred, Head } from '@inertiajs/react';
import { Skeleton } from '@/components/ui/skeleton';
import { dashboard } from '@/routes';

type Stats = {
    procurements: number;
    procurements_this_year: number;
    year: number;
    abc_total: number;
    awarded_total: number;
    awards: number;
    contracts: number;
    contract_total: number;
    active_suppliers: number;
    generated_at: string;
};

type Props = {
    /** Deferred: undefined on first render, then filled by a follow-up request. */
    stats?: Stats;
};

const compactNumber = new Intl.NumberFormat('en-PH', {
    notation: 'compact',
    maximumFractionDigits: 1,
});
const fullNumber = new Intl.NumberFormat('en-PH');
const compactPeso = new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    notation: 'compact',
    maximumFractionDigits: 1,
});
const fullPeso = new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
});

type Tile = {
    label: string;
    /** Compact display value, e.g. "₱894.6M". */
    value: string;
    /** Exact value, shown on hover and read by screen readers. */
    exact: string;
    note: string;
};

function tiles(stats: Stats): Tile[] {
    return [
        {
            label: 'Procurements',
            value: compactNumber.format(stats.procurements),
            exact: fullNumber.format(stats.procurements),
            note: `${fullNumber.format(stats.procurements_this_year)} received in ${stats.year}`,
        },
        {
            label: 'Total ABC',
            value: compactPeso.format(stats.abc_total),
            exact: fullPeso.format(stats.abc_total),
            note: 'Approved budget for the contract',
        },
        {
            label: 'Awarded amount',
            value: compactPeso.format(stats.awarded_total),
            exact: fullPeso.format(stats.awarded_total),
            note: `${fullNumber.format(stats.awards)} awards`,
        },
        {
            label: 'Contracts / POs',
            value: compactNumber.format(stats.contracts),
            exact: fullNumber.format(stats.contracts),
            note: `${fullPeso.format(stats.contract_total)} total`,
        },
        {
            label: 'Active suppliers',
            value: compactNumber.format(stats.active_suppliers),
            exact: fullNumber.format(stats.active_suppliers),
            note: 'Marked active',
        },
    ];
}

function StatTile({ tile }: { tile: Tile }) {
    return (
        <div className="rounded-xl border border-sidebar-border/70 p-4 dark:border-sidebar-border">
            <div className="text-sm text-muted-foreground">{tile.label}</div>
            <div
                className="mt-1 text-3xl font-semibold tracking-tight"
                title={tile.exact}
            >
                <span aria-hidden="true">{tile.value}</span>
                <span className="sr-only">{tile.exact}</span>
            </div>
            <div className="mt-1 truncate text-xs text-muted-foreground">
                {tile.note}
            </div>
        </div>
    );
}

function StatTilesSkeleton() {
    return (
        <>
            {Array.from({ length: 5 }, (_, index) => (
                <div
                    key={index}
                    className="space-y-2 rounded-xl border border-sidebar-border/70 p-4 dark:border-sidebar-border"
                >
                    <Skeleton className="h-4 w-24" />
                    <Skeleton className="h-8 w-28" />
                    <Skeleton className="h-3 w-32" />
                </div>
            ))}
        </>
    );
}

const updatedAt = new Intl.DateTimeFormat('en-PH', {
    dateStyle: 'medium',
    timeStyle: 'short',
});

export default function Dashboard({ stats }: Props) {
    return (
        <>
            <Head title="Dashboard" />
            <div className="flex h-full flex-1 flex-col gap-4 overflow-x-auto rounded-xl p-4">
                <section aria-label="Key figures" aria-busy={!stats}>
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                        <Deferred data="stats" fallback={<StatTilesSkeleton />}>
                            {stats &&
                                tiles(stats).map((tile) => (
                                    <StatTile key={tile.label} tile={tile} />
                                ))}
                        </Deferred>
                    </div>
                    {stats && (
                        <p className="mt-2 text-xs text-muted-foreground">
                            Figures as of{' '}
                            {updatedAt.format(new Date(stats.generated_at))}
                            {' · '}refreshed every few minutes
                        </p>
                    )}
                </section>
            </div>
        </>
    );
}

Dashboard.layout = {
    breadcrumbs: [
        {
            title: 'Dashboard',
            href: dashboard(),
        },
    ],
};
