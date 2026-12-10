"use client";

import React from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuLabel,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { getNormalizedItineraryStatusOptions } from "@/services/itinerary";
import { FilterToggleButton } from "@/components/crm/ScrollDockToolbar";
import { StitchIcon } from "@/components/pdf/logistics-helpers";
import { GlassDatePicker } from "@/components/ui/glass-date-picker";
import type { FilterPreset } from "../hooks/useCrmFilters";

interface CrmSearchFilterBarProps {
    mode: "inline" | "docked";
    isDocked: boolean;
    inputRef: React.RefObject<HTMLInputElement>;
    tabFocusable: boolean;
    filtersExpanded: boolean;
    toggleFilters: () => void;
    activeFilterCount: number;
    activeTab: string;
    filters: ReturnType<typeof import("../hooks/useCrmFilters").useCrmFilters>;
    itineraryStatuses: any[];
    isRefreshing: boolean;
    clientsLoading: boolean;
    onRefresh: () => void;
    onSavePreset: () => Promise<void>;
    onApplyPreset: (preset: FilterPreset) => void;
}

export function CrmSearchFilterBar({
    mode,
    isDocked,
    inputRef,
    tabFocusable,
    filtersExpanded,
    toggleFilters,
    activeFilterCount,
    activeTab,
    filters,
    itineraryStatuses,
    isRefreshing,
    clientsLoading,
    onRefresh,
    onSavePreset,
    onApplyPreset,
}: CrmSearchFilterBarProps) {
    const isCompact = mode === "docked";
    const tabIndex = tabFocusable ? undefined : -1;
    const row1TabFocusable = isCompact ? tabFocusable : tabFocusable && !isDocked;
    const row1TabIndex = row1TabFocusable ? undefined : -1;
    const controlHeight = isCompact ? "h-9 sm:h-10" : "h-10";
    const buttonWidth = isCompact ? "w-9 sm:w-10" : "w-10";

    const searchPlaceholder =
        activeTab === "clients"
            ? "Search clients by name, email, phone..."
            : "Search trips, destinations, notes...";

    const renderPrimaryFilterSelect = () => {
        if (activeTab === "clients") {
            return (
                <Select
                    value={filters.clientsActivityFilter}
                    onValueChange={filters.setClientsActivityFilter}
                >
                    <SelectTrigger
                        tabIndex={tabIndex}
                        aria-label="Filter by client activity"
                        className="w-[155px] h-9 bg-white/80 dark:bg-black/40 border-slate-200/80 dark:border-white/10 text-slate-900 dark:text-white rounded-xl text-xs font-medium hover:border-slate-300 dark:hover:border-white/20 transition-colors"
                    >
                        <StitchIcon
                            name="person"
                            size={15}
                            className="mr-1.5 text-primary shrink-0"
                        />
                        <SelectValue placeholder="All Activity" />
                    </SelectTrigger>
                    <SelectContent className="bg-white/95 dark:bg-[#0c0c0e]/95 backdrop-blur-2xl border-slate-200 dark:border-white/10 text-slate-900 dark:text-white">
                        <SelectItem value="all">All Activity</SelectItem>
                        <SelectItem value="has_trips">Has Trips</SelectItem>
                        <SelectItem value="no_trips">No Trips</SelectItem>
                        <SelectItem value="new_this_month">New This Month</SelectItem>
                    </SelectContent>
                </Select>
            );
        }

        if (activeTab === "trips") {
            return (
                <Select
                    value={filters.tripsPipelineFilter}
                    onValueChange={filters.setTripsPipelineFilter}
                >
                    <SelectTrigger
                        tabIndex={tabIndex}
                        aria-label="Filter by pipeline stage"
                        className="w-[165px] h-9 bg-white/80 dark:bg-black/40 border-slate-200/80 dark:border-white/10 text-slate-900 dark:text-white rounded-xl text-xs font-medium hover:border-slate-300 dark:hover:border-white/20 transition-colors"
                    >
                        <StitchIcon
                            name="filter_list"
                            size={15}
                            className="mr-1.5 text-primary shrink-0"
                        />
                        <SelectValue placeholder="Pipeline Stage" />
                    </SelectTrigger>
                    <SelectContent className="bg-white/95 dark:bg-[#0c0c0e]/95 backdrop-blur-2xl border-slate-200 dark:border-white/10 text-slate-900 dark:text-white">
                        <SelectItem value="all">All Stages</SelectItem>
                        {getNormalizedItineraryStatusOptions(itineraryStatuses, {
                            activeOnly: true,
                        }).map((opt) => (
                            <SelectItem key={opt.value} value={opt.value}>
                                {opt.label}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            );
        }

        return null;
    };

    const renderTripsViewToggle = () => {
        if (activeTab !== "trips") return null;
        return (
            <div
                className={cn(
                    "flex items-center p-1 gap-0.5 rounded-xl bg-slate-100/90 dark:bg-white/[0.04] shrink-0",
                    controlHeight
                )}
            >
                <button
                    type="button"
                    tabIndex={row1TabIndex}
                    onClick={() => filters.setTripsViewMode("table")}
                    className={cn(
                        "h-full px-2.5 rounded-lg transition-all flex items-center justify-center cursor-pointer",
                        filters.tripsViewMode === "table"
                            ? "bg-white dark:bg-primary/20 text-primary dark:text-white shadow-sm"
                            : "text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
                    )}
                    title="List View"
                    aria-label="List View"
                >
                    <StitchIcon name="view_list" size={17} />
                </button>
                <button
                    type="button"
                    tabIndex={row1TabIndex}
                    onClick={() => filters.setTripsViewMode("kanban")}
                    className={cn(
                        "h-full px-2.5 rounded-lg transition-all flex items-center justify-center cursor-pointer",
                        filters.tripsViewMode === "kanban"
                            ? "bg-white dark:bg-primary/20 text-primary dark:text-white shadow-sm"
                            : "text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
                    )}
                    title="Kanban Board"
                    aria-label="Kanban Board"
                >
                    <StitchIcon name="view_kanban" size={17} />
                </button>
            </div>
        );
    };

    return (
        <div
            className={cn(
                !isCompact &&
                    "bg-white/70 dark:bg-white/[0.035] backdrop-blur-xl border border-slate-200/90 dark:border-white/[0.08] rounded-2xl p-2.5 sm:p-3 shadow-[0_6px_28px_rgba(15,23,42,0.05)] dark:shadow-[0_10px_32px_rgba(0,0,0,0.45)] relative overflow-hidden"
            )}
        >
            {/* Row 1: Search Bar + Icon Actions */}
            <div
                className={cn(
                    "flex flex-wrap sm:flex-nowrap items-center gap-2 relative z-10 w-full transition-opacity duration-150",
                    !isCompact && isDocked && "opacity-0 pointer-events-none"
                )}
            >
                <div className="group relative flex-1 min-w-[180px]">
                    <StitchIcon
                        name="search"
                        size={18}
                        className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-500 group-focus-within:text-primary transition-colors pointer-events-none"
                    />
                    <Input
                        ref={inputRef}
                        tabIndex={row1TabIndex}
                        placeholder={searchPlaceholder}
                        className={cn(
                            "w-full pl-10 pr-9 rounded-xl text-sm transition-all text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-zinc-500 focus-visible:border-primary/50 focus-visible:ring-2 focus-visible:ring-primary/20",
                            controlHeight,
                            isCompact
                                ? "bg-white/85 dark:bg-white/[0.06] border-slate-200/90 dark:border-white/10"
                                : "bg-slate-100/80 dark:bg-black/40 border-slate-200/80 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-black/50"
                        )}
                        value={filters.searchQuery}
                        onChange={(e) => filters.setSearchQuery(e.target.value)}
                    />
                    {filters.searchQuery && (
                        <button
                            type="button"
                            tabIndex={row1TabIndex}
                            onClick={() => filters.setSearchQuery("")}
                            aria-label="Clear search"
                            title="Clear search"
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-white/10 transition-colors cursor-pointer"
                        >
                            <StitchIcon name="close" size={15} />
                        </button>
                    )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                    {renderTripsViewToggle()}

                    <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        tabIndex={row1TabIndex}
                        onClick={onRefresh}
                        disabled={isRefreshing || clientsLoading}
                        aria-label="Refresh"
                        title="Refresh"
                        className={cn(
                            "p-0 rounded-xl border-slate-200/90 dark:border-white/10 bg-white/80 dark:bg-white/[0.04] text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/10 hover:border-slate-300 dark:hover:border-white/20 active:scale-95 transition-all shrink-0 cursor-pointer",
                            controlHeight,
                            buttonWidth
                        )}
                    >
                        <StitchIcon
                            name="refresh"
                            size={18}
                            className={cn(
                                "text-primary",
                                (isRefreshing || clientsLoading) && "animate-spin"
                            )}
                        />
                    </Button>

                    <FilterToggleButton
                        expanded={filtersExpanded}
                        onToggle={toggleFilters}
                        activeCount={activeFilterCount}
                        tabFocusable={row1TabFocusable}
                        className={controlHeight}
                    />
                </div>
            </div>

            {/* Row 2: Collapsible Filter Controls (No Tags, Icon-Accented) */}
            {filtersExpanded && (
                <div
                    className={cn(
                        "mt-2.5 pt-2.5 border-t border-slate-200/70 dark:border-white/[0.07] animate-in fade-in slide-in-from-top-1 duration-200 relative z-10",
                        isCompact && "max-h-[calc(100vh-190px)] overflow-y-auto"
                    )}
                >
                    <div className="flex flex-wrap items-center gap-2">
                        {renderPrimaryFilterSelect()}

                        {/* Date Range */}
                        <div className="flex items-center bg-white/80 dark:bg-black/40 border border-slate-200/80 dark:border-white/10 rounded-xl h-9 px-2 gap-1">
                            <GlassDatePicker
                                value={filters.dateFrom}
                                onChange={filters.setDateFrom}
                                maxDate={filters.dateTo || undefined}
                                placeholder="From"
                                displayFormat="MMM dd, yy"
                                clearable
                                tabIndex={tabIndex}
                                aria-label="Filter from date"
                                title="From date"
                                iconClassName="h-3.5 w-3.5 text-primary opacity-100"
                                className="h-7 px-1.5 rounded-lg text-[11px] sm:text-xs text-slate-900 dark:text-gray-200 hover:bg-slate-200/50 dark:hover:bg-white/10 w-[112px]"
                            />
                            <StitchIcon
                                name="arrow_forward"
                                size={13}
                                className="text-slate-400 dark:text-zinc-500 shrink-0"
                            />
                            <GlassDatePicker
                                value={filters.dateTo}
                                onChange={filters.setDateTo}
                                minDate={filters.dateFrom || undefined}
                                placeholder="To"
                                displayFormat="MMM dd, yy"
                                clearable
                                tabIndex={tabIndex}
                                aria-label="Filter to date"
                                title="To date"
                                showIcon={false}
                                className="h-7 px-1.5 rounded-lg text-[11px] sm:text-xs text-slate-900 dark:text-gray-200 hover:bg-slate-200/50 dark:hover:bg-white/10 w-[94px]"
                            />
                        </div>

                        {/* Budget Range */}
                        <div className="flex items-center bg-white/80 dark:bg-black/40 border border-slate-200/80 dark:border-white/10 rounded-xl h-9 px-2.5 gap-1">
                            <StitchIcon
                                name="payments"
                                size={15}
                                className="text-primary shrink-0 mr-0.5"
                            />
                            <input
                                type="number"
                                tabIndex={tabIndex}
                                placeholder="Min"
                                aria-label="Minimum budget"
                                title="Minimum budget"
                                value={filters.budgetMin}
                                onChange={(e) => filters.setBudgetMin(e.target.value)}
                                className="w-[64px] h-full px-1 text-[11px] sm:text-xs bg-transparent text-slate-900 dark:text-gray-200 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none text-right font-medium"
                            />
                            <span className="text-slate-400 dark:text-zinc-500 text-xs mx-0.5 select-none">
                                –
                            </span>
                            <input
                                type="number"
                                tabIndex={tabIndex}
                                placeholder="Max"
                                aria-label="Maximum budget"
                                title="Maximum budget"
                                value={filters.budgetMax}
                                onChange={(e) => filters.setBudgetMax(e.target.value)}
                                className="w-[64px] h-full px-1 text-[11px] sm:text-xs bg-transparent text-slate-900 dark:text-gray-200 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none font-medium"
                            />
                        </div>

                        {/* Icon-Only Saved Presets & Clear Actions */}
                        <div className="flex items-center gap-1.5 ml-auto shrink-0">
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        tabIndex={tabIndex}
                                        aria-label="Saved Filter Presets"
                                        title="Saved Filter Presets"
                                        className="relative h-9 w-9 p-0 rounded-xl bg-white/80 dark:bg-white/[0.04] text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer transition-all"
                                    >
                                        <StitchIcon
                                            name="bookmarks"
                                            size={16}
                                            className="text-primary"
                                        />
                                        {filters.savedPresets.length > 0 && (
                                            <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-[16px] px-1 rounded-full text-[9px] font-bold bg-slate-800 dark:bg-white text-white dark:text-slate-900 flex items-center justify-center leading-none">
                                                {filters.savedPresets.length}
                                            </span>
                                        )}
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent
                                    align="end"
                                    className="bg-white dark:bg-[#0c0c0e] border-slate-300 dark:border-white/10 text-slate-900 dark:text-white w-64 p-1 rounded-xl shadow-2xl overflow-hidden"
                                >
                                    <DropdownMenuLabel className="text-xs font-semibold text-slate-600 dark:text-gray-400 px-2 py-1.5 uppercase tracking-wider">
                                        Saved Filters
                                    </DropdownMenuLabel>
                                    <div className="h-px bg-slate-200 dark:bg-white/10 my-1 mx-2" />
                                    {filters.savedPresets.length === 0 ? (
                                        <div className="px-3 py-4 text-center text-xs text-slate-500 dark:text-gray-400">
                                            No saved presets
                                        </div>
                                    ) : (
                                        <div className="max-h-48 overflow-y-auto no-scrollbar space-y-0.5 px-1">
                                            {filters.savedPresets.map((p, idx) => (
                                                <div
                                                    key={idx}
                                                    className="flex items-center justify-between px-2 py-2 hover:bg-slate-100 focus:bg-slate-100 dark:hover:bg-white/5 dark:focus:bg-white/5 rounded-lg cursor-pointer group transition-colors"
                                                >
                                                    <button
                                                        type="button"
                                                        onClick={() => onApplyPreset(p)}
                                                        className="text-xs text-slate-800 dark:text-zinc-200 flex-1 text-left truncate pr-2 font-medium"
                                                    >
                                                        {p.name}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        aria-label={`Delete preset ${p.name}`}
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            filters.deletePreset(idx);
                                                        }}
                                                        className="opacity-0 group-hover:opacity-100 text-slate-400 dark:text-gray-500 hover:text-red-500 hover:bg-red-500/10 transition-opacity p-1 rounded"
                                                    >
                                                        <StitchIcon name="delete_outline" size={14} />
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                    <div className="h-px bg-slate-200 dark:bg-white/10 my-1 mx-2" />
                                    {filters.showPresetSave ? (
                                        <div className="p-2 pt-1 flex flex-col gap-2">
                                            <div className="flex gap-1">
                                                <input
                                                    type="text"
                                                    placeholder="Preset name..."
                                                    value={filters.presetName}
                                                    onChange={(e) =>
                                                        filters.setPresetName(e.target.value)
                                                    }
                                                    onKeyDown={(e) =>
                                                        e.key === "Enter" && onSavePreset()
                                                    }
                                                    className="flex-1 h-8 px-2.5 text-xs bg-slate-50 dark:bg-black border border-slate-300 dark:border-white/10 rounded-md text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-gray-500 focus:outline-none focus:border-slate-400 dark:focus:border-zinc-600"
                                                    autoFocus
                                                />
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    className="h-8 px-3 text-xs bg-slate-900 text-white dark:bg-zinc-800 dark:text-zinc-100 hover:bg-slate-800 dark:hover:bg-zinc-700 rounded-md font-semibold"
                                                    onClick={onSavePreset}
                                                >
                                                    Save
                                                </Button>
                                            </div>
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="sm"
                                                className="h-6 text-[10px] text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-gray-200"
                                                onClick={() => filters.setShowPresetSave(false)}
                                            >
                                                Cancel
                                            </Button>
                                        </div>
                                    ) : (
                                        <div className="p-1">
                                            <button
                                                type="button"
                                                onClick={() => filters.setShowPresetSave(true)}
                                                className="w-full text-left px-2 py-2 text-xs text-slate-800 dark:text-zinc-300 hover:bg-slate-100 focus:bg-slate-100 dark:hover:bg-white/5 dark:focus:bg-white/5 rounded-lg font-medium flex items-center gap-1.5 transition-colors"
                                            >
                                                <StitchIcon
                                                    name="bookmark_add"
                                                    size={15}
                                                    className="text-primary"
                                                />
                                                Save current filters
                                            </button>
                                        </div>
                                    )}
                                </DropdownMenuContent>
                            </DropdownMenu>

                            {filters.hasActiveFilters && (
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    tabIndex={tabIndex}
                                    aria-label="Clear all filters"
                                    title="Clear all filters"
                                    className="h-9 w-9 p-0 bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 rounded-xl transition-colors cursor-pointer"
                                    onClick={filters.clearAllFilters}
                                >
                                    <StitchIcon name="filter_alt_off" size={16} />
                                </Button>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
