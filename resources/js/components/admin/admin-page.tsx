import { Head } from '@inertiajs/react';
import type { ReactNode } from 'react';
import { PageHeader } from '@/components/pmis/page-header';

/**
 * Administrator page: the title and actions go to the shell's page header
 * (breadcrumb, icon badge, actions slot) like every other PMIS module; an
 * optional description sits above the page content.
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
            <PageHeader title={title} actions={actions} />
            <div className="space-y-4">
                {description && (
                    <p className="text-[13px] text-muted-foreground">
                        {description}
                    </p>
                )}
                {children}
            </div>
        </>
    );
}
