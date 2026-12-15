import '@fontsource-variable/inter';
import { createInertiaApp } from '@inertiajs/react';
import { FlashAlerts } from '@/components/pmis/flash-alerts';
import { TooltipProvider } from '@/components/ui/tooltip';
import { initializeTheme } from '@/hooks/use-appearance';
import AppLayout from '@/layouts/app-layout';
import SettingsLayout from '@/layouts/settings/layout';

const appName = import.meta.env.VITE_APP_NAME || 'Laravel';

void createInertiaApp({
    title: (title) => (title ? `${title} - ${appName}` : appName),
    layout: (name) => {
        switch (true) {
            // The login page brings its own full-screen layout (copied from DDMS).
            case name === 'auth/login':
                return null;
            // The error page decides by itself whether the visitor is signed in.
            case name === 'error':
                return null;
            case name.startsWith('settings/'):
                return [AppLayout, SettingsLayout];
            default:
                return AppLayout;
        }
    },
    strictMode: true,
    withApp(app) {
        return (
            <TooltipProvider delayDuration={0}>
                {app}
                <FlashAlerts />
            </TooltipProvider>
        );
    },
    // No top bar: page loads show a skeleton in the page body (PageLoadingSkeleton).
    progress: false,
});

// This will set light / dark mode on load...
initializeTheme();
