import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export type StatusTone = 'emerald' | 'amber' | 'red' | 'blue' | 'muted';

const TONES: Record<StatusTone, string> = {
    emerald:
        'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-700/60 dark:bg-emerald-900/30 dark:text-emerald-300',
    amber: 'border-amber-300 bg-amber-100 text-amber-800 dark:border-amber-700/60 dark:bg-amber-900/40 dark:text-amber-200',
    red: 'border-red-200 bg-red-50 text-red-700 dark:border-red-700/60 dark:bg-red-900/30 dark:text-red-300',
    blue: 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-700/60 dark:bg-blue-900/30 dark:text-blue-300',
    muted: 'border-input bg-muted text-foreground',
};

export function StatusBadge({
    tone = 'muted',
    icon: Icon,
    children,
    className,
}: {
    tone?: StatusTone;
    icon?: LucideIcon;
    children: ReactNode;
    className?: string;
}) {
    return (
        <span
            className={cn(
                'inline-flex items-center gap-0.5 rounded-full border px-1.5 py-px text-[11px] leading-3.5 font-semibold whitespace-normal',
                TONES[tone],
                className,
            )}
        >
            {Icon && <Icon className="size-2.5 shrink-0" />}
            {children}
        </span>
    );
}
