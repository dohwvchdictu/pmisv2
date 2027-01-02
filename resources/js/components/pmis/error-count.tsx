import { IconAlertTriangle as TriangleAlert } from '@tabler/icons-react';
import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { focusError } from '@/components/pmis/focus-first-error';

/**
 * "2 fields need attention · Show next" for a long form's footer. It counts the
 * inline errors in `rootRef`. Give it a new `key` on each failed save, so
 * "Show next" starts again after the first error.
 */
export function ErrorCount({
    rootRef,
}: {
    rootRef: RefObject<HTMLElement | null>;
}) {
    const [count, setCount] = useState(0);
    const current = useRef(0);

    // After every render: the errors come and go with the form around this.
    useEffect(() => {
        setCount(
            rootRef.current?.querySelectorAll('[data-field-error]').length ?? 0,
        );
    });

    if (count === 0) {
        return null;
    }

    return (
        <button
            type="button"
            onClick={() => {
                current.current = (current.current + 1) % count;
                focusError(rootRef.current, current.current);
            }}
            className="flex items-center gap-2 rounded-md bg-red-50 px-3 py-1.5 text-sm font-semibold text-red-700 hover:bg-red-100 sm:mr-auto dark:bg-red-500/10 dark:text-red-300 dark:hover:bg-red-500/20"
        >
            <TriangleAlert className="size-4" />
            {count} field{count === 1 ? ' needs' : 's need'} attention · Show
            {count === 1 ? ' it' : ' next'}
        </button>
    );
}
