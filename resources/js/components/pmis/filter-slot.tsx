import { createContext, useState, type ReactNode } from 'react';

/** Where a <FilterPanel> puts its card: under the list's search row. */
export const FilterSlot = createContext<HTMLElement | null>(null);

/** Wraps a search row, and renders the place for its filter card after it. */
export function FilterSlotProvider({ children }: { children: ReactNode }) {
    const [slot, setSlot] = useState<HTMLDivElement | null>(null);

    return (
        <FilterSlot.Provider value={slot}>
            {children}
            <div ref={setSlot} className="empty:hidden" />
        </FilterSlot.Provider>
    );
}
