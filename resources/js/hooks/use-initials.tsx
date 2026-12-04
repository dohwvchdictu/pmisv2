import { useCallback } from 'react';

export type GetInitialsFn = (fullName: string) => string;

function getInitial(name: string): string {
    return Array.from(name)[0] ?? '';
}

export function useInitials(): GetInitialsFn {
    return useCallback((fullName: string): string => {
        const names = fullName.trim().split(/\s+/u).filter(Boolean);
        const first = names[0];
        const last = names.length > 1 ? names.at(-1) : undefined;

        if (first === undefined) {
            return '';
        }

        return `${getInitial(first)}${last === undefined ? '' : getInitial(last)}`.toUpperCase();
    }, []);
}
