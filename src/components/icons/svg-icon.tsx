import React from "react";
import { cn } from "@/lib/utils";
import type { AppIconBaseProps } from "./AppIcon";

/**
 * Lightweight inline SVG icon wrapper with zero dependency on MATERIAL_ICON_PATHS,
 * allowing named icon imports to tree-shake cleanly per route.
 */
export function createSvgIcon(
    displayName: string,
    children: React.ReactNode
) {
    const IconComponent = React.forwardRef<SVGSVGElement, AppIconBaseProps>(
        (
            {
                size = 20,
                color = "currentColor",
                className,
                style,
                strokeWidth: _strokeWidth,
                absoluteStrokeWidth: _absoluteStrokeWidth,
                ...rest
            },
            ref
        ) => (
            <svg
                ref={ref}
                width={size}
                height={size}
                viewBox="0 0 24 24"
                fill={color}
                aria-hidden="true"
                className={cn(
                    "inline-block align-middle shrink-0 border-0 outline-none",
                    className
                )}
                style={style}
                {...rest}
            >
                {children}
            </svg>
        )
    );
    IconComponent.displayName = displayName;
    return IconComponent;
}
