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
type Tone = {
    header: string;
    title: string;
    description?: string;
    /** The heading block: title and description. */
    heading?: string;
    aside?: string;
};

const TONES: Record<'brand' | 'amber', Tone> = {
    // Read-only history.
    amber: {
        header: 'border-amber-100 bg-amber-50 dark:border-amber-500/20 dark:bg-amber-500/10',
        title: 'text-amber-900 dark:text-amber-200',
    },
    // Solid Malunggay (darker in dark mode, as the navbar), on one line.
    brand: {
        header: 'border-transparent bg-pmis-chrome py-2.5',
        title: 'text-white',
        description: 'text-[#e7efe7] [&_.text-foreground]:text-white',
        heading: 'flex-row flex-wrap items-center gap-x-3 gap-y-0.5',
        aside: '[&_.text-muted-foreground]:text-[#e7efe7]',
    },
};

export function ModalHeader({
    title,
    description,
    icon: TitleIcon,
    tone = 'brand',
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
            <DialogDescription
                className={cn(TONES[tone].description, descriptionClassName)}
            >
                {description}
            </DialogDescription>
        </>
    );

    return (
        <DialogHeader
            // app.css styles the close button of a dialog with a brand header.
            data-modal-tone={tone}
            className={cn(
                'border-b px-5 py-3 pr-12 text-left',
                !aside && TONES[tone].heading,
                TONES[tone].header,
                padded ? '-mx-5 -mt-5 rounded-t-2xl' : 'shrink-0',
                aside && 'flex-row flex-wrap items-center justify-between',
                className,
            )}
        >
            {aside ? (
                <>
                    <div
                        className={cn(
                            'flex min-w-0 flex-col gap-2',
                            TONES[tone].heading,
                        )}
                    >
                        {heading}
                    </div>
                    <div
                        className={cn(
                            'flex flex-wrap items-center gap-2',
                            TONES[tone].aside,
                        )}
                    >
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
                // app.css gives its buttons the brand look.
                'pmis-modal-footer border-t border-(--pmis-card-border) bg-card px-5 py-3',
                padded ? '-mx-5 -mb-5 rounded-b-2xl' : 'shrink-0',
                className,
            )}
        >
            {children}
        </DialogFooter>
    );
}
