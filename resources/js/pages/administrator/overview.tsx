import { Head } from '@inertiajs/react';
import { PageHeader } from '@/components/pmis/page-header';

/**
 * /administrator for someone with no tables. Everyone else is sent to their
 * first one, and the sidebar lists the rest.
 */
export default function AdminOverview() {
    return (
        <>
            <Head title="Administrator" />
            <PageHeader title="Administrator" />

            <p className="rounded-xl border border-dashed p-5 text-center text-sm text-muted-foreground">
                You don't have access to any administrator tables.
            </p>
        </>
    );
}
