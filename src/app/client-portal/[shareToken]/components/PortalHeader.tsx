"use client";

import React from "react";
import { Compass, FileText, LogOut, MessageSquare } from "@/components/icons";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/utils";
import { getFriendlyStageCopy, type DashboardTab, type WorkflowStatus } from "./portal-utils";

export const StatusBadge = React.memo(function StatusBadge({
  status,
  agentName = "Your Planner",
}: {
  status: WorkflowStatus;
  agentName?: string;
}) {
  const stage = getFriendlyStageCopy(status, agentName);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border whitespace-nowrap",
        stage.badgeCls
      )}
    >
      <span className={cn("w-2 h-2 rounded-full shrink-0", stage.dotCls)} />
      {stage.badgeLabel}
    </span>
  );
});

interface PortalHeaderProps {
  agentName: string;
  agentAvatarUrl?: string | null;
  formTitle: string;
  activeTab: DashboardTab;
  onTabChange: (tab: DashboardTab) => void;
  itineraryReady: boolean;
  unreadCount: number;
  onSignOut: () => void;
}

export const PortalHeader = React.memo(function PortalHeader({
  agentName,
  agentAvatarUrl,
  formTitle,
  activeTab,
  onTabChange,
  itineraryReady,
  unreadCount,
  onSignOut,
}: PortalHeaderProps) {
  const tabs: {
    id: DashboardTab;
    domId: string;
    label: string;
    icon: React.ReactNode;
    badge?: React.ReactNode;
  }[] = [
    {
      id: "overview",
      domId: "dashboard-tab-overview",
      label: "My Trip",
      icon: <Compass className="w-4 h-4" />,
    },
    {
      id: "itinerary",
      domId: "dashboard-tab-itinerary",
      label: "Trip Plan",
      icon: <FileText className="w-4 h-4" />,
      badge: itineraryReady ? (
        <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold leading-none">
          Ready
        </span>
      ) : null,
    },
    {
      id: "messages",
      domId: "dashboard-tab-messages",
      label: "Chat",
      icon: <MessageSquare className="w-4 h-4" />,
      badge:
        unreadCount > 0 ? (
          <span className="min-w-[18px] h-[18px] bg-[#FF5C33] text-white text-[10px] font-bold rounded-full inline-flex items-center justify-center px-1 tabular-nums">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        ) : null,
    },
  ];

  return (
    <header className="sticky top-0 z-30 bg-[#FAF8F5]/85 dark:bg-[#07090D]/85 backdrop-blur-xl border-b border-stone-200/80 dark:border-white/[0.07]">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        {/* Agency Identity */}
        <div className="flex items-center gap-3 min-w-0">
          {agentAvatarUrl ? (
            <img
              src={agentAvatarUrl}
              alt={agentName}
              className="w-9 h-9 rounded-full border border-stone-200 dark:border-white/15 object-cover shrink-0 shadow-sm"
            />
          ) : (
            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#FF5C33] to-[#EC4899] flex items-center justify-center text-white text-sm font-bold shrink-0 shadow-sm">
              {agentName.charAt(0).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900 dark:text-white truncate leading-tight">
              {agentName}
            </p>
            <p className="text-xs text-slate-500 dark:text-zinc-400 truncate leading-tight">
              {formTitle}
            </p>
          </div>
        </div>

        {/* Desktop Pill Nav */}
        <nav
          role="tablist"
          aria-label="Trip navigation"
          className="hidden md:flex items-center gap-1 p-1 rounded-full bg-stone-200/70 dark:bg-white/[0.05] border border-stone-200/90 dark:border-white/[0.08]"
        >
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                id={tab.domId}
                role="tab"
                type="button"
                aria-selected={isActive}
                onClick={() => onTabChange(tab.id)}
                className={cn(
                  "px-4 py-1.5 rounded-full text-xs sm:text-sm font-semibold transition-all inline-flex items-center gap-2 cursor-pointer select-none",
                  isActive
                    ? "bg-white dark:bg-white/[0.12] text-slate-900 dark:text-white shadow-sm"
                    : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
                )}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {tab.badge}
              </button>
            );
          })}
        </nav>

        {/* Right Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <ThemeToggle />
          <button
            type="button"
            onClick={onSignOut}
            title="Sign out"
            aria-label="Sign out"
            className="h-9 px-2.5 sm:px-3 rounded-full text-xs font-medium text-slate-600 dark:text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden sm:inline">Sign out</span>
          </button>
        </div>
      </div>

      {/* Mobile Pill Nav */}
      <div
        role="tablist"
        aria-label="Trip navigation mobile"
        className="md:hidden max-w-5xl mx-auto px-4 pb-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar"
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={`mobile-${tab.id}`}
              id={`${tab.domId}-mobile`}
              role="tab"
              type="button"
              aria-selected={isActive}
              onClick={() => onTabChange(tab.id)}
              className={cn(
                "flex-1 min-w-fit whitespace-nowrap shrink-0 py-2 px-3 rounded-full text-xs font-semibold transition-all inline-flex items-center justify-center gap-1.5 cursor-pointer",
                isActive
                  ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-sm"
                  : "bg-stone-200/70 dark:bg-white/[0.05] text-slate-600 dark:text-zinc-400"
              )}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {tab.badge}
            </button>
          );
        })}
      </div>
    </header>
  );
});
