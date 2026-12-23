import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export type StatusTone = 'emerald' | 'amber' | 'red' | 'blue' | 'muted';

const TONES: Record<StatusTone, string> = {
    emerald:
        'border-emerald-200/70 bg-emerald-50/70 text-emerald-700 dark:border-emerald-700/40 dark:bg-emerald-900/20 dark:text-emerald-300',
    amber: 'border-amber-200/80 bg-amber-50 text-amber-800 dark:border-amber-700/40 dark:bg-amber-900/20 dark:text-amber-200',
    red: 'border-red-200/70 bg-red-50/70 text-red-700 dark:border-red-700/40 dark:bg-red-900/20 dark:text-red-300',
    blue: 'border-blue-200/70 bg-blue-50/70 text-blue-700 dark:border-blue-700/40 dark:bg-blue-900/20 dark:text-blue-300',
    muted: 'border-border bg-muted/50 text-foreground',
};

export function StatusBadge({
    tone = 'muted',
    dot = true,
    children,
    className,
}: {
    tone?: StatusTone;
    /** The coloured dot of a status; off for plain tags such as counts. */
    dot?: boolean;
    children: ReactNode;
    className?: string;
}) {
    return (
        <span
            className={cn(
                'inline-flex items-center gap-1 rounded-full border px-1.5 py-px text-xs leading-3.5 font-semibold whitespace-normal',
                TONES[tone],
                className,
            )}
        >
            {dot && (
                <span
                    className="size-1.5 shrink-0 rounded-full bg-current"
                    aria-hidden="true"
                />
            )}
            {children}
        </span>
    );
}
