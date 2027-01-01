"use client";

import { useEffect } from "react";

const INTERACTIVE_SELECTOR = 'button, [role="tab"], a, [role="menuitem"]';
const SCROLL_CANDIDATE_SELECTOR =
  '.overflow-x-auto, .overflow-x-scroll, [style*="overflow-x"], [style*="overflow: auto"], [style*="overflow: scroll"]';
const EDGE_PADDING_PX = 16;
const SCROLL_EPSILON_PX = 1;

function hasHorizontalOverflowStyle(el: HTMLElement): boolean {
  const overflowX = window.getComputedStyle(el).overflowX;
  return overflowX === "auto" || overflowX === "scroll" || overflowX === "overlay";
}

function isHorizontallyScrollable(el: HTMLElement): boolean {
  if (el.scrollWidth <= el.clientWidth + SCROLL_EPSILON_PX) return false;
  return hasHorizontalOverflowStyle(el);
}

function updateFadeState(el: HTMLElement): void {
  if (el === document.body || el === document.documentElement) return;

  const canScrollX = el.scrollWidth > el.clientWidth + SCROLL_EPSILON_PX;
  const canScrollY = el.scrollHeight > el.clientHeight + SCROLL_EPSILON_PX;

  // Only hide scrollbar via scrollbar-width:none when the element scrolls horizontally only,
  // so vertical scrollbars on dual-axis containers stay visible.
  if (canScrollX && !canScrollY && hasHorizontalOverflowStyle(el)) {
    if (el.getAttribute("data-hscroll-only") !== "true") {
      el.setAttribute("data-hscroll-only", "true");
    }
  } else if (el.hasAttribute("data-hscroll-only")) {
    el.removeAttribute("data-hscroll-only");
  }

  if (!canScrollX || !hasHorizontalOverflowStyle(el)) {
    if (el.hasAttribute("data-hscroll-fade")) {
      el.removeAttribute("data-hscroll-fade");
    }
    return;
  }

  const canScrollLeft = el.scrollLeft > SCROLL_EPSILON_PX;
  const canScrollRight =
    el.scrollLeft + el.clientWidth < el.scrollWidth - SCROLL_EPSILON_PX;

  let nextFade: string | null = null;
  if (canScrollLeft && canScrollRight) {
    nextFade = "both";
  } else if (canScrollLeft) {
    nextFade = "left";
  } else if (canScrollRight) {
    nextFade = "right";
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
    // Element is wider than the viewport: align its start cleanly with padding
    targetScrollLeft = itemLeftInScroll - padding;
  } else {
    // Center the clipped control within the scroll container so adjacent context shows too
    targetScrollLeft =
      itemLeftInScroll - (container.clientWidth - itemRect.width) / 2;
  }

  const clamped = Math.max(0, Math.min(maxScrollLeft, targetScrollLeft));
  return Math.abs(clamped - container.scrollLeft) > SCROLL_EPSILON_PX
    ? clamped
    : null;
}

/**
 * Globally hides horizontal scrollbars with dynamic edge-fade indicators and
 * smoothly scrolls the nearest horizontally scrollable container whenever a
 * clipped or partially hidden button, tab, link, or menu item is clicked.
 */
export function HorizontalScrollAutoReveal() {
  useEffect(() => {
    let rafId: number | null = null;

    const refreshAllFadeStates = () => {
      rafId = null;
      const candidates = document.querySelectorAll<HTMLElement>(
        SCROLL_CANDIDATE_SELECTOR
      );
      candidates.forEach(updateFadeState);
    };

    const scheduleRefresh = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(refreshAllFadeStates);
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

    const handleScroll = (event: Event) => {
      const target = event.target;
      if (target instanceof HTMLElement) {
        updateFadeState(target);
      }
    };

    // Initial scan
    scheduleRefresh();

    document.addEventListener("click", handleClick, {
      capture: true,
      passive: true,
    });
    document.addEventListener("scroll", handleScroll, {
      capture: true,
      passive: true,
    });
    window.addEventListener("resize", scheduleRefresh, { passive: true });

    const observer = new MutationObserver(scheduleRefresh);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
    });

    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      document.removeEventListener("click", handleClick, { capture: true });
      document.removeEventListener("scroll", handleScroll, { capture: true });
      window.removeEventListener("resize", scheduleRefresh);
      observer.disconnect();
    };
  }, []);

  return null;
}
