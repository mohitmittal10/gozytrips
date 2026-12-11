"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Plus } from "@/components/icons";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useReferenceOptions } from "@/hooks/use-reference-options";
import {
    CrmDockProvider,
    ScrollDockToolbar,
    useCrmDock,
} from "@/components/crm/ScrollDockToolbar";

import { useCrmContext } from "../context/CrmContext";
import { CRM_TABS, CRM_UI, getCrmTabConfig } from "../config/crm-ui";
import { CrmDesktopSidebar } from "./CrmDesktopSidebar";
import { CrmTabRouter } from "./CrmTabRouter";
import { CrmModals } from "./CrmModals";
import { CrmSearchFilterBar } from "./CrmSearchFilterBar";

interface CrmAppShellProps {
    navHeight: number;
    mobileNavRef: React.RefObject<HTMLDivElement>;
}

function CrmAppShell({ navHeight, mobileNavRef }: CrmAppShellProps) {
    const mobileNavScrollerRef = useRef<HTMLDivElement>(null);
    const context = useCrmContext();
    const {
        activeTab,
        setActiveTab,
        isSidebarExpanded,
        setIsSidebarExpanded,
        filters,
        data: dataHook,
    } = context;
    const { options: itineraryStatuses } = useReferenceOptions("itinerary_status");
    const { activeDockedHeight } = useCrmDock();
    const activeTabMeta = useMemo(() => getCrmTabConfig(activeTab), [activeTab]);
    const ActiveTabIcon = activeTabMeta.icon;

    useEffect(() => {
        const scroller = mobileNavScrollerRef.current;
        const activeButton = scroller?.querySelector<HTMLButtonElement>(
            `[data-crm-tab="${activeTab}"]`
        );
        if (!scroller || !activeButton) return;

        const buttonRect = activeButton.getBoundingClientRect();
        const scrollerRect = scroller.getBoundingClientRect();
        const targetLeft =
            scroller.scrollLeft +
            buttonRect.left -
            scrollerRect.left -
            (scroller.clientWidth - activeButton.offsetWidth) / 2;

        scroller.scrollTo({ left: targetLeft, behavior: "smooth" });
    }, [activeTab]);

    const saveCurrentPreset = async () => {
        if (!filters.presetName.trim()) return;
        await filters.savePreset(filters.presetName);
        filters.setPresetName("");
        filters.setShowPresetSave(false);
    };

    const applyPreset = (p: any) => {
        filters.setSearchQuery(p.searchQuery);
        filters.setClientsActivityFilter(p.clientsActivityFilter);
        filters.setClientsTagFilter(p.clientsTagFilter);
        filters.setTripsPipelineFilter(p.tripsPipelineFilter);
        filters.setDateFrom(p.dateFrom);
        filters.setDateTo(p.dateTo);
        filters.setBudgetMin(p.budgetMin);
        filters.setBudgetMax(p.budgetMax);
    };

    const activeFilterCount = useMemo(() => {
        let count = 0;
        if (activeTab === "clients" && filters.clientsActivityFilter !== "all") {
            count += 1;
        } else if (activeTab === "trips" && filters.tripsPipelineFilter !== "all") {
            count += 1;
        }
        if (filters.dateFrom || filters.dateTo) count += 1;
        if (filters.budgetMin || filters.budgetMax) count += 1;
        return count;
    }, [
        activeTab,
        filters.clientsActivityFilter,
        filters.tripsPipelineFilter,
        filters.dateFrom,
        filters.dateTo,
        filters.budgetMin,
        filters.budgetMax,
    ]);

    const sidebarTop =
        activeDockedHeight > 0
            ? navHeight + activeDockedHeight + 12
            : navHeight + 12;

    return (
        <div className="crm-page bg-[#EFECE5] dark:bg-black transition-colors duration-300">
            <CrmDesktopSidebar
                activeTab={activeTab}
                setActiveTab={setActiveTab}
                isSidebarExpanded={isSidebarExpanded}
                setIsSidebarExpanded={setIsSidebarExpanded}
                topOffset={sidebarTop}
            />

            <div className="crm-container">
                <div className="crm-layout">
                    {/* Layout column spacer paired with fixed vertically-centered desktop sidebar */}
                    <div
                        aria-hidden="true"
                        className={cn(
                            "hidden lg:block shrink-0 transition-all duration-300 pointer-events-none",
                            isSidebarExpanded ? "w-52" : "w-12"
                        )}
                    />

                    {/* Mobile Horizontal Tab Navigation */}
                    <div
                        ref={mobileNavRef}
                        style={{ top: navHeight }}
                        className="lg:hidden block sticky z-[45] mb-2 -mx-1 bg-[#EFECE5]/95 dark:bg-black/95 backdrop-blur-md border-b border-slate-200/60 dark:border-white/[0.06]"
                    >
                        <div className="premium-nav-mask px-1.5 relative overflow-hidden">
                            <div
                                ref={mobileNavScrollerRef}
                                className="flex overflow-x-auto crm-nav-scroll py-2 gap-1.5 no-scrollbar"
                            >
                                {CRM_TABS.map((tab) => {
                                    const TabIcon = tab.icon;
                                    const isActive = activeTab === tab.id;
                                    return (
                                        <button
                                            key={tab.id}
                                            type="button"
                                            data-crm-tab={tab.id}
                                            onClick={() => setActiveTab(tab.id)}
                                            className={cn(
                                                "flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors shrink-0 border cursor-pointer",
                                                isActive
                                                    ? "bg-primary/10 dark:bg-primary/20 text-slate-900 dark:text-white border-primary/30 dark:border-primary/40 font-bold"
                                                    : "bg-white/75 dark:bg-white/5 text-slate-600 dark:text-zinc-400 border-slate-200/80 dark:border-white/10 hover:bg-slate-200/50 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white"
                                            )}
                                        >
                                            <TabIcon
                                                className={cn(
                                                    "w-3.5 h-3.5 shrink-0",
                                                    isActive
                                                        ? "text-primary"
                                                        : "text-slate-600 dark:text-zinc-400"
                                                )}
                                            />
                                            <span>{tab.shortLabel}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    </div>

                    {/* Main Content Area */}
                    <div className="crm-main-content pt-0 pb-6">
                        {/* Compact Enterprise Header */}
                        <div className="crm-header-section mb-3.5 sm:mb-4">
                            <div className="min-w-0 flex-1">
                                <h1 className={CRM_UI.pageTitle}>
                                    <ActiveTabIcon className="w-5 h-5 text-primary shrink-0" />
                                    <span className="truncate">{activeTabMeta.label}</span>
                                </h1>
                                <p className={CRM_UI.pageSubtitle}>
                                    {activeTabMeta.subtitle}
                                </p>
                            </div>

                            <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
                                <Button
                                    type="button"
                                    onClick={() => {
                                        if (activeTabMeta.primaryCtaAction === "booking") {
                                            context.setIsBookingDialogOpen(true);
                                        } else {
                                            context.setIsAddClientOpen(true);
                                        }
                                    }}
                                    className={cn(CRM_UI.primaryCtaBtn, "w-full sm:w-auto justify-center")}
                                >
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>{activeTabMeta.primaryCtaLabel}</span>
                                </Button>
                            </div>
                        </div>

                        {/* TAB VIEWS */}
                        <div className="min-h-[60vh] space-y-3.5 sm:space-y-4">
                            {activeTabMeta.hasPrimarySearchToolbar && (
                                <ScrollDockToolbar
                                    dockId="crm-primary-toolbar"
                                    hasFilters
                                    activeFilterCount={activeFilterCount}
                                    resetKey={activeTab}
                                >
                                    {(dockProps) => (
                                        <CrmSearchFilterBar
                                            {...dockProps}
                                            activeTab={activeTab}
                                            filters={filters}
                                            itineraryStatuses={itineraryStatuses}
                                            isRefreshing={dataHook.loading.isRefreshing}
                                            clientsLoading={dataHook.loading.clientsLoading}
                                            onRefresh={dataHook.actions.handleRefreshClients}
                                            onSavePreset={saveCurrentPreset}
                                            onApplyPreset={applyPreset}
                                        />
                                    )}
                                </ScrollDockToolbar>
                            )}

                            <CrmTabRouter />
                        </div>
                    </div>
                </div>
            </div>

            <CrmModals />
        </div>
    );
}

export function CrmApp() {
    const mobileNavRef = useRef<HTMLDivElement>(null);
    const [navHeight, setNavHeight] = useState(65);
    const [mobileNavHeight, setMobileNavHeight] = useState(0);

    useEffect(() => {
        if (typeof window === "undefined") return;

        const measureHeights = () => {
            const nav =
                document.querySelector("nav.fixed.top-0") ||
                document.querySelector("nav");
            if (nav) {
                const nextNav = Math.round(nav.getBoundingClientRect().height);
                if (nextNav > 0) {
                    setNavHeight((prev) => (prev === nextNav ? prev : nextNav));
                }
            }
            if (mobileNavRef.current) {
                const nextMobileNav = Math.round(
                    mobileNavRef.current.getBoundingClientRect().height
                );
                setMobileNavHeight((prev) =>
                    prev === nextMobileNav ? prev : nextMobileNav
                );
            }
        };

        measureHeights();
        window.addEventListener("resize", measureHeights, { passive: true });

        let observer: ResizeObserver | null = null;
        if (typeof ResizeObserver !== "undefined") {
            observer = new ResizeObserver(measureHeights);
            const nav =
                document.querySelector("nav.fixed.top-0") ||
                document.querySelector("nav");
            if (nav) observer.observe(nav);
            if (mobileNavRef.current) observer.observe(mobileNavRef.current);
        }

        return () => {
            window.removeEventListener("resize", measureHeights);
            observer?.disconnect();
        };
    }, []);

    return (
        <CrmDockProvider navHeight={navHeight} mobileNavHeight={mobileNavHeight}>
            <CrmAppShell navHeight={navHeight} mobileNavRef={mobileNavRef} />
        </CrmDockProvider>
    );
}
