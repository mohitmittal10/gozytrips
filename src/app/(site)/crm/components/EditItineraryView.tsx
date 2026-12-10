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
    const itemsPerPage = 10;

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
            <div className="mt-4 bg-white/60 dark:bg-white/[0.03] backdrop-blur-xl border border-slate-200 dark:border-white/[0.08] rounded-2xl p-16 text-center text-slate-700 dark:text-zinc-300 flex flex-col items-center justify-center gap-3">
                <Compass className="w-12 h-12 text-slate-600 dark:text-zinc-400 opacity-60" />
                <h3 className="text-xl font-bold text-slate-900 dark:text-white">No Itineraries Yet</h3>
                <p className="text-sm text-slate-600 dark:text-zinc-400">Create a new itinerary in The Lab to get started.</p>
                <Link href="/the-lab">
                    <Button className="mt-2 px-6 py-2.5 aurora-gradient text-slate-900 dark:text-white rounded-xl text-sm font-bold hover:brightness-110 transition-all flex items-center gap-2 h-10 border-none">
                        <Plus className="w-4 h-4" /> Create New Itinerary
                    </Button>
                </Link>
            </div>
        );
    }

    return (
        <div className="mt-4 space-y-4">
            {/* ── Toolbar ─────────────────────────────────────────────────────── */}
            <ScrollDockToolbar
                dockId="crm-itineraries-toolbar"
                hasFilters
                activeFilterCount={statusFilter !== "all" ? 1 : 0}
            >
                {({ mode, inputRef, tabFocusable, filtersExpanded, toggleFilters, activeFilterCount }) => {
                    const tabIndex = tabFocusable ? undefined : -1;
                    const isCompact = mode === "docked";
                    const controlHeight = isCompact ? "h-9 sm:h-10" : "h-10";
                    const buttonWidth = isCompact ? "w-9 sm:w-10" : "w-10";

                    const renderStatusSelect = (triggerClassName: string) => (
                        <Select value={statusFilter} onValueChange={setStatusFilter}>
                            <SelectTrigger
                                tabIndex={tabIndex}
                                aria-label="Filter itineraries by status"
                                className={triggerClassName}
                            >
                                <StitchIcon
                                    name="filter_list"
                                    size={15}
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
                        <div
                            className={cn(
                                !isCompact &&
                                    "bg-white/70 dark:bg-white/[0.035] backdrop-blur-xl border border-slate-200/90 dark:border-white/[0.08] rounded-2xl p-2.5 sm:p-3 shadow-[0_6px_28px_rgba(15,23,42,0.05)] dark:shadow-[0_10px_32px_rgba(0,0,0,0.45)]"
                            )}
                        >
                            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                                {/* Search */}
                                <div className="group relative flex-1 min-w-[180px]">
                                    <StitchIcon
                                        name="search"
                                        size={18}
                                        className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-500 group-focus-within:text-primary transition-colors pointer-events-none"
                                    />
                                    <Input
                                        ref={inputRef}
                                        tabIndex={tabIndex}
                                        placeholder="Search by title, destination, client…"
                                        value={searchQuery}
                                        onChange={(e) => setSearchQuery(e.target.value)}
                                        className={cn(
                                            "pl-10 pr-9 rounded-xl text-sm text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-zinc-500 focus-visible:border-primary/50 focus-visible:ring-2 focus-visible:ring-primary/20 transition-all",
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
                                            className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-white/10 transition-colors cursor-pointer"
                                        >
                                            <StitchIcon name="close" size={15} />
                                        </button>
                                    )}
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                    {/* Refresh (icon-only) */}
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        tabIndex={tabIndex}
                                        onClick={() => fetchItineraries(true)}
                                        disabled={isRefreshing || loading}
                                        className={cn(
                                            "p-0 bg-white/80 dark:bg-white/[0.04] text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/10 active:scale-95 rounded-xl shrink-0 cursor-pointer transition-all",
                                            controlHeight,
                                            buttonWidth
                                        )}
                                        aria-label="Refresh itineraries"
                                        title="Refresh itineraries"
                                    >
                                        <StitchIcon
                                            name="refresh"
                                            size={18}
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
                                                "p-0 aurora-gradient text-slate-900 dark:text-white rounded-xl hover:brightness-110 active:scale-95 transition-all flex items-center justify-center border-none cursor-pointer",
                                                controlHeight,
                                                buttonWidth
                                            )}
                                        >
                                            <StitchIcon name="add" size={19} />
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
                                <div className="mt-2.5 pt-2.5 border-t border-slate-200/70 dark:border-white/[0.07] flex flex-wrap items-center gap-2 animate-in fade-in slide-in-from-top-1 duration-200">
                                    {renderStatusSelect("w-full sm:w-[190px] h-9 bg-white/80 dark:bg-black/40 border-slate-200/80 dark:border-white/10 text-slate-900 dark:text-white rounded-xl text-xs font-medium")}
                                    {statusFilter !== "all" && (
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            tabIndex={tabIndex}
                                            onClick={() => setStatusFilter("all")}
                                            aria-label="Clear filter"
                                            title="Clear filter"
                                            className="h-9 w-9 p-0 bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 rounded-xl cursor-pointer transition-colors"
                                        >
                                            <StitchIcon name="filter_alt_off" size={16} />
                                        </Button>
                                    )}
                                </div>
                            )}
                        </div>
                    );
                }}
            </ScrollDockToolbar>

            {/* Row count */}
            <p className="text-xs text-slate-600 dark:text-zinc-400 font-medium">
                {loading
                    ? "Loading…"
                    : filtered.length === 0
                    ? "0 itineraries"
                    : `Showing ${startIndex + 1}–${endIndex} of ${filtered.length} itinerar${filtered.length !== 1 ? "ies" : "y"}`}
            </p>

            {/* ── Error state ─────────────────────────────────────────────────── */}
            {error && (
                <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm flex items-center justify-between gap-3">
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
            <div className="bg-white/60 dark:bg-white/[0.03] backdrop-blur-xl border border-slate-200 dark:border-white/[0.08] rounded-2xl overflow-hidden shadow-xl">
                {loading ? (
                    /* Skeleton */
                    <div className="divide-y divide-white/5">
                        {Array.from({ length: 6 }).map((_, i) => (
                            <div key={i} className="flex items-center gap-3 p-4">
                                <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-white/5 animate-pulse shrink-0" />
                                <div className="flex-1 space-y-1.5">
                                    <div className="h-3.5 w-48 bg-slate-200 dark:bg-white/10 rounded animate-pulse" />
                                    <div className="h-2.5 w-32 bg-slate-100 dark:bg-white/5 rounded animate-pulse" />
                                </div>
                                <div className="h-5 w-16 bg-slate-200 dark:bg-white/10 rounded-full animate-pulse" />
                            </div>
                        ))}
                    </div>
                ) : filtered.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-16 gap-3 text-slate-600 dark:text-zinc-400">
                        <Search className="w-8 h-8 opacity-40 text-slate-600 dark:text-zinc-400" />
                        <p className="text-sm">No itineraries match your search.</p>
                        {(searchQuery || statusFilter !== "all") && (
                            <Button
                                variant="ghost"
                                size="sm"
                                className="text-primary hover:text-primary/80 text-xs"
                                onClick={() => { setSearchQuery(""); setStatusFilter("all"); }}
                            >
                                Clear filters
                            </Button>
                        )}
                    </div>
                ) : (
                    <div className="divide-y divide-white/5">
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
                                    className="flex items-center gap-3 p-4 hover:bg-white/[0.04] transition-colors group"
                                >
                                    {/* Icon */}
                                    <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                                        <Compass className="w-4 h-4 text-primary" />
                                    </div>

                                    {/* Main info */}
                                    <div className="flex-1 min-w-0">
                                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate leading-snug">
                                            {title}
                                        </p>
                                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-0.5">
                                            {destination && (
                                                <span className="text-[11px] text-slate-600 dark:text-zinc-400 flex items-center gap-1 font-medium">
                                                    <Compass className="w-3 h-3 text-primary/70 shrink-0" />
                                                    {destination}
                                                </span>
                                            )}
                                            {trip.client_name && (
                                                <span className="text-[11px] text-slate-600 dark:text-zinc-400 flex items-center gap-1">
                                                    <Users className="w-3 h-3 shrink-0 text-slate-600 dark:text-zinc-400" />
                                                    {trip.client_name}
                                                </span>
                                            )}
                                            {trip.start_date && (
                                                <span className="text-[11px] text-slate-600 dark:text-zinc-400 flex items-center gap-1">
                                                    <CalendarDays className="w-3 h-3 shrink-0 text-slate-600 dark:text-zinc-400" />
                                                    {formatDate(trip.start_date)}
                                                    {duration && (
                                                        <span className="text-primary font-medium">· {duration}</span>
                                                    )}
                                                </span>
                                            )}
                                            {totalPax > 0 && (
                                                <span className="text-[11px] text-slate-600 dark:text-zinc-400">{totalPax} pax</span>
                                            )}
                                        </div>
                                    </div>

                                    {/* Status badge */}
                                    <span
                                        className={cn(
                                            "hidden sm:inline-flex text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full shrink-0",
                                            statusClasses(trip.status, itineraryStatuses)
                                        )}
                                    >
                                        {statusLabel}
                                    </span>

                                    {/* Updated at */}
                                    <span className="hidden lg:block text-[10px] text-slate-600 dark:text-zinc-400 font-medium shrink-0 w-[72px] text-right">
                                        {formatDate(trip.updated_at)}
                                    </span>

                                    {/* Actions */}
                                    <div className="flex items-center gap-1 opacity-70 group-hover:opacity-100 transition-opacity">
                                        {/* View itinerary */}
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            className="h-8 w-8 text-slate-700 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-white/10 rounded-lg"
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
                                                className="h-8 w-8 text-slate-700 dark:text-zinc-300 hover:text-primary hover:bg-primary/10 rounded-lg"
                                                title="Edit in The Lab"
                                            >
                                                <Pencil className="w-3.5 h-3.5" />
                                            </Button>
                                        </Link>

                                        {/* Delete */}
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            className="h-8 w-8 text-slate-600 dark:text-zinc-400 hover:text-red-400 hover:bg-red-400/10 rounded-lg"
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
            </div>

            {/* ── Pagination Controls ─────────────────────────────────────────── */}
            {!loading && filtered.length > 0 && totalPages > 1 && (
                <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 rounded-2xl border border-white/[0.08] bg-white/[0.03] backdrop-blur-xl mt-4">
                    <p className="text-xs text-slate-600 dark:text-zinc-400 font-medium">
                        Page <span className="text-slate-900 dark:text-white font-bold">{currentPage}</span> of{" "}
                        <span className="text-slate-900 dark:text-white font-bold">{totalPages}</span> ({filtered.length} total)
                    </p>
                    <div className="flex items-center gap-2">
                        <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
                            disabled={currentPage === 1}
                            className="h-8 w-8 rounded-xl bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-white/10 disabled:opacity-30 transition-all cursor-pointer disabled:cursor-not-allowed"
                            title="Previous page"
                        >
                            <ChevronLeft className="w-4 h-4" />
                        </Button>

                        <div className="flex items-center gap-1">
                            {Array.from({ length: totalPages }, (_, idx) => {
                                const pageNum = idx + 1;

                                if (totalPages > 5) {
                                    if (pageNum !== 1 && pageNum !== totalPages && Math.abs(pageNum - currentPage) > 1) {
                                        if (pageNum === 2 && currentPage > 3) {
                                            return <span key="dots-start" className="text-zinc-500 px-1 text-xs select-none">...</span>;
                                        }
                                        if (pageNum === totalPages - 1 && currentPage < totalPages - 2) {
                                            return <span key="dots-end" className="text-zinc-500 px-1 text-xs select-none">...</span>;
                                        }
                                        return null;
                                    }
                                }

                                return (
                                    <button
                                        key={pageNum}
                                        onClick={() => setCurrentPage(pageNum)}
                                        className={cn(
                                            "h-8 min-w-[2rem] px-2 rounded-xl text-xs font-semibold tracking-wide transition-all cursor-pointer",
                                            currentPage === pageNum
                                                ? "bg-primary/20 border border-primary/40 text-slate-900 dark:text-white font-bold"
                                                : "bg-transparent text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5"
                                        )}
                                    >
                                        {pageNum}
                                    </button>
                                );
                            })}
                        </div>

                        <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
                            disabled={currentPage === totalPages}
                            className="h-8 w-8 rounded-xl bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-white/10 disabled:opacity-30 transition-all cursor-pointer disabled:cursor-not-allowed"
                            title="Next page"
                        >
                            <ChevronRight className="w-4 h-4" />
                        </Button>
                    </div>
                </div>
            )}
        </div>
    );
};

