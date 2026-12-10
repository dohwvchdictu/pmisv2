import { Head } from '@inertiajs/react';
import type {
    HistoryRow,
    ViewData,
} from '@/components/pmis/procurement/procurement-details';
import { ProcurementDetails } from '@/components/pmis/procurement/procurement-details';

/**
 * The full view page, for users who may view a PR but not the list
 * (view_procurement without view_any_procurement). Everyone else gets the
 * list's View modal.
 */
export default function ProcurementView({
    procurement,
    stageHistory,
}: {
    procurement: ViewData;
    stageHistory?: HistoryRow[];
}) {
    return (
        <>
            <Head title="Procurement" />
            <ProcurementDetails
                procurement={procurement}
                stageHistory={stageHistory}
            />
        </>
    );
}
