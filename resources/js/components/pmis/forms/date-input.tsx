import { IconCalendar } from '@tabler/icons-react';
import type { InputHTMLAttributes } from 'react';
import { useRef } from 'react';
import { cn } from '@/lib/utils';

/** The years the server accepts (app/Rules/ReasonableDate.php). */
const MIN = '2000-01-01';
const MAX = '2099-12-31';

/**
 * A date (or date-time) input for keyboard encoding. Chrome and Edge make the
 * calendar icon inside the native input a Tab stop of its own, so it is hidden
 * and replaced with a button that is skipped by Tab but still opens the
 * calendar on click. Browsers that can't hide theirs keep it, without ours.
 *
 * `max` also keeps the year to four digits, so typing moves on after them.
 * `className` styles the input; widths and margins go in `wrapperClassName`.
 */
export function DateInput({
    type = 'date',
    className,
    wrapperClassName,
    min,
    max,
    disabled,
    readOnly,
    ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & {
    type?: 'date' | 'datetime-local';
    wrapperClassName?: string;
}) {
    const input = useRef<HTMLInputElement>(null);
    const withTime = type === 'datetime-local';

    return (
        <span className={cn('relative block', wrapperClassName)}>
            <input
                {...props}
                ref={input}
                type={type}
                min={min ?? (withTime ? `${MIN}T00:00` : MIN)}
                max={max ?? (withTime ? `${MAX}T23:59` : MAX)}
                disabled={disabled}
                readOnly={readOnly}
                className={cn(
                    'w-full dark:[color-scheme:dark] [&::-webkit-calendar-picker-indicator]:hidden',
                    className,
                    'pr-8',
                )}
            />
            <button
                type="button"
                tabIndex={-1}
                aria-label="Open calendar"
                disabled={disabled || readOnly}
                onClick={() => {
                    // Focus stays in the field, so typing can follow a pick.
                    input.current?.focus();
                    input.current?.showPicker();
                }}
                className="absolute inset-y-0 right-0 hidden items-center px-2 text-muted-foreground hover:text-foreground disabled:pointer-events-none disabled:opacity-50 supports-[selector(::-webkit-calendar-picker-indicator)]:flex"
            >
                <IconCalendar className="size-4" aria-hidden="true" />
            </button>
        </span>
    );
}
