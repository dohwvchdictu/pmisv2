import { Head } from '@inertiajs/react';
import type { ReactNode } from 'react';

/**
 * Administrator page: a simple header (title, optional description, actions)
 * above the page content.
 */
export function AdminPage({
    title,
    description,
    actions,
    children,
}: {
    title: string;
    description?: ReactNode;
    actions?: ReactNode;
    children: ReactNode;
}) {
    return (
        <>
            <Head title={`${title} - Administrator`} />
            <div className="space-y-5">
                <header className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                        <h1 className="truncate text-2xl font-bold tracking-tight text-gray-900 dark:text-white">
                            {title}
                        </h1>
                        {description && (
                            <p className="mt-0.5 text-sm text-gray-500 dark:text-neutral-400">
                                {description}
                            </p>
                        )}
                    </div>
                    {actions && (
                        <div className="flex flex-wrap items-center gap-2">
                            {actions}
                        </div>
                    )}
                </header>
                {children}
            </div>
        </>
    );
}
