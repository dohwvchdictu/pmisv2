import { router } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

/**
 * PMIS v1's custom navigation progress bar: a thin emerald bar under the
 * breadcrumb (top 152px) that trickles towards 90% while a request runs and
 * completes when it finishes. Replaces Inertia's default top bar.
 */
export function PmisProgressBar({ collapsed }: { collapsed: boolean }) {
    const [progress, setProgress] = useState(0);
    const [visible, setVisible] = useState(true);
    const trickle = useRef<number | undefined>(undefined);

    useEffect(() => {
        const stopTrickle = () => window.clearTimeout(trickle.current);

        const step = () => {
            setProgress((p) => Math.min(0.9, p + Math.random() * 0.08));
            trickle.current = window.setTimeout(step, 300);
        };

        const offStart = router.on('start', () => {
            stopTrickle();
            setVisible(true);
            setProgress(0.05);
            trickle.current = window.setTimeout(step, 300);
        });

        const offFinish = router.on('finish', () => {
            stopTrickle();
            setProgress(1);
            window.setTimeout(() => {
                setVisible(false);
                window.setTimeout(() => {
                    setProgress(0);
                    setVisible(true);
                }, 300);
            }, 200);
        });

        return () => {
            stopTrickle();
            offStart();
            offFinish();
        };
    }, []);

    return (
        <div
            aria-hidden="true"
            className={cn(
                'pointer-events-none fixed right-0 left-0 z-[999999] h-[3px] origin-left bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.6)] transition-[transform,opacity,left] duration-300 ease-in-out',
                'top-[152px]',
                collapsed ? 'lg:left-[3.5rem]' : 'lg:left-[12rem]',
            )}
            style={{
                transform: `scaleX(${progress})`,
                opacity: visible ? 1 : 0,
            }}
        />
    );
}
