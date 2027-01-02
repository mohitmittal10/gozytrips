"use client";

import React, { useEffect, useRef, useState } from "react";

interface ViewportLazyProps {
  children: React.ReactNode;
  minHeightClass?: string;
  rootMargin?: string;
  anchorId?: string;
  className?: string;
}

/**
 * Defers mounting heavy below-the-fold client sections until they approach
 * the viewport (or are targeted by the URL hash), slashing initial JS work,
 * hydration blocking time, and off-screen animations/image downloads.
 */
export function ViewportLazy({
  children,
  minHeightClass = "min-h-[320px]",
  rootMargin = "350px 0px",
  anchorId,
  className,
}: ViewportLazyProps) {
  const [mounted, setMounted] = useState(false);
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (mounted) return;

    if (
      anchorId &&
      typeof window !== "undefined" &&
      window.location.hash === `#${anchorId}`
    ) {
      const id = window.requestAnimationFrame(() => setMounted(true));
      return () => window.cancelAnimationFrame(id);
    }

    const el = hostRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      const id = window.requestAnimationFrame(() => setMounted(true));
      return () => window.cancelAnimationFrame(id);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setMounted(true);
          observer.disconnect();
        }
      },
      { rootMargin }
    );
    observer.observe(el);

    const handleHashChange = () => {
      if (anchorId && window.location.hash === `#${anchorId}`) {
        setMounted(true);
        observer.disconnect();
      }
    };
    if (anchorId) {
      window.addEventListener("hashchange", handleHashChange, { passive: true });
    }

    return () => {
      observer.disconnect();
      if (anchorId) {
        window.removeEventListener("hashchange", handleHashChange);
      }
    };
  }, [mounted, rootMargin, anchorId]);

  if (mounted) {
    return <div className={className}>{children}</div>;
  }

  return (
    <div
      id={anchorId}
      ref={hostRef}
      className={`${minHeightClass} scroll-mt-20 ${className ?? ""}`.trim()}
      aria-hidden="true"
    />
  );
}
