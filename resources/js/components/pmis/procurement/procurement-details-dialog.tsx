import type {
    HistoryRow,
    ViewData,
} from '@/components/pmis/procurement/procurement-details';
import { ProcurementDetails } from '@/components/pmis/procurement/procurement-details';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from '@/components/ui/dialog';

/**
 * The Procurements "View Details" modal: wide and centered, the PR card and
 * the steps stay put as the header, the step content scrolls. Shown over any
 * list that sends ProcurementViewData::modalProps() (Procurements with
 * ?view=, BAC Approved PR with ?pr=).
 */
export function ProcurementDetailsDialog({
    details,
    stageHistory,
    onClose,
}: {
    details: ViewData;
    stageHistory?: HistoryRow[];
    onClose: () => void;
}) {
    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-7xl">
                <DialogTitle className="sr-only">
                    Procurement Details
                </DialogTitle>
                <DialogDescription className="sr-only">
                    PR #{details.pr_number ?? 'N/A'}
                </DialogDescription>
                <ProcurementDetails
                    key={details.procID}
                    procurement={details}
                    stageHistory={stageHistory}
                    inModal
                />
            </DialogContent>
        </Dialog>
    );
}
