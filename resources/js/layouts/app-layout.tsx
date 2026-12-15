import type { ReactNode } from 'react';
import PmisLayout from '@/components/pmis/pmis-layout';

/**
 * Every signed-in page uses the ddms-style shell. Pages can add a title,
 * icon and actions with <PageHeader/> (components/pmis/page-header).
 */
export default function AppLayout({ children }: { children: ReactNode }) {
    return <PmisLayout>{children}</PmisLayout>;
}
