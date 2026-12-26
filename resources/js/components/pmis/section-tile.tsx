import type { Icon } from '@tabler/icons-react';
import type { ReactNode } from 'react';

/** A section's title with its tile, in deep green. */
export function SectionHeading({
    icon,
    children,
}: {
    icon: Icon;
    children: ReactNode;
}) {
    return (
        <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-pmis-head-foreground">
            <SectionTile icon={icon} />
            {children}
        </h3>
    );
}

/** The pale green icon tile beside a section title in the brand forms and views. */
export function SectionTile({ icon: TileIcon }: { icon: Icon }) {
    return (
        <span className="flex size-6 shrink-0 items-center justify-center rounded-[7px] bg-pmis-head text-pmis-head-foreground dark:bg-pmis-mid">
            <TileIcon className="size-4" aria-hidden="true" />
        </span>
    );
}
