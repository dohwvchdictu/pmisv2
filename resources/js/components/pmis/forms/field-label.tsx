import { cn } from '@/lib/utils';

/**
 * v1 label convention: "Label|hint" renders as "Label (hint)" with the hint
 * small and grey; a red asterisk precedes required, editable fields.
 */
export function LabelText({ label }: { label: string }) {
    const [main, hint] = label.split('|');

    return (
        <>
            {main}
            {hint !== undefined && (
                <span className="text-xs text-muted-foreground"> ({hint})</span>
            )}
        </>
    );
}

export function FieldLabel({
    htmlFor,
    label,
    required = false,
    viewOnly = false,
    className,
}: {
    htmlFor?: string;
    label: string;
    required?: boolean;
    viewOnly?: boolean;
    className?: string;
}) {
    return (
        <label
            htmlFor={htmlFor}
            className={cn(
                'mb-0.5 block text-sm font-medium',
                viewOnly ? 'text-muted-foreground' : 'text-foreground/80',
                className,
            )}
        >
            {required && !viewOnly && (
                <span className="mr-1 text-red-500">*</span>
            )}
            <LabelText label={label} />
        </label>
    );
}

export function FieldError({ message }: { message?: string | null }) {
    return message ? (
        <span data-field-error className="mt-1 text-sm text-red-600">
            {message}
        </span>
    ) : null;
}

export function HelpText({ text }: { text?: string | null }) {
    return text ? (
        <p className="mt-1 text-xs text-muted-foreground">{text}</p>
    ) : null;
}

/** v1 input border: red on error, grey with a brand green focus otherwise. */
export function borderClasses(error?: string | null): string {
    return error
        ? 'border-red-500 focus:ring-red-500 focus:border-red-500'
        : 'border-input focus:ring-pmis-accent focus:border-pmis-accent';
}
