import type { ReactNode } from 'react';
import PmisLayout from '@/components/pmis/pmis-layout';

/**
 * Every signed-in page uses PMIS v1's layout. Pages may still pass
 * `breadcrumbs`, but the bar shows v1's route-based trail (shared prop).
 */
export default function AppLayout({ children }: { children: ReactNode }) {
    return <PmisLayout>{children}</PmisLayout>;
}
