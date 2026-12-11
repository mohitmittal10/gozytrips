"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import {
    Compass,
    Plus,
    Eye,
    Trash2,
    Search,
    Pencil,
    CalendarDays,
    Users,
    ChevronLeft,
    ChevronRight,
} from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/contexts/auth-context";
import { getStatusBadgeClasses, getStatusLabel } from "../utils/crm-colors";
import { getNormalizedItineraryStatusOptions, normalizeItineraryStatus } from "@/services/itinerary";
import { FilterToggleButton, ScrollDockToolbar } from "@/components/crm/ScrollDockToolbar";
import { StitchIcon } from "@/components/pdf/logistics-helpers";
import { CRM_PAGINATION_CONFIG, CRM_UI } from "../config/crm-ui";
import { CrmEmptyState, CrmPagination } from "./CrmPrimitives";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";

/** Minimal itinerary shape returned by the DB query */
interface ItineraryRow {
    id: string;
    title: string | null;
    status: string;
    destinations: string | null;
    start_date: string | null;
    end_date: string | null;
    adult_pax: number | null;
    child_pax: number | null;
    infant_pax: number | null;
    client_id: string | null;
    updated_at: string;
    created_at: string;
    client_name?: string | null; // joined via clients table
}

interface EditItineraryViewProps {
    itineraryStatuses: { value: string; label: string; metadata?: any }[];
    setSelectedTripForModal: (trip: any) => void;
    setShowModal: (show: boolean) => void;
    handleDuplicateTrip: (trip: any) => void;
    handleDeleteTrip: (tripId: string) => void;
    deleting: string | null;
    /** Called when the user clicks the pencil icon to open in The Lab */
    onEditInTheLab?: (tripId: string) => void;
}

/** Safe duration string e.g. "7D/6N", or null if dates are missing */
function formatDuration(start: string | null, end: string | null): string | null {
    if (!start || !end) return null;
    try {
        const s = new Date(start);
        const e = new Date(end);
        const days = Math.max(1, Math.ceil(Math.abs(e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1);
        return `${days}D/${days - 1}N`;
    } catch {
        return null;
    }
}

function formatDate(dateStr: string | null): string {
    if (!dateStr) return "—";
    try {
        return new Date(dateStr).toLocaleDateString("en-GB", {
            day: "2-digit",
            month: "short",
            year: "2-digit",
        });
    } catch {
        return "—";
    }
}

function statusClasses(
    status: string,
    _statuses: { value: string; label: string; metadata?: any }[]
): string {
    return getStatusBadgeClasses(status);
}

export const EditItineraryView = ({
    itineraryStatuses,
    setSelectedTripForModal,
    setShowModal,
    handleDuplicateTrip,
    handleDeleteTrip,
    deleting,
}: EditItineraryViewProps) => {
    const { user } = useAuth();
    const supabaseRef = useRef(createClient());
    const supabase = supabaseRef.current;

    const [itineraries, setItineraries] = useState<ItineraryRow[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [searchQuery, setSearchQuery] = useState("");
    const [statusFilter, setStatusFilter] = useState("all");
    const [isRefreshing, setIsRefreshing] = useState(false);

    // Pagination
    const [currentPage, setCurrentPage] = useState(1);
    const itemsPerPage = CRM_PAGINATION_CONFIG.defaultPageSize;

    useEffect(() => {
        setCurrentPage(1);
    }, [searchQuery, statusFilter]);

    /** Fetch all itineraries for this user with their client name via join */
    const fetchItineraries = useCallback(async (showRefreshSpinner = false) => {
        if (!user?.id) return;

        if (showRefreshSpinner) setIsRefreshing(true);
        else setLoading(true);
        setError(null);

        try {
            const { data, error: fetchError } = await supabase
                .from("itineraries")
                .select(
                    "id, title, status, destinations, start_date, end_date, adult_pax, child_pax, infant_pax, client_id, updated_at, created_at, clients(name)"
                )
                .eq("user_id", user.id)
                .order("updated_at", { ascending: false });

            if (fetchError) throw fetchError;

            // Normalise the joined client name
            const rows: ItineraryRow[] = (data || []).map((row: any) => ({
                ...row,
                client_name: row.clients?.name ?? null,
                clients: undefined, // drop the nested object
            }));

            setItineraries(rows);
        } catch (err: any) {
            console.error("[EditItineraryView] fetch error:", err);
            setError(err?.message || "Failed to load itineraries.");
        } finally {
            setLoading(false);
            setIsRefreshing(false);
        }
    }, [user?.id, supabase]);

    // Fetch on mount
    useEffect(() => {
        fetchItineraries();
    }, [fetchItineraries]);

    /** Apply local search + status filter */
    const filtered = itineraries.filter((row) => {
        const matchesStatus =
            statusFilter === "all" ||
            normalizeItineraryStatus(row.status) === normalizeItineraryStatus(statusFilter);

        const q = searchQuery.trim().toLowerCase();
        const matchesSearch =
            !q ||
            (row.title ?? "").toLowerCase().includes(q) ||
            (row.destinations ?? "").toLowerCase().includes(q) ||
            (row.client_name ?? "").toLowerCase().includes(q);

        return matchesStatus && matchesSearch;
    });

    const totalPages = Math.ceil(filtered.length / itemsPerPage) || 1;
    const startIndex = (currentPage - 1) * itemsPerPage;
    const endIndex = Math.min(startIndex + itemsPerPage, filtered.length);
    const paginatedItineraries = filtered.slice(startIndex, startIndex + itemsPerPage);

    // ── Empty state ────────────────────────────────────────────────────────────
    if (!loading && !error && itineraries.length === 0) {
        return (
            <CrmEmptyState
                icon={<Compass className="w-9 h-9" />}
                title="No Itineraries Yet"
                description="Create a new itinerary in The Lab to get started."
                action={
                    <Link href="/the-lab">
                        <Button className={CRM_UI.primaryCtaBtn}>
                            <Plus className="w-3.5 h-3.5" /> Create New Itinerary
                        </Button>
                    </Link>
                }
            />
        );
    }

    return (
        <div className="space-y-3">
            {/* ── Toolbar ─────────────────────────────────────────────────────── */}
            <ScrollDockToolbar
                dockId="crm-itineraries-toolbar"
                hasFilters
                activeFilterCount={statusFilter !== "all" ? 1 : 0}
            >
                {({ mode, inputRef, tabFocusable, filtersExpanded, toggleFilters, activeFilterCount }) => {
                    const tabIndex = tabFocusable ? undefined : -1;
                    const isCompact = mode === "docked";
                    const controlHeight = "h-8";
                    const buttonWidth = "w-8";

                    const renderStatusSelect = (triggerClassName: string) => (
                        <Select value={statusFilter} onValueChange={setStatusFilter}>
                            <SelectTrigger
                                tabIndex={tabIndex}
                                aria-label="Filter itineraries by status"
                                className={triggerClassName}
                            >
                                <StitchIcon
                                    name="filter_list"
                                    size={14}
                                    className="mr-1.5 text-primary shrink-0"
                                />
                                <SelectValue placeholder="All Statuses" />
                            </SelectTrigger>
                            <SelectContent className="bg-white/95 dark:bg-[#0c0c0e]/95 backdrop-blur-2xl border-slate-300 dark:border-white/10 text-slate-900 dark:text-white">
                                <SelectItem value="all">All Statuses</SelectItem>
                                {getNormalizedItineraryStatusOptions(itineraryStatuses).map((opt) => (
                                    <SelectItem key={opt.value} value={opt.value}>
                                        {opt.label}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    );

                    return (
                        <div className={cn(!isCompact && CRM_UI.toolbarCard)}>
                            <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5">
                                {/* Search */}
                                <div className="group relative flex-1 min-w-[160px]">
                                    <StitchIcon
                                        name="search"
                                        size={15}
                                        className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-500 group-focus-within:text-primary transition-colors pointer-events-none"
                                    />
                                    <Input
                                        ref={inputRef}
                                        tabIndex={tabIndex}
                                        placeholder="Search by title, destination, client…"
                                        value={searchQuery}
                                        onChange={(e) => setSearchQuery(e.target.value)}
                                        className={cn(
                                            CRM_UI.controlInput,
                                            controlHeight,
                                            isCompact
                                                ? "bg-white/85 dark:bg-white/[0.06] border-slate-200/90 dark:border-white/10"
                                                : "bg-slate-100/80 dark:bg-black/40 border-slate-200/80 dark:border-white/10"
                                        )}
                                    />
                                    {searchQuery && (
                                        <button
                                            type="button"
                                            tabIndex={tabIndex}
                                            onClick={() => setSearchQuery("")}
                                            aria-label="Clear search"
                                            title="Clear search"
                                            className="absolute right-2 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-white/10 transition-colors cursor-pointer"
                                        >
                                            <StitchIcon name="close" size={14} />
                                        </button>
                                    )}
                                </div>

                                <div className="flex items-center gap-1 shrink-0">
                                    {/* Refresh (icon-only) */}
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        tabIndex={tabIndex}
                                        onClick={() => fetchItineraries(true)}
                                        disabled={isRefreshing || loading}
                                        className={cn(
                                            "p-0 bg-white/80 dark:bg-white/[0.04] text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/10 active:scale-95 rounded-lg shrink-0 cursor-pointer transition-all",
                                            controlHeight,
                                            buttonWidth
                                        )}
                                        aria-label="Refresh itineraries"
                                        title="Refresh itineraries"
                                    >
                                        <StitchIcon
                                            name="refresh"
                                            size={15}
                                            className={cn(
                                                "text-primary",
                                                (isRefreshing || loading) && "animate-spin"
                                            )}
                                        />
                                    </Button>

                                    {/* New itinerary shortcut (icon-only) */}
                                    <Link href="/the-lab" tabIndex={tabIndex}>
                                        <Button
                                            type="button"
                                            size="icon"
                                            tabIndex={tabIndex}
                                            aria-label="New Itinerary"
                                            title="New Itinerary"
                                            className={cn(
                                                "p-0 aurora-gradient text-slate-900 dark:text-white rounded-lg hover:brightness-110 active:scale-95 transition-all flex items-center justify-center border-none cursor-pointer",
                                                controlHeight,
                                                buttonWidth
                                            )}
                                        >
                                            <StitchIcon name="add" size={16} />
                                        </Button>
                                    </Link>

                                    <FilterToggleButton
                                        expanded={filtersExpanded}
                                        onToggle={toggleFilters}
                                        activeCount={activeFilterCount}
                                        tabFocusable={tabFocusable}
                                        className={controlHeight}
                                    />
                                </div>
                            </div>

                            {/* Expanded Status Filter row */}
                            {filtersExpanded && (
                                <div className="mt-2 pt-2 border-t border-slate-200/70 dark:border-white/[0.07] flex flex-wrap items-center gap-1.5 animate-in fade-in slide-in-from-top-1 duration-200">
                                    {renderStatusSelect("w-full sm:w-[175px] h-8 bg-white/80 dark:bg-black/40 border-slate-200/80 dark:border-white/10 text-slate-900 dark:text-white rounded-lg text-xs font-medium")}
                                    {statusFilter !== "all" && (
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            tabIndex={tabIndex}
                                            onClick={() => setStatusFilter("all")}
                                            aria-label="Clear filter"
                                            title="Clear filter"
                                            className="h-8 w-8 p-0 bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 rounded-lg cursor-pointer transition-colors"
                                        >
                                            <StitchIcon name="filter_alt_off" size={15} />
                                        </Button>
                                    )}
                                </div>
                            )}
                        </div>
                    );
                }}
            </ScrollDockToolbar>

            {/* Row count */}
            <p className="text-[11px] text-slate-600 dark:text-zinc-400 font-medium tabular-nums">
                {loading
                    ? "Loading…"
                    : filtered.length === 0
                    ? "0 itineraries"
                    : `Showing ${startIndex + 1}–${endIndex} of ${filtered.length} itinerar${filtered.length !== 1 ? "ies" : "y"}`}
            </p>

            {/* ── Error state ─────────────────────────────────────────────────── */}
            {error && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs flex items-center justify-between gap-3">
                    <span>{error}</span>
                    <Button
                        variant="ghost"
                        size="sm"
                        className="text-red-400 hover:text-red-300 h-7 px-2 text-xs"
                        onClick={() => fetchItineraries()}
                    >
                        Retry
                    </Button>
                </div>
            )}

            {/* ── List ────────────────────────────────────────────────────────── */}
            <div className={CRM_UI.tableCard}>
                {loading ? (
                    /* Skeleton */
                    <div className="divide-y divide-slate-200/70 dark:divide-white/5">
                        {Array.from({ length: 6 }).map((_, i) => (
                            <div key={i} className="flex items-center gap-2.5 px-3 py-2">
                                <div className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-white/5 animate-pulse shrink-0" />
                                <div className="flex-1 space-y-1">
                                    <div className="h-3.5 w-44 bg-slate-200 dark:bg-white/10 rounded animate-pulse" />
                                    <div className="h-2.5 w-28 bg-slate-100 dark:bg-white/5 rounded animate-pulse" />
                                </div>
                                <div className="h-4 w-14 bg-slate-200 dark:bg-white/10 rounded-full animate-pulse" />
                            </div>
                        ))}
                    </div>
                ) : filtered.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-10 gap-2 text-slate-600 dark:text-zinc-400">
                        <Search className="w-7 h-7 opacity-40 text-slate-600 dark:text-zinc-400" />
                        <p className="text-xs font-medium">No itineraries match your search.</p>
                        {(searchQuery || statusFilter !== "all") && (
                            <Button
                                variant="ghost"
                                size="sm"
                                className="text-primary hover:text-primary/80 text-xs h-7 px-2.5"
                                onClick={() => { setSearchQuery(""); setStatusFilter("all"); }}
                            >
                                Clear filters
                            </Button>
                        )}
                    </div>
                ) : (
                    <div className="divide-y divide-slate-200/70 dark:divide-white/5">
                        {paginatedItineraries.map((trip) => {
                            const title = trip.title?.trim() || "Untitled Trip";
                            const destination = trip.destinations?.trim() || null;
                            const duration = formatDuration(trip.start_date, trip.end_date);
                            const totalPax =
                                (trip.adult_pax ?? 0) +
                                (trip.child_pax ?? 0) +
                                (trip.infant_pax ?? 0);
                            const statusLabel = getStatusLabel(trip.status, itineraryStatuses);

                            return (
                                <div
                                    key={trip.id}
                                    className="flex items-center gap-2.5 px-3 py-2 hover:bg-slate-100/70 dark:hover:bg-white/[0.04] transition-colors group"
                                >
                                    {/* Icon */}
                                    <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                                        <Compass className="w-3.5 h-3.5 text-primary" />
                                    </div>

                                    {/* Main info */}
                                    <div className="flex-1 min-w-0">
                                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate leading-snug">
                                            {title}
                                        </p>
                                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 mt-0.5">
                                            {destination && (
                                                <span className="text-[11px] text-slate-600 dark:text-zinc-400 flex items-center gap-1 font-medium truncate max-w-[200px]">
                                                    <Compass className="w-2.5 h-2.5 text-primary/70 shrink-0" />
                                                    <span className="truncate">{destination}</span>
                                                </span>
                                            )}
                                            {trip.client_name && (
                                                <span className="text-[11px] text-slate-600 dark:text-zinc-400 flex items-center gap-1">
                                                    <Users className="w-2.5 h-2.5 shrink-0 text-slate-500 dark:text-zinc-400" />
                                                    <span className="truncate max-w-[140px]">{trip.client_name}</span>
                                                </span>
                                            )}
                                            {trip.start_date && (
                                                <span className="text-[11px] text-slate-600 dark:text-zinc-400 flex items-center gap-1 tabular-nums whitespace-nowrap">
                                                    <CalendarDays className="w-2.5 h-2.5 shrink-0 text-slate-500 dark:text-zinc-400" />
                                                    {formatDate(trip.start_date)}
                                                    {duration && (
                                                        <span className="text-primary font-medium">· {duration}</span>
                                                    )}
                                                </span>
                                            )}
                                            {totalPax > 0 && (
                                                <span className="text-[11px] text-slate-600 dark:text-zinc-400 tabular-nums">{totalPax} pax</span>
                                            )}
                                        </div>
                                    </div>

                                    {/* Status badge */}
                                    <span
                                        className={cn(
                                            "hidden sm:inline-flex text-[10px] font-bold uppercase px-2 py-0.5 rounded-full shrink-0",
                                            statusClasses(trip.status, itineraryStatuses)
                                        )}
                                    >
                                        {statusLabel}
                                    </span>

                                    {/* Updated at */}
                                    <span className="hidden lg:block text-[10px] text-slate-600 dark:text-zinc-400 font-medium shrink-0 w-[68px] text-right tabular-nums">
                                        {formatDate(trip.updated_at)}
                                    </span>

                                    {/* Actions */}
                                    <div className="flex items-center gap-0.5 opacity-80 group-hover:opacity-100 transition-opacity shrink-0">
                                        {/* View itinerary */}
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            className="h-7 w-7 text-slate-700 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-white/10 rounded-lg"
                                            title="Preview Itinerary"
                                            onClick={() => {
                                                setSelectedTripForModal(trip);
                                                setShowModal(true);
                                            }}
                                        >
                                            <Eye className="w-3.5 h-3.5" />
                                        </Button>

                                        {/* Edit in The Lab */}
                                        <Link href={`/the-lab?itineraryId=${trip.id}`}>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="h-7 w-7 text-slate-700 dark:text-zinc-300 hover:text-primary hover:bg-primary/10 rounded-lg"
                                                title="Edit in The Lab"
                                            >
                                                <Pencil className="w-3.5 h-3.5" />
                                            </Button>
                                        </Link>

                                        {/* Delete */}
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            className="h-7 w-7 text-slate-600 dark:text-zinc-400 hover:text-red-400 hover:bg-red-400/10 rounded-lg"
                                            title="Delete Itinerary"
                                            onClick={() => handleDeleteTrip(trip.id)}
                                            disabled={deleting === trip.id}
                                        >
                                            {deleting === trip.id ? (
                                                <div className="w-3.5 h-3.5 border border-red-400 border-t-transparent rounded-full animate-spin" />
                                            ) : (
                                                <Trash2 className="w-3.5 h-3.5" />
                                            )}
                                        </Button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}

                <CrmPagination
                    currentPage={currentPage}
                    totalPages={totalPages}
                    totalItems={filtered.length}
                    onPageChange={setCurrentPage}
                />
            </div>
        </div>
    );
};

