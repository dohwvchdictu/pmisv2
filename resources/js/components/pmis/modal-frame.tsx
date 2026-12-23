import type { Icon } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import {
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

/**
 * The shared modal header and footer (docs/modal-pattern.md). Two layouts:
 * a `p-0` DialogContent with a scrolling body (default: both stay put), or
 * `padded`, for a DialogContent with its own padding, which they bleed into.
 */
const TONES = {
    emerald: {
        header: 'border-emerald-100 bg-emerald-50 dark:border-emerald-500/20 dark:bg-emerald-500/10',
        title: 'text-emerald-800 dark:text-emerald-200',
    },
    // Read-only history.
    amber: {
        header: 'border-amber-100 bg-amber-50 dark:border-amber-500/20 dark:bg-amber-500/10',
        title: 'text-amber-900 dark:text-amber-200',
    },
};

export function ModalHeader({
    title,
    description,
    icon: TitleIcon,
    tone = 'emerald',
    padded = false,
    descriptionClassName,
    className,
    aside,
}: {
    title: ReactNode;
    description: ReactNode;
    icon?: Icon;
    tone?: keyof typeof TONES;
    padded?: boolean;
    descriptionClassName?: string;
    className?: string;
    /** Status chips at the right of the bar; they wrap under the title. */
    aside?: ReactNode;
}) {
    const heading = (
        <>
            <DialogTitle
                className={cn('flex items-center gap-2', TONES[tone].title)}
            >
                {TitleIcon && <TitleIcon className="size-5" />}
                {title}
            </DialogTitle>
            <DialogDescription className={descriptionClassName}>
                {description}
            </DialogDescription>
        </>
    );

    return (
        <DialogHeader
            className={cn(
                'border-b px-5 py-3 pr-12 text-left',
                TONES[tone].header,
                padded ? '-mx-5 -mt-5 rounded-t-xl' : 'shrink-0',
                aside && 'flex-row flex-wrap items-center justify-between',
                className,
            )}
        >
            {aside ? (
                <>
                    <div className="flex min-w-0 flex-col gap-2">{heading}</div>
                    <div className="flex flex-wrap items-center gap-2">
                        {aside}
                    </div>
                </>
            ) : (
                heading
            )}
        </DialogHeader>
    );
}

export function ModalFooter({
    padded = false,
    className,
    children,
}: {
    padded?: boolean;
    className?: string;
    children: ReactNode;
}) {
    return (
        <DialogFooter
            className={cn(
                'border-t border-border bg-background px-5 py-3',
                padded ? '-mx-5 -mb-5 rounded-b-2xl' : 'shrink-0',
                className,
            )}
        >
            {children}
        </DialogFooter>
    );
}
