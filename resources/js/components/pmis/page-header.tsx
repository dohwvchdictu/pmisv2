import type { Icon } from '@phosphor-icons/react';
import {
    createContext,
    useContext,
    useLayoutEffect,
    useMemo,
    useState,
} from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

type HeaderState = {
    title?: string;
    icon?: Icon;
    fullWidth?: boolean;
};

type Ctx = {
    set: (state: HeaderState) => void;
    actionsSlot: HTMLElement | null;
};

export const PageHeaderContext = createContext<Ctx | null>(null);

export function usePageHeaderState() {
    const [state, set] = useState<HeaderState>({});
    const [actionsSlot, setActionsSlot] = useState<HTMLElement | null>(null);
    const ctx = useMemo<Ctx>(
        () => ({ set, actionsSlot }),
        [set, actionsSlot],
    );

    return { state, ctx, setActionsSlot };
}

/**
 * Optional per-page header. Render it anywhere in a page:
 * `<PageHeader title="PMU" icon={ListChecks} actions={<Button/>} />`.
 * `fullWidth` lifts the shell's max width (wide report tables).
 */
export function PageHeader({
    title,
    icon,
    actions,
    fullWidth,
}: HeaderState & { actions?: ReactNode }) {
    const ctx = useContext(PageHeaderContext);
    const set = ctx?.set;

    useLayoutEffect(() => {
        set?.({ title, icon, fullWidth });

        return () => set?.({});
    }, [set, title, icon, fullWidth]);

    return actions && ctx?.actionsSlot
        ? createPortal(actions, ctx.actionsSlot)
        : null;
}
