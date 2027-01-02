"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

const INTERACTIVE_SELECTOR = 'button, [role="tab"], a, [role="menuitem"]';
const SCROLL_CANDIDATE_SELECTOR =
  '.overflow-x-auto, .overflow-x-scroll, [style*="overflow-x"], [style*="overflow: auto"], [style*="overflow: scroll"]';
const EDGE_PADDING_PX = 16;
const SCROLL_EPSILON_PX = 1;
const MUTATION_DEBOUNCE_MS = 180;

const PUBLIC_LIGHTWEIGHT_ROUTES = [
  "/",
  "/pricing",
  "/privacy",
  "/terms",
  "/security",
];

function shouldSkipObserverForPath(pathname: string | null): boolean {
  if (!pathname) return true;
  if (PUBLIC_LIGHTWEIGHT_ROUTES.includes(pathname)) return true;
  return pathname.startsWith("/auth/");
}

function hasHorizontalOverflowStyle(el: HTMLElement): boolean {
  if (
    el.classList.contains("overflow-x-auto") ||
    el.classList.contains("overflow-x-scroll")
  ) {
    return true;
  }
  const inlineOverflowX = el.style.overflowX || el.style.overflow;
  if (
    inlineOverflowX === "auto" ||
    inlineOverflowX === "scroll" ||
    inlineOverflowX === "overlay"
  ) {
    return true;
  }
  const overflowX = window.getComputedStyle(el).overflowX;
  return overflowX === "auto" || overflowX === "scroll" || overflowX === "overlay";
}

function isHorizontallyScrollable(el: HTMLElement): boolean {
  if (el.scrollWidth <= el.clientWidth + SCROLL_EPSILON_PX) return false;
  return hasHorizontalOverflowStyle(el);
}

interface FadeUpdate {
  el: HTMLElement;
  nextOnly: boolean;
  nextFade: string | null;
}

function measureFadeState(el: HTMLElement): FadeUpdate | null {
  if (el === document.body || el === document.documentElement) return null;

  const canScrollX = el.scrollWidth > el.clientWidth + SCROLL_EPSILON_PX;
  const canScrollY = el.scrollHeight > el.clientHeight + SCROLL_EPSILON_PX;
  const isScrollX = canScrollX && hasHorizontalOverflowStyle(el);

  let nextFade: string | null = null;
  if (isScrollX) {
    const canScrollLeft = el.scrollLeft > SCROLL_EPSILON_PX;
    const canScrollRight =
      el.scrollLeft + el.clientWidth < el.scrollWidth - SCROLL_EPSILON_PX;

    if (canScrollLeft && canScrollRight) {
      nextFade = "both";
    } else if (canScrollLeft) {
      nextFade = "left";
    } else if (canScrollRight) {
      nextFade = "right";
    }
  }

  return {
    el,
    nextOnly: isScrollX && !canScrollY,
    nextFade,
  };
}

function applyFadeState({ el, nextOnly, nextFade }: FadeUpdate): void {
  if (nextOnly) {
    if (el.getAttribute("data-hscroll-only") !== "true") {
      el.setAttribute("data-hscroll-only", "true");
    }
  } else if (el.hasAttribute("data-hscroll-only")) {
    el.removeAttribute("data-hscroll-only");
  }

  if (nextFade) {
    if (el.getAttribute("data-hscroll-fade") !== nextFade) {
      el.setAttribute("data-hscroll-fade", nextFade);
    }
  } else if (el.hasAttribute("data-hscroll-fade")) {
    el.removeAttribute("data-hscroll-fade");
  }
}

function getRevealScrollLeft(
  item: HTMLElement,
  container: HTMLElement
): number | null {
  const itemRect = item.getBoundingClientRect();
  const containerRect = container.getBoundingClientRect();
  const padding = Math.min(EDGE_PADDING_PX, container.clientWidth * 0.1);

  const isClippedLeft = itemRect.left < containerRect.left + padding;
  const isClippedRight = itemRect.right > containerRect.right - padding;

  if (!isClippedLeft && !isClippedRight) return null;

  const maxScrollLeft = Math.max(0, container.scrollWidth - container.clientWidth);
  const itemLeftInScroll = itemRect.left - containerRect.left + container.scrollLeft;

  let targetScrollLeft: number;
  if (itemRect.width >= container.clientWidth - padding * 2) {
    targetScrollLeft = itemLeftInScroll - padding;
  } else {
    targetScrollLeft =
      itemLeftInScroll - (container.clientWidth - itemRect.width) / 2;
  }

  const clamped = Math.max(0, Math.min(maxScrollLeft, targetScrollLeft));
  return Math.abs(clamped - container.scrollLeft) > SCROLL_EPSILON_PX
    ? clamped
    : null;
}

/**
 * Hides horizontal scrollbars with dynamic edge-fade indicators and smoothly
 * scrolls clipped controls into view on app workspace pages.
 * Skipped on public marketing/auth pages to eliminate MutationObserver and
 * forced layout overhead during initial load and scroll.
 */
export function HorizontalScrollAutoReveal() {
  const pathname = usePathname();
  const skip = shouldSkipObserverForPath(pathname);

  useEffect(() => {
    if (skip) return;

    let rafId: number | null = null;
    let debounceId: ReturnType<typeof setTimeout> | null = null;
    const pendingScrollTargets = new Set<HTMLElement>();
    let scrollRafId: number | null = null;

    const refreshAllFadeStates = () => {
      rafId = null;
      const candidates = document.querySelectorAll<HTMLElement>(
        SCROLL_CANDIDATE_SELECTOR
      );
      // Batch all layout reads before any attribute writes to prevent layout thrashing.
      const updates: FadeUpdate[] = [];
      candidates.forEach((el) => {
        const update = measureFadeState(el);
        if (update) updates.push(update);
      });
      updates.forEach(applyFadeState);
    };

    const scheduleRefresh = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(refreshAllFadeStates);
    };

    const scheduleDebouncedRefresh = () => {
      if (debounceId !== null) return;
      debounceId = setTimeout(() => {
        debounceId = null;
        scheduleRefresh();
      }, MUTATION_DEBOUNCE_MS);
    };

    const handleClick = (event: MouseEvent) => {
      const rawTarget = event.target;
      if (!(rawTarget instanceof Element)) return;

      const interactive = rawTarget.closest<HTMLElement>(INTERACTIVE_SELECTOR);
      if (!interactive) return;

      if (
        interactive.hasAttribute("disabled") ||
        interactive.getAttribute("aria-disabled") === "true"
      ) {
        return;
      }

      const prefersReducedMotion =
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const behavior: ScrollBehavior = prefersReducedMotion ? "auto" : "smooth";

      let parent = interactive.parentElement;
      while (
        parent &&
        parent !== document.body &&
        parent !== document.documentElement
      ) {
        if (isHorizontallyScrollable(parent)) {
          const targetLeft = getRevealScrollLeft(interactive, parent);
          if (targetLeft !== null) {
            parent.scrollTo({ left: targetLeft, behavior });
          }
          break;
        }
        parent = parent.parentElement;
      }
    };

    const flushScrollUpdates = () => {
      scrollRafId = null;
      const updates: FadeUpdate[] = [];
      pendingScrollTargets.forEach((el) => {
        const update = measureFadeState(el);
        if (update) updates.push(update);
      });
      pendingScrollTargets.clear();
      updates.forEach(applyFadeState);
    };

    const handleScroll = (event: Event) => {
      const target = event.target;
      if (
        !(target instanceof HTMLElement) ||
        target === document.body ||
        target === document.documentElement
      ) {
        return;
      }
      pendingScrollTargets.add(target);
      if (scrollRafId === null) {
        scrollRafId = window.requestAnimationFrame(flushScrollUpdates);
      }
    };

    scheduleRefresh();

    document.addEventListener("click", handleClick, {
      capture: true,
      passive: true,
    });
    document.addEventListener("scroll", handleScroll, {
      capture: true,
      passive: true,
    });
    window.addEventListener("resize", scheduleDebouncedRefresh, { passive: true });

    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (mutation.addedNodes.length > 0 || mutation.removedNodes.length > 0) {
          scheduleDebouncedRefresh();
          return;
        }
      }
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
    });

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (scrollRafId !== null) window.cancelAnimationFrame(scrollRafId);
      if (debounceId !== null) clearTimeout(debounceId);
      document.removeEventListener("click", handleClick, { capture: true });
      document.removeEventListener("scroll", handleScroll, { capture: true });
      window.removeEventListener("resize", scheduleDebouncedRefresh);
      observer.disconnect();
    };
  }, [skip]);

  return null;
}
