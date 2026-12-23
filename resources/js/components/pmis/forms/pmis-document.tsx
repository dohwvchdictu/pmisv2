import {
    IconExternalLink as ExternalLink,
    IconFileText as FileText,
    IconTrash as Trash2,
    IconArrowBackUp as Undo2,
    IconUpload as Upload,
} from '@tabler/icons-react';
import { useRef, useState } from 'react';
import {
    FieldError,
    FieldLabel,
    HelpText,
} from '@/components/pmis/forms/field-label';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/** "…/Approved%20PRs%202027/2027-0428.pdf" -> "2027-0428.pdf". */
function fileNameOf(url: string): string {
    const last = (url.split('?')[0] ?? url).split('/').pop() ?? url;

    try {
        return decodeURIComponent(last);
    } catch {
        return last;
    }
}

const formatSize = (bytes: number) =>
    bytes >= 1024 * 1024
        ? `${(bytes / 1024 / 1024).toFixed(1)} MB`
        : `${Math.max(1, Math.round(bytes / 1024))} KB`;

const ROW =
    'flex min-h-9 flex-wrap items-center gap-x-3 gap-y-1 rounded-md border bg-background px-3 py-1.5 text-sm';

/**
 * A PDF that is uploaded to DMAS when the form is saved, in one state at a time:
 *  - none yet: a "Choose PDF" button;
 *  - one stored (`currentUrl`): its name with View and Replace;
 *  - a new one picked (`file`): its name and size, replacing the stored one on
 *    save, with Undo;
 *  - marked for removal (`removed`, when `onRemovedChange` is given): a note
 *    that the link is dropped on save, with Undo. Only the link goes: the PDF
 *    itself stays in DMAS.
 * The native "No file chosen" input stays hidden. Wrong type / size are refused
 * on pick, before anything is sent.
 */
export function PmisDocument({
    id,
    label,
    currentUrl,
    file,
    onChange,
    removed = false,
    onRemovedChange,
    required = false,
    viewOnly = false,
    error,
    maxMb,
    colspan = 'col-span-1',
}: {
    id: string;
    label: string;
    /** The stored document's link, if any. */
    currentUrl?: string | null;
    /** The newly picked File, if any. */
    file: File | null;
    onChange?: (file: File | null) => void;
    /** Marked for removal on save (needs `onRemovedChange`). */
    removed?: boolean;
    /** Gives the stored document a Remove action. */
    onRemovedChange?: (removed: boolean) => void;
    required?: boolean;
    viewOnly?: boolean;
    /** The server's error for this field. */
    error?: string | null;
    maxMb: number;
    colspan?: string;
}) {
    const input = useRef<HTMLInputElement>(null);
    const [pickError, setPickError] = useState<string | null>(null);
    const shownError = pickError ?? error;

    const pick = (picked: File | null) => {
        if (!picked) {
            return;
        }

        if (
            picked.type !== 'application/pdf' &&
            !picked.name.toLowerCase().endsWith('.pdf')
        ) {
            setPickError('Only a PDF file can be uploaded.');
        } else if (picked.size > maxMb * 1024 * 1024) {
            setPickError(
                `That file is ${formatSize(picked.size)}; the limit is ${maxMb} MB.`,
            );
        } else {
            setPickError(null);
            onRemovedChange?.(false);
            onChange?.(picked);
        }

        // Allow picking the same file again after an Undo / refusal.
        if (input.current) {
            input.current.value = '';
        }
    };

    const undo = () => {
        setPickError(null);
        onChange?.(null);
    };

    const viewLink = currentUrl ? (
        <a
            href={currentUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-emerald-700 hover:underline dark:text-emerald-400"
        >
            <ExternalLink className="size-4" />
            View
        </a>
    ) : null;

    return (
        <div className={cn('relative flex flex-col', colspan)}>
            <FieldLabel
                htmlFor={id}
                label={label}
                required={required}
                viewOnly={viewOnly}
            />

            {viewOnly ? (
                <div
                    className={cn(
                        ROW,
                        'border-transparent bg-transparent px-0',
                    )}
                >
                    {currentUrl ? (
                        <>
                            <FileText className="size-4 text-muted-foreground" />
                            <span className="break-all">
                                {fileNameOf(currentUrl)}
                            </span>
                            {viewLink}
                        </>
                    ) : (
                        <span className="text-muted-foreground">—</span>
                    )}
                </div>
            ) : (
                <>
                    <input
                        ref={input}
                        id={id}
                        type="file"
                        accept="application/pdf,.pdf"
                        className="sr-only"
                        tabIndex={-1}
                        onChange={(e) => pick(e.target.files?.[0] ?? null)}
                    />

                    {file ? (
                        <div className={cn(ROW, 'border-emerald-500')}>
                            <FileText className="size-4 text-emerald-600" />
                            <span className="font-medium break-all">
                                {file.name}
                            </span>
                            <span className="text-muted-foreground">
                                {formatSize(file.size)}
                            </span>
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={undo}
                                className="ml-auto h-7 px-2"
                            >
                                <Undo2 />
                                Undo
                            </Button>
                        </div>
                    ) : currentUrl && removed ? (
                        <div className={cn(ROW, 'border-amber-500')}>
                            <FileText className="size-4 text-amber-600" />
                            <span className="break-all text-muted-foreground line-through">
                                {fileNameOf(currentUrl)}
                            </span>
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => onRemovedChange?.(false)}
                                className="ml-auto h-7 px-2"
                            >
                                <Undo2 />
                                Undo
                            </Button>
                        </div>
                    ) : currentUrl ? (
                        <div className={cn(ROW, 'border-input')}>
                            <FileText className="size-4 text-muted-foreground" />
                            <span className="break-all">
                                {fileNameOf(currentUrl)}
                            </span>
                            {viewLink}
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => input.current?.click()}
                                className="ml-auto h-7 px-2"
                            >
                                <Upload />
                                Replace
                            </Button>
                            {onRemovedChange && (
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => onRemovedChange(true)}
                                    className="h-7 px-2 text-red-600 hover:text-red-700"
                                >
                                    <Trash2 />
                                    Remove
                                </Button>
                            )}
                        </div>
                    ) : (
                        <div>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => input.current?.click()}
                                className={cn(shownError && 'border-red-500')}
                            >
                                <Upload />
                                Choose PDF
                            </Button>
                        </div>
                    )}

                    <FieldError message={shownError} />
                    <HelpText
                        text={
                            file
                                ? currentUrl
                                    ? 'Replaces the current document when you save.'
                                    : 'Uploaded to DMAS when you save.'
                                : currentUrl
                                  ? removed
                                      ? 'The link is removed from this record when you save. The PDF itself stays in DMAS.'
                                      : null
                                  : `PDF, up to ${maxMb} MB.`
                        }
                    />
                </>
            )}
        </div>
    );
}
