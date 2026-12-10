"use client";

import React, {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { StitchIcon } from "@/components/pdf/logistics-helpers";
import { cn } from "@/lib/utils";

interface DockRegistryEntry {
    isDocked: boolean;
    height: number;
}

interface CrmDockContextValue {
    hasProvider: boolean;
    navHeight: number;
    mobileNavHeight: number;
    dockTop: number;
    activeDockedHeight: number;
    registerDock: (id: string, isDocked: boolean, height: number) => void;
    unregisterDock: (id: string) => void;
}

const CrmDockContext = createContext<CrmDockContextValue>({
    hasProvider: false,
    navHeight: 65,
    mobileNavHeight: 0,
    dockTop: 65,
    activeDockedHeight: 0,
    registerDock: () => {},
    unregisterDock: () => {},
});

export function useCrmDock() {
    return useContext(CrmDockContext);
}

interface CrmDockProviderProps {
    navHeight: number;
    mobileNavHeight: number;
    children: React.ReactNode;
}

/**
 * Coordinates the top navbar / mobile tab bar offset and reports any active
 * docked toolbar height back to CrmApp so the desktop sticky sidebar shifts cleanly.
 */
export function CrmDockProvider({
    navHeight,
    mobileNavHeight,
    children,
}: CrmDockProviderProps) {
    const [registry, setRegistry] = useState<Record<string, DockRegistryEntry>>({});

    const registerDock = useCallback((id: string, isDocked: boolean, height: number) => {
        setRegistry((prev) => {
            const existing = prev[id];
            if (existing && existing.isDocked === isDocked && existing.height === height) {
                return prev;
            }
            return { ...prev, [id]: { isDocked, height } };
        });
    }, []);

    const unregisterDock = useCallback((id: string) => {
        setRegistry((prev) => {
            if (!(id in prev)) return prev;
            const next = { ...prev };
            delete next[id];
            return next;
        });
    }, []);

    const activeDockedHeight = useMemo(() => {
        let maxHeight = 0;
        for (const entry of Object.values(registry)) {
            if (entry.isDocked && entry.height > maxHeight) {
                maxHeight = entry.height;
            }
        }
        return maxHeight;
    }, [registry]);

    const dockTop = navHeight + mobileNavHeight;

    const value = useMemo<CrmDockContextValue>(
        () => ({
            hasProvider: true,
            navHeight,
            mobileNavHeight,
            dockTop,
            activeDockedHeight,
            registerDock,
            unregisterDock,
        }),
        [navHeight, mobileNavHeight, dockTop, activeDockedHeight, registerDock, unregisterDock]
    );

    return <CrmDockContext.Provider value={value}>{children}</CrmDockContext.Provider>;
}

export interface FilterToggleButtonProps {
    expanded: boolean;
    onToggle: () => void;
    activeCount?: number;
    tabFocusable?: boolean;
    className?: string;
}

/**
 * Consistent icon-only Hide / Expand button for CRM toolbars that contain filters.
 */
export function FilterToggleButton({
    expanded,
    onToggle,
    activeCount = 0,
    tabFocusable = true,
    className,
}: FilterToggleButtonProps) {
    const fullLabel = expanded ? "Hide Filters" : "Expand Filters";

    return (
        <Button
            type="button"
            variant="ghost"
            onClick={onToggle}
            tabIndex={tabFocusable ? undefined : -1}
            aria-expanded={expanded}
            aria-label={fullLabel}
            title={fullLabel}
            className={cn(
                "relative h-10 px-2.5 rounded-xl bg-white/80 dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/10 text-slate-700 dark:text-zinc-200 hover:text-slate-900 dark:hover:text-white inline-flex items-center justify-center gap-0.5 shrink-0 cursor-pointer active:scale-95 transition-all",
                expanded && "bg-primary/10 dark:bg-primary/15 text-primary dark:text-primary shadow-sm",
                className
            )}
        >
            <StitchIcon
                name="tune"
                size={17}
                className={expanded ? "text-primary" : "text-slate-700 dark:text-zinc-200"}
            />
            <StitchIcon
                name="keyboard_arrow_down"
                size={16}
                className={cn(
                    "transition-transform duration-200",
                    expanded ? "rotate-180 text-primary" : "opacity-70"
                )}
            />
            {!expanded && activeCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold bg-primary text-white flex items-center justify-center shadow-sm leading-none">
                    {activeCount}
                </span>
            )}
        </Button>
    );
}

export interface ScrollDockToolbarRenderProps {
    mode: "inline" | "docked";
    isDocked: boolean;
    inputRef: React.RefObject<HTMLInputElement>;
    tabFocusable: boolean;
    filtersExpanded: boolean;
    toggleFilters: () => void;
    hasFilters: boolean;
    activeFilterCount: number;
}

export interface ScrollDockToolbarProps {
    dockId: string;
    hasFilters?: boolean;
    activeFilterCount?: number;
    resetKey?: string;
    className?: string;
    dockedContainerClassName?: string;
    children: (props: ScrollDockToolbarRenderProps) => React.ReactNode;
}

/**
 * Keeps a CRM search/filter bar visible beneath the top navbar when scrolled down,
 * using the same slide+fade reveal animation as The Lab while keeping the top navbar visible.
 */
export function ScrollDockToolbar({
    dockId,
    hasFilters = false,
    activeFilterCount = 0,
    resetKey,
    className,
    dockedContainerClassName,
    children,
}: ScrollDockToolbarProps) {
    const dockCtx = useCrmDock();
    const slotRef = useRef<HTMLDivElement>(null);
    const fixedBarRef = useRef<HTMLDivElement>(null);
    const inlineInputRef = useRef<HTMLInputElement>(null);
    const dockedInputRef = useRef<HTMLInputElement>(null);

    const [mounted, setMounted] = useState(false);
    const [fallbackNavHeight, setFallbackNavHeight] = useState(65);
    const [isDocked, setIsDocked] = useState(false);
    const [isInlineHidden, setIsInlineHidden] = useState(false);
    const [dockedHeight, setDockedHeight] = useState(0);
    const [inlineFiltersExpanded, setInlineFiltersExpanded] = useState(true);
    const [dockedFiltersExpanded, setDockedFiltersExpanded] = useState(false);

    useEffect(() => {
        setMounted(true);
    }, []);

    // Reset docked filter drawer to compact mode when switching CRM tabs
    useEffect(() => {
        setDockedFiltersExpanded(false);
    }, [resetKey]);

    // Fallback top navbar measurement when used outside CrmDockProvider
    useEffect(() => {
        if (dockCtx.hasProvider || typeof window === "undefined") return;

        const measureNav = () => {
            const nav =
                document.querySelector("nav.fixed.top-0") ||
                document.querySelector("nav");
            if (!nav) return;
            const next = Math.round(nav.getBoundingClientRect().height);
            if (next > 0) {
                setFallbackNavHeight((prev) => (prev === next ? prev : next));
            }
        };

        measureNav();
        window.addEventListener("resize", measureNav, { passive: true });
        let observer: ResizeObserver | null = null;
        if (typeof ResizeObserver !== "undefined") {
            observer = new ResizeObserver(measureNav);
            const nav =
                document.querySelector("nav.fixed.top-0") ||
                document.querySelector("nav");
            if (nav) observer.observe(nav);
        }
        return () => {
            window.removeEventListener("resize", measureNav);
            observer?.disconnect();
        };
    }, [dockCtx.hasProvider]);

    const {
        hasProvider,
        dockTop: providerDockTop,
        registerDock,
        unregisterDock,
    } = dockCtx;
    const dockTop = hasProvider ? providerDockTop : fallbackNavHeight;

    const measureDockedHeight = useCallback(() => {
        if (!fixedBarRef.current) return 0;
        const h = Math.round(fixedBarRef.current.getBoundingClientRect().height);
        setDockedHeight((prev) => (prev === h ? prev : h));
        return h;
    }, []);

    const updateDockState = useCallback(() => {
        const slot = slotRef.current;
        if (!slot) {
            setIsDocked(false);
            setIsInlineHidden(false);
            return;
        }
        const rect = slot.getBoundingClientRect();
        const nextDocked = rect.top <= dockTop;
        const currentFixedHeight = fixedBarRef.current
            ? Math.round(fixedBarRef.current.getBoundingClientRect().height)
            : dockedHeight;
        const nextInlineHidden =
            nextDocked &&
            (currentFixedHeight === 0 || rect.bottom <= dockTop + currentFixedHeight + 4);

        setIsDocked((prev) => (prev === nextDocked ? prev : nextDocked));
        setIsInlineHidden((prev) => (prev === nextInlineHidden ? prev : nextInlineHidden));
    }, [dockTop, dockedHeight]);

    useEffect(() => {
        if (typeof window === "undefined") return;

        measureDockedHeight();
        updateDockState();

        window.addEventListener("scroll", updateDockState, { passive: true });
        window.addEventListener("resize", updateDockState, { passive: true });

        let observer: ResizeObserver | null = null;
        if (typeof ResizeObserver !== "undefined") {
            observer = new ResizeObserver(() => {
                measureDockedHeight();
                updateDockState();
            });
            if (slotRef.current) observer.observe(slotRef.current);
            if (fixedBarRef.current) observer.observe(fixedBarRef.current);
        }

        return () => {
            window.removeEventListener("scroll", updateDockState);
            window.removeEventListener("resize", updateDockState);
            observer?.disconnect();
        };
    }, [
        mounted,
        dockTop,
        resetKey,
        inlineFiltersExpanded,
        dockedFiltersExpanded,
        measureDockedHeight,
        updateDockState,
    ]);

    // Report docked state + height to CrmDockProvider for desktop sidebar offset
    useEffect(() => {
        registerDock(dockId, isDocked, dockedHeight);
    }, [dockId, isDocked, dockedHeight, registerDock]);

    useEffect(() => {
        return () => {
            unregisterDock(dockId);
        };
    }, [dockId, unregisterDock]);

    // Preserve active search focus and caret position across inline <-> docked transitions
    const prevDockedRef = useRef(isDocked);
    useEffect(() => {
        if (prevDockedRef.current === isDocked) return;
        prevDockedRef.current = isDocked;

        const active = document.activeElement;
        const fromInput = isDocked ? inlineInputRef.current : dockedInputRef.current;
        const toInput = isDocked ? dockedInputRef.current : inlineInputRef.current;

        if (fromInput && toInput && active === fromInput) {
            const start = fromInput.selectionStart;
            const end = fromInput.selectionEnd;
            toInput.focus({ preventScroll: true });
            if (typeof start === "number" && typeof end === "number") {
                try {
                    toInput.setSelectionRange(start, end);
                } catch {
                    // Ignore selection errors if unsupported by input type
                }
            }
        }
    }, [isDocked]);

    const toggleInlineFilters = useCallback(() => {
        setInlineFiltersExpanded((prev) => !prev);
    }, []);

    const toggleDockedFilters = useCallback(() => {
        setDockedFiltersExpanded((prev) => !prev);
    }, []);

    return (
        <>
            <div
                ref={slotRef}
                aria-hidden={isInlineHidden}
                className={cn(
                    "transition-opacity duration-150",
                    isInlineHidden && "opacity-0 pointer-events-none",
                    className
                )}
            >
                {children({
                    mode: "inline",
                    isDocked,
                    inputRef: inlineInputRef,
                    tabFocusable: !isInlineHidden,
                    filtersExpanded: inlineFiltersExpanded,
                    toggleFilters: toggleInlineFilters,
                    hasFilters,
                    activeFilterCount,
                })}
            </div>

            {mounted &&
                createPortal(
                    <div
                        style={{ top: dockTop }}
                        aria-hidden={!isDocked}
                        data-crm-docked-toolbar={dockId}
                        data-docked={isDocked ? "true" : "false"}
                        className={cn(
                            "w-full fixed left-0 right-0 z-40 bg-[#EFECE5]/90 dark:bg-black/90 backdrop-blur-xl border-b border-slate-200 dark:border-white/5 shadow-sm transition-all duration-300 ease-in-out",
                            isDocked
                                ? "translate-y-0 opacity-100 pointer-events-auto"
                                : "-translate-y-full opacity-0 pointer-events-none"
                        )}
                    >
                        <div
                            ref={fixedBarRef}
                            className={cn("crm-container py-2", dockedContainerClassName)}
                        >
                            {children({
                                mode: "docked",
                                isDocked,
                                inputRef: dockedInputRef,
                                tabFocusable: isDocked,
                                filtersExpanded: dockedFiltersExpanded,
                                toggleFilters: toggleDockedFilters,
                                hasFilters,
                                activeFilterCount,
                            })}
                        </div>
                    </div>,
                    document.body
                )}
        </>
    );
}
