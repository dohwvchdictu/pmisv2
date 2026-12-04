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
            /** PMIS v1 breadcrumb trail for the current route (App\\Support\\Breadcrumbs). */
            breadcrumbs: { label: string; url: string }[];
            [key: string]: unknown;
        };
    }
}
