import React from "react";
import { ChevronLeft, Eye, Calendar } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { useReferenceOptions } from "@/hooks/use-reference-options";
import { getMergedPdfThemeOptions } from "@/components/pdf/theme-config";
import { createClient } from "@/lib/supabase/client";
import ItineraryTimeline from "@/components/itinerary-timeline";
import { cn } from "@/lib/utils";
import { CRM_UI } from "../config/crm-ui";
import { CrmEmptyState } from "./CrmPrimitives";

interface TimelineViewProps {
    hasTrips: boolean;
    selectedTripForModal: any;
    setSelectedTripForModal: (trip: any) => void;
    setSelectedTheme: (theme: any) => void;
    handleDownloadPdf: () => void;
    enrichedClients: any[];
}

export const TimelineView = ({
    hasTrips,
    selectedTripForModal,
    setSelectedTripForModal,
    setSelectedTheme,
    handleDownloadPdf,
    enrichedClients,
}: TimelineViewProps) => {
    const { options: themeOptions } = useReferenceOptions("pdf_theme");
    const pdfThemeOptions = getMergedPdfThemeOptions(themeOptions);
    const supabase = createClient();

    if (!hasTrips) {
        return (
            <CrmEmptyState
                icon={<Calendar className="w-9 h-9" />}
                title="No Trips Yet"
                description="Create an itinerary in The Lab to see the timeline here."
            />
        );
    }

    return (
        <div className="space-y-3.5">
            {!selectedTripForModal ? (
                <div className={cn(CRM_UI.surfaceCard, "p-3.5 sm:p-4")}>
                    <h3 className="text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-3 flex items-center gap-1.5">
                        Select a Client Trip to View Timeline
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-[58vh] overflow-y-auto pr-1">
                        {enrichedClients
                            .filter((c) => c.allTrips.length > 0)
                            .map((client) => (
                                <div key={client.id} className="space-y-1.5 min-w-0">
                                    <p className="text-[10px] text-slate-600 dark:text-zinc-400 font-bold uppercase tracking-wider px-0.5 truncate">
                                        {client.name}
                                    </p>
                                    {client.allTrips.map((trip: any) => (
                                        <button
                                            key={trip.id}
                                            type="button"
                                            onClick={() => setSelectedTripForModal(trip)}
                                            className="w-full flex flex-col p-2.5 rounded-lg bg-slate-100/80 dark:bg-white/5 border border-slate-200 dark:border-white/10 hover:border-primary/40 hover:bg-slate-200/60 dark:hover:bg-white/10 text-left transition-all group shadow-2xs min-w-0 cursor-pointer"
                                        >
                                            <p className="text-xs font-semibold text-slate-900 dark:text-white truncate group-hover:text-primary">
                                                {trip.destinations || trip.title || "Untitled Trip"}
                                            </p>
                                            <p className="text-[10px] text-slate-600 dark:text-zinc-400 mt-0.5 tabular-nums">
                                                {new Date(trip.start_date).toLocaleDateString()} –{" "}
                                                {new Date(trip.end_date).toLocaleDateString()}
                                            </p>
                                        </button>
                                    ))}
                                </div>
                            ))}
                    </div>
                </div>
            ) : (
                <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-8 px-2.5 text-xs text-slate-700 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-white/10 rounded-lg shrink-0"
                                onClick={() => setSelectedTripForModal(null)}
                            >
                                <ChevronLeft className="w-3.5 h-3.5 mr-1" /> Back to Trips
                            </Button>
                            <p className="text-xs text-slate-600 dark:text-zinc-400 truncate">
                                Viewing:{" "}
                                <span className="text-slate-900 dark:text-white font-semibold">
                                    {selectedTripForModal?.title ||
                                        selectedTripForModal?.destinations ||
                                        "Trip Timeline"}
                                </span>
                            </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                            <Select
                                defaultValue="classic"
                                onValueChange={async (value) => {
                                    setSelectedTheme(value);
                                    if (selectedTripForModal) {
                                        await supabase
                                            .from("itineraries")
                                            .update({ selected_theme: value })
                                            .eq("id", selectedTripForModal.id);
                                    }
                                }}
                            >
                                <SelectTrigger className="w-[140px] bg-white dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-900 dark:text-white h-8 text-xs rounded-lg shadow-2xs">
                                    <SelectValue placeholder="Format" />
                                </SelectTrigger>
                                <SelectContent className="bg-white dark:bg-[#0c0c0e]/95 backdrop-blur-2xl border-slate-200 dark:border-white/10 text-slate-900 dark:text-white shadow-xl">
                                    {pdfThemeOptions.map((opt) => (
                                        <SelectItem key={opt.value} value={opt.value}>
                                            {opt.label}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <Button
                                type="button"
                                onClick={handleDownloadPdf}
                                className={CRM_UI.primaryCtaBtn}
                            >
                                <Eye className="h-3.5 w-3.5" /> Export
                            </Button>
                        </div>
                    </div>
                    <div className={cn(CRM_UI.surfaceCard, "p-3.5 sm:p-4")}>
                        <ItineraryTimeline
                            itinerary={selectedTripForModal?.itinerary_data?.itinerary || []}
                            showDecorations={false}
                            destinations={selectedTripForModal?.destinations}
                        />
                    </div>
                </div>
            )}
        </div>
    );
};
