import { usePage } from '@inertiajs/react';

/**
 * Whether the signed-in user has a spatie permission (e.g. "view_any_user").
 * Only for showing/hiding UI: the server authorizes every request.
 */
export function useCan(): (permission: string) => boolean {
    const { auth } = usePage().props;
    const permissions = auth.permissions ?? [];

    return (permission) => permissions.includes(permission);
}
