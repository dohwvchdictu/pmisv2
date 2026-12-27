import { useEffect, useState } from 'react';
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
    connections: {
        key: string;
        name: string;
        purpose: string;
        status: keyof typeof STATUS;
        lastSuccess: string | null;
        lastError: string | null;
        lastCheck: string | null;
        retryIn: number;
        retryAt: number;
    }[];
    failed: {
        total: number;
        latest: { job: string; at: string; error: string }[];
    };
};

const CARD = 'rounded-xl border border-border bg-card p-4 shadow-xs';
const HEADING = 'mb-3 text-base font-semibold';

const STATUS = {
    working: {
        label: 'Working',
        tone: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300',
    },
    problem: {
        label: 'Problem',
        tone: 'bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300',
    },
    paused: {
        label: 'Paused',
        tone: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
    },
    idle: { label: 'No recent calls', tone: 'bg-muted text-muted-foreground' },
    unset: { label: 'Not set up', tone: 'bg-muted text-muted-foreground' },
    reachable: {
        label: 'Reachable',
        tone: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300',
    },
};

const unlock = (url: string) => router.delete(url, { preserveScroll: true });

/** Counts down the wait between checks; the server enforces it. */
function CheckButton({
    system,
    paused,
    retryIn,
}: {
    system: string;
    paused: boolean;
    retryIn: number;
}) {
    const [left, setLeft] = useState(retryIn);
    const [checking, setChecking] = useState(false);

    useEffect(() => {
        const timer = setInterval(
            () => setLeft((s) => Math.max(0, s - 1)),
            1000,
        );

        return () => clearInterval(timer);
    }, []);

    return (
        <div className="text-right">
            <Button
                size="sm"
                variant="outline"
                disabled={checking || paused || left > 0}
                onClick={() =>
                    router.post(
                        `/administrator/system/connections/${system}/check`,
                        {},
                        {
                            preserveScroll: true,
                            onStart: () => setChecking(true),
                            onFinish: () => setChecking(false),
                        },
                    )
                }
            >
                {checking ? 'Checking…' : 'Check now'}
            </Button>
            {(paused || left > 0) && (
                <p className="mt-1 text-xs text-muted-foreground">
                    {paused
                        ? 'Paused for now'
                        : `Available in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`}
                </p>
            )}
        </div>
    );
}

/**
 * Monitoring > System Health (super admins): blocked sign-ins and the background
 * parts. It cannot alert anyone; an outside monitor on /up does that.
 */
export default function System({
    blocked,
    hrisBlocked,
    services,
    connections,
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
                <h2 className={HEADING}>Connections</h2>
                <ul className="divide-y divide-border">
                    {connections.map((c) => (
                        <li
                            key={c.key}
                            className="flex items-start justify-between gap-3 py-3 first:pt-0"
                        >
                            <div className="min-w-0">
                                <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                                    {c.name}
                                    <span
                                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS[c.status].tone}`}
                                    >
                                        {STATUS[c.status].label}
                                    </span>
                                </p>
                                <p className="text-xs text-muted-foreground">
                                    {c.purpose}
                                </p>
                                <dl className="mt-1.5 grid grid-cols-[7rem_1fr] gap-x-3 gap-y-0.5 text-xs">
                                    <dt className="text-muted-foreground">
                                        Last success
                                    </dt>
                                    <dd>{c.lastSuccess ?? 'None recorded'}</dd>
                                    <dt className="text-muted-foreground">
                                        Last error
                                    </dt>
                                    <dd>{c.lastError ?? 'None recorded'}</dd>
                                    {c.lastCheck && (
                                        <>
                                            <dt className="text-muted-foreground">
                                                Last check
                                            </dt>
                                            <dd>{c.lastCheck}</dd>
                                        </>
                                    )}
                                </dl>
                            </div>
                            {c.status !== 'unset' && (
                                <CheckButton
                                    key={c.retryAt}
                                    system={c.key}
                                    paused={c.status === 'paused'}
                                    retryIn={c.retryIn}
                                />
                            )}
                        </li>
                    ))}
                </ul>
                <p className="mt-2 text-xs text-muted-foreground">
                    Based on calls PMIS makes during normal use. Opening this
                    page does not run a check.
                </p>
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
