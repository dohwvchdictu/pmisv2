import Swal from 'sweetalert2';
import type { SweetAlertIcon, SweetAlertPosition } from 'sweetalert2';

/**
 * Alerts (SweetAlert2), shown as toasts in the top-right corner. An error
 * stays until it is closed; the rest close by themselves (v1 closed all of
 * them after 3 seconds). SweetAlert2 shows one at a time. A message that is
 * not a toast is a centred popup. Both are styled in app.css.
 */
export type PmisAlert = {
    title: string;
    text?: string | null;
    icon?: SweetAlertIcon;
    toast?: boolean;
    position?: SweetAlertPosition;
    /** Milliseconds; ignored for errors. */
    timer?: number | null;
};

const glyph = (path: string) =>
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;

/** Drawn in place of SweetAlert2's animated icons. */
const ICONS: Record<SweetAlertIcon, string> = {
    success: glyph('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
    error: glyph('<path d="M6 6l12 12M18 6 6 18"/>'),
    warning: glyph(
        '<path d="M12 4 2.5 20h19z"/><path d="M12 10v4M12 17.2v.1"/>',
    ),
    info: glyph('<path d="M12 11v6M12 7.2v.1"/>'),
    question: glyph(
        '<path d="M9 9a3 3 0 1 1 4.5 2.6c-1 .6-1.5 1.2-1.5 2.4M12 18v.1"/>',
    ),
};

export function showAlert({
    title,
    text = null,
    icon,
    toast = true,
    position = 'top-end',
    timer,
}: PmisAlert): void {
    void Swal.fire({
        title,
        text: text ?? undefined,
        icon,
        iconHtml: icon ? ICONS[icon] : undefined,
        toast,
        position,
        timer:
            icon === 'error'
                ? undefined
                : (timer ?? (icon === 'warning' ? 8000 : 4000)),
        timerProgressBar: true,
        showCloseButton: true,
        showConfirmButton: false,
        showCancelButton: false,
        backdrop: !toast,
        customClass: {
            container: 'swal-z-index-max pmis-toast-container',
            // The colour class is on both; dismissErrorAlert reads it.
            popup: `${toast ? 'pmis-toast' : 'pmis-message'} pmis-toast-${icon ?? 'info'}`,
        },
        // Reading a toast keeps it open.
        didOpen: (popup) => {
            popup.onmouseenter = Swal.stopTimer;
            popup.onmouseleave = Swal.resumeTimer;
        },
    });
}

/** Closes an error toast that no longer applies; other popups are left alone. */
export function dismissErrorAlert(): void {
    if (Swal.getPopup()?.classList.contains('pmis-toast-error')) {
        Swal.close();
    }
}
