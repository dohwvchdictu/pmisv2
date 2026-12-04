import type { ChangeEvent, InputHTMLAttributes } from 'react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
    borderClasses,
    FieldError,
    FieldLabel,
    HelpText,
    LabelText,
} from '@/components/pmis/forms/field-label';
import { cn } from '@/lib/utils';

/*
 * React ports of PMIS v1's Blade form components
 * (resources/views/components/forms/*.blade.php): same markup, classes,
 * labels, view-only display and error/help text. All are controlled:
 * pass `value` and `onChange` (e.g. from Inertia's useForm).
 */

type Common = {
    id: string;
    label: string;
    required?: boolean;
    viewOnly?: boolean;
    /** Grid column class, as v1's `colspan` prop. */
    colspan?: string;
    error?: string | null;
};

const VIEW_VALUE = 'ms-3 text-sm font-semibold text-gray-900 dark:text-white';

/** Static class names so Tailwind generates them (no 	ext-+align strings). */
const TEXT_ALIGN = {
    left: 'text-left',
    center: 'text-center',
    right: 'text-right',
    justify: 'text-justify',
} as const;

/** x-forms.input */
export function PmisInput({
    id,
    label,
    value,
    onChange,
    required = false,
    viewOnly = false,
    colspan = 'col-span-1',
    error,
    helpText,
    textAlign,
    readOnly = false,
    type = 'text',
    ...inputProps
}: Common & {
    value: string | number | null | undefined;
    onChange?: (value: string) => void;
    helpText?: string | null;
    textAlign?: 'left' | 'center' | 'right';
} & Omit<
        InputHTMLAttributes<HTMLInputElement>,
        'id' | 'value' | 'onChange' | 'required'
    >) {
    return (
        <div className={cn('flex flex-col', colspan)}>
            <FieldLabel
                htmlFor={id}
                label={label}
                required={required}
                viewOnly={viewOnly}
            />
            {viewOnly ? (
                <div className={VIEW_VALUE}>{value ?? '-'}</div>
            ) : (
                <>
                    <input
                        {...inputProps}
                        id={id}
                        type={type}
                        value={value ?? ''}
                        onChange={(e) => onChange?.(e.target.value)}
                        readOnly={readOnly}
                        required={required}
                        className={cn(
                            'mt-1 block w-full rounded-md border px-4 py-2 text-sm dark:text-white dark:placeholder-gray-400',
                            readOnly &&
                                'cursor-not-allowed bg-gray-100 dark:bg-neutral-700',
                            textAlign && TEXT_ALIGN[textAlign],
                            borderClasses(error),
                        )}
                    />
                    <FieldError message={error} />
                    <HelpText text={helpText} />
                </>
            )}
        </div>
    );
}

/** x-forms.textarea (with v1's optional auto-resize) */
export function PmisTextarea({
    id,
    label,
    value,
    onChange,
    required = false,
    viewOnly = false,
    colspan = 'col-span-1',
    error,
    rows = 4,
    maxLength,
    placeholder,
    readOnly = false,
    disabled = false,
    autoResize = false,
    textAlign,
}: Common & {
    value: string | null | undefined;
    onChange?: (value: string) => void;
    rows?: number;
    maxLength?: number;
    placeholder?: string;
    readOnly?: boolean;
    disabled?: boolean;
    autoResize?: boolean;
    textAlign?: 'left' | 'center' | 'right';
}) {
    const ref = useRef<HTMLTextAreaElement>(null);

    useLayoutEffect(() => {
        if (autoResize && ref.current) {
            ref.current.style.height = 'auto';
            ref.current.style.height = `${ref.current.scrollHeight}px`;
        }
    }, [autoResize, value]);

    return (
        <div className={cn('flex flex-col', colspan)}>
            <FieldLabel
                htmlFor={id}
                label={label}
                required={required}
                viewOnly={viewOnly}
                className={
                    viewOnly
                        ? 'text-gray-400 dark:text-neutral-400'
                        : 'text-gray-700 dark:text-white'
                }
            />
            {viewOnly ? (
                <div className="ms-1 text-sm font-semibold text-black dark:text-white">
                    {value ?? '—'}
                </div>
            ) : (
                <>
                    <textarea
                        ref={ref}
                        id={id}
                        rows={rows}
                        value={value ?? ''}
                        onChange={(e) => onChange?.(e.target.value)}
                        maxLength={maxLength}
                        placeholder={placeholder}
                        required={required}
                        readOnly={readOnly}
                        disabled={disabled}
                        style={{ resize: 'none', overflow: 'hidden' }}
                        className={cn(
                            'mt-1 block w-full rounded-md border px-4 py-2 text-sm dark:bg-neutral-700 dark:text-white',
                            (readOnly || disabled) &&
                                'bg-gray-100 dark:bg-neutral-700',
                            textAlign && TEXT_ALIGN[textAlign],
                            borderClasses(error),
                        )}
                    />
                    <FieldError message={error} />
                </>
            )}
        </div>
    );
}

/** v1 shows dates as Carbon 'F j, Y' (e.g. "December 4, 2026"). */
export function formatLongDate(value: string | null | undefined): string {
    if (!value) {
        return '—';
    }

    const date = new Date(`${value.slice(0, 10)}T00:00:00`);

    return Number.isNaN(date.getTime())
        ? value
        : date.toLocaleDateString('en-US', {
              month: 'long',
              day: 'numeric',
              year: 'numeric',
          });
}

/** x-forms.date */
export function PmisDate({
    id,
    label,
    value,
    onChange,
    required = false,
    viewOnly = false,
    colspan = 'col-span-1',
    error,
}: Common & {
    /** "YYYY-MM-DD" */
    value: string | null | undefined;
    onChange?: (value: string) => void;
}) {
    return (
        <div className={cn('flex flex-col', colspan)}>
            <FieldLabel
                htmlFor={id}
                label={label}
                required={required}
                viewOnly={viewOnly}
            />
            {viewOnly ? (
                <div className={VIEW_VALUE}>{formatLongDate(value)}</div>
            ) : (
                <input
                    type="date"
                    id={id}
                    value={value ? value.slice(0, 10) : ''}
                    onChange={(e) => onChange?.(e.target.value)}
                    required={required}
                    placeholder="MM/DD/YYYY"
                    className={cn(
                        'mt-1 block w-full rounded-md border px-4 py-2 text-center text-sm dark:text-white dark:[color-scheme:dark]',
                        borderClasses(error),
                    )}
                />
            )}
            <FieldError message={error} />
        </div>
    );
}

const READONLY_INPUT =
    'mt-1 block w-full cursor-not-allowed rounded-md border border-gray-300 bg-gray-100 px-3 py-2 text-sm text-gray-700 dark:bg-neutral-700 dark:text-white';

/** x-forms.readonly-input */
export function PmisReadonlyInput({
    id,
    label,
    value,
    required = false,
    viewOnly = false,
    colspan = 'col-span-1',
    textAlign = 'left',
    inputClassName,
}: Omit<Common, 'label' | 'error'> & {
    label?: string;
    value: string | number | null | undefined;
    textAlign?: 'left' | 'center' | 'right' | 'justify';
    inputClassName?: string;
}) {
    return (
        <div className={cn('flex flex-col', colspan)}>
            {label && (
                <FieldLabel
                    htmlFor={id}
                    label={label}
                    required={required}
                    viewOnly={viewOnly}
                    className={
                        viewOnly
                            ? 'text-gray-800 dark:text-neutral-400'
                            : 'text-gray-700 dark:text-white'
                    }
                />
            )}
            {viewOnly ? (
                <div className={VIEW_VALUE}>{value ?? '—'}</div>
            ) : (
                <input
                    id={id}
                    type="text"
                    value={value ?? ''}
                    readOnly
                    className={cn(
                        inputClassName ?? READONLY_INPUT,
                        TEXT_ALIGN[textAlign],
                    )}
                />
            )}
        </div>
    );
}

/** x-forms.readonly-select: shows the option label for a stored key. */
export function PmisReadonlySelect({
    id,
    label,
    value,
    options,
    required = false,
    viewOnly = false,
    colspan = 'col-span-4',
    inputClassName,
}: Omit<Common, 'label' | 'error'> & {
    label?: string;
    value: string | number | null | undefined;
    /** key => display label */
    options: Record<string, string>;
    inputClassName?: string;
}) {
    const resolved =
        value === null || value === undefined
            ? '—'
            : (options[String(value)] ?? String(value));

    return (
        <div className={cn('flex flex-col', colspan)}>
            {label && (
                <FieldLabel
                    htmlFor={id}
                    label={label}
                    required={required}
                    viewOnly={viewOnly}
                    className={
                        viewOnly
                            ? 'text-gray-500'
                            : 'text-gray-700 dark:text-gray-200'
                    }
                />
            )}
            {viewOnly ? (
                <div className="ms-0 text-sm font-semibold text-gray-900 dark:text-white">
                    {resolved}
                </div>
            ) : (
                <input
                    id={id}
                    type="text"
                    value={resolved}
                    readOnly
                    className={
                        inputClassName ??
                        'mt-1 block w-full cursor-not-allowed rounded-md border border-gray-300 bg-gray-100 px-3 py-2 text-sm text-gray-700'
                    }
                />
            )}
        </div>
    );
}

/** x-forms.toggle (emerald switch) */
export function PmisToggle({
    id,
    label,
    checked,
    onChange,
    required = false,
    viewOnly = false,
    colspan = 'col-span-full',
    error,
    helpText,
    disabled = false,
}: Common & {
    checked: boolean;
    onChange?: (checked: boolean) => void;
    helpText?: string | null;
    disabled?: boolean;
}) {
    if (viewOnly) {
        return (
            <div className={colspan}>
                <div className="flex flex-col">
                    <label
                        htmlFor={id}
                        className="mb-1 block text-sm font-medium text-gray-500 dark:text-neutral-400"
                    >
                        {label}
                    </label>
                    <div className="ms-1 text-sm font-semibold text-gray-900 dark:text-white">
                        {checked ? 'Yes' : 'No'}
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className={colspan}>
            <div className="flex items-center">
                <label
                    htmlFor={id}
                    className="relative inline-flex cursor-pointer items-center"
                >
                    <input
                        type="checkbox"
                        id={id}
                        className="peer sr-only"
                        checked={checked}
                        onChange={(e) => onChange?.(e.target.checked)}
                        disabled={disabled}
                        required={required}
                    />
                    <div className="peer h-6 w-11 rounded-full bg-gray-200 peer-checked:bg-emerald-600 peer-focus:ring-4 peer-focus:ring-emerald-300 after:absolute after:start-[2px] after:top-0.5 after:h-5 after:w-5 after:rounded-full after:border after:border-gray-300 after:bg-white after:transition-all after:content-[''] peer-checked:after:translate-x-full peer-checked:after:border-white dark:border-gray-600 dark:bg-gray-700 dark:peer-focus:ring-emerald-800" />
                    <span className="ms-3 text-sm font-medium text-gray-900 dark:text-gray-300">
                        <LabelText label={label} />
                        {required && (
                            <span className="ms-1 text-red-500">*</span>
                        )}
                    </span>
                </label>
            </div>
            <FieldError message={error} />
            <HelpText text={helpText} />
        </div>
    );
}

/** x-forms.yes-no-toggle (red "No" / emerald "Yes" pill) */
export function PmisYesNoToggle({
    id,
    label,
    checked,
    onChange,
    required = false,
    viewOnly = false,
    colspan = 'col-span-full',
    error,
    helpText,
    disabled = false,
}: Common & {
    checked: boolean;
    onChange?: (checked: boolean) => void;
    helpText?: string | null;
    disabled?: boolean;
}) {
    if (viewOnly) {
        return (
            <div className={colspan}>
                <div className="flex items-center space-x-4">
                    <label className="block text-sm font-medium text-gray-500 dark:text-neutral-400">
                        {label}
                    </label>
                    <div className="text-sm font-semibold text-gray-900 dark:text-white">
                        {checked ? 'Yes' : 'No'}
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className={colspan}>
            <div className="flex flex-col">
                <label
                    htmlFor={id}
                    className="flex cursor-pointer items-center"
                >
                    <span className="mr-4 text-sm font-medium text-gray-700 dark:text-gray-200">
                        <LabelText label={label} />
                        {required && (
                            <span className="ml-1 text-red-500">*</span>
                        )}
                    </span>
                    <div className="relative inline-block h-8 w-16">
                        <input
                            type="checkbox"
                            id={id}
                            className="peer sr-only"
                            checked={checked}
                            onChange={(e) => onChange?.(e.target.checked)}
                            disabled={disabled}
                        />
                        <span
                            className={cn(
                                'absolute inset-0 rounded-full bg-red-500 transition-colors duration-200 ease-in-out peer-checked:bg-emerald-600',
                                disabled && 'opacity-50',
                            )}
                        />
                        <span className="absolute start-0.5 top-1/2 size-7 -translate-y-1/2 rounded-full bg-white shadow-xs transition-transform duration-200 ease-in-out peer-checked:translate-x-[2rem]" />
                        <span className="absolute inset-y-0 start-1.5 flex items-center justify-center text-sm font-semibold text-red-600 peer-checked:text-gray-500">
                            No
                        </span>
                        <span className="absolute inset-y-0 end-1.5 flex items-center justify-center text-sm font-semibold text-gray-500 peer-checked:text-emerald-600">
                            Yes
                        </span>
                    </div>
                </label>
                {error && <p className="mt-1 text-sm text-red-600">{error}</p>}
                <HelpText text={helpText} />
            </div>
        </div>
    );
}

const formatPeso = (n: number) =>
    new Intl.NumberFormat('en-US', { minimumFractionDigits: 2 }).format(n);

/**
 * x-forms.currency-input: "₱" prefix, digits/dot while typing, formatted to
 * 2 decimals on blur; the number (or null) is reported on blur, as v1.
 */
export function PmisCurrencyInput({
    id,
    label,
    value,
    onChange,
    required = false,
    viewOnly = false,
    colspan = '',
    error,
}: Common & {
    value: number | string | null | undefined;
    onChange?: (value: number | null) => void;
}) {
    const numeric =
        value === null || value === undefined || value === ''
            ? 0
            : Number(value);
    const [display, setDisplay] = useState(formatPeso(numeric));
    const editing = useRef(false);

    useEffect(() => {
        if (!editing.current) {
            setDisplay(formatPeso(numeric));
        }
    }, [numeric]);

    return (
        <div className={cn('flex flex-col', colspan)}>
            <FieldLabel
                htmlFor={id}
                label={label}
                required={required}
                viewOnly={viewOnly}
            />
            {viewOnly ? (
                <div className={VIEW_VALUE}>₱ {formatPeso(numeric)}</div>
            ) : (
                <div className="relative">
                    <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-gray-500">
                        ₱
                    </span>
                    <input
                        type="text"
                        id={id}
                        inputMode="decimal"
                        required={required}
                        value={display}
                        onFocus={() => {
                            editing.current = true;
                        }}
                        onChange={(e: ChangeEvent<HTMLInputElement>) =>
                            setDisplay(e.target.value.replace(/[^0-9.]/g, ''))
                        }
                        onBlur={() => {
                            editing.current = false;
                            const num = Number.parseFloat(
                                display.replace(/,/g, ''),
                            );

                            if (Number.isNaN(num)) {
                                setDisplay('');
                                onChange?.(null);
                            } else {
                                setDisplay(formatPeso(num));
                                onChange?.(num);
                            }
                        }}
                        className={cn(
                            'mt-1 block w-full rounded-md border py-2 pr-3 pl-8 text-right text-sm text-black dark:text-white',
                            borderClasses(error),
                        )}
                    />
                    <FieldError message={error} />
                </div>
            )}
        </div>
    );
}

/** x-forms.file */
export function PmisFile({
    id,
    label,
    file,
    onChange,
    required = false,
    viewOnly = false,
    colspan = 'col-span-1',
    error,
    helpText,
    accept,
    uploading = false,
}: Common & {
    /** The chosen File, or the stored path/name of an existing one. */
    file: File | string | null | undefined;
    onChange?: (file: File | null) => void;
    helpText?: string | null;
    accept?: string;
    uploading?: boolean;
}) {
    const displayName =
        file instanceof File
            ? file.name
            : typeof file === 'string' && file !== ''
              ? (file.split(/[\\/]/).pop() ?? file)
              : '-';

    return (
        <div className={cn('flex flex-col', colspan)}>
            <label
                htmlFor={id}
                className={cn(
                    'mb-1 block text-sm font-medium',
                    viewOnly
                        ? 'text-gray-500 dark:text-neutral-400'
                        : 'text-gray-700 dark:text-gray-200',
                )}
            >
                {required && !viewOnly && (
                    <span className="mr-1 text-red-500">*</span>
                )}
                {label}
            </label>
            {viewOnly ? (
                <div className={VIEW_VALUE}>{displayName}</div>
            ) : (
                <div className="mt-1">
                    <input
                        type="file"
                        id={id}
                        accept={accept}
                        onChange={(e) =>
                            onChange?.(e.target.files?.[0] ?? null)
                        }
                        className={cn(
                            'block w-full cursor-pointer rounded-md border text-sm text-gray-500 file:mr-4 file:rounded-l-md file:border-0 file:bg-gray-100 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-gray-700 hover:file:bg-gray-200 dark:text-neutral-400 dark:file:bg-neutral-600 dark:file:text-neutral-200 dark:hover:file:bg-neutral-500',
                            error
                                ? 'border-red-500 focus:border-red-500 focus:ring-red-500'
                                : file
                                  ? 'border-green-500 focus:border-green-500 focus:ring-green-500'
                                  : 'border-gray-300 focus:border-indigo-500 focus:ring-indigo-500',
                        )}
                    />
                    {uploading && (
                        <div className="mt-1 text-sm text-gray-500">
                            Uploading...
                        </div>
                    )}
                    {file && !error && !uploading && (
                        <div className="mt-1 flex items-center text-sm text-green-600">
                            <svg
                                className="mr-1 h-4 w-4"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                                xmlns="http://www.w3.org/2000/svg"
                                aria-hidden="true"
                            >
                                <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth="2"
                                    d="M5 13l4 4L19 7"
                                />
                            </svg>
                            <span>{displayName} uploaded successfully.</span>
                        </div>
                    )}
                    <FieldError message={error} />
                    <HelpText text={helpText} />
                </div>
            )}
        </div>
    );
}
