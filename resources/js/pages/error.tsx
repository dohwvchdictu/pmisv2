import { Head, router, usePage } from '@inertiajs/react';
import {
    IconArrowLeft as ArrowLeft,
    IconHome as Home,
} from '@tabler/icons-react';
import type { ReactNode } from 'react';
import PmisLayout from '@/components/pmis/pmis-layout';
import { Button } from '@/components/ui/button';

type Props = { status: number };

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
        text: 'The system hit an unexpected problem. Your work was not lost; please try again, and tell your administrator if it keeps happening.',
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

    const body = (
        <div className="flex min-h-[60vh] flex-col items-center justify-center px-4 py-12 text-center">
            <p className="text-6xl font-bold text-emerald-600">{status}</p>
            <h1 className="mt-3 text-xl font-semibold text-gray-900 dark:text-white">
                {message.title}
            </h1>
            <p className="mt-2 max-w-md text-sm text-gray-600 dark:text-gray-400">
                {message.text}
            </p>
            <div className="mt-5 flex gap-3">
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
        </div>
    );

    return (
        <>
            <Head title={message.title} />
            {user ? (
                <PmisLayout>{body}</PmisLayout>
            ) : (
                <Standalone>{body}</Standalone>
            )}
        </>
    );
}

function Standalone({ children }: { children: ReactNode }) {
    return (
        <div className="min-h-dvh bg-gray-50 text-gray-800 dark:bg-neutral-900 dark:text-neutral-200">
            {children}
        </div>
    );
}
