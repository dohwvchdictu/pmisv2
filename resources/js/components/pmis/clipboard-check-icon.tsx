import type { Icon, IconProps } from '@phosphor-icons/react';
import { ClipboardCheck } from 'lucide-react';
import { forwardRef } from 'react';

/**
 * Phosphor has no "clipboard with a check", so this wraps Lucide's one in
 * Phosphor's icon shape (the sidebar and page-title tile pass `weight`,
 * `size`, `color` and `className`). The "fill" weight is shown as a bolder stroke.
 */
export const ClipboardCheckIcon: Icon = forwardRef<SVGSVGElement, IconProps>(
    function ClipboardCheckIcon({ weight, size, color, ...props }, ref) {
        return (
            <ClipboardCheck
                ref={ref}
                size={size}
                color={color}
                strokeWidth={weight === 'fill' || weight === 'bold' ? 2.5 : 2}
                {...(props as object)}
            />
        );
    },
);
