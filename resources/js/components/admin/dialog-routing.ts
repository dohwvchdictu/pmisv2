import { router } from '@inertiajs/react';
import { openModal } from '@/components/pmis/modal-visit';

/** Classes for the icon buttons in a table row (view / edit). */
export const ROW_ACTION =
    'size-8 text-muted-foreground hover:bg-emerald-50 hover:text-emerald-700 dark:hover:bg-emerald-500/15 dark:hover:text-emerald-300';

export function currentQuery(): Record<string, string> {
    return Object.fromEntries(new URLSearchParams(window.location.search));
}

function withoutDialog(query: Record<string, string>): Record<string, string> {
    const { edit: _edit, view: _view, create: _create, ...rest } = query;

    return rest;
}

/**
 * Admin dialogs live in the URL (?view=1, ?edit=1, ?create=1): this swaps the
 * dialog key and reloads only the `dialog` prop. With no changes it closes it.
 */
export function visitDialog(
    changes: Record<string, string | number> = {},
): void {
    const query = { ...withoutDialog(currentQuery()), ...changes };

    if (Object.keys(changes).length > 0) {
        openModal(query, ['dialog'], { replace: true });

        return;
    }

    router.get(window.location.pathname, query, {
        only: ['dialog'],
        preserveState: true,
        preserveScroll: true,
        replace: true,
    });
}

/** Whether the URL asks for the create dialog (also v1's /create URLs). */
export function wantsCreate(url: string): boolean {
    return new URLSearchParams(url.split('?')[1] ?? '').has('create');
}
