"use client";

import React, { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

type RevealVariant = "up" | "left" | "right" | "scale";

interface ScrollRevealProps {
  children: React.ReactNode;
  className?: string;
  delayMs?: number;
  variant?: RevealVariant;
}

const HIDDEN_CLASSES: Record<RevealVariant, string> = {
  up: "opacity-0 translate-y-6",
  left: "opacity-0 -translate-x-7",
  right: "opacity-0 translate-x-7",
  scale: "opacity-0 scale-95",
};

/**
 * Zero-dependency compositor-only scroll reveal (transform + opacity).
 * Uses IntersectionObserver so sections animate smoothly at 60fps without
 * bundling framer-motion into the initial home page payload.
 */
export function ScrollReveal({
  children,
  className,
  delayMs = 0,
  variant = "up",
}: ScrollRevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  // Start visible on SSR so content is never stuck hidden before hydration.
  const [phase, setPhase] = useState<"idle" | "hidden" | "visible">("idle");

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;

    const prefersReducedMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReducedMotion) return;

    // Elements already in or above the viewport stay visible immediately.
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.95) {
      return;
    }

    let observer: IntersectionObserver | null = null;
    const hideId = window.requestAnimationFrame(() => {
      setPhase("hidden");
      observer = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting) {
            setPhase("visible");
            observer?.disconnect();
          }
        },
        { threshold: 0.12, rootMargin: "0px 0px -32px 0px" }
      );
      observer.observe(el);
    });

    return () => {
      window.cancelAnimationFrame(hideId);
      observer?.disconnect();
    };
  }, []);

  return (
    <div
      ref={ref}
      className={cn(
        phase !== "idle" &&
          "transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]",
        phase === "hidden" && HIDDEN_CLASSES[variant],
        phase === "visible" && "opacity-100 translate-x-0 translate-y-0 scale-100",
        className
      )}
      style={phase === "visible" && delayMs ? { transitionDelay: `${delayMs}ms` } : undefined}
    >
      {children}
    </div>
  );
}
