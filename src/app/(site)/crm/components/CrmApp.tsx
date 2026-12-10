"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
    Users,
    Calendar,
    Compass,
    LayoutDashboard,
    TrendingUp,
    Archive,
    DollarSign,
    Ticket,
    ChevronRight,
    Plus,
} from "@/components/icons";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useReferenceOptions } from "@/hooks/use-reference-options";
import {
    CrmDockProvider,
    ScrollDockToolbar,
    useCrmDock,
} from "@/components/crm/ScrollDockToolbar";

import { useCrmContext } from "../context/CrmContext";
import { CrmTabRouter } from "./CrmTabRouter";
import { CrmModals } from "./CrmModals";
import { CrmSearchFilterBar } from "./CrmSearchFilterBar";

interface CrmAppShellProps {
    navHeight: number;
    mobileNavRef: React.RefObject<HTMLDivElement>;
}

function CrmAppShell({ navHeight, mobileNavRef }: CrmAppShellProps) {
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
        activeDockedHeight > 0 ? navHeight + activeDockedHeight + 16 : undefined;
    const sidebarHeight =
        activeDockedHeight > 0
            ? `calc(100vh - ${navHeight + activeDockedHeight + 32}px)`
            : undefined;

    return (
        <div className="crm-page bg-[#EFECE5] dark:bg-black transition-colors duration-300">
            <div className="crm-container">
                <div className="crm-layout">
                    {/* Glassmorphism Icon Sidebar */}
                    <div
                        style={sidebarTop ? { top: sidebarTop } : undefined}
                        className={cn(
                            "hidden lg:flex flex-col shrink-0 sticky top-[5.5rem] self-start transition-all duration-300 z-30",
                            isSidebarExpanded ? "w-64" : "w-16"
                        )}
                    >
                        <div
                            style={sidebarHeight ? { height: sidebarHeight } : undefined}
                            className={cn(
                                "flex flex-col w-full bg-white/40 dark:bg-white/[0.03] backdrop-blur-xl border border-slate-300/60 dark:border-white/[0.08] rounded-2xl shadow-[0_8px_32px_rgba(0,0,0,0.05)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.4)] transition-all duration-300",
                                "h-[calc(100vh-110px)] max-h-[900px] py-4 px-2"
                            )}
                        >
                            <nav className="flex-1 py-4 space-y-1.5 overflow-y-auto crm-nav-scroll px-1 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
                                {[
                                    { id: "dashboard", icon: LayoutDashboard, label: "Dashboard" },
                                    { id: "clients", icon: Users, label: "Clients" },
                                    { id: "trips", icon: TrendingUp, label: "Trips" },
                                    { id: "itineraries", icon: Compass, label: "Itineraries" },
                                    { id: "bookings", icon: Ticket, label: "Bookings" },
                                    { id: "timeline", icon: Calendar, label: "Timeline" },
                                    { id: "finance", icon: DollarSign, label: "Finances" },
                                    { id: "archive", icon: Archive, label: "Archive" },
                                ].map((tab) => (
                                    <Button
                                        key={tab.id}
                                        onClick={() => setActiveTab(tab.id)}
                                        variant="ghost"
                                        className={cn(
                                            "w-full justify-start h-10 px-3 transition-all group cursor-pointer",
                                            activeTab === tab.id
                                                ? "bg-primary/10 dark:bg-primary/20 text-slate-900 dark:text-white border border-primary/20 dark:border-primary/40 font-bold hover:bg-primary/20 hover:border-primary/30 dark:hover:bg-primary/30 dark:hover:border-primary/60"
                                                : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/50 dark:hover:bg-white/5",
                                            isSidebarExpanded ? "" : "w-10 px-0 justify-center"
                                        )}
                                    >
                                        <tab.icon
                                            className={cn(
                                                "w-4 h-4 shrink-0",
                                                activeTab === tab.id
                                                    ? "text-primary"
                                                    : "text-slate-600 dark:text-zinc-400 group-hover:text-slate-900 dark:group-hover:text-slate-900 dark:hover:text-white"
                                            )}
                                        />
                                        <span
                                            className={cn(
                                                "text-sm font-medium transition-all duration-300 whitespace-nowrap overflow-hidden",
                                                isSidebarExpanded
                                                    ? "ml-3 w-32 opacity-100"
                                                    : "w-0 opacity-0 ml-0"
                                            )}
                                        >
                                            {tab.label}
                                        </span>
                                    </Button>
                                ))}
                            </nav>
                            <div className="pt-4 border-t border-white/[0.08] px-1 space-y-1.5 mt-auto">
                                <Button
                                    onClick={() => setIsSidebarExpanded(!isSidebarExpanded)}
                                    variant="ghost"
                                    className={cn(
                                        "w-full justify-start h-10 px-3 hover:bg-slate-200/50 dark:hover:bg-white/10 transition-all group text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white cursor-pointer",
                                        isSidebarExpanded ? "" : "w-10 px-0 justify-center"
                                    )}
                                >
                                    <ChevronRight
                                        className={cn(
                                            "w-4 h-4 shrink-0 transition-transform duration-300",
                                            isSidebarExpanded ? "rotate-180" : ""
                                        )}
                                    />
                                    <span
                                        className={cn(
                                            "text-sm font-medium transition-all duration-300 whitespace-nowrap overflow-hidden",
                                            isSidebarExpanded
                                                ? "ml-3 w-32 opacity-100"
                                                : "w-0 opacity-0 ml-0"
                                        )}
                                    >
                                        Collapse
                                    </span>
                                </Button>
                            </div>
                        </div>
                    </div>

                    {/* Mobile Navigation */}
                    <div
                        ref={mobileNavRef}
                        style={{ top: navHeight }}
                        className="lg:hidden block sticky z-[45] mb-2 -mx-2 bg-[#EFECE5]/90 dark:bg-black/90 backdrop-blur-md"
                    >
                        <div className="premium-nav-mask px-4 relative overflow-hidden">
                            <div className="flex overflow-x-auto crm-nav-scroll py-4 gap-2 no-scrollbar">
                                {[
                                    { id: "dashboard", icon: LayoutDashboard, label: "Dash" },
                                    { id: "clients", icon: Users, label: "Clients" },
                                    { id: "trips", icon: TrendingUp, label: "Trips" },
                                    { id: "itineraries", icon: Compass, label: "Itin." },
                                    { id: "bookings", icon: Ticket, label: "Book" },
                                    { id: "timeline", icon: Calendar, label: "Timeline" },
                                    { id: "finance", icon: DollarSign, label: "Fin" },
                                    { id: "archive", icon: Archive, label: "Archive" },
                                ].map((tab) => (
                                    <button
                                        key={tab.id}
                                        onClick={() => setActiveTab(tab.id)}
                                        className={cn(
                                            "flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all shrink-0 border cursor-pointer",
                                            activeTab === tab.id
                                                ? "bg-primary/10 dark:bg-primary/20 text-slate-900 dark:text-white border-primary/20 dark:border-primary/40 font-bold hover:bg-primary/20 hover:border-primary/30 dark:hover:bg-primary/30 dark:hover:border-primary/60"
                                                : "bg-white/80 dark:bg-white/5 text-slate-600 dark:text-zinc-400 border-slate-200 dark:border-white/10 hover:bg-slate-200/50 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white"
                                        )}
                                    >
                                        <tab.icon
                                            className={cn(
                                                "w-3.5 h-3.5",
                                                activeTab === tab.id
                                                    ? "text-primary"
                                                    : "text-slate-600 dark:text-zinc-400"
                                            )}
                                        />
                                        {tab.label}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>

                    {/* Main Content Area */}
                    <div className="crm-main-content px-4 pt-0 pb-8 sm:px-6 lg:px-8">
                        {/* Header */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                            <div>
                                <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-3">
                                    {activeTab === "dashboard" && (
                                        <LayoutDashboard className="w-8 h-8 text-primary" />
                                    )}
                                    {activeTab === "clients" && (
                                        <Users className="w-8 h-8 text-primary" />
                                    )}
                                    {activeTab === "trips" && (
                                        <Compass className="w-8 h-8 text-primary" />
                                    )}
                                    {activeTab === "bookings" && (
                                        <Ticket className="w-8 h-8 text-primary" />
                                    )}
                                    {activeTab === "archive" && (
                                        <Archive className="w-8 h-8 text-primary" />
                                    )}
                                    {activeTab === "finance" && (
                                        <DollarSign className="w-8 h-8 text-primary" />
                                    )}
                                    {activeTab === "timeline" && (
                                        <Calendar className="w-8 h-8 text-primary" />
                                    )}
                                    {activeTab === "itineraries" && (
                                        <Compass className="w-8 h-8 text-primary" />
                                    )}
                                    {activeTab.charAt(0).toUpperCase() +
                                        activeTab.slice(1).replace("-", " ")}
                                </h1>
                                <p className="text-slate-600 dark:text-zinc-400 text-sm mt-1 font-medium">
                                    {activeTab === "dashboard"
                                        ? "Overview of your workspace performance"
                                        : activeTab === "clients"
                                        ? "Manage your client base and contact details"
                                        : activeTab === "trips"
                                        ? "Monitor your active trip pipeline"
                                        : activeTab === "itineraries"
                                        ? "View, search and edit all itineraries created in The Lab"
                                        : "Manage your travel operations efficiency"}
                                </p>
                            </div>

                            <div className="flex items-center gap-3">
                                <Button
                                    onClick={() => {
                                        if (activeTab === "bookings")
                                            context.setIsBookingDialogOpen(true);
                                        else context.setIsAddClientOpen(true);
                                    }}
                                    className="px-6 py-2.5 aurora-gradient text-slate-900 dark:text-white border-none rounded-xl text-sm font-bold transition-all hover:brightness-110 active:scale-98 flex items-center gap-2 h-11 cursor-pointer"
                                >
                                    <Plus className="w-4 h-4" />
                                    {activeTab === "bookings" ? "New Booking" : "Add Client"}
                                </Button>
                            </div>
                        </div>

                        {/* TAB VIEWS */}
                        <div className="min-h-[60vh]">
                            <div className="space-y-6">
                                {/* Responsive Modern Filter Block (only for clients/trips/archive) */}
                                {(activeTab === "clients" ||
                                    activeTab === "trips" ||
                                    activeTab === "archive") && (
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
