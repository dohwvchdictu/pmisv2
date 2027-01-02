const CONTROLS =
    'input:not([type="hidden"]):not([type="file"]), select, textarea, button';

/**
 * Scroll to and focus the field of the first error on the page (inline errors
 * carry `data-field-error`). Call it after the errors have rendered.
 */
export function focusFirstError(root: HTMLElement | null): void {
    focusError(root, 0);
}

/** The same for the error at `index`, counting from the top. */
export function focusError(root: HTMLElement | null, index: number): void {
    let box =
        root?.querySelectorAll('[data-field-error]')[index]?.parentElement;

    while (box && root?.contains(box)) {
        const control = [...box.querySelectorAll<HTMLElement>(CONTROLS)].find(
            (c) => !c.matches(':disabled') && c.offsetParent !== null,
        );

        if (control) {
            control.scrollIntoView({ block: 'center' });
            // PmisSelect opens on focus; this asks it to stay closed.
            control.setAttribute('data-quiet-focus', '');
            control.focus({ preventScroll: true });
            control.removeAttribute('data-quiet-focus');

            return;
        }

        box = box.parentElement;
    }
}
