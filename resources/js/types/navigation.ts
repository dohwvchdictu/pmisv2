import type { InertiaLinkProps } from '@inertiajs/react';
import type { Icon as TablerIcon } from '@tabler/icons-react';

export type BreadcrumbItem = {
    title: string;
    href: NonNullable<InertiaLinkProps['href']>;
};

export type NavItem = {
    title: string;
    href: NonNullable<InertiaLinkProps['href']>;
    icon?: TablerIcon | null;
    isActive?: boolean;
};
