import { router } from '@inertiajs/react';
import {
    IconAlertTriangle as Alert,
    IconCircleCheck as CircleCheck,
    IconLockOpen as LockOpen,
} from '@tabler/icons-react';
import { EmptyState } from '@/components/pmis/empty-state';
import { AdminPage } from '@/components/admin/admin-page';
import { Button } from '@/components/ui/button';

type Props = {
    blocked: { id: string; email: string; at: string }[];
    hrisBlocked: boolean;
    services: { name: string; ok: boolean; detail: string }[];
    failed: {
        total: number;
        latest: { job: string; at: string; error: string }[];
    };
};

const CARD = 'rounded-xl border border-border bg-card p-4 shadow-xs';
const HEADING = 'mb-3 text-base font-semibold';

const unlock = (url: string) => router.delete(url, { preserveScroll: true });

/**
 * Monitoring > System Health (super admins): blocked sign-ins and the background
 * parts. It cannot alert anyone; an outside monitor on /up does that.
 */
export default function System({
    blocked,
    hrisBlocked,
    services,
    failed,
}: Props) {
    return (
        <AdminPage
            title="System Health"
            actions={
                <Button variant="outline" onClick={() => router.reload()}>
                    Refresh
                </Button>
            }
        >
            <section className={CARD}>
                <h2 className={HEADING}>Services</h2>
                <ul className="grid gap-3 sm:grid-cols-3">
                    {services.map((s) => (
                        <li key={s.name} className="flex items-start gap-2">
                            {s.ok ? (
                                <CircleCheck
                                    className="size-5 shrink-0 text-emerald-600"
                                    aria-label="Working"
                                />
                            ) : (
                                <Alert
                                    className="size-5 shrink-0 text-red-600"
                                    aria-label="Needs attention"
                                />
                            )}
                            <div>
                                <p className="text-sm font-medium">{s.name}</p>
                                <p className="text-xs text-muted-foreground">
                                    {s.detail}
                                </p>
                            </div>
                        </li>
                    ))}
                </ul>
            </section>

            <section className={CARD}>
                <h2 className={HEADING}>Blocked sign-ins (last 24 hours)</h2>
                {hrisBlocked && (
                    <div className="mb-3 flex flex-wrap items-center gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-500/40 dark:bg-amber-500/10">
                        <span>
                            HRIS answered "too many requests": nobody can sign
                            in until the pause ends.
                        </span>
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                                unlock('/administrator/system/hris-block')
                            }
                        >
                            Allow sign-in now
                        </Button>
                    </div>
                )}
                {blocked.length === 0 ? (
                    <EmptyState compact title="No blocked sign-ins." />
                ) : (
                    <ul className="divide-y divide-border">
                        {blocked.map((b) => (
                            <li
                                key={b.id}
                                className="flex items-center justify-between gap-3 py-2"
                            >
                                <div className="min-w-0">
                                    <p className="truncate text-sm font-medium">
                                        {b.email}
                                    </p>
                                    <p className="text-xs text-muted-foreground">
                                        {b.at}
                                    </p>
                                </div>
                                <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() =>
                                        unlock(
                                            `/administrator/system/blocked-logins/${b.id}`,
                                        )
                                    }
                                >
                                    <LockOpen />
                                    Unlock
                                </Button>
                            </li>
                        ))}
                    </ul>
                )}
                <p className="mt-2 text-xs text-muted-foreground">
                    A block also ends by itself after one minute.
                </p>
            </section>

            <section className={CARD}>
                <h2 className={HEADING}>Failed jobs ({failed.total})</h2>
                {failed.latest.length === 0 ? (
                    <EmptyState compact title="No failed jobs." />
                ) : (
                    <ul className="divide-y divide-border">
                        {failed.latest.map((j, i) => (
                            <li key={i} className="py-2">
                                <p className="text-sm font-medium">
                                    {j.job}{' '}
                                    <span className="font-normal text-muted-foreground">
                                        {j.at}
                                    </span>
                                </p>
                                <p className="text-xs break-words text-muted-foreground">
                                    {j.error}
                                </p>
                            </li>
                        ))}
                    </ul>
                )}
            </section>
        </AdminPage>
    );
}
