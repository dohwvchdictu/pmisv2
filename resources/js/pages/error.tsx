import { Head, router, usePage } from '@inertiajs/react';
import {
    IconAlertTriangle,
    IconArrowLeft as ArrowLeft,
    IconCompass,
    IconHome as Home,
    IconHourglass,
    IconLock,
    IconTool,
} from '@tabler/icons-react';
import type { ReactNode } from 'react';
import PmisLayout from '@/components/pmis/pmis-layout';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

type Props = { status: number };

const ICONS: Record<number, typeof IconLock> = {
    403: IconLock,
    404: IconCompass,
    429: IconHourglass,
    500: IconAlertTriangle,
    503: IconTool,
};

const MESSAGES: Record<number, { title: string; text: string }> = {
    403: {
        title: 'Access denied',
        text: 'You do not have permission to open this page. If you think you should, ask your administrator.',
    },
    404: {
        title: 'Page not found',
        text: 'The page you are looking for does not exist or has been moved.',
    },
    429: {
        title: 'Too many requests',
        text: 'Please wait a moment and try again.',
    },
    500: {
        title: 'Something went wrong',
        text: 'The system hit an unexpected problem. Please try again, and tell your administrator if it keeps happening.',
    },
    503: {
        title: 'Back in a moment',
        text: 'PMIS is being updated. Please try again in a few minutes.',
    },
};

/**
 * The branded error page for 403, 404, 429, 500 and 503 (shown only when
 * APP_DEBUG is off; see bootstrap/app.php). It brings its own layout because
 * the visitor may not be signed in, and an unmatched URL runs no session.
 */
export default function ErrorPage({ status }: Props) {
    const user = (usePage().props as { auth?: { user?: unknown } }).auth?.user;
    const message = MESSAGES[status] ?? MESSAGES[500]!;
    const StatusIcon = ICONS[status] ?? IconAlertTriangle;

    const body = (
        <Card className="pmis-brand-buttons w-full max-w-md items-center gap-3 px-5 py-8 text-center">
            <span className="flex size-14 items-center justify-center rounded-full bg-pmis-band text-pmis-accent">
                <StatusIcon className="size-7" aria-hidden="true" />
            </span>
            <p className="rounded-full bg-pmis-head px-2.5 py-0.5 text-xs font-bold text-pmis-head-foreground">
                Error {status}
            </p>
            <h1 className="text-xl font-semibold">{message.title}</h1>
            <p className="text-sm text-muted-foreground">{message.text}</p>
            <div className="mt-2 flex gap-3">
                <Button variant="outline" onClick={() => window.history.back()}>
                    <ArrowLeft />
                    Go back
                </Button>
                <Button
                    onClick={() => router.visit(user ? '/dashboard' : '/')}
                    className="bg-primary text-primary-foreground hover:bg-primary/90"
                >
                    <Home />
                    {user ? 'Dashboard' : 'Sign in'}
                </Button>
            </div>
        </Card>
    );

    return (
        <>
            <Head title={message.title} />
            {user ? (
                <PmisLayout>
                    <div className="flex min-h-[60vh] items-center justify-center py-8">
                        {body}
                    </div>
                </PmisLayout>
            ) : (
                <Standalone>{body}</Standalone>
            )}
        </>
    );
}

/** Signed out, or an address that runs no session: the logos over the card. */
function Standalone({ children }: { children: ReactNode }) {
    return (
        <div className="flex min-h-dvh flex-col items-center justify-center gap-5 bg-pmis-page px-4 py-12 text-foreground">
            <div className="flex items-center gap-2">
                <img src="/img/doh.png" alt="" className="size-10" />
                <img
                    src="/img/bagongpilipinas.png"
                    alt=""
                    className="size-10 scale-[1.2]"
                />
                <span className="ml-1 text-sm font-bold">PMIS</span>
            </div>
            {children}
        </div>
    );
}
