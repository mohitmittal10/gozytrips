"use client";

import { useState, useEffect } from "react";
import { type ClientItinerary } from "@/lib/hooks/use-client-itineraries";
import { useAuth } from "@/contexts/auth-context";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plane, DollarSign, Eye, AlertCircle, Edit, MapPin, Save, Loader2, ClipboardList, Lock } from "@/components/icons";
import { PdfPreviewEditor } from "@/components/pdf-preview-editor";
import ItineraryTimeline from "@/components/itinerary-timeline";
import HotelFlightEditor from "@/components/hotel-flight-editor";
import PricingModule from "@/components/pricing-module";
import { type PdfTheme } from "@/components/pdf-template";
import { getMergedPdfThemeOptions } from "@/components/pdf/theme-config";
import { Input } from "@/components/ui/input";
import { addDays, format } from "date-fns";
import { calcPricingBreakdown } from "@/services/financial/FinancialService";
import { defaultPricingConfig } from "@/types/pricing";
import { useToast } from "@/hooks/use-toast";
import { useReferenceOptions } from "@/hooks/use-reference-options";
import { createClient } from "@/lib/supabase/client";
import {
  getNormalizedItineraryStatusOptions,
  getUnifiedStatusLabel,
  normalizeItineraryStatus,
} from "@/services/itinerary";

// Store
import { ItineraryProvider } from "@/contexts/itinerary-context";
import { useItinerary } from "@/hooks/use-itinerary";
import { useItineraryPricing } from "@/hooks/use-itinerary-pricing";

// ── Inner editor (must be inside ItineraryProvider) ────────────────────────────

interface InnerEditorProps {
  trip: ClientItinerary;
  clientName?: string;
  onSave: (id: string, updates: any) => Promise<void>;
  onOpenChange: (open: boolean) => void;
}

function InnerEditor({ trip, clientName, onSave, onOpenChange }: InnerEditorProps) {
  const { userProfile, agencySettings } = useAuth();
  const { toast } = useToast();
  const { options: itineraryStatuses } = useReferenceOptions('itinerary_status');
  const { options: themeOptions } = useReferenceOptions('pdf_theme');
  const pdfThemeOptions = getMergedPdfThemeOptions(themeOptions);
  const supabase = createClient();

  // Get everything from the central store
  const {
    itinerary,
    hotels,
    flights,
    cabs,
    buses,
    pricing,
    isDirty,
    validationErrors,
    isValid,
    setItinerary,
    setHotels,
    setFlights,
    setCabs,
    setBuses,
    markClean,
    getSerializable,
  } = useItinerary();

  const [isSaving, setIsSaving] = useState(false);
  const [status, setStatus] = useState<string>(normalizeItineraryStatus(trip.status || "draft"));
  const [title, setTitle] = useState<string>(trip.title || "");
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [selectedTheme, setSelectedTheme] = useState<PdfTheme>((trip.selected_theme as PdfTheme) || "classic");
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const canonicalState = getSerializable();
      
      // Calculate latest financial columns
      const pricingCfg = canonicalState.pricing || defaultPricingConfig;
      const breakdown = calcPricingBreakdown({
        itinerary: canonicalState.itinerary || [],
        hotels: canonicalState.hotels || [],
        flights: canonicalState.flights || [],
        cabs: canonicalState.cabs || [],
        buses: canonicalState.buses || [],
        pricing: pricingCfg
      });

      // Sync duration
      const startDate = trip.start_date;
      let endDate = trip.end_date;
      if (startDate && canonicalState.itinerary?.length > 0) {
          const dtStart = new Date(startDate);
          const dtEnd = addDays(dtStart, canonicalState.itinerary.length - 1);
          endDate = format(dtEnd, 'yyyy-MM-dd');
      }

      const mergedData = {
        ...trip.itinerary_data,
        ...canonicalState,
        title,
      };

      const updates = {
          itinerary_data: mergedData,
          status,
          selected_theme: selectedTheme,
          title,
          start_date: startDate,
          end_date: endDate,
          client_price: Math.round(breakdown.finalTotal),
          budget: Math.round(breakdown.finalTotal), // Sync total budget for CRM display
          markup_value: pricingCfg.markupValue || 0,
          markup_type: pricingCfg.markupType || 'percentage',
          tax_percentage: pricingCfg.taxPercentage || 0,
          adult_pax: pricingCfg.adultPax || 0,
          child_pax: pricingCfg.childPax || 0,
          infant_pax: pricingCfg.infantPax || 0,
          currency: pricingCfg.currency || 'INR',
          updated_financial_at: new Date().toISOString()
      };

      await onSave(trip.id, updates);
      markClean();

      toast({
        title: "Itinerary Updated",
        description: "All changes, including pricing and metadata, have been synced.",
      });
    } catch (error) {
      console.error("Save error:", error);
      toast({
        title: "Error",
        description: "Failed to save itinerary modifications.",
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };

  // ── Derived Data for PDF ──────────────────────────────────────────────────
  const { baseCost, finalTotal } = useItineraryPricing();

  const activeThemeProps = {
    itinerary: { ...trip.itinerary_data, itinerary },
    title: title,
    userProfile,
    theme: selectedTheme,
    hotels,
    flights,
    cabs,
    buses,
    pricing,
    baseCost,
    finalTotal,
    showTimestamps: trip.show_timestamps ?? true
  };

  const pdfFilename = `${(title || trip.title || "Itinerary").replace(/\s+/g, "_")}.pdf`;

  return (
    <>
      {/* Sticky Header */}
      <div className="sticky top-0 z-50 bg-black/80 backdrop-blur-xl border-b border-white/10 px-4 sm:px-6 py-3 sm:py-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0 w-full md:w-auto">
          <div className="flex items-center gap-2 group">
            {isEditingTitle ? (
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onBlur={() => setIsEditingTitle(false)}
                onKeyDown={(e) => e.key === 'Enter' && setIsEditingTitle(false)}
                className="h-8 py-0 px-2 text-lg sm:text-xl md:text-2xl font-bold bg-white/5 border-white/20 text-white w-full sm:w-auto sm:min-w-[200px]"
                autoFocus
              />
            ) : (
              <DialogTitle className="text-lg sm:text-xl md:text-2xl text-white flex items-center gap-2 min-w-0 flex-wrap">
                <span className="truncate">{title}</span>
                <button 
                  onClick={() => setIsEditingTitle(true)}
                  className="opacity-100 md:opacity-0 md:group-hover:opacity-100 p-1 hover:bg-white/10 rounded transition-all shrink-0"
                >
                  <Edit className="w-4 h-4 text-slate-600 dark:text-gray-400" />
                </button>
                {isDirty && (
                  <span className="ml-1 text-xs font-normal text-amber-400 align-middle">
                    ● unsaved
                  </span>
                )}
              </DialogTitle>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-gray-400">
            <span className="flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5" /> {trip.starting_location}
            </span>
            <span className="w-1 h-1 rounded-full bg-gray-500" />
            <span className="flex items-center gap-1.5">
              <ClipboardList className="w-3.5 h-3.5 text-slate-400" />
              Status: {getUnifiedStatusLabel(status, itineraryStatuses)}
            </span>
          </div>

          {/* Validation errors banner */}
          {validationErrors.length > 0 && (
            <div className="mt-2 flex items-start gap-2 text-xs text-amber-400 bg-amber-400/10 rounded-lg px-3 py-2 border border-amber-400/20 max-w-xl">
              <AlertCircle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
              <span>{validationErrors[0]}{validationErrors.length > 1 ? ` (+${validationErrors.length - 1} more)` : ""}</span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3 w-full md:w-auto">
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="w-full min-[420px]:w-[140px] h-9 glass-button border-white/20">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent className="bg-[#1a1a2e] border-white/10 text-white">
              {getNormalizedItineraryStatusOptions(itineraryStatuses).map(opt => (
                <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button
            onClick={handleSave}
            disabled={isSaving || !isValid}
            className="h-9 bg-primary hover:bg-primary/90 text-primary-foreground"
          >
            {isSaving ? (
              <Loader2 className="w-4 h-4 mr-2 animate-spin shrink-0" />
            ) : (
              <Save className="w-4 h-4 mr-2 shrink-0" />
            )}
            {isSaving ? "Saving..." : "Save Changes"}
          </Button>

          <div className="w-px h-6 bg-white/20 hidden md:block mx-1" />

          {(() => {
            const planType = (userProfile as any)?.plan_type || 'starter';
            const hasPremiumPdf = planType !== 'starter';

            return (
              <Select 
                value={selectedTheme} 
                onValueChange={(value) => {
                  if (!hasPremiumPdf && value !== 'classic') {
                    toast({
                      title: "Premium Feature",
                      description: "Please upgrade to Pro to unlock premium PDF themes.",
                      variant: "destructive",
                    });
                    return;
                  }
                  setSelectedTheme(value as PdfTheme);
                }}
              >
                <SelectTrigger className="w-full min-[420px]:w-[150px] h-9 glass-button border-white/20 flex">
                  <SelectValue placeholder="PDF Format" />
                </SelectTrigger>
                <SelectContent>
                  {pdfThemeOptions.map(opt => (
                    <SelectItem 
                      key={opt.value} 
                      value={opt.value}
                      disabled={!hasPremiumPdf && opt.value !== 'classic'}
                    >
                      <span className="flex items-center gap-1.5">
                        <span>{opt.label}</span>
                        {!hasPremiumPdf && opt.value !== 'classic' && <Lock className="w-3 h-3 text-slate-400 inline-block" />}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            );
          })()}

          <Button
            onClick={() => setIsPreviewOpen(true)}
            className="h-9 glass-button bg-white/10 hover:bg-white/15 text-white border border-white/10 font-semibold transition-all cursor-pointer"
          >
            <Eye className="w-4 h-4 mr-2" />
            Preview &amp; Export
          </Button>
        </div>
      </div>

      {/* Scrolling Workspace */}
      <div className="flex-1 p-4 sm:p-6 md:p-8 bg-gradient-to-b from-transparent to-black/40">
        <Tabs defaultValue="timeline" className="w-full">
          <div className="flex justify-center mb-6 sm:mb-8">
            <TabsList className="glass-main border-white/10 p-1 max-w-full overflow-x-auto no-scrollbar justify-start sm:justify-center">
              <TabsTrigger
                value="timeline"
                className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground flex gap-2 whitespace-nowrap shrink-0"
              >
                <span className="w-4 h-4 flex items-center justify-center text-xs">●</span> Outline
              </TabsTrigger>
              <TabsTrigger
                value="logistics"
                className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground flex gap-2 whitespace-nowrap shrink-0"
              >
                <Plane className="w-4 h-4" /> Flights &amp; Hotels
              </TabsTrigger>
              <TabsTrigger
                value="pricing"
                className="data-[state=active]:bg-emerald-600 dark:bg-emerald-500 data-[state=active]:text-white flex gap-2 whitespace-nowrap shrink-0"
              >
                <DollarSign className="w-4 h-4" /> Costing &amp; Markup
              </TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="timeline" className="mt-0 outline-none">
            <div className="max-w-4xl mx-auto">
              {/* ItineraryTimeline reads currency from the store directly */}
              <ItineraryTimeline
                itinerary={itinerary || []}
                showDecorations={false}
                editable={true}
                onItineraryChange={setItinerary}
                destinations={(trip as any)?.destinations}
              />
            </div>
          </TabsContent>

          <TabsContent value="logistics" className="mt-0 outline-none">
            <div className="max-w-4xl mx-auto">
              {/* HotelFlightEditor dispatches to store via setHotels/setFlights/setCabs/setBuses */}
              <HotelFlightEditor
                hotels={hotels}
                flights={flights}
                cabs={cabs}
                buses={buses}
                onHotelsChange={setHotels}
                onFlightsChange={setFlights}
                onCabsChange={setCabs}
                onBusesChange={setBuses}
                totalDays={itinerary?.length || 1}
              />
            </div>
          </TabsContent>

          <TabsContent value="pricing" className="mt-0 outline-none">
            <div className="max-w-4xl mx-auto">
              {/* PricingModule now reads from store — no props needed */}
              <PricingModule />
            </div>
          </TabsContent>
        </Tabs>
      </div>

      {/* PDF Preview & Export */}
      <PdfPreviewEditor
        isOpen={isPreviewOpen}
        onOpenChange={setIsPreviewOpen}
        templateProps={{
          ...activeThemeProps,
          agencySettings
        }}
        initialTheme={selectedTheme}
        itineraryId={trip.id}
        filename={pdfFilename}
      />
    </>
  );
}

// ── Outer shell — owns the Dialog and the Provider ────────────────────────────

interface ClientItineraryEditorProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  trip: ClientItinerary | null;
  onSave: (id: string, updates: any) => Promise<void>;
  clientName?: string;
}

export function ClientItineraryEditor({
  isOpen,
  onOpenChange,
  trip,
  onSave,
  clientName,
}: ClientItineraryEditorProps) {
  if (!trip) return null;

  // Build initial trip seed from the Supabase record
  const initialTrip = {
    id: trip.id,
    itinerary: trip.itinerary_data?.itinerary || [],
    hotels: (trip.itinerary_data as any)?.hotels || [],
    flights: (trip.itinerary_data as any)?.flights || [],
    pricing: (trip.itinerary_data as any)?.pricing || undefined,
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[95vw] w-full max-h-[95vh] h-full overflow-y-auto glass-main border-white/10 p-0 flex flex-col rounded-xl">
        <DialogHeader className="sr-only">
          <DialogTitle>{trip.title}</DialogTitle>
          <DialogDescription>Edit itinerary, logistics, and pricing for {trip.title}.</DialogDescription>
        </DialogHeader>

        {/*
          ItineraryProvider is keyed by trip.id so it fully remounts
          (and resets state) when a different trip is opened.
        */}
        <ItineraryProvider key={trip.id} initialTrip={initialTrip}>
          <InnerEditor
            trip={trip}
            clientName={clientName}
            onSave={onSave}
            onOpenChange={onOpenChange}
          />
        </ItineraryProvider>
      </DialogContent>
    </Dialog>
  );
}

