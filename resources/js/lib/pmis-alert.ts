import Swal from 'sweetalert2';
import type { SweetAlertIcon, SweetAlertPosition } from 'sweetalert2';

/**
 * PMIS v1's alerts: SweetAlert2 through Livewire Alert, with v1's
 * config/livewire-alert.php defaults (centre, 3s, no buttons, backdrop).
 * Most v1 calls are `->toast()->position('top-end')`.
 */
export type PmisAlert = {
    title: string;
    text?: string | null;
    icon?: SweetAlertIcon;
    toast?: boolean;
    position?: SweetAlertPosition;
    timer?: number | null;
};

export function showAlert({
    title,
    text = null,
    icon,
    toast = false,
    position = 'center',
    timer = 3000,
}: PmisAlert): void {
    void Swal.fire({
        title,
        text: text ?? undefined,
        icon,
        toast,
        position,
        timer: timer ?? undefined,
        timerProgressBar: false,
        showConfirmButton: false,
        showCancelButton: false,
        backdrop: !toast,
        customClass: { container: 'swal-z-index-max' },
    });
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
        confirmButtonColor: danger ? '#dc2626' : '#059669',
        reverseButtons: true,
        focusCancel: danger,
        customClass: { container: 'swal-z-index-max' },
    });

    return result.isConfirmed;
}
