import { useFlashAlert } from '@/hooks/use-flash-alert';

/** Mounts the listener that shows server-flashed alerts (v1 LivewireAlert style). */
export function FlashAlerts() {
    useFlashAlert();

    return null;
}
