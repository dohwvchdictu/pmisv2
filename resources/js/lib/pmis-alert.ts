import Swal from 'sweetalert2';
import type { SweetAlertIcon, SweetAlertPosition } from 'sweetalert2';

/**
 * Alerts (SweetAlert2), shown as toasts in the top-right corner. An error
 * stays until it is closed; the rest close by themselves (v1 closed all of
 * them after 3 seconds). SweetAlert2 shows one at a time.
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
            popup: `pmis-toast pmis-toast-${icon ?? 'info'}`,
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

/**
 * A confirmation prompt (v1's Filament delete confirmations): resolves true
 * when the user confirms.
 */
export async function confirmAlert({
    title,
    text,
    confirmText = 'Confirm',
    danger = false,
}: {
    title: string;
    text?: string;
    confirmText?: string;
    danger?: boolean;
}): Promise<boolean> {
    const result = await Swal.fire({
        title,
        text,
        icon: danger ? 'warning' : 'question',
        showCancelButton: true,
        confirmButtonText: confirmText,
        cancelButtonText: 'Cancel',
        confirmButtonColor: danger ? '#dc2626' : 'var(--primary)',
        reverseButtons: true,
        focusCancel: danger,
        customClass: { container: 'swal-z-index-max' },
    });

    return result.isConfirmed;
}
