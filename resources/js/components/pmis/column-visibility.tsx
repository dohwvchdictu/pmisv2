import { IconColumns3 as Columns3 } from '@tabler/icons-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuCheckboxItem,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

/** The saved choice, or null when there is none to use. */
function read(key: string): string[] | null {
    try {
        const saved: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');

        return Array.isArray(saved)
            ? saved.filter((id): id is string => typeof id === 'string')
            : null;
    } catch {
        return null;
    }
}

/**
 * The columns a list hides, remembered in this browser; `defaults` until the
 * user picks their own. Pass a constant array.
 */
export function useHiddenColumns(key: string, defaults: string[]) {
    const [hidden, setHidden] = useState<string[]>(defaults);
    // Read after mount so the server and first client render agree.
    useEffect(() => setHidden(read(key) ?? defaults), [key, defaults]);

    const save = (next: string[]) => {
        setHidden(next);

        try {
            localStorage.setItem(key, JSON.stringify(next));
        } catch {
            // Storage blocked: the choice lasts until the page is left.
        }
    };

    return {
        isHidden: (id: string) => hidden.includes(id),
        toggle: (id: string) =>
            save(
                hidden.includes(id)
                    ? hidden.filter((h) => h !== id)
                    : [...hidden, id],
            ),
        showAll: () => save([]),
        isDefault:
            hidden.length === defaults.length &&
            defaults.every((id) => hidden.includes(id)),
        reset: () => {
            setHidden(defaults);

            try {
                localStorage.removeItem(key);
            } catch {
                // Storage blocked: nothing was saved.
            }
        },
    };
}

/** The "Columns" button: tick the columns to show. */
export function ColumnsMenu({
    columns,
    visibility,
}: {
    /** The columns that can be hidden. */
    columns: { id: string; label: string }[];
    visibility: ReturnType<typeof useHiddenColumns>;
}) {
    const count = columns.filter((c) => visibility.isHidden(c.id)).length;

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="outline" className="h-8 gap-2 rounded-lg">
                    <Columns3 />
                    Columns
                    {count > 0 && (
                        <span className="text-xs text-muted-foreground">
                            {count} hidden
                        </span>
                    )}
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-56">
                {columns.map((column) => (
                    <DropdownMenuCheckboxItem
                        key={column.id}
                        checked={!visibility.isHidden(column.id)}
                        // Keep the menu open to tick several.
                        onSelect={(event) => event.preventDefault()}
                        onCheckedChange={() => visibility.toggle(column.id)}
                    >
                        {column.label}
                    </DropdownMenuCheckboxItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                    disabled={count === 0}
                    onSelect={visibility.showAll}
                >
                    Show all columns
                </DropdownMenuItem>
                <DropdownMenuItem
                    disabled={visibility.isDefault}
                    onSelect={visibility.reset}
                >
                    Reset to default
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
