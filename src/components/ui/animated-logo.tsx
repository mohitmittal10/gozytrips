"use client";

import React, { useId } from "react";
import { cn } from "@/lib/utils";

interface AnimatedLogoProps {
  isLoading?: boolean;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  className?: string;
}

const SIZES = {
  xs: "w-4 h-4",
  sm: "w-6 h-6",
  md: "w-8 h-8",
  lg: "w-12 h-12",
  xl: "w-24 h-24",
} as const;

// Symmetrical nested W paths in 0 0 100 100 space
const PATHS = [
  { id: "left-outer", d: "M 20,38 L 37,78 L 54,48" },
  { id: "right-outer", d: "M 80,38 L 63,78 L 46,48" },
  { id: "left-inner", d: "M 28,38 L 42,70 L 52,52" },
  { id: "right-inner", d: "M 72,38 L 58,70 L 48,52" },
] as const;

const AnimatedLogo = ({
  isLoading = false,
  size = "md",
  className,
}: AnimatedLogoProps) => {
  const uid = useId().replace(/:/g, "");
  const metallicId = `wl-silver-${uid}`;
  const dotId = `wl-dot-${uid}`;
  const auraId = `wl-aura-${uid}`;

  return (
    <div
      className={cn(
        "relative flex items-center justify-center select-none",
        SIZES[size],
        className
      )}
    >
      <svg
        viewBox="0 0 100 100"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full"
        aria-hidden="true"
      >
        <defs>
          {/* Silver metallic gradient for W strokes */}
          <linearGradient id={metallicId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="25%" stopColor="#e2e8f0" />
            <stop offset="50%" stopColor="#cbd5e1" />
            <stop offset="75%" stopColor="#94a3b8" />
            <stop offset="100%" stopColor="#cbd5e1" />
          </linearGradient>

          {/* Radial gradient for the floating dot */}
          <radialGradient id={dotId} cx="35%" cy="35%" r="65%">
            <stop offset="0%" stopColor="#ffb380" />
            <stop offset="30%" stopColor="#ff4da6" />
            <stop offset="75%" stopColor="#a855f7" />
            <stop offset="100%" stopColor="#4f46e5" />
          </radialGradient>

          {/* Static soft glow aura — zero SVG feGaussianBlur runtime cost */}
          <radialGradient id={auraId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(168, 85, 247, 0.32)" />
            <stop offset="55%" stopColor="rgba(139, 92, 246, 0.10)" />
            <stop offset="100%" stopColor="rgba(139, 92, 246, 0)" />
          </radialGradient>
        </defs>

        {/* Background glow aura */}
        <circle
          cx="50"
          cy="56"
          r="34"
          fill={`url(#${auraId})`}
          className={cn(
            "origin-[50px_56px]",
            isLoading ? "wl-logo-aura-loading" : "wl-logo-aura-idle"
          )}
        />

        {/* Floating gradient dot */}
        <circle
          cx="50"
          cy="24"
          r="8"
          fill={`url(#${dotId})`}
          className={cn(
            "origin-[50px_24px] transition-transform duration-300",
            isLoading
              ? "wl-logo-dot-loading"
              : "wl-logo-dot-idle group-hover:scale-110"
          )}
        />

        {/* Metallic "W" strokes */}
        <g>
          {PATHS.map((p) => (
            <path
              key={p.id}
              d={p.d}
              stroke={`url(#${metallicId})`}
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
              className={isLoading ? "wl-logo-stroke-loading" : undefined}
              style={isLoading ? { strokeDasharray: "15, 10" } : undefined}
            />
          ))}
        </g>
      </svg>
    </div>
  );
};

export default AnimatedLogo;
