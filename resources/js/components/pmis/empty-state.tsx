import { IconInbox, type Icon } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** What a list, table or panel shows when it has nothing to list. */
export function EmptyState({
    title,
    message,
    icon: StateIcon = IconInbox,
    compact = false,
    className,
    children,
}: {
    title: string;
    message?: string;
    icon?: Icon;
    /** Tighter version for sub-tables and dialogs. */
    compact?: boolean;
    className?: string;
    /** An action button, such as "Clear filters". */
    children?: ReactNode;
}) {
    return (
        <div
            className={cn(
                'flex flex-col items-center gap-2 px-4 text-center whitespace-normal text-muted-foreground',
                compact ? 'py-6' : 'py-10',
                className,
            )}
        >
            <span
                className={cn(
                    'flex items-center justify-center rounded-full bg-pmis-band text-pmis-accent',
                    compact ? 'size-8' : 'mb-1 size-10',
                )}
            >
                <StateIcon
                    className={compact ? 'size-4' : 'size-5'}
                    aria-hidden="true"
                />
            </span>
            <p className="text-sm font-semibold text-foreground">{title}</p>
            {message && <p className="max-w-sm text-sm">{message}</p>}
            {children}
        </div>
    );
}
