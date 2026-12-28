import React, { useState, useMemo } from "react";
import {
    Compass,
    CalendarDays,
    Clock,
    GripVertical,
    Plane,
    Users,
    ArrowRight,
    DollarSign,
    Download,
    Columns3,
    ChevronLeft,
    ChevronRight,
    X,
    User,
} from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import {
    DropdownMenu,
    DropdownMenuCheckboxItem,
    DropdownMenuContent,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { getCurrencySymbol, formatMoney } from "@/lib/utils/currency";
import { DEFAULT_CURRENCY } from "@/types/pricing";
import { useAuth } from "@/contexts/auth-context";
import { getStatusBadgeClasses, getStatusLabel, getStatusStyle, CRM_AVATAR_CLASS } from "../utils/crm-colors";
import { getNormalizedItineraryStatusOptions, normalizeItineraryStatus } from "@/services/itinerary";
import { CRM_PAGINATION_CONFIG, CRM_UI } from "../config/crm-ui";
import { CrmPagination } from "./CrmPrimitives";
import type { EnrichedClient } from "../utils/metrics-utils";
import type { FlatTrip } from "./TripDetailSheet";

interface TripsListViewProps {
    trips: FlatTrip[];
    loading: boolean;
    onTripClick: (trip: FlatTrip) => void;
    itineraryStatuses?: { value: string; label: string; metadata?: any }[];
    onStatusChange?: (tripId: string, newStatus: string) => void;
}

interface TripsKanbanViewProps {
    trips: FlatTrip[];
    itineraryStatuses: { value: string; label: string; metadata?: any }[];
    onStatusChange: (tripId: string, newStatus: string) => void;
    onTripClick: (trip: FlatTrip) => void;
}

export interface TripsViewProps {
    enrichedClients: EnrichedClient[];
    tripsPipelineFilter: string;
    searchQuery: string;
    dateFrom: string;
    dateTo: string;
    budgetMin: string;
    budgetMax: string;
    viewMode: "table" | "kanban";
    itineraryStatuses: { value: string; label: string; metadata?: any }[];
    loading: boolean;
    onTripClick: (trip: FlatTrip) => void;
    onStatusChange: (tripId: string, newStatus: string) => void;
}

/** Flatten all trips from all enriched clients into a single list */
export function flattenTrips(clients: EnrichedClient[]): FlatTrip[] {
    const result: FlatTrip[] = [];
    clients.forEach((client) => {
        (client.allTrips || []).forEach((trip: any) => {
            // Resolve destination label
            let destinations = trip.destinations || "";
            if (!destinations && trip.title) {
                destinations = trip.title.replace(/^Trip to\s+/i, "");
            }

            // Compute cost — prefer client_price, fall back to budget
            const tripCost =
                typeof trip.client_price === "number" && trip.client_price > 0
                    ? trip.client_price
                    : typeof trip.budget === "number" && trip.budget > 0
                    ? trip.budget
                    : 0;

            result.push({
                id: trip.id,
                title: trip.title || "Untitled Trip",
                status: trip.status || "draft",
                destinations,
                start_date: trip.start_date || "",
                end_date: trip.end_date || "",
                budget: trip.budget ?? null,
                client_price: trip.client_price ?? null,
                currency: trip.currency ?? null,
                adult_pax: trip.adult_pax ?? null,
                child_pax: trip.child_pax ?? null,
                infant_pax: trip.infant_pax ?? null,
                created_at: trip.created_at || "",
                updated_at: trip.updated_at || "",
                client_id: trip.client_id ?? null,
                clientName: client.name,
                clientEmail: client.email ?? null,
                tripCost,
                share_token: trip.share_token,
                share_enabled: trip.share_enabled,
                itinerary_data: trip.itinerary_data,
            });
        });
    });
    return result;
}

/** Status pill color resolver */
function statusClasses(status: string): string {
    return getStatusBadgeClasses(status);
}

function formatShortDate(dateStr: string): string {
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

/** Loading skeleton rows */
function SkeletonRows() {
    return (
        <>
            {Array.from({ length: 5 }).map((_, i) => (
                <tr key={i} className="border-b border-slate-200/60 dark:border-white/5">
                    <td className={`${CRM_UI.tableCell} w-9`}>
                        <div className="h-3.5 w-3.5 bg-slate-200 dark:bg-white/10 rounded animate-pulse" />
                    </td>
                    <td className={CRM_UI.tableCell}>
                        <div className="flex items-center gap-2.5">
                            <div className="w-7 h-7 rounded-full bg-slate-200 dark:bg-white/10 animate-pulse" />
                            <div>
                                <div className="h-3.5 w-28 bg-slate-200 dark:bg-white/10 rounded animate-pulse" />
                                <div className="h-2.5 w-32 bg-slate-100 dark:bg-white/5 rounded animate-pulse mt-1" />
                            </div>
                        </div>
                    </td>
                    <td className={CRM_UI.tableCell}><div className="h-3.5 w-20 bg-slate-200 dark:bg-white/10 rounded animate-pulse" /></td>
                    <td className={CRM_UI.tableCell}><div className="h-3.5 w-20 bg-slate-200 dark:bg-white/10 rounded animate-pulse" /></td>
                    <td className={CRM_UI.tableCell}><div className="h-3.5 w-20 bg-slate-200 dark:bg-white/10 rounded animate-pulse" /></td>
                    <td className={CRM_UI.tableCell}><div className="h-5 w-16 bg-slate-200 dark:bg-white/10 rounded-full animate-pulse" /></td>
                    <td className={CRM_UI.tableCell}><div className="h-3.5 w-14 bg-slate-200 dark:bg-white/10 rounded animate-pulse" /></td>
                    <td className={CRM_UI.tableCell}><div className="h-3.5 w-3.5 bg-slate-200 dark:bg-white/10 rounded animate-pulse ml-auto" /></td>
                </tr>
            ))}
        </>
    );
}

/** List/table view for trips matching ClientsView layout */
const TripsListView = ({ trips, loading, onTripClick, itineraryStatuses = [], onStatusChange }: TripsListViewProps) => {
    const { agencySettings } = useAuth();
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
    const [sortConfig, setSortConfig] = useState<{ key: string; direction: 'asc' | 'desc' } | null>(null);
    const [currentPage, setCurrentPage] = useState<number>(1);
    const [visibleColumns, setVisibleColumns] = useState({
        destination: true,
        dates: true,
        client: true,
        status: true,
        cost: true,
    });

    const toggleColumn = (col: keyof typeof visibleColumns) => {
        setVisibleColumns(prev => ({ ...prev, [col]: !prev[col] }));
    };

    const handleSort = (key: string) => {
        setSortConfig(current => {
            if (current?.key === key) {
                return current.direction === 'asc' ? { key, direction: 'desc' } : null;
            }
            return { key, direction: 'asc' };
        });
    };

    const SortIcon = ({ col }: { col: string }) => {
        if (sortConfig?.key !== col) return null;
        return <span className="ml-1 text-[10px]">{sortConfig.direction === 'asc' ? '▲' : '▼'}</span>;
    };

    const sortedTrips = useMemo(() => {
        const items = [...trips];
        if (sortConfig) {
            items.sort((a, b) => {
                let aVal: any = a[sortConfig.key as keyof FlatTrip] ?? "";
                let bVal: any = b[sortConfig.key as keyof FlatTrip] ?? "";
                if (sortConfig.key === 'dates') {
                    aVal = a.start_date || "";
                    bVal = b.start_date || "";
                }
                if (typeof aVal === 'string') {
                    aVal = aVal.toLowerCase();
                    bVal = (bVal as string).toLowerCase();
                }
                if (aVal < bVal) return sortConfig.direction === 'asc' ? -1 : 1;
                if (aVal > bVal) return sortConfig.direction === 'asc' ? 1 : -1;
                return 0;
            });
        }
        return items;
    }, [trips, sortConfig]);

    const ITEMS_PER_PAGE = CRM_PAGINATION_CONFIG.defaultPageSize;
    const totalPages = Math.ceil(sortedTrips.length / ITEMS_PER_PAGE) || 1;
    const paginatedTrips = useMemo(() => {
        return sortedTrips.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE);
    }, [sortedTrips, currentPage]);

    const toggleSelectAll = () => {
        if (paginatedTrips.length > 0 && selectedIds.size === paginatedTrips.length) {
            setSelectedIds(new Set());
        } else {
            setSelectedIds(new Set(paginatedTrips.map(t => t.id)));
        }
    };

    const toggleSelectOne = (id: string) => {
        const next = new Set(selectedIds);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        setSelectedIds(next);
    };

    const handleBulkStatusChange = (status: string) => {
        if (onStatusChange) {
            selectedIds.forEach(id => onStatusChange(id, status));
        }
        setSelectedIds(new Set());
    };

    const handleExportCSV = () => {
        const exportItems = selectedIds.size > 0 
            ? sortedTrips.filter(t => selectedIds.has(t.id))
            : sortedTrips;
        if (!exportItems.length) return;
        const headers = ["Trip Title", "Client Name", "Client Email", "Destination", "Start Date", "End Date", "Status", "Cost", "Currency"];
        const rows = exportItems.map(t => [
            `"${(t.title || "").replace(/"/g, '""')}"`,
            `"${(t.clientName || "").replace(/"/g, '""')}"`,
            `"${(t.clientEmail || "").replace(/"/g, '""')}"`,
            `"${(t.destinations || "").replace(/"/g, '""')}"`,
            `"${t.start_date || ""}"`,
            `"${t.end_date || ""}"`,
            `"${getStatusLabel(t.status)}"`,
            t.tripCost || 0,
            `"${t.currency || ""}"`
        ]);
        const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map(r => r.join(","))].join("\n");
        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", `crm_trips_${new Date().toISOString().slice(0, 10)}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    return (
        <div className="space-y-3">
            {/* Bulk Actions Bar */}
            {selectedIds.size > 0 && (
                <div className="flex flex-wrap items-center gap-2 px-3 py-2 bg-purple-500/10 border border-purple-500/20 rounded-xl animate-in fade-in slide-in-from-top-2 shadow-sm">
                    <span className="text-xs text-purple-700 dark:text-purple-300 font-semibold">{selectedIds.size} selected</span>
                    <div className="h-3.5 w-px bg-purple-500/30" />
                    <Select onValueChange={(val) => handleBulkStatusChange(val)}>
                        <SelectTrigger className="h-7 w-[135px] bg-white dark:bg-white/5 border-purple-500/30 dark:border-white/10 text-slate-900 dark:text-white text-xs font-medium rounded-lg">
                            <SelectValue placeholder="Set Status..." />
                        </SelectTrigger>
                        <SelectContent className="bg-white dark:bg-[#0c0c0e] border-slate-200 dark:border-white/10 text-slate-900 dark:text-white shadow-xl">
                            {getNormalizedItineraryStatusOptions(itineraryStatuses).map(opt => (
                                <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    <Button variant="outline" size="sm" className="h-7 px-2.5 border-purple-500/30 dark:border-white/10 bg-purple-500/10 dark:bg-white/5 text-purple-900 dark:text-purple-200 hover:bg-purple-500/20 text-xs font-medium rounded-lg" onClick={handleExportCSV}>
                        <Download className="w-3 h-3 mr-1" /> Export
                    </Button>
                    <Button variant="ghost" size="sm" className="h-7 px-2 text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white text-xs font-medium ml-auto rounded-lg" onClick={() => setSelectedIds(new Set())}>
                        Clear
                    </Button>
                </div>
            )}

            {/* Table Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] text-slate-600 dark:text-zinc-400 font-medium tabular-nums">
                    {sortedTrips.length} trip{sortedTrips.length !== 1 ? 's' : ''}
                </p>
                <div className="flex items-center gap-1.5">
                    <Button variant="outline" size="sm" className="h-7 px-2.5 border-slate-300/80 dark:border-white/10 bg-white/70 dark:bg-white/5 text-slate-800 dark:text-gray-200 hover:bg-slate-200/80 dark:hover:bg-white/10 text-[11px] font-medium rounded-lg" onClick={handleExportCSV}>
                        <Download className="w-3 h-3 mr-1" /> Export CSV
                    </Button>
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="outline" size="sm" className="h-7 px-2.5 border-slate-300/80 dark:border-white/10 bg-white/70 dark:bg-white/5 text-slate-800 dark:text-gray-200 hover:bg-slate-200/80 dark:hover:bg-white/10 text-[11px] font-medium rounded-lg">
                                <Columns3 className="w-3 h-3 mr-1" /> Columns
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="bg-white dark:bg-[#0c0c0e] border-slate-200 dark:border-white/10 text-slate-900 dark:text-white shadow-xl">
                            <DropdownMenuLabel className="text-xs text-slate-600 dark:text-gray-400">Toggle Columns</DropdownMenuLabel>
                            <DropdownMenuSeparator className="bg-slate-200 dark:bg-white/10" />
                            <DropdownMenuCheckboxItem checked={visibleColumns.destination} onCheckedChange={() => toggleColumn('destination')} className="text-xs">Destination</DropdownMenuCheckboxItem>
                            <DropdownMenuCheckboxItem checked={visibleColumns.dates} onCheckedChange={() => toggleColumn('dates')} className="text-xs">Dates</DropdownMenuCheckboxItem>
                            <DropdownMenuCheckboxItem checked={visibleColumns.client} onCheckedChange={() => toggleColumn('client')} className="text-xs">Client</DropdownMenuCheckboxItem>
                            <DropdownMenuCheckboxItem checked={visibleColumns.status} onCheckedChange={() => toggleColumn('status')} className="text-xs">Status</DropdownMenuCheckboxItem>
                            <DropdownMenuCheckboxItem checked={visibleColumns.cost} onCheckedChange={() => toggleColumn('cost')} className="text-xs">Cost</DropdownMenuCheckboxItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
            </div>

            {/* Table */}
            <div className={CRM_UI.tableCard}>
                <div className="crm-table-wrapper">
                    <table className="crm-trips-table w-full text-left border-collapse min-w-[600px]">
                        <thead>
                            <tr className={CRM_UI.tableHeadRow}>
                                <th className={`${CRM_UI.tableHeadCell} w-9`}>
                                    <Checkbox
                                        checked={paginatedTrips.length > 0 && selectedIds.size === paginatedTrips.length}
                                        onCheckedChange={toggleSelectAll}
                                        className="h-3.5 w-3.5 border-slate-300 dark:border-white/20 data-[state=checked]:bg-purple-500 data-[state=checked]:border-purple-500"
                                    />
                                </th>
                                <th className={`${CRM_UI.tableHeadCell} cursor-pointer select-none hover:text-slate-900 dark:hover:text-white transition-colors`} onClick={() => handleSort('title')}>
                                    <span className="inline-flex items-center">Trip Info <SortIcon col="title" /></span>
                                </th>
                                {visibleColumns.destination && (
                                    <th className={`${CRM_UI.tableHeadCell} crm-trip-destination cursor-pointer select-none hover:text-slate-900 dark:hover:text-white transition-colors`} onClick={() => handleSort('destinations')}>
                                        <span className="inline-flex items-center">Destination <SortIcon col="destinations" /></span>
                                    </th>
                                )}
                                {visibleColumns.dates && (
                                    <th className={`${CRM_UI.tableHeadCell} crm-trip-dates cursor-pointer select-none hover:text-slate-900 dark:hover:text-white transition-colors`} onClick={() => handleSort('dates')}>
                                        <span className="inline-flex items-center">Dates <SortIcon col="dates" /></span>
                                    </th>
                                )}
                                {visibleColumns.client && (
                                    <th className={`${CRM_UI.tableHeadCell} crm-trip-client cursor-pointer select-none hover:text-slate-900 dark:hover:text-white transition-colors`} onClick={() => handleSort('clientName')}>
                                        <span className="inline-flex items-center">Client <SortIcon col="clientName" /></span>
                                    </th>
                                )}
                                {visibleColumns.status && (
                                    <th className={`${CRM_UI.tableHeadCell} crm-trip-status cursor-pointer select-none hover:text-slate-900 dark:hover:text-white transition-colors`} onClick={() => handleSort('status')}>
                                        <span className="inline-flex items-center">Status <SortIcon col="status" /></span>
                                    </th>
                                )}
                                {visibleColumns.cost && (
                                    <th className={`${CRM_UI.tableHeadCell} crm-trip-cost cursor-pointer select-none hover:text-slate-900 dark:hover:text-white transition-colors`} onClick={() => handleSort('tripCost')}>
                                        <span className="inline-flex items-center">Cost <SortIcon col="tripCost" /></span>
                                    </th>
                                )}
                                <th className={`${CRM_UI.tableHeadCell} w-8`}></th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/70 dark:divide-white/5">
                            {loading ? (
                                <SkeletonRows />
                            ) : paginatedTrips.length === 0 ? (
                                <tr>
                                    <td colSpan={8} className="p-6 text-center text-gray-500 bg-slate-50/70 dark:bg-white/[0.02]">
                                        <div className="flex flex-col items-center justify-center py-4 gap-1.5">
                                            <Plane className="w-8 h-8 text-gray-500 opacity-50" />
                                            <p className="text-xs font-medium">No trips found matching your criteria.</p>
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                paginatedTrips.map((trip) => (
                                    <tr 
                                        key={trip.id} 
                                        className={cn(CRM_UI.tableRow, selectedIds.has(trip.id) && "bg-slate-100 dark:bg-white/5")}
                                        onClick={() => onTripClick(trip)}
                                    >
                                        <td className={`${CRM_UI.tableCell} w-9`} onClick={(e) => e.stopPropagation()}>
                                            <Checkbox
                                                checked={selectedIds.has(trip.id)}
                                                onCheckedChange={() => toggleSelectOne(trip.id)}
                                                className="h-3.5 w-3.5 border-slate-300 dark:border-white/20 data-[state=checked]:bg-zinc-700 data-[state=checked]:text-slate-900 dark:text-white data-[state=checked]:border-zinc-600"
                                            />
                                        </td>
                                        <td className={`${CRM_UI.tableCell} crm-trip-info`}>
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                <div className={cn("inline-flex w-7 h-7 rounded-full items-center justify-center shrink-0", CRM_AVATAR_CLASS)}>
                                                    <Plane className="w-3.5 h-3.5 text-slate-800 dark:text-zinc-200" />
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="font-semibold text-slate-900 dark:text-white text-xs truncate max-w-[180px] sm:max-w-[220px]">
                                                        {trip.title}
                                                    </p>
                                                    <p className="text-[11px] text-gray-500 truncate max-w-[180px] sm:max-w-[220px]">
                                                        {trip.destinations || 'No destination'}
                                                    </p>
                                                    <p className="crm-mobile-trip-date text-[10px] text-slate-500 dark:text-zinc-400 tabular-nums">
                                                        {formatShortDate(trip.start_date)}
                                                        {trip.end_date && ` - ${formatShortDate(trip.end_date)}`}
                                                    </p>
                                                </div>
                                            </div>
                                        </td>
                                        {visibleColumns.destination && (
                                            <td className={`${CRM_UI.tableCell} crm-trip-destination text-slate-600 dark:text-gray-300`}>
                                                <div className="flex items-center gap-1.5 group/dest min-w-0">
                                                    <Compass className="w-3 h-3 text-slate-500 dark:text-zinc-400 shrink-0" />
                                                    <span className="truncate max-w-[140px] text-[11px] font-medium text-slate-800 dark:text-zinc-200">
                                                        {trip.destinations || "—"}
                                                    </span>
                                                </div>
                                            </td>
                                        )}
                                        {visibleColumns.dates && (
                                            <td className={`${CRM_UI.tableCell} crm-trip-dates text-[11px] text-gray-500 whitespace-nowrap tabular-nums`}>
                                                <div className="flex items-center gap-1">
                                                    <CalendarDays className="w-3 h-3 text-slate-500 dark:text-zinc-400 shrink-0" />
                                                    <span>{formatShortDate(trip.start_date)}</span>
                                                    {trip.end_date && (
                                                        <>
                                                            <ArrowRight className="w-2.5 h-2.5 text-slate-400 dark:text-zinc-500 shrink-0" />
                                                            <span>{formatShortDate(trip.end_date)}</span>
                                                        </>
                                                    )}
                                                </div>
                                            </td>
                                        )}
                                        {visibleColumns.client && (
                                            <td className={`${CRM_UI.tableCell} crm-trip-client text-[11px] text-slate-600 dark:text-gray-300`}>
                                                <div className="flex items-center gap-1 min-w-0">
                                                    <User className="w-3 h-3 text-slate-500 dark:text-zinc-400 shrink-0" />
                                                    <span className="font-medium text-slate-800 dark:text-zinc-200 truncate max-w-[130px]">
                                                        {trip.clientName || "—"}
                                                    </span>
                                                </div>
                                            </td>
                                        )}
                                        {visibleColumns.status && (
                                            <td className={`${CRM_UI.tableCell} crm-trip-status whitespace-nowrap`}>
                                                <Badge
                                                    variant="outline"
                                                    className={cn(
                                                        CRM_UI.compactBadge,
                                                        statusClasses(trip.status)
                                                    )}
                                                >
                                                    {getStatusLabel(trip.status, itineraryStatuses)}
                                                </Badge>
                                            </td>
                                        )}
                                        {visibleColumns.cost && (
                                            <td className={`${CRM_UI.tableCell} crm-trip-cost font-bold text-slate-900 dark:text-white whitespace-nowrap tabular-nums`}>
                                                {trip.tripCost > 0
                                                    ? formatMoney(trip.tripCost, trip.currency || agencySettings?.default_currency || DEFAULT_CURRENCY)
                                                    : "—"}
                                            </td>
                                        )}
                                        <td className={`${CRM_UI.tableCell} w-8 text-right`}>
                                            <ArrowRight className="w-3.5 h-3.5 text-gray-500 group-hover:text-slate-900 dark:group-hover:text-white transition-colors ml-auto" />
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>

                <CrmPagination
                    currentPage={currentPage}
                    totalPages={totalPages}
                    totalItems={sortedTrips.length}
                    onPageChange={setCurrentPage}
                />
            </div>
        </div>
    );
};

/** Kanban board grouped by status — each card is a trip */
const TripsKanbanView = ({
    trips,
    itineraryStatuses,
    onStatusChange,
    onTripClick,
}: TripsKanbanViewProps) => {
    const { agencySettings } = useAuth();

    const columns = useMemo(() => {
        const baseStatuses = getNormalizedItineraryStatusOptions(itineraryStatuses, {
            activeOnly: true,
        }).map((opt) => {
            const style = getStatusStyle(opt.value);
            return {
                key: opt.value,
                label: opt.label,
                borderColor: style.borderColor,
                dotColor: style.dotClass,
            };
        });

        // Map each column to its trips
        return baseStatuses.map((col) => ({
            ...col,
            trips: trips.filter(
                (t) => normalizeItineraryStatus(t.status) === normalizeItineraryStatus(col.key)
            ),
        }));
    }, [trips, itineraryStatuses]);

    return (
        <div className="crm-kanban-grid">
            {columns.map((col) => (
                <div
                    key={col.key}
                    className={cn(
                        "crm-kanban-col bg-white/65 dark:bg-white/[0.02] border rounded-xl p-2.5 flex flex-col gap-2",
                        col.borderColor
                    )}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                        e.preventDefault();
                        const tripId = e.dataTransfer.getData("text/plain");
                        if (tripId) onStatusChange(tripId, col.key);
                    }}
                >
                    {/* Column Header */}
                    <div className="flex items-center justify-between gap-2 px-0.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                            <span className={cn("w-2 h-2 rounded-full shrink-0", col.dotColor)} />
                            <h3 className="text-xs font-bold text-slate-800 dark:text-zinc-200 truncate">{col.label}</h3>
                        </div>
                        <span className="text-[10px] font-semibold bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-zinc-400 px-1.5 py-0.5 rounded-full tabular-nums shrink-0">
                            {col.trips.length}
                        </span>
                    </div>

                    {/* Trip Cards */}
                    <div className="flex flex-col gap-1.5">
                        {col.trips.map((trip) => (
                            <div
                                key={trip.id}
                                draggable
                                onDragStart={(e) => e.dataTransfer.setData("text/plain", trip.id)}
                                onClick={() => onTripClick(trip)}
                                className="p-2.5 bg-white/85 dark:bg-white/[0.04] border border-slate-200 dark:border-white/5 rounded-lg hover:border-slate-300 dark:hover:border-white/20 hover:bg-slate-100 dark:hover:bg-white/[0.07] transition-all cursor-pointer group shadow-xs dark:shadow-none min-w-0"
                                role="button"
                                tabIndex={0}
                                onKeyDown={(e) => e.key === "Enter" && onTripClick(trip)}
                            >
                                <div className="flex items-start gap-1 mb-1 min-w-0">
                                    <GripVertical className="w-3 h-3 text-slate-500 dark:text-zinc-500 mt-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                                    <p className="text-xs font-semibold text-slate-900 dark:text-white line-clamp-1 leading-snug">
                                        {trip.title}
                                    </p>
                                </div>
                                {trip.destinations && (
                                    <div className="flex items-center gap-1 text-[10px] text-slate-600 dark:text-gray-400 mb-0.5 min-w-0">
                                        <Compass className="w-2.5 h-2.5 text-slate-500 dark:text-zinc-400 shrink-0" />
                                        <span className="truncate">{trip.destinations}</span>
                                    </div>
                                )}
                                {trip.clientName && (
                                    <div className="flex items-center gap-1 text-[10px] text-slate-600 dark:text-gray-400 min-w-0">
                                        <Users className="w-2.5 h-2.5 shrink-0" />
                                        <span className="truncate">{trip.clientName}</span>
                                    </div>
                                )}
                                <div className="flex items-center justify-between gap-2 mt-1.5 pt-1 border-t border-slate-200/60 dark:border-white/[0.05]">
                                    <span className="text-[10px] text-slate-800 dark:text-zinc-200 font-bold tabular-nums">
                                        {formatMoney(trip.tripCost, trip.currency || agencySettings?.default_currency || DEFAULT_CURRENCY)}
                                    </span>
                                    {trip.start_date && (
                                        <span className="text-[10px] text-slate-500 dark:text-gray-500 tabular-nums shrink-0">
                                            {formatShortDate(trip.start_date)}
                                        </span>
                                    )}
                                </div>
                            </div>
                        ))}
                        {col.trips.length === 0 && (
                            <div className="flex items-center justify-center h-16 border border-dashed border-slate-200 dark:border-white/10 rounded-lg">
                                <p className="text-[10px] text-slate-500 dark:text-zinc-500">Drop here</p>
                            </div>
                        )}
                    </div>
                </div>
            ))}
        </div>
    );
};

/** Top-level TripsView: filters, flattens and delegates to list/kanban */
export const TripsView = ({
    enrichedClients,
    tripsPipelineFilter,
    searchQuery,
    dateFrom,
    dateTo,
    budgetMin,
    budgetMax,
    viewMode,
    itineraryStatuses,
    loading,
    onTripClick,
    onStatusChange,
}: TripsViewProps) => {
    /** Flatten all trips and apply filters */
    const filteredTrips = useMemo(() => {
        let trips = flattenTrips(enrichedClients);

        // Exclude completed/rejected from the active trips view
        trips = trips.filter((t) => {
            const s = normalizeItineraryStatus(t.status);
            return s !== "completed" && s !== "rejected";
        });

        // Pipeline stage filter
        if (tripsPipelineFilter !== "all") {
            const target = normalizeItineraryStatus(tripsPipelineFilter);
            trips = trips.filter((t) => normalizeItineraryStatus(t.status) === target);
        }

        // Search filter (title, destination, client name)
        if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase();
            trips = trips.filter(
                (t) =>
                    t.title.toLowerCase().includes(q) ||
                    (t.destinations && t.destinations.toLowerCase().includes(q)) ||
                    (t.clientName && t.clientName.toLowerCase().includes(q))
            );
        }

        // Date Filters
        if (dateFrom) {
            const from = new Date(dateFrom);
            trips = trips.filter(t => t.start_date && new Date(t.start_date) >= from);
        }
        if (dateTo) {
            const to = new Date(dateTo);
            to.setHours(23, 59, 59);
            trips = trips.filter(t => t.start_date && new Date(t.start_date) <= to);
        }

        // Budget Filters
        if (budgetMin) {
            const min = parseFloat(budgetMin);
            trips = trips.filter(t => (t.tripCost || 0) >= min);
        }
        if (budgetMax) {
            const max = parseFloat(budgetMax);
            trips = trips.filter(t => (t.tripCost || 0) <= max);
        }

        // Sort: most recently updated first
        trips.sort(
            (a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
        );

        return trips;
    }, [enrichedClients, tripsPipelineFilter, searchQuery, dateFrom, dateTo, budgetMin, budgetMax]);

    return (
        <div className="space-y-4">
            {viewMode === "kanban" ? (
                <>
                    <p className="text-xs text-slate-500 dark:text-gray-500">
                        {filteredTrips.length} trip{filteredTrips.length !== 1 ? "s" : ""}
                    </p>
                    <TripsKanbanView
                        trips={filteredTrips}
                        itineraryStatuses={itineraryStatuses}
                        onStatusChange={onStatusChange}
                        onTripClick={onTripClick}
                    />
                </>
            ) : (
                <TripsListView
                    trips={filteredTrips}
                    loading={loading}
                    onTripClick={onTripClick}
                    itineraryStatuses={itineraryStatuses}
                    onStatusChange={onStatusChange}
                />
            )}
        </div>
    );
};

