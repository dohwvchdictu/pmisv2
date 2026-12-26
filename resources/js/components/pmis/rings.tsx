import { cn } from '@/lib/utils';

type Props = {
    width: number;
    height: number;
    /** Centre of the rings, inside the width × height box. */
    cx: number;
    cy: number;
    opacity: number;
    className?: string;
};

/** Faint concentric rings, decoration for the deep green surfaces. */
export function Rings({ width, height, cx, cy, opacity, className }: Props) {
    return (
        <svg
            aria-hidden="true"
            width={width}
            height={height}
            viewBox={`0 0 ${width} ${height}`}
            className={cn('pointer-events-none max-w-full', className)}
        >
            {[30, 56, 82, 108, 134, 160].map((r) => (
                <circle
                    key={r}
                    cx={cx}
                    cy={cy}
                    r={r}
                    fill="none"
                    stroke="#fff"
                    strokeOpacity={opacity}
                    strokeWidth={10}
                />
            ))}
        </svg>
    );
}
