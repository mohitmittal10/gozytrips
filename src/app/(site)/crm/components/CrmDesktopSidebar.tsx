"use client";

import React from "react";
import { ChevronRight } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { CRM_TABS, CRM_UI } from "../config/crm-ui";

export interface CrmDesktopSidebarProps {
    activeTab: string;
    setActiveTab: (tab: string) => void;
    isSidebarExpanded: boolean;
    setIsSidebarExpanded: (expanded: boolean) => void;
    topOffset?: number;
}

/**
 * Vertically centered, content-height left navigation dock for CRM desktop views.
 */
export function CrmDesktopSidebar({
    activeTab,
    setActiveTab,
    isSidebarExpanded,
    setIsSidebarExpanded,
    topOffset,
}: CrmDesktopSidebarProps) {
    return (
        <aside
            aria-label="CRM Navigation"
            style={topOffset !== undefined ? { top: topOffset } : undefined}
            className="hidden lg:flex items-center fixed inset-x-0 top-[var(--crm-sidebar-top)] bottom-[var(--crm-sidebar-bottom)] z-30 pointer-events-none transition-[top] duration-200"
        >
            <div className="crm-container flex items-center max-h-full pointer-events-none">
                <div
                    className={cn(
                        "pointer-events-auto shrink-0 max-h-full flex flex-col transition-all duration-300",
                        isSidebarExpanded ? "w-52" : "w-12"
                    )}
                >
                    <div
                        className={cn(
                            CRM_UI.surfaceCard,
                            "flex flex-col w-full h-fit max-h-full py-1.5 px-1.5 transition-all duration-300"
                        )}
                    >
                        <nav className="py-0.5 space-y-1 overflow-y-auto crm-nav-scroll [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
                            {CRM_TABS.map((tab) => {
                                const TabIcon = tab.icon;
                                const isActive = activeTab === tab.id;
                                return (
                                    <Button
                                        key={tab.id}
                                        type="button"
                                        onClick={() => setActiveTab(tab.id)}
                                        variant="ghost"
                                        title={!isSidebarExpanded ? tab.label : undefined}
                                        aria-label={tab.label}
                                        className={cn(
                                            "transition-colors group cursor-pointer",
                                            isSidebarExpanded
                                                ? cn(
                                                      "w-full justify-start px-2.5",
                                                      CRM_UI.controlHeight,
                                                      "rounded-lg"
                                                  )
                                                : cn(
                                                      CRM_UI.controlIconBtn,
                                                      "justify-center mx-auto flex"
                                                  ),
                                            isActive
                                                ? "bg-primary/15 dark:bg-primary/20 text-slate-900 dark:text-white font-semibold hover:bg-primary/20"
                                                : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/50 dark:hover:bg-white/5"
                                        )}
                                    >
                                        <TabIcon
                                            className={cn(
                                                "w-4 h-4 shrink-0",
                                                isActive
                                                    ? "text-primary"
                                                    : "text-slate-600 dark:text-zinc-400 group-hover:text-slate-900 dark:group-hover:text-white"
                                            )}
                                        />
                                        {isSidebarExpanded && (
                                            <span className="ml-2.5 text-xs font-medium whitespace-nowrap overflow-hidden text-left">
                                                {tab.label}
                                            </span>
                                        )}
                                    </Button>
                                );
                            })}
                        </nav>
                        <div className="pt-1.5 mt-1.5 border-t border-slate-200/70 dark:border-white/[0.08]">
                            <Button
                                type="button"
                                onClick={() => setIsSidebarExpanded(!isSidebarExpanded)}
                                variant="ghost"
                                title={isSidebarExpanded ? "Collapse sidebar" : "Expand sidebar"}
                                aria-label={isSidebarExpanded ? "Collapse sidebar" : "Expand sidebar"}
                                className={cn(
                                    "hover:bg-slate-200/50 dark:hover:bg-white/10 transition-all group text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white cursor-pointer",
                                    isSidebarExpanded
                                        ? cn(
                                              "w-full justify-start px-2.5",
                                              CRM_UI.controlHeight,
                                              "rounded-lg"
                                          )
                                        : cn(
                                              CRM_UI.controlIconBtn,
                                              "justify-center mx-auto flex"
                                          )
                                )}
                            >
                                <ChevronRight
                                    className={cn(
                                        "w-3.5 h-3.5 shrink-0 transition-transform duration-300",
                                        isSidebarExpanded ? "rotate-180" : ""
                                    )}
                                />
                                {isSidebarExpanded && (
                                    <span className="ml-2.5 text-xs font-medium whitespace-nowrap overflow-hidden text-left">
                                        Collapse
                                    </span>
                                )}
                            </Button>
                        </div>
                    </div>
                </div>
            </div>
        </aside>
    );
}
