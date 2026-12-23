import type { RefObject } from 'react';
import {
    useEffect,
    useEffectEvent,
    useId,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import {
    borderClasses,
    FieldError,
    FieldLabel,
} from '@/components/pmis/forms/field-label';
import { cn } from '@/lib/utils';

export type SelectValue = string | number | null;

export type SelectOption = {
    value: string | number;
    label: string;
};

/** Room a list needs (max-h-60 = 15rem, plus the search box and margin). */
const LIST_SPACE = 300;

/**
 * Whether an open list should drop upward: it does not fit below the field
 * (e.g. next to the pinned pager) and there is more room above.
 */
function useOpensUp(open: boolean, anchor: RefObject<HTMLElement | null>) {
    const [up, setUp] = useState(false);

    useLayoutEffect(() => {
        if (!open || !anchor.current) {
            return;
        }

        const rect = anchor.current.getBoundingClientRect();
        const below = window.innerHeight - rect.bottom;

        setUp(below < LIST_SPACE && rect.top > below);
    }, [open, anchor]);

    return up;
}

/** Escape for the match highlight; labels are rendered as React text anyway. */
function HighlightedLabel({
    label,
    search,
}: {
    label: string;
    search: string;
}) {
    const index =
        search === '' ? -1 : label.toLowerCase().indexOf(search.toLowerCase());

    if (index === -1) {
        return <>{label}</>;
    }

    return (
        <>
            {label.slice(0, index)}
            <strong className="font-semibold">
                {label.slice(index, index + search.length)}
            </strong>
            {label.slice(index + search.length)}
        </>
    );
}

/**
 * x-forms.select: v1's searchable select (Alpine), or a plain <select> when
 * `searchable` is false. "Select" is the blank option; the clear button
 * empties the value; arrows/Enter/Escape work as in v1.
 */
export function PmisSelect({
    id,
    label,
    value,
    onChange,
    options,
    required = false,
    viewOnly = false,
    colspan = '',
    error,
    searchable = true,
}: {
    id: string;
    label?: string;
    value: SelectValue | undefined;
    onChange?: (value: SelectValue) => void;
    options: SelectOption[];
    required?: boolean;
    viewOnly?: boolean;
    colspan?: string;
    error?: string | null;
    searchable?: boolean;
}) {
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState('');
    const [debounced, setDebounced] = useState('');
    const [highlight, setHighlight] = useState(0);
    const root = useRef<HTMLDivElement>(null);
    const trigger = useRef<HTMLButtonElement>(null);
    const searchInput = useRef<HTMLInputElement>(null);
    const list = useRef<HTMLUListElement>(null);
    const suppressOpen = useRef(false);
    const listboxId = `${id}-listbox`;
    const opensUp = useOpensUp(open, root);

    const hasValue = value !== null && value !== undefined && value !== '';
    // v1 compares loosely (==): "5" matches 5.
    const isSelected = (option: SelectOption) =>
        hasValue && String(option.value) === String(value);
    const selectedLabel =
        options.find((o) => hasValue && String(o.value) === String(value))
            ?.label ?? 'Select';

    // v1 debounces the search by 300ms.
    useEffect(() => {
        const t = window.setTimeout(() => setDebounced(search), 300);

        return () => window.clearTimeout(t);
    }, [search]);

    const filtered = useMemo(
        () =>
            debounced === ''
                ? options
                : options.filter((o) =>
                      String(o.label)
                          .toLowerCase()
                          .includes(debounced.toLowerCase()),
                  ),
        [debounced, options],
    );

    useEffect(() => setHighlight(0), [debounced]);

    // When the panel opens: highlight the current value and focus the search.
    const onOpened = useEffectEvent(() => {
        const i = filtered.findIndex((o) => isSelected(o));
        setHighlight(i >= 0 ? i : 0);
        searchInput.current?.focus();
    });

    useEffect(() => {
        if (open) {
            onOpened();
        }
    }, [open]);

    useEffect(() => {
        list.current
            ?.querySelector(`[data-index="${highlight}"]`)
            ?.scrollIntoView({ block: 'nearest' });
    }, [highlight]);

    useEffect(() => {
        if (!open) {
            return;
        }

        const onDown = (e: MouseEvent) => {
            if (root.current && !root.current.contains(e.target as Node)) {
                setOpen(false);
            }
        };
        document.addEventListener('mousedown', onDown);

        return () => document.removeEventListener('mousedown', onDown);
    }, [open]);

    const select = (option: SelectOption | null) => {
        onChange?.(option ? option.value : null);
        setOpen(false);
        setSearch('');
        setDebounced('');
        setHighlight(0);
        suppressOpen.current = true;
        window.setTimeout(() => trigger.current?.focus(), 0);
    };

    const move = (direction: 1 | -1) => {
        const count = filtered.length;

        if (count > 0) {
            setHighlight((h) => (h + direction + count) % count);
        }
    };

    return (
        <div className={cn('flex flex-col', colspan)}>
            {label && (
                <FieldLabel
                    htmlFor={id}
                    label={label}
                    required={required}
                    viewOnly={viewOnly}
                />
            )}

            {viewOnly ? (
                <div className="ms-3 text-sm font-semibold text-foreground">
                    {hasValue ? selectedLabel : '—'}
                </div>
            ) : searchable ? (
                <div
                    ref={root}
                    className="relative mt-1"
                    onBlur={(e) => {
                        if (!root.current?.contains(e.relatedTarget as Node)) {
                            setOpen(false);
                        }
                    }}
                >
                    <div className="relative">
                        <button
                            ref={trigger}
                            type="button"
                            id={id}
                            role="combobox"
                            aria-haspopup="listbox"
                            aria-expanded={open}
                            aria-controls={listboxId}
                            onMouseDown={() => {
                                suppressOpen.current = true;
                            }}
                            onFocus={(e) => {
                                // Not after a click, or when an error sent
                                // the focus here (focus-first-error.ts).
                                if (
                                    !suppressOpen.current &&
                                    !e.currentTarget.hasAttribute(
                                        'data-quiet-focus',
                                    )
                                ) {
                                    setOpen(true);
                                }
                                suppressOpen.current = false;
                            }}
                            onClick={() => setOpen((o) => !o)}
                            onKeyDown={(e) => {
                                if (e.key === 'Escape') {
                                    e.stopPropagation();
                                    setOpen(false);
                                } else if (
                                    e.key === 'Enter' ||
                                    e.key === 'ArrowDown'
                                ) {
                                    e.preventDefault();
                                    setOpen(true);
                                }
                            }}
                            className={cn(
                                'relative w-full cursor-default rounded-md border bg-card py-1.5 pr-10 pl-3 text-left text-sm focus:ring-1 focus:outline-none',
                                borderClasses(error),
                            )}
                        >
                            <span className="block truncate">
                                {selectedLabel}
                            </span>
                            <span className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-2">
                                <svg
                                    className="h-5 w-5 text-muted-foreground"
                                    xmlns="http://www.w3.org/2000/svg"
                                    viewBox="0 0 20 20"
                                    fill="currentColor"
                                    aria-hidden="true"
                                >
                                    <path
                                        fillRule="evenodd"
                                        d="M10 3a.75.75 0 01.53.22l3.5 3.5a.75.75 0 01-1.06 1.06L10 4.81 6.53 8.28a.75.75 0 01-1.06-1.06l3.5-3.5A.75.75 0 0110 3zm-3.72 9.28a.75.75 0 011.06 0L10 15.19l3.47-3.47a.75.75 0 111.06 1.06l-4 4a.75.75 0 01-1.06 0l-4-4a.75.75 0 010-1.06z"
                                        clipRule="evenodd"
                                    />
                                </svg>
                            </span>
                        </button>

                        {hasValue && (
                            <button
                                type="button"
                                tabIndex={-1}
                                aria-label="Clear"
                                onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    onChange?.(null);
                                }}
                                className="absolute inset-y-0 right-7 flex items-center rounded-full p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground focus:outline-none dark:hover:text-white"
                            >
                                <svg
                                    className="h-5 w-5"
                                    xmlns="http://www.w3.org/2000/svg"
                                    viewBox="0 0 20 20"
                                    fill="currentColor"
                                    aria-hidden="true"
                                >
                                    <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
                                </svg>
                            </button>
                        )}
                    </div>

                    {open && (
                        <div
                            className={cn(
                                'absolute z-10 max-h-60 w-full overflow-auto rounded-md bg-card py-1 text-sm shadow-md ring-1 ring-black/5 focus:outline-none',
                                opensUp ? 'bottom-full mb-1' : 'mt-1',
                            )}
                        >
                            <div className="p-2">
                                <input
                                    ref={searchInput}
                                    type="search"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    aria-controls={listboxId}
                                    aria-activedescendant={
                                        filtered.length
                                            ? `${id}-opt-${highlight}`
                                            : undefined
                                    }
                                    onKeyDown={(e) => {
                                        if (e.key === 'ArrowDown') {
                                            e.preventDefault();
                                            move(1);
                                        } else if (e.key === 'ArrowUp') {
                                            e.preventDefault();
                                            move(-1);
                                        } else if (e.key === 'Enter') {
                                            e.preventDefault();
                                            const option = filtered[highlight];
                                            if (option) {
                                                select(option);
                                            }
                                        } else if (e.key === 'Escape') {
                                            e.preventDefault();
                                            e.stopPropagation();
                                            setOpen(false);
                                        }
                                    }}
                                    placeholder="Search options..."
                                    className="block w-full rounded-md border-input bg-background px-3 py-1.5 text-sm text-foreground focus:border-emerald-500 focus:ring-emerald-500"
                                />
                            </div>
                            <ul
                                ref={list}
                                className="max-h-40 overflow-y-auto"
                                role="listbox"
                                id={listboxId}
                            >
                                <li
                                    role="option"
                                    aria-selected={!hasValue}
                                    onMouseDown={(e) => e.preventDefault()}
                                    onClick={() => select(null)}
                                    className="relative cursor-default py-1.5 pr-9 pl-3 text-foreground select-none hover:bg-indigo-50 dark:hover:bg-emerald-700"
                                >
                                    <span className="block truncate text-muted-foreground italic">
                                        Select
                                    </span>
                                </li>
                                {filtered.map((option, index) => (
                                    <li
                                        key={String(option.value)}
                                        id={`${id}-opt-${index}`}
                                        data-index={index}
                                        role="option"
                                        aria-selected={isSelected(option)}
                                        onMouseDown={(e) => e.preventDefault()}
                                        onMouseMove={() => setHighlight(index)}
                                        onClick={() => select(option)}
                                        className={cn(
                                            'relative cursor-default py-1.5 pr-9 pl-3 text-foreground select-none',
                                            isSelected(option) &&
                                                'bg-indigo-100 dark:bg-indigo-900',
                                            highlight === index &&
                                                'bg-indigo-50 dark:bg-emerald-700',
                                        )}
                                    >
                                        <span
                                            className={cn(
                                                'block truncate',
                                                isSelected(option) &&
                                                    'font-semibold',
                                            )}
                                        >
                                            <HighlightedLabel
                                                label={String(option.label)}
                                                search={debounced}
                                            />
                                        </span>
                                        {isSelected(option) && (
                                            <span className="absolute inset-y-0 right-0 flex items-center pr-2 text-indigo-600 dark:text-emerald-300">
                                                <svg
                                                    className="h-5 w-5"
                                                    viewBox="0 0 20 20"
                                                    fill="currentColor"
                                                    aria-hidden="true"
                                                >
                                                    <path
                                                        fillRule="evenodd"
                                                        d="M16.704 4.153a.75.75 0 01.143 1.052l-8 10.5a.75.75 0 01-1.127.075l-4.5-4.5a.75.75 0 011.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 011.05-.143z"
                                                        clipRule="evenodd"
                                                    />
                                                </svg>
                                            </span>
                                        )}
                                    </li>
                                ))}
                                {filtered.length === 0 && debounced !== '' && (
                                    <li className="relative cursor-default px-3 py-1.5 text-muted-foreground select-none">
                                        No options found.
                                    </li>
                                )}
                            </ul>
                        </div>
                    )}
                </div>
            ) : (
                <select
                    id={id}
                    value={hasValue ? String(value) : ''}
                    onChange={(e) =>
                        onChange?.(
                            e.target.value === '' ? null : e.target.value,
                        )
                    }
                    required={required}
                    className={cn(
                        'mt-1 block w-full rounded-md border px-3 py-1.5 text-sm dark:[color-scheme:dark]',
                        borderClasses(error),
                    )}
                >
                    <option value="">Select</option>
                    {options.map((option) => (
                        <option
                            key={String(option.value)}
                            value={String(option.value)}
                        >
                            {option.label}
                        </option>
                    ))}
                </select>
            )}

            {!viewOnly && <FieldError message={error} />}
        </div>
    );
}

/**
 * x-forms.searchable-select: v1's filter dropdown (list toolbars). Clicking
 * the selected option again, or the ✕, clears it.
 */
export function PmisSearchableSelect({
    value,
    onChange,
    options,
    placeholder = 'Select...',
    emptyMessage = 'No results found.',
    className,
}: {
    value: SelectValue | undefined;
    onChange?: (value: SelectValue) => void;
    options: SelectOption[];
    placeholder?: string;
    emptyMessage?: string;
    className?: string;
}) {
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState('');
    const root = useRef<HTMLDivElement>(null);
    const listId = useId();
    const opensUp = useOpensUp(open, root);

    const hasValue = value !== null && value !== undefined && value !== '';
    const selectedLabel =
        options.find((o) => hasValue && String(o.value) === String(value))
            ?.label ?? placeholder;
    const filtered =
        search === ''
            ? options
            : options.filter((o) =>
                  String(o.label).toLowerCase().includes(search.toLowerCase()),
              );

    useEffect(() => {
        if (!open) {
            return;
        }

        const onDown = (e: MouseEvent) => {
            if (root.current && !root.current.contains(e.target as Node)) {
                setOpen(false);
                setSearch('');
            }
        };
        document.addEventListener('mousedown', onDown);

        return () => document.removeEventListener('mousedown', onDown);
    }, [open]);

    const choose = (option: SelectOption) => {
        onChange?.(
            hasValue && String(option.value) === String(value)
                ? ''
                : option.value,
        );
        setOpen(false);
        setSearch('');
    };

    return (
        <div ref={root} className="group relative w-full min-w-[150px]">
            <button
                type="button"
                onClick={() => setOpen((o) => !o)}
                aria-expanded={open}
                aria-controls={listId}
                className={cn(
                    'relative w-full rounded-lg border border-input py-1.5 pr-10 pl-3 text-left text-sm font-medium transition-all duration-200 hover:border-emerald-400 hover:shadow-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500 focus:outline-none dark:hover:border-emerald-500',
                    className,
                    hasValue
                        ? 'border-emerald-400 bg-blue-50 text-emerald-700 dark:border-emerald-500 dark:bg-emerald-900/30 dark:text-emerald-300'
                        : 'bg-card text-muted-foreground',
                )}
            >
                <span className="block truncate">{selectedLabel}</span>
                <span className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-2">
                    <svg
                        className={cn(
                            'h-4 w-4 text-muted-foreground',
                            hasValue &&
                                'text-emerald-600 dark:text-emerald-400',
                        )}
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                    >
                        <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth="2"
                            d="M19 9l-7 7-7-7"
                        />
                    </svg>
                </span>
            </button>

            {hasValue && (
                <button
                    type="button"
                    aria-label="Clear"
                    onClick={(e) => {
                        e.stopPropagation();
                        onChange?.('');
                        setSearch('');
                        setOpen(false);
                    }}
                    className="absolute top-1/2 right-8 z-10 -translate-y-1/2 rounded p-0.5 transition-colors hover:bg-red-100 dark:hover:bg-red-900/30"
                >
                    <svg
                        className="h-3.5 w-3.5 text-red-600 dark:text-red-400"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                    >
                        <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth="2"
                            d="M6 18L18 6M6 6l12 12"
                        />
                    </svg>
                </button>
            )}

            {open && (
                <div
                    className={cn(
                        'absolute z-50 flex max-h-60 w-full animate-in flex-col overflow-hidden rounded-lg border border-border bg-card shadow-md duration-100 zoom-in-95 fade-in',
                        opensUp ? 'bottom-full mb-1' : 'mt-1',
                    )}
                >
                    <div className="sticky top-0 border-b border-border bg-card p-2">
                        <input
                            type="text"
                            value={search}
                            autoFocus
                            onChange={(e) => setSearch(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    e.preventDefault();
                                }
                            }}
                            placeholder="Search..."
                            className="w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm text-foreground focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                        />
                    </div>
                    <ul id={listId} className="flex-1 overflow-y-auto py-1">
                        {filtered.map((option) => {
                            const selected =
                                hasValue &&
                                String(option.value) === String(value);

                            return (
                                <li
                                    key={String(option.value)}
                                    onClick={() => choose(option)}
                                    className={cn(
                                        'relative cursor-pointer py-1.5 pr-9 pl-3 text-sm text-foreground select-none hover:bg-emerald-50 dark:hover:bg-emerald-900/20',
                                        selected &&
                                            'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200',
                                    )}
                                >
                                    <span className="block font-normal break-words whitespace-normal">
                                        {option.label}
                                    </span>
                                    {selected && (
                                        <span className="absolute inset-y-0 right-0 flex items-center pr-4 text-emerald-600 dark:text-emerald-400">
                                            <svg
                                                className="h-4 w-4"
                                                fill="none"
                                                viewBox="0 0 24 24"
                                                stroke="currentColor"
                                                aria-hidden="true"
                                            >
                                                <path
                                                    strokeLinecap="round"
                                                    strokeLinejoin="round"
                                                    strokeWidth="2"
                                                    d="M5 13l4 4L19 7"
                                                />
                                            </svg>
                                        </span>
                                    )}
                                </li>
                            );
                        })}
                        {filtered.length === 0 && (
                            <li className="relative cursor-default py-1.5 pr-9 pl-3 text-sm text-muted-foreground select-none">
                                {emptyMessage}
                            </li>
                        )}
                    </ul>
                </div>
            )}
        </div>
    );
}
