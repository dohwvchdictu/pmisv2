import type { Auth } from '@/types/auth';

declare module 'react' {
    interface InputHTMLAttributes<T> {
        passwordrules?: string;
    }
}

declare module '@inertiajs/core' {
    export interface InertiaConfig {
        sharedPageProps: {
            name: string;
            auth: Auth;
            sidebarOpen: boolean;
            /** Optional red badge counts for the sidebar, keyed by nav item `badge`. */
            sidebarCounts?: Record<string, number>;
            /** Administrator menu, grouped (App\\Admin\\Registry::navigation). */
            adminNav?: {
                label: string;
                items: { label: string; href: string }[];
            }[];
            /** PMIS v1 breadcrumb trail for the current route (App\\Support\\Breadcrumbs). */
            breadcrumbs: { label: string; url: string }[];
            [key: string]: unknown;
        };
    }
}
