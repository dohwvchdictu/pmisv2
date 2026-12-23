import type {
    HistoryRow,
    ViewData,
} from '@/components/pmis/procurement/procurement-details';
import { ProcurementDetails } from '@/components/pmis/procurement/procurement-details';
import { Dialog, DialogContent } from '@/components/ui/dialog';

/**
 * The Procurements "View Details" modal: wide and centered, the title bar,
 * project and steps stay put as the header, the step content scrolls. Shown over any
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
            <DialogContent className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden border-t-2 border-t-emerald-600 p-0 sm:max-w-7xl">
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
