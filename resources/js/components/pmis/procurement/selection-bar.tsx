import {
    IconCircleCheck as CircleCheck,
    IconClipboardCheck as ClipboardCheck,
} from '@tabler/icons-react';
import { Button } from '@/components/ui/button';

/**
 * The floating bar at the bottom of the screen: it stays in view while the
 * list scrolls, with the selection's count and total, Clear and the action.
 */
export function SelectionBar({
    count,
    total,
    onClear,
    onUpdateStatus,
}: {
    count: number;
    total: number;
    onClear: () => void;
    /** Opens bulk Update Status (needs the update permission). */
    onUpdateStatus?: () => void;
}) {
    return (
        <div className="sticky bottom-4 z-30 flex justify-center">
            <div className="flex max-w-full flex-wrap items-center gap-x-3 gap-y-1.5 rounded-full border border-emerald-400 bg-card px-4 py-1.5 shadow-lg">
                <span className="flex items-center gap-2 text-sm font-semibold text-emerald-800 dark:text-emerald-300">
                    <ClipboardCheck className="size-4 text-emerald-600" />
                    {count} PR{count === 1 ? '' : 's'} selected
                </span>
                <span className="text-xs text-muted-foreground">
                    ₱
                    {total.toLocaleString('en-US', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                    })}
                </span>
                <button
                    type="button"
                    onClick={onClear}
                    className="text-xs font-medium text-red-600 hover:text-red-700 dark:text-red-400"
                >
                    Clear
                </button>
                {onUpdateStatus && (
                    <Button
                        onClick={onUpdateStatus}
                        className="h-8 bg-primary text-primary-foreground hover:bg-primary/90"
                    >
                        <CircleCheck />
                        Update Status ({count})
                    </Button>
                )}
            </div>
        </div>
    );
}
