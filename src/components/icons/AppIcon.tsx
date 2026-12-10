import React from "react";
import { cn } from "@/lib/utils";
import { MATERIAL_ICON_PATHS, type MaterialIconName } from "./icon-paths";

export interface AppIconBaseProps
    extends Omit<React.SVGProps<SVGSVGElement>, "name" | "children"> {
    size?: number | string;
    color?: string;
    /** Accepted for drop-in compatibility with legacy icon call sites. */
    strokeWidth?: number | string;
    /** Accepted for drop-in compatibility with legacy icon call sites. */
    absoluteStrokeWidth?: boolean;
}

export interface AppIconProps extends AppIconBaseProps {
    name: MaterialIconName;
}

export type AppIconComponent = React.ForwardRefExoticComponent<
    AppIconBaseProps & React.RefAttributes<SVGSVGElement>
>;

/**
 * Single central Material vector icon renderer used throughout the app UI
 * and itinerary PDF themes (StitchIcon). Never applies borders.
 */
export const AppIcon = React.forwardRef<SVGSVGElement, AppIconProps>(
    (
        {
            name,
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
            {MATERIAL_ICON_PATHS[name]}
        </svg>
    )
);

AppIcon.displayName = "AppIcon";

/**
 * Factory creating a named, drop-in React component backed by MATERIAL_ICON_PATHS.
 */
export function createIcon(
    name: MaterialIconName,
    displayName?: string
): AppIconComponent {
    const IconComponent = React.forwardRef<SVGSVGElement, AppIconBaseProps>(
        (props, ref) => <AppIcon ref={ref} name={name} {...props} />
    );
    IconComponent.displayName = displayName ?? `AppIcon(${name})`;
    return IconComponent;
}
