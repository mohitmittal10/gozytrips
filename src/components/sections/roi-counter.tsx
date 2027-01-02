"use client";

import React, { useEffect, useRef } from "react";

interface RoiCounterProps {
  to: number;
  suffix?: string;
  prefix?: string;
  duration?: number;
}

/**
 * Updates the DOM node directly inside requestAnimationFrame so animating
 * counters triggers zero React re-renders per frame.
 */
export function RoiCounter({
  to,
  suffix = "",
  prefix = "",
  duration = 1.4,
}: RoiCounterProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const animatedRef = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || animatedRef.current) return;

    const finalText = `${prefix}${to}${suffix}`;
    if (to === 0) {
      el.textContent = finalText;
      return;
    }

    const prefersReducedMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReducedMotion || typeof IntersectionObserver === "undefined") {
      el.textContent = finalText;
      return;
    }

    let rafId: number | null = null;

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting) || animatedRef.current) return;
        animatedRef.current = true;
        observer.disconnect();

        let start: number | null = null;
        const durationMs = duration * 1000;

        const step = (ts: number) => {
          if (start === null) start = ts;
          const progress = Math.min((ts - start) / durationMs, 1);
          const eased = 1 - Math.pow(1 - progress, 3);
          const current = progress < 1 ? Math.floor(eased * to) : to;
          if (ref.current) {
            ref.current.textContent = `${prefix}${current}${suffix}`;
          }
          if (progress < 1) {
            rafId = requestAnimationFrame(step);
          }
        };

        rafId = requestAnimationFrame(step);
      },
      { threshold: 0.2 }
    );

    observer.observe(el);

    return () => {
      observer.disconnect();
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [to, suffix, prefix, duration]);

  return (
    <span ref={ref} className="tabular-nums">
      {prefix}
      {to}
      {suffix}
    </span>
  );
}
