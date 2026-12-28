import React from "react";
import { 
    Search, RefreshCw, ListFilter, Download, Columns3, 
    ArrowRight, Clock, Compass, ChevronLeft, ChevronRight, 
    Save, X, Users, List, LayoutGrid 
} from "@/components/icons";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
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
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useReferenceOptions } from "@/hooks/use-reference-options";
import { getNormalizedItineraryStatusOptions } from "@/services/itinerary";
import { CRM_AVATAR_CLASS } from "../utils/crm-colors";
import { CRM_UI } from "../config/crm-ui";
import { CrmPagination } from "./CrmPrimitives";

interface ClientsViewProps {
    // Data
    paginatedClients: any[];
    sortedClients: any[];
    clientsLoading: boolean;
    isComputing: boolean;
    
    // Search & Filters
    searchQuery: string;
    setSearchQuery: (val: string) => void;
    clientsTagFilter: string;
    setClientsTagFilter: (val: string) => void;
    clientsActivityFilter: string;
    setClientsActivityFilter: (val: string) => void;
    uniqueTags: string[];
    
    // Advanced Filters
    dateFrom: string;
    setDateFrom: (val: string) => void;
    dateTo: string;
    setDateTo: (val: string) => void;
    budgetMin: string;
    setBudgetMin: (val: string) => void;
    budgetMax: string;
    setBudgetMax: (val: string) => void;
    hasActiveFilters: boolean;
    clearAllFilters: () => void;
    
    // Presets
    savedPresets: any[];
    showPresetSave: boolean;
    setShowPresetSave: (val: boolean) => void;
    presetName: string;
    setPresetName: (val: string) => void;
    saveCurrentPreset: () => void;
    applyPreset: (preset: any) => void;
    deletePreset: (idx: number) => void;
    
    // Selection
    selectedIds: Set<string>;
    toggleSelectAll: () => void;
    toggleSelectOne: (id: string) => void;
    handleBulkStatusChange: (status: string) => void;
    setSelectedIds: (ids: Set<string>) => void;
    
    // Sorting
    sortConfig: { key: string; direction: 'asc' | 'desc' } | null;
    handleSort: (key: string) => void;
    
    // Pagination
    currentPage: number;
    setCurrentPage: React.Dispatch<React.SetStateAction<number>>;
    totalPages: number;
    
    // Actions
    handleRefreshClients: () => void;
    isRefreshing: boolean;
    handleExportCSV: () => void;
    setSelectedClient: (client: any) => void;
    
    // Columns
    visibleColumns: { destination: boolean; lastUpdated: boolean };
    toggleColumn: (col: 'destination' | 'lastUpdated') => void;
    
    // Utils

    clients?: any[];
    totalCount?: number;
    [key: string]: any;
}

export const ClientsView = (props: ClientsViewProps) => {
    const { options: itineraryStatuses } = useReferenceOptions('itinerary_status');
    const {
        activeTab = 'clients',
        paginatedClients = props.clients || [],
        sortedClients = [],
        clientsLoading = false,
        isComputing = false,
        searchQuery = '',
        setSearchQuery = () => {},
        clientsTagFilter = 'all',
        setClientsTagFilter = () => {},
        clientsActivityFilter = 'all',
        setClientsActivityFilter = () => {},
        uniqueTags = [],
        dateFrom = '',
        setDateFrom = () => {},
        dateTo = '',
        setDateTo = () => {},
        budgetMin = '',
        setBudgetMin = () => {},
        budgetMax = '',
        setBudgetMax = () => {},
        hasActiveFilters = false,
        clearAllFilters = () => {},
        savedPresets = [],
        showPresetSave = false,
        setShowPresetSave = () => {},
        presetName = '',
        setPresetName = () => {},
        saveCurrentPreset = () => {},
        applyPreset = () => {},
        deletePreset = () => {},
        selectedIds = new Set<string>(),
        toggleSelectAll = () => {},
        toggleSelectOne = () => {},
        handleBulkStatusChange = () => {},
        setSelectedIds = () => {},
        sortConfig = null,
        handleSort = () => {},
        currentPage = 1,
        setCurrentPage = () => {},
        totalPages = 1,
        handleRefreshClients = () => {},
        isRefreshing = false,
        handleExportCSV = () => {},
        setSelectedClient = () => {},
        visibleColumns = { destination: true, lastUpdated: true },
        toggleColumn = () => {},

    } = props;

    const SortIcon = ({ col }: { col: string }) => {
        if (sortConfig?.key !== col) return null;
        return <span className="ml-1 text-[10px]">{sortConfig.direction === 'asc' ? '▲' : '▼'}</span>;
    };

    /** Loading skeleton rows to match TripsView */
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
                                    <div className="h-2.5 w-36 bg-slate-100 dark:bg-white/5 rounded animate-pulse mt-1" />
                                </div>
                            </div>
                        </td>
                        {visibleColumns.destination && (
                            <td className={CRM_UI.tableCell}>
                                <div className="h-3.5 w-20 bg-slate-200 dark:bg-white/10 rounded animate-pulse" />
                            </td>
                        )}
                        {visibleColumns.lastUpdated && (
                            <td className={CRM_UI.tableCell}>
                                <div className="h-3.5 w-16 bg-slate-200 dark:bg-white/10 rounded animate-pulse" />
                            </td>
                        )}
                        <td className={CRM_UI.tableCell}>
                            <div className="h-3.5 w-3.5 bg-slate-200 dark:bg-white/10 rounded animate-pulse ml-auto" />
                        </td>
                    </tr>
                ))}
            </>
        );
    }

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
                    {sortedClients.length} client{sortedClients.length !== 1 ? 's' : ''}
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
                            <DropdownMenuCheckboxItem checked={visibleColumns.lastUpdated} onCheckedChange={() => toggleColumn('lastUpdated')} className="text-xs">Last Updated</DropdownMenuCheckboxItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
            </div>

            {/* Table */}
            <div className={CRM_UI.tableCard}>
                <div className="crm-table-wrapper">
                    <table className="crm-clients-table w-full text-left border-collapse min-w-[500px]">
                        <thead>
                            <tr className={CRM_UI.tableHeadRow}>
                                <th className={`${CRM_UI.tableHeadCell} w-9`}>
                                    <Checkbox
                                        checked={paginatedClients.length > 0 && selectedIds.size === paginatedClients.length}
                                        onCheckedChange={toggleSelectAll}
                                        className="h-3.5 w-3.5 border-slate-300 dark:border-white/20 data-[state=checked]:bg-purple-500 data-[state=checked]:border-purple-500"
                                    />
                                </th>
                                <th className={`${CRM_UI.tableHeadCell} cursor-pointer select-none hover:text-slate-900 dark:hover:text-white transition-colors`} onClick={() => handleSort('name')}>
                                    <span className="inline-flex items-center">Client Info <SortIcon col="name" /></span>
                                </th>
                                {visibleColumns.destination && (
                                    <th className={`crm-table-destination ${CRM_UI.tableHeadCell}`}>Destination</th>
                                )}
                                {visibleColumns.lastUpdated && (
                                    <th className={`crm-table-updated ${CRM_UI.tableHeadCell} cursor-pointer select-none hover:text-slate-900 dark:hover:text-white transition-colors`} onClick={() => handleSort('date')}>
                                        <span className="inline-flex items-center">Last Updated <SortIcon col="date" /></span>
                                    </th>
                                )}
                                <th className={`${CRM_UI.tableHeadCell} w-8`}></th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/80 dark:divide-white/5">
                            {clientsLoading || isComputing ? (
                                <SkeletonRows />
                            ) : paginatedClients.length === 0 ? (
                                <tr>
                                    <td colSpan={5} className="p-6 text-center text-gray-500 bg-slate-50/70 dark:bg-white/[0.02]">
                                        <div className="flex flex-col items-center justify-center py-4 gap-1.5">
                                            <Users className="w-8 h-8 text-gray-500 opacity-60" />
                                            <p className="text-xs font-medium">No clients found matching your criteria.</p>
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                paginatedClients.map((client) => (
                                    <tr 
                                        key={client.id} 
                                        className={cn(CRM_UI.tableRow, selectedIds.has(client.id) && "bg-slate-100 dark:bg-white/5")}
                                        onClick={() => setSelectedClient(client)}
                                    >
                                        <td className={`${CRM_UI.tableCell} w-9`} onClick={(e) => e.stopPropagation()}>
                                            <Checkbox
                                                checked={selectedIds.has(client.id)}
                                                onCheckedChange={() => toggleSelectOne(client.id)}
                                                className="h-3.5 w-3.5 border-slate-300 dark:border-white/20 data-[state=checked]:bg-zinc-700 data-[state=checked]:text-slate-900 dark:text-white data-[state=checked]:border-zinc-600"
                                            />
                                        </td>
                                        <td className={CRM_UI.tableCell}>
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                <div className={cn("inline-flex w-7 h-7 rounded-full items-center justify-center text-[11px] font-bold shrink-0", CRM_AVATAR_CLASS)}>
                                                    {client.name.charAt(0).toUpperCase()}
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="font-semibold text-slate-900 dark:text-white text-xs truncate max-w-[200px] sm:max-w-[260px]">
                                                        {client.name}
                                                    </p>
                                                    <p className="text-[11px] text-gray-500 truncate max-w-[200px] sm:max-w-[260px]">
                                                        {client.email || 'No email provided'}
                                                    </p>
                                                    {client.tags && client.tags.length > 0 && (
                                                        <div className="flex flex-wrap gap-1 mt-0.5">
                                                            {client.tags.map((tag: string, idx: number) => (
                                                                <Badge key={idx} variant="secondary" className="bg-slate-100 dark:bg-zinc-900 text-slate-600 dark:text-zinc-300 border border-slate-300 dark:border-zinc-800 font-normal px-1.5 py-0 text-[9px] leading-3.5">
                                                                    {tag}
                                                                </Badge>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </td>
                                        {visibleColumns.destination && (
                                            <td className={`crm-table-destination ${CRM_UI.tableCell} text-slate-700 dark:text-gray-300`}>
                                                <div className="flex flex-col gap-0.5">
                                                    {client.bookedDestinations && client.bookedDestinations.length > 0 ? (
                                                        client.bookedDestinations.map((dest: any, idx: number) => (
                                                            <div key={idx} className="flex items-center gap-1.5 group/dest min-w-0">
                                                                <Compass className="w-3 h-3 text-slate-500 dark:text-zinc-400 shrink-0" />
                                                                <span className="truncate max-w-[160px] text-[11px] font-medium text-slate-800 dark:text-zinc-200">{dest.label}</span>
                                                            </div>
                                                        ))
                                                    ) : (
                                                        <span className="text-[11px] text-slate-400 dark:text-gray-600">—</span>
                                                    )}
                                                </div>
                                            </td>
                                        )}
                                        {visibleColumns.lastUpdated && (
                                            <td className={`crm-table-updated ${CRM_UI.tableCell} text-[11px] text-gray-500 whitespace-nowrap`}>
                                                <div className="flex items-center gap-1">
                                                    <Clock className="w-3 h-3 shrink-0" />
                                                    <span>{client.latestContact}</span>
                                                </div>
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
                    totalItems={sortedClients.length}
                    onPageChange={setCurrentPage}
                />
            </div>
        </div>
    );
};

