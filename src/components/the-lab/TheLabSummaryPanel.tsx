// Right-side summary panel for status, trip requirements editing & dynamic AI regeneration
import React, { useState, useEffect } from 'react';
import { cn } from "@/lib/utils";
import { MorphingSquare } from "@/components/ui/morphing-square";
import { useReferenceOptions } from '@/hooks/use-reference-options';
import { 
  Sliders, MapPin, Calendar, Compass, RefreshCw, ListChecks, ChevronDown, Plus, 
  Edit3, Save, X, RotateCcw, Check, MessageSquare, PersonOff
} from "@/components/icons";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { GlassDatePicker } from "@/components/ui/glass-date-picker";
import { useToast } from "@/hooks/use-toast";
import type { TripMetadata } from '@/types/the-lab';
import { formatTitleCase } from "@/components/pdf/utils";
import { getUnifiedStatusLabel, normalizeItineraryStatus } from '@/services/itinerary';

interface TheLabSummaryPanelProps {
  itinerary: any;
  selectedStatus: string;
  clients: any[];
  selectedClientId: string;
  isGenerating: boolean;
  finalTotal?: number;
  currencySymbol?: string;
  tripMetadata?: TripMetadata | any;
  title?: string;
  onOpenAddClient?: () => void;
  onRegenerateItinerary?: (updatedMetadata: TripMetadata, feedbackPrompt?: string) => Promise<void>;
  onUpdateTripMetadata?: (updatedMetadata: TripMetadata) => Promise<void> | void;
  summaryOnly?: boolean;
}

const TRIP_STYLES = [
  { id: "relaxed", label: "Relaxed" },
  { id: "adventurous", label: "Adventure" },
  { id: "scenic", label: "Scenic" },
  { id: "cultural", label: "Cultural" },
  { id: "romantic", label: "Romantic" },
  { id: "family", label: "Family" },
  { id: "foodie", label: "Foodie" },
];

const TIMING_PREFS = [
  { id: "no_preference", label: "No Preference" },
  { id: "prefer_morning_travel", label: "Morning" },
  { id: "prefer_afternoon_travel", label: "Afternoon" },
  { id: "prefer_night_travel", label: "Night" },
  { id: "avoid_night_travel", label: "Avoid Night" },
];

const ALL_TRAVEL_METHODS = ["Flight", "Train", "Cab", "Bus", "Ferry"];

const TheLabSummaryPanel = React.memo(function TheLabSummaryPanel({
  itinerary, selectedStatus, clients, selectedClientId,
  isGenerating,
  finalTotal, currencySymbol, tripMetadata,
  title,
  onOpenAddClient,
  onRegenerateItinerary,
  onUpdateTripMetadata,
  summaryOnly = false,
}: TheLabSummaryPanelProps) {
  const { options: itineraryStatuses } = useReferenceOptions('itinerary_status');
  const { toast } = useToast();
  
  const displayTitle = title || (itinerary as any)?.title || (itinerary as any)?.tripTitle || (tripMetadata as any)?.title || (
    tripMetadata?.destinations 
      ? formatTitleCase(tripMetadata.startingLocation ? `${tripMetadata.startingLocation} to ${tripMetadata.destinations}` : `Trip to ${tripMetadata.destinations}`)
      : formatTitleCase(itinerary.itinerary[0]?.areaFocus?.split(',')[0] || "Overview")
  );

  const [isInputsOpen, setIsInputsOpen] = useState(true);
  const [isEditingRequirements, setIsEditingRequirements] = useState(false);
  const [quickPrompt, setQuickPrompt] = useState("");

  // Local state for requirement form edits
  const [editForm, setEditForm] = useState({
    startingLocation: "",
    destinations: "",
    endingLocation: "",
    startDate: "",
    endDate: "",
    tripType: "relaxed",
    travelTimePreference: "no_preference",
    leisureTime: false,
    leisureDay: "",
    travelMethods: [] as string[],
    daywiseDestinations: "",
    mustInclude: "",
    avoid: "",
    feedbackPrompt: "",
  });

  // Sync editForm with incoming tripMetadata when NOT actively editing
  useEffect(() => {
    if (isEditingRequirements || !tripMetadata) return;

    let startDateStr = "";
    if (tripMetadata.startDate) {
      try {
        const d = tripMetadata.startDate instanceof Date ? tripMetadata.startDate : new Date(tripMetadata.startDate);
        if (!isNaN(d.getTime())) startDateStr = format(d, "yyyy-MM-dd");
      } catch (e) {}
    }

    let endDateStr = "";
    if (tripMetadata.endDate) {
      try {
        const d = tripMetadata.endDate instanceof Date ? tripMetadata.endDate : new Date(tripMetadata.endDate);
        if (!isNaN(d.getTime())) endDateStr = format(d, "yyyy-MM-dd");
      } catch (e) {}
    }

    setEditForm({
      startingLocation: tripMetadata.startingLocation || "",
      destinations: tripMetadata.destinations || "",
      endingLocation: tripMetadata.endingLocation || "",
      startDate: startDateStr,
      endDate: endDateStr,
      tripType: tripMetadata.tripType || "relaxed",
      travelTimePreference: tripMetadata.travelTimePreference || "no_preference",
      leisureTime: !!tripMetadata.leisureTime,
      leisureDay: tripMetadata.leisureDay !== undefined && tripMetadata.leisureDay !== null ? String(tripMetadata.leisureDay) : "",
      travelMethods: Array.isArray(tripMetadata.travelMethods) ? tripMetadata.travelMethods : [],
      daywiseDestinations: tripMetadata.daywiseDestinations || "",
      mustInclude: tripMetadata.mustInclude || "",
      avoid: tripMetadata.avoid || "",
      feedbackPrompt: "",
    });
  }, [tripMetadata, isEditingRequirements]);

  if (!itinerary || !itinerary.itinerary || itinerary.itinerary.length === 0) return null;

  const normalizedStatus = normalizeItineraryStatus(selectedStatus);
  const statusOption = itineraryStatuses.find(
    opt => normalizeItineraryStatus(opt.value) === normalizedStatus
  );

  const toggleTravelMethod = (method: string) => {
    setEditForm(prev => {
      const exists = prev.travelMethods.includes(method);
      return {
        ...prev,
        travelMethods: exists
          ? prev.travelMethods.filter(m => m !== method)
          : [...prev.travelMethods, method]
      };
    });
  };

  const MAX_WORDS = 25;
  const getWordCount = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

  const quickPromptWordCount = getWordCount(quickPrompt);
  const isQuickPromptOverLimit = quickPromptWordCount > MAX_WORDS;

  const feedbackPromptWordCount = getWordCount(editForm.feedbackPrompt);
  const isFeedbackPromptOverLimit = feedbackPromptWordCount > MAX_WORDS;

  const handleQuickRegenerate = async () => {
    if (!onRegenerateItinerary) return;
    if (!quickPrompt.trim()) {
      toast({
        variant: "destructive",
        title: "Prompt Required",
        description: "Please enter instructions for AI to regenerate the itinerary.",
      });
      return;
    }
    if (isQuickPromptOverLimit) {
      toast({
        variant: "destructive",
        title: "Prompt Too Long",
        description: `Please keep instructions under ${MAX_WORDS} words (currently ${quickPromptWordCount} words).`,
      });
      return;
    }
    await onRegenerateItinerary(tripMetadata || {}, quickPrompt.trim());
    setQuickPrompt("");
  };

  const handleSaveEditForm = async (shouldRegenerate: boolean) => {
    if (!editForm.startingLocation.trim()) {
      toast({ variant: "destructive", title: "Missing Starting Location", description: "Starting location is required." });
      return;
    }
    if (!editForm.destinations.trim()) {
      toast({ variant: "destructive", title: "Missing Destinations", description: "At least one destination is required." });
      return;
    }
    if (!editForm.startDate || !editForm.endDate) {
      toast({ variant: "destructive", title: "Missing Dates", description: "Please specify both start date and end date." });
      return;
    }

    const sDate = new Date(`${editForm.startDate}T00:00:00`);
    const eDate = new Date(`${editForm.endDate}T00:00:00`);

    if (isNaN(sDate.getTime()) || isNaN(eDate.getTime())) {
      toast({ variant: "destructive", title: "Invalid Dates", description: "Please enter valid start and end dates." });
      return;
    }

    if (eDate <= sDate) {
      toast({ variant: "destructive", title: "Invalid Dates", description: "End date must be strictly after start date." });
      return;
    }

    if (shouldRegenerate && isFeedbackPromptOverLimit) {
      toast({
        variant: "destructive",
        title: "Prompt Too Long",
        description: `Regeneration instructions cannot exceed ${MAX_WORDS} words (currently ${feedbackPromptWordCount} words).`,
      });
      return;
    }

    const updatedMetadata: TripMetadata = {
      ...tripMetadata,
      startingLocation: editForm.startingLocation.trim(),
      destinations: editForm.destinations.trim(),
      endingLocation: editForm.endingLocation.trim() || editForm.startingLocation.trim(),
      startDate: sDate,
      endDate: eDate,
      tripType: editForm.tripType as any,
      travelTimePreference: editForm.travelTimePreference as any,
      leisureTime: editForm.leisureTime,
      leisureDay: editForm.leisureTime && editForm.leisureDay ? Number(editForm.leisureDay) : undefined,
      travelMethods: editForm.travelMethods,
      daywiseDestinations: editForm.daywiseDestinations.trim(),
      mustInclude: editForm.mustInclude.trim(),
      avoid: editForm.avoid.trim(),
    };

    if (shouldRegenerate && onRegenerateItinerary) {
      await onRegenerateItinerary(updatedMetadata, editForm.feedbackPrompt.trim() || undefined);
      setIsEditingRequirements(false);
    } else if (onUpdateTripMetadata) {
      await onUpdateTripMetadata(updatedMetadata);
      setIsEditingRequirements(false);
    }
  };

  // Helper for duration calculation preview
  const getDurationText = (startStr: string, endStr: string) => {
    if (!startStr || !endStr) return null;
    const s = new Date(`${startStr}T00:00:00`);
    const e = new Date(`${endStr}T00:00:00`);
    if (isNaN(s.getTime()) || isNaN(e.getTime()) || e <= s) return null;
    const nights = Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24));
    return `${nights + 1} Days / ${nights} Nights`;
  };

  return (
    <div className={"w-full space-y-3 sm:space-y-4"}>
      
      {/* Journey Summary */}
      <div className={cn(
        "liquid-glass relative rounded-xl sm:rounded-2xl p-3 shadow-xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 sm:gap-4 border border-slate-300/60 dark:border-slate-300/60 dark:border-white/5 overflow-hidden",
        summaryOnly ? "mb-0 min-[761px]:mb-3 sm:min-[761px]:mb-4" : "mb-3 sm:mb-4"
      )}>
        {/* Status Badge - Top Right */}
        <div className="absolute top-0 right-0">
          <div className={cn(
            "px-3 py-1 rounded-bl-xl border-l border-b border-slate-300/60 dark:border-slate-300/60 dark:border-white/5 flex items-center gap-2",
            statusOption?.metadata?.color === 'purple' && "bg-purple-500/10",
            statusOption?.metadata?.color === 'pink' && "bg-zinc-500/10",
            statusOption?.metadata?.color === 'blue' && "bg-blue-500/10",
            statusOption?.metadata?.color === 'green' && "bg-emerald-500/10",
            statusOption?.metadata?.color === 'amber' && "bg-amber-500/10",
            statusOption?.metadata?.color === 'red' && "bg-rose-500/10",
            !statusOption && "bg-slate-200 dark:bg-slate-100/50 dark:bg-white/5"
          )}>
            <div className={cn(
              "w-1.5 h-1.5 rounded-full shadow-[0_0_8px_rgba(0,0,0,0.5)]",
              statusOption?.metadata?.color === 'purple' && "bg-purple-400 shadow-purple-400/20",
              statusOption?.metadata?.color === 'pink' && "bg-zinc-400 shadow-zinc-400/20",
              statusOption?.metadata?.color === 'blue' && "bg-blue-400 shadow-blue-400/20",
              statusOption?.metadata?.color === 'green' && "bg-emerald-600 dark:bg-emerald-400 shadow-emerald-500/20",
              statusOption?.metadata?.color === 'amber' && "bg-amber-400 shadow-amber-500/20",
              statusOption?.metadata?.color === 'red' && "bg-rose-400 shadow-rose-500/20",
              !statusOption && (
                normalizedStatus === 'draft' ? "bg-sky-400 shadow-sky-400/20" :
                normalizedStatus === 'proposed' ? "bg-amber-400 shadow-amber-400/20" :
                normalizedStatus === 'sent' ? "bg-purple-400 shadow-purple-400/20" :
                normalizedStatus === 'booked' ? "bg-emerald-600 dark:bg-emerald-400 shadow-emerald-500/20" :
                normalizedStatus === 'rejected' ? "bg-rose-400 shadow-rose-500/20" :
                normalizedStatus === 'completed' ? "bg-teal-400 shadow-teal-500/20" :
                "bg-slate-400 dark:bg-zinc-500"
              )
            )} />
            <span className={cn(
              "text-[9px] font-black uppercase tracking-widest leading-none",
              statusOption?.metadata?.color === 'purple' && "text-purple-400",
              statusOption?.metadata?.color === 'pink' && "text-slate-600 dark:text-zinc-400",
              statusOption?.metadata?.color === 'blue' && "text-blue-400",
              statusOption?.metadata?.color === 'green' && "text-emerald-600 dark:text-emerald-400",
              statusOption?.metadata?.color === 'amber' && "text-amber-400",
              statusOption?.metadata?.color === 'red' && "text-rose-400",
              !statusOption && (
                normalizedStatus === 'draft' ? "text-sky-600 dark:text-sky-400" :
                normalizedStatus === 'proposed' ? "text-amber-600 dark:text-amber-400" :
                normalizedStatus === 'sent' ? "text-purple-600 dark:text-purple-400" :
                normalizedStatus === 'booked' ? "text-emerald-700 dark:text-emerald-400" :
                normalizedStatus === 'rejected' ? "text-rose-500 dark:text-rose-400" :
                normalizedStatus === 'completed' ? "text-teal-600 dark:text-teal-400" :
                "text-slate-500 dark:text-zinc-500"
              )
            )}>
              {getUnifiedStatusLabel(selectedStatus, itineraryStatuses)}
            </span>
          </div>
        </div>

        <div className="w-full sm:w-auto">
          <h3 className="text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-500 mb-2 block pr-24 sm:pr-28">Journey Summary</h3>
          <div className="flex flex-wrap gap-3 sm:gap-4 md:gap-8">
            <div className="flex flex-col min-w-0 max-w-[200px] sm:max-w-[240px]">
              <span className="text-[9px] font-black text-primary uppercase tracking-widest mb-0.5">Focus</span>
              <span className="text-slate-900 dark:text-white text-xs font-bold leading-none truncate" title={displayTitle}>{displayTitle}</span>
            </div>
            <div className="flex flex-col">
              <span className="text-[9px] font-black text-primary/80 uppercase tracking-widest mb-0.5">Duration</span>
              <span className="text-slate-900 dark:text-white text-xs font-bold leading-none">
                {itinerary.itinerary.length} Days / {Math.max(0, itinerary.itinerary.length - 1)} Nights
              </span>
            </div>
            {finalTotal !== undefined && finalTotal !== 0 && (
              <div className="flex flex-col">
                <span className="text-[9px] font-black text-primary/80 uppercase tracking-widest mb-0.5">Total Cost</span>
                <span className="text-slate-900 dark:text-white text-xs font-bold leading-none whitespace-nowrap">
                  {finalTotal < 0
                    ? `\u2011${currencySymbol}${Math.abs(Math.round(finalTotal)).toLocaleString('en-IN')}`
                    : `${currencySymbol}${Math.round(finalTotal).toLocaleString('en-IN')}`}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className={cn(
        "space-y-3 sm:space-y-4",
        summaryOnly && "hidden min-[761px]:block"
      )}>
      {/* Trip Requirements Section */}
      <div className={cn(
        "liquid-glass p-3.5 rounded-2xl space-y-3 transition-all duration-300 border",
        isEditingRequirements 
          ? "border-primary/40 bg-white/95 dark:bg-obsidian-dark/95 shadow-[0_0_25px_rgba(255,92,51,0.12)]" 
          : "border-slate-300/60 dark:border-slate-300/60 dark:border-white/5 bg-white/80 dark:bg-obsidian-dark/80"
      )}>
        {/* Accordion / Header Bar */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setIsInputsOpen(!isInputsOpen)}
            className="flex items-center gap-2 text-slate-900 dark:text-white hover:text-primary transition-colors focus:outline-none min-w-0"
          >
            <Sliders className="w-4 h-4 text-primary shrink-0" />
            <h4 className="font-extrabold text-sm tracking-tight truncate">
              Trip Requirements
            </h4>
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            {isEditingRequirements ? (
              <span className="px-2 py-0.5 text-[9px] rounded-md bg-amber-500/10 border border-amber-500/20 text-amber-400 font-bold uppercase tracking-wider">
                Editing
              </span>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setIsEditingRequirements(true);
                  setIsInputsOpen(true);
                }}
                className="px-2 py-1 text-[10px] font-bold rounded-lg bg-slate-50 dark:bg-slate-100/50 dark:bg-white/5 border border-slate-300/60 dark:border-slate-300/60 dark:border-white/10 hover:bg-primary/20 hover:text-primary-800 dark:hover:text-white hover:border-primary/40 text-primary transition-all flex items-center gap-1 cursor-pointer"
                title="Edit Trip Requirements"
              >
                <Edit3 className="w-3 h-3" />
                <span>Edit</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsInputsOpen(!isInputsOpen)}
              className="p-1 text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              <ChevronDown 
                className="w-4 h-4 transition-transform duration-300"
                style={{ transform: isInputsOpen ? 'rotate(180deg)' : 'none' }}
              />
            </button>
          </div>
        </div>

        {/* Content Body */}
        {isInputsOpen && (
          <div className="pt-2 border-t border-slate-300/60 dark:border-white/5 space-y-3.5 text-xs animate-in fade-in slide-in-from-top-2 duration-300">
            
            {/* EDIT MODE FORM */}
            {isEditingRequirements ? (
              <div className="space-y-4 max-h-[520px] overflow-y-auto pr-2 border-b border-slate-300/60 dark:border-white/5 pb-2">
                
                {/* Route Locations */}
                <div className="space-y-2 bg-white/[0.02] p-2.5 rounded-xl border border-slate-300/60 dark:border-white/5">
                  <span className="text-[9px] text-primary font-black uppercase tracking-widest flex items-center gap-1">
                    <MapPin className="w-3 h-3" /> Route & Locations
                  </span>
                  
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="text-[9px] text-slate-600 dark:text-zinc-400 font-bold block mb-1">Starting From *</label>
                      <input
                        type="text"
                        value={editForm.startingLocation}
                        onChange={(e) => setEditForm(prev => ({ ...prev, startingLocation: e.target.value }))}
                        placeholder="e.g. Mumbai"
                        className="w-full bg-slate-50 dark:bg-slate-100/50 dark:bg-white/5 border border-slate-300/60 dark:border-slate-300/60 dark:border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-600 focus:outline-none focus:border-primary"
                      />
                    </div>
                    <div>
                      <label className="text-[9px] text-slate-600 dark:text-zinc-400 font-bold block mb-1">Destinations *</label>
                      <input
                        type="text"
                        value={editForm.destinations}
                        onChange={(e) => setEditForm(prev => ({ ...prev, destinations: e.target.value }))}
                        placeholder="e.g. Bali, Ubud, Seminyak"
                        className="w-full bg-slate-50 dark:bg-slate-100/50 dark:bg-white/5 border border-slate-300/60 dark:border-slate-300/60 dark:border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-600 focus:outline-none focus:border-primary"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-[9px] text-slate-600 dark:text-zinc-400 font-bold block mb-1">Ending Location (Optional)</label>
                    <input
                      type="text"
                      value={editForm.endingLocation}
                      onChange={(e) => setEditForm(prev => ({ ...prev, endingLocation: e.target.value }))}
                      placeholder="e.g. Denpasar (defaults to starting location)"
                      className="w-full bg-slate-50 dark:bg-slate-100/50 dark:bg-white/5 border border-slate-300/60 dark:border-slate-300/60 dark:border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-600 focus:outline-none focus:border-primary"
                    />
                  </div>
                </div>

                {/* Dates & Duration */}
                <div className="space-y-2 bg-white/[0.02] p-2.5 rounded-xl border border-slate-300/60 dark:border-white/5">
                  <div className="flex items-center justify-between">
                    <span className="text-[9px] text-primary font-black uppercase tracking-widest flex items-center gap-1">
                      <Calendar className="w-3 h-3" /> Dates & Duration
                    </span>
                    {getDurationText(editForm.startDate, editForm.endDate) && (
                      <span className="text-[9px] font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-full border border-primary/20">
                        {getDurationText(editForm.startDate, editForm.endDate)}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-2">
                    <div>
                      <label className="text-[9px] text-slate-600 dark:text-zinc-400 font-bold block mb-1">Start Date *</label>
                      <GlassDatePicker
                        value={editForm.startDate}
                        onChange={(v) => setEditForm(prev => ({ ...prev, startDate: v }))}
                        maxDate={editForm.endDate || undefined}
                        placeholder="Start date"
                        displayFormat="MMM dd, yyyy"
                        iconClassName="h-3.5 w-3.5 text-slate-500 dark:text-zinc-400 opacity-100"
                        className="w-full h-8 bg-slate-50 dark:bg-white/5 border border-slate-300/60 dark:border-white/10 rounded-lg px-2 text-xs text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-white/10"
                      />
                    </div>
                    <div>
                      <label className="text-[9px] text-slate-600 dark:text-zinc-400 font-bold block mb-1">End Date *</label>
                      <GlassDatePicker
                        value={editForm.endDate}
                        onChange={(v) => setEditForm(prev => ({ ...prev, endDate: v }))}
                        minDate={editForm.startDate || undefined}
                        placeholder="End date"
                        displayFormat="MMM dd, yyyy"
                        iconClassName="h-3.5 w-3.5 text-slate-500 dark:text-zinc-400 opacity-100"
                        className="w-full h-8 bg-slate-50 dark:bg-white/5 border border-slate-300/60 dark:border-white/10 rounded-lg px-2 text-xs text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-white/10"
                      />
                    </div>
                  </div>
                </div>

                {/* Trip Style & Preferences */}
                <div className="space-y-2.5 bg-white/[0.02] p-2.5 rounded-xl border border-slate-300/60 dark:border-white/5">
                  <span className="text-[9px] text-primary font-black uppercase tracking-widest flex items-center gap-1">
                    <Compass className="w-3 h-3" /> Trip Preferences
                  </span>

                  {/* Trip Style */}
                  <div>
                    <label className="text-[9px] text-slate-600 dark:text-zinc-400 font-bold block mb-1.5">Travel Style</label>
                    <div className="flex flex-wrap gap-1.5">
                      {TRIP_STYLES.map(style => (
                        <button
                          key={style.id}
                          type="button"
                          onClick={() => setEditForm(prev => ({ ...prev, tripType: style.id }))}
                          className={cn(
                            "px-2.5 py-1 rounded-md text-[10px] font-bold transition-all cursor-pointer",
                            editForm.tripType === style.id
                              ? "bg-primary text-white shadow-md shadow-primary/20"
                              : "bg-slate-50 dark:bg-slate-100/50 dark:bg-white/5 border border-slate-300/60 dark:border-slate-300/60 dark:border-white/10 text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-white/10"
                          )}
                        >
                          {style.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Timing Preference */}
                  <div>
                    <label className="text-[9px] text-slate-600 dark:text-zinc-400 font-bold block mb-1.5">Travel Timing</label>
                    <div className="flex flex-wrap gap-1.5">
                      {TIMING_PREFS.map(t => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setEditForm(prev => ({ ...prev, travelTimePreference: t.id }))}
                          className={cn(
                            "px-2.5 py-1 rounded-md text-[10px] font-bold transition-all cursor-pointer",
                            editForm.travelTimePreference === t.id
                              ? "bg-purple-600 text-white shadow-md shadow-purple-600/20"
                              : "bg-slate-50 dark:bg-slate-100/50 dark:bg-white/5 border border-slate-300/60 dark:border-slate-300/60 dark:border-white/10 text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-white/10"
                          )}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Leisure Day */}
                  <div className="flex items-center gap-3 pt-1">
                    <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-800 dark:text-zinc-300">
                      <input
                        type="checkbox"
                        checked={editForm.leisureTime}
                        onChange={(e) => setEditForm(prev => ({ ...prev, leisureTime: e.target.checked }))}
                        className="rounded border-slate-300/60 dark:border-white/10 bg-slate-100/50 dark:bg-white/5 text-primary focus:ring-0"
                      />
                      <span>Include Leisure Day</span>
                    </label>

                    {editForm.leisureTime && (
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] text-slate-600 dark:text-zinc-400 font-bold">On Day:</span>
                        <input
                          type="number"
                          min={1}
                          max={30}
                          value={editForm.leisureDay}
                          onChange={(e) => setEditForm(prev => ({ ...prev, leisureDay: e.target.value }))}
                          placeholder="e.g. 3"
                          className="w-14 bg-slate-50 dark:bg-white/5 border border-slate-300/60 dark:border-white/10 rounded-md px-2 py-0.5 text-xs text-slate-900 dark:text-white text-center focus:outline-none focus:border-primary"
                        />
                      </div>
                    )}
                  </div>

                  {/* Travel Methods */}
                  <div>
                    <label className="text-[9px] text-slate-600 dark:text-zinc-400 font-bold block mb-1.5">Travel Methods</label>
                    <div className="flex flex-wrap gap-1.5">
                      {ALL_TRAVEL_METHODS.map(method => {
                        const isSelected = editForm.travelMethods.includes(method);
                        return (
                          <button
                            key={method}
                            type="button"
                            onClick={() => toggleTravelMethod(method)}
                            className={cn(
                              "px-2.5 py-1 rounded-md text-[10px] font-bold transition-all cursor-pointer flex items-center gap-1",
                              isSelected
                                ? "bg-emerald-600 text-white shadow-md shadow-emerald-600/20"
                                : "bg-slate-50 dark:bg-slate-100/50 dark:bg-white/5 border border-slate-300/60 dark:border-slate-300/60 dark:border-white/10 text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-white/10"
                            )}
                          >
                            {isSelected && <Check className="w-2.5 h-2.5" />}
                            <span>{method}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Custom Daywise Plan */}
                <div className="space-y-1">
                  <label className="text-[9px] text-slate-600 dark:text-zinc-400 font-bold block">Custom Daywise Plan (Optional)</label>
                  <textarea
                    rows={2}
                    value={editForm.daywiseDestinations}
                    onChange={(e) => setEditForm(prev => ({ ...prev, daywiseDestinations: e.target.value }))}
                    placeholder="e.g. Day 1: Kuta beach sunset, Day 2-3: Ubud waterfalls, Day 4: Nusa Penida tour"
                    className="w-full bg-slate-50 dark:bg-slate-100/50 dark:bg-white/5 border border-slate-300/60 dark:border-slate-300/60 dark:border-white/10 rounded-lg p-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-600 focus:outline-none focus:border-primary resize-none"
                  />
                </div>

                {/* Constraints */}
                <div className="space-y-2">
                  <div>
                    <label className="text-[9px] text-emerald-600 dark:text-emerald-400 font-bold block mb-1 uppercase tracking-wider">Must Include Notes</label>
                    <textarea
                      rows={2}
                      value={editForm.mustInclude}
                      onChange={(e) => setEditForm(prev => ({ ...prev, mustInclude: e.target.value }))}
                      placeholder="e.g. Beachfront villa stay, Candlelight dinner, Scuba diving"
                      className="w-full bg-emerald-500/5 border border-emerald-500/20 rounded-lg p-2 text-xs text-slate-900 dark:text-zinc-200 placeholder:text-slate-400 dark:placeholder:text-zinc-600 focus:outline-none focus:border-emerald-500/50 resize-none"
                    />
                  </div>

                  <div>
                    <label className="text-[9px] text-rose-600 dark:text-rose-400 font-bold block mb-1 uppercase tracking-wider">Must Exclude / Avoid</label>
                    <textarea
                      rows={2}
                      value={editForm.avoid}
                      onChange={(e) => setEditForm(prev => ({ ...prev, avoid: e.target.value }))}
                      placeholder="e.g. Long boat rides, Pork/non-halal food, Strenuous trekking"
                      className="w-full bg-rose-500/5 border border-rose-500/20 rounded-lg p-2 text-xs text-slate-900 dark:text-zinc-200 placeholder:text-slate-400 dark:placeholder:text-zinc-600 focus:outline-none focus:border-rose-500/50 resize-none"
                    />
                  </div>
                </div>

                {/* AI Regeneration Custom Prompt Instructions */}
                <div className="p-2.5 rounded-xl bg-gradient-to-r from-purple-100/60 to-indigo-100/60 dark:from-purple-900/20 dark:to-indigo-900/20 border border-purple-400/40 dark:border-purple-500/30 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[9px] text-purple-600 dark:text-purple-300 font-black uppercase tracking-widest flex items-center gap-1">
                      <Sliders className="w-3 h-3 text-amber-500 dark:text-amber-300" /> AI Regeneration Instructions
                    </label>
                    <span className={cn(
                      "text-[10px] font-semibold",
                      isFeedbackPromptOverLimit ? "text-red-400" : "text-slate-600 dark:text-zinc-400"
                    )}>
                      {feedbackPromptWordCount} / {MAX_WORDS} words
                    </span>
                  </div>
                  <textarea
                    rows={2}
                    value={editForm.feedbackPrompt}
                    onChange={(e) => setEditForm(prev => ({ ...prev, feedbackPrompt: e.target.value }))}
                    placeholder="Specific requests for AI generation (e.g. 'Replace seafood spots with vegetarian cafes' or 'Focus Day 3 on water activities')..."
                    className={cn(
                      "w-full bg-white/80 dark:bg-black/40 border rounded-lg p-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-purple-300/40 focus:outline-none resize-none transition-colors",
                      isFeedbackPromptOverLimit ? "border-red-500/60 focus:border-red-500" : "border-purple-500/20 focus:border-purple-400"
                    )}
                  />
                  {isFeedbackPromptOverLimit && (
                    <p className="text-[10px] text-red-400 font-medium">
                      Prompt is too long (limit: {MAX_WORDS} words)
                    </p>
                  )}
                </div>

                {/* Form Action Controls */}
                <div className="pt-2 border-t border-slate-300/60 dark:border-white/10 flex flex-col sm:flex-row items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setIsEditingRequirements(false)}
                    className="w-full sm:w-auto px-3 py-1.5 rounded-lg border border-slate-300 dark:border-white/10 text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 font-semibold text-xs transition-colors flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" /> Cancel
                  </button>

                  <div className="w-full sm:w-auto flex items-center gap-2">
                    {onUpdateTripMetadata && (
                      <button
                        type="button"
                        onClick={() => handleSaveEditForm(false)}
                        className="w-full sm:w-auto px-3 py-1.5 rounded-lg border border-slate-300 dark:border-white/10 bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-700 dark:text-white font-semibold text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5 text-slate-600 dark:text-zinc-300" /> Save Only
                      </button>
                    )}

                    {onRegenerateItinerary && (
                      <Button
                        type="button"
                        disabled={isGenerating || isFeedbackPromptOverLimit}
                        onClick={() => handleSaveEditForm(true)}
                        className="w-full sm:w-auto bg-gradient-to-r from-purple-600 via-indigo-600 to-primary text-white font-bold px-4 py-1.5 h-auto rounded-lg border border-purple-400/40 shadow-md shadow-purple-900/40 hover:shadow-purple-500/30 transition-all flex items-center justify-center gap-2 text-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {isGenerating ? (
                          <>
                            <MorphingSquare className="w-3.5 h-3.5 text-white" />
                            <span>Regenerating...</span>
                          </>
                        ) : (
                          <>
                            <RefreshCw className="w-3.5 h-3.5 text-amber-300" />
                            <span>Save & Regenerate</span>
                          </>
                        )}
                      </Button>
                    )}
                  </div>
                </div>

              </div>
            ) : (
              /* VIEW MODE DISPLAY */
              <>
                {/* Route Locations */}
                <div className="space-y-2">
                  <div className="flex gap-2">
                    <MapPin className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
                    <div className="space-y-2 w-full">
                      <div>
                        <span className="text-[9px] text-zinc-500 font-bold uppercase tracking-widest block">Starting Location</span>
                        <span className="text-slate-900 dark:text-zinc-200 font-semibold">{tripMetadata.startingLocation || "—"}</span>
                      </div>
                      <div>
                        <span className="text-[9px] text-zinc-500 font-bold uppercase tracking-widest block">Destinations</span>
                        <span className="text-slate-900 dark:text-zinc-200 font-semibold">{tripMetadata.destinations || "—"}</span>
                      </div>
                      {tripMetadata.endingLocation && (
                        <div>
                          <span className="text-[9px] text-zinc-500 font-bold uppercase tracking-widest block">Ending Location</span>
                          <span className="text-slate-900 dark:text-zinc-200 font-semibold">{tripMetadata.endingLocation}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Dates & Duration */}
                {(tripMetadata.startDate || tripMetadata.endDate) && (
                  <div className="flex gap-2 border-t border-white/[0.03] pt-2">
                    <Calendar className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
                    <div className="space-y-1 w-full">
                      <div>
                        <span className="text-[9px] text-zinc-500 font-bold uppercase tracking-widest block">Dates</span>
                        <span className="text-slate-900 dark:text-zinc-200 font-semibold">
                          {tripMetadata.startDate ? format(new Date(tripMetadata.startDate), "eee, MMM dd, yyyy") : "—"}
                          <span className="text-zinc-500 px-1 font-bold">to</span>
                          {tripMetadata.endDate ? format(new Date(tripMetadata.endDate), "eee, MMM dd, yyyy") : "—"}
                        </span>
                      </div>
                      {(() => {
                        if (!tripMetadata.startDate || !tripMetadata.endDate) return null;
                        const s = new Date(tripMetadata.startDate);
                        const e = new Date(tripMetadata.endDate);
                        if (isNaN(s.getTime()) || isNaN(e.getTime()) || e <= s) return null;
                        const nights = Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24));
                        const days = nights + 1;
                        return (
                          <div className="mt-1">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-primary/10 border border-primary/20 text-primary text-[10px] font-bold">
                              {days} Days / {nights} Nights
                            </span>
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                )}

                {/* Trip Preferences */}
                <div className="flex gap-2 border-t border-white/[0.03] pt-2">
                  <Compass className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
                  <div className="space-y-2 w-full">
                    <span className="text-[9px] text-zinc-500 font-bold uppercase tracking-widest block">Preferences</span>
                    <div className="flex flex-wrap gap-2">
                      {tripMetadata.tripType && (
                        <div className="flex items-center gap-2 px-2.5 py-1 rounded-md bg-slate-50 dark:bg-slate-100/50 dark:bg-white/5 border border-slate-300/60 dark:border-slate-300/60 dark:border-white/10 hover:bg-white/10 transition-colors">
                          <span className="text-primary/70 font-black uppercase tracking-widest text-[8px]">Style</span>
                          <span className="text-slate-900 dark:text-white font-bold capitalize text-[10px]">{tripMetadata.tripType}</span>
                        </div>
                      )}
                      {tripMetadata.travelTimePreference && tripMetadata.travelTimePreference !== "no_preference" && (
                        <div className="flex items-center gap-2 px-2.5 py-1 rounded-md bg-slate-50 dark:bg-slate-100/50 dark:bg-white/5 border border-slate-300/60 dark:border-slate-300/60 dark:border-white/10 hover:bg-white/10 transition-colors">
                          <span className="text-primary/70 font-black uppercase tracking-widest text-[8px]">Timing</span>
                          <span className="text-slate-900 dark:text-white font-bold capitalize text-[10px]">{tripMetadata.travelTimePreference.replace(/_/g, ' ')}</span>
                        </div>
                      )}
                      {tripMetadata.leisureTime && (
                        <div className="flex items-center gap-2 px-2.5 py-1 rounded-md bg-slate-50 dark:bg-slate-100/50 dark:bg-white/5 border border-slate-300/60 dark:border-slate-300/60 dark:border-white/10 hover:bg-white/10 transition-colors">
                          <span className="text-primary/70 font-black uppercase tracking-widest text-[8px]">Leisure</span>
                          <span className="text-slate-900 dark:text-white font-bold text-[10px]">Day {tripMetadata.leisureDay || "N/A"}</span>
                        </div>
                      )}
                    </div>
                    
                    {/* Travel Methods */}
                    {tripMetadata.travelMethods && tripMetadata.travelMethods.length > 0 && (
                      <div className="space-y-1">
                        <span className="text-[8px] text-zinc-500 font-bold uppercase tracking-wider block">Travel Methods</span>
                        <div className="flex flex-wrap gap-1">
                          {tripMetadata.travelMethods.map((method: string, i: number) => (
                            <span key={i} className="px-2 py-0.5 rounded bg-slate-50 dark:bg-slate-100/50 dark:bg-white/5 border border-slate-300/60 dark:border-slate-300/60 dark:border-white/10 text-[9px] font-semibold text-slate-800 dark:text-zinc-300">
                              {method}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Daywise plan if custom */}
                {tripMetadata.daywiseDestinations && (
                  <div className="flex gap-2 border-t border-white/[0.03] pt-2">
                    <Sliders className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
                    <div className="space-y-0.5 w-full">
                      <span className="text-[9px] text-zinc-500 font-bold uppercase tracking-widest block font-sans">Custom Daywise Plan</span>
                      <p className="text-slate-800 dark:text-zinc-300 text-[10px] leading-relaxed bg-slate-100/50 dark:bg-white/5 border border-slate-300/60 dark:border-white/5 rounded-lg p-2 mt-1">
                        {tripMetadata.daywiseDestinations}
                      </p>
                    </div>
                  </div>
                )}

                {/* Constraints */}
                {(tripMetadata.mustInclude || tripMetadata.avoid) && (
                  <div className="flex gap-2 border-t border-white/[0.03] pt-2">
                    <ListChecks className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
                    <div className="space-y-2 w-full">
                      <span className="text-[9px] text-zinc-500 font-bold uppercase tracking-widest block">Constraints</span>
                      {tripMetadata.mustInclude && (
                        <div className="bg-emerald-500/5 border border-emerald-500/10 rounded-lg px-2.5 py-1.5">
                          <span className="text-emerald-600 dark:text-emerald-400 font-bold block mb-0.5 uppercase tracking-widest text-[8px]">Must Include</span>
                          <span className="text-slate-800 dark:text-zinc-300 leading-normal text-[10px]">{tripMetadata.mustInclude}</span>
                        </div>
                      )}
                      {tripMetadata.avoid && (
                        <div className="bg-rose-500/5 border border-rose-500/10 rounded-lg px-2.5 py-1.5">
                          <span className="text-rose-400 font-bold block mb-0.5 uppercase tracking-widest text-[8px]">Must Exclude (Avoid)</span>
                          <span className="text-slate-800 dark:text-zinc-300 leading-normal text-[10px]">{tripMetadata.avoid}</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Quick AI Regeneration Box in View Mode */}
                {onRegenerateItinerary && (
                  <div className="pt-3 border-t border-slate-300/60 dark:border-white/10 space-y-2">
                    <div className="space-y-1">
                      <div className="relative flex items-center">
                        <input
                          type="text"
                          value={quickPrompt}
                          onChange={(e) => setQuickPrompt(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !isGenerating && !isQuickPromptOverLimit) handleQuickRegenerate();
                          }}
                          placeholder="Ask AI to refine (e.g. Add Day 2 beach club)..."
                          className={cn(
                            "w-full bg-slate-100/50 dark:bg-white/5 border rounded-xl px-3 py-2 pr-9 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none transition-colors",
                            isQuickPromptOverLimit ? "border-red-500/60 focus:border-red-500" : "border-slate-300/60 dark:border-white/10 focus:border-purple-500/50"
                          )}
                        />
                        <MessageSquare className="w-3.5 h-3.5 text-zinc-500 absolute right-3 pointer-events-none" />
                      </div>
                      
                      {quickPrompt.trim().length > 0 && (
                        <div className="flex justify-between items-center text-[10px] px-1">
                          <span className={cn(
                            "font-semibold",
                            isQuickPromptOverLimit ? "text-red-400" : "text-slate-600 dark:text-zinc-400"
                          )}>
                            {quickPromptWordCount} / {MAX_WORDS} words
                          </span>
                          {isQuickPromptOverLimit && (
                            <span className="text-red-400 font-medium">Prompt is too long (limit: {MAX_WORDS} words)</span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex gap-2">
                      <Button
                        type="button"
                        disabled={isGenerating || isQuickPromptOverLimit}
                        onClick={handleQuickRegenerate}
                        className="w-full bg-gradient-to-r from-purple-600 via-indigo-600 to-primary text-slate-900 dark:text-white font-bold py-2 h-auto rounded-xl border border-purple-400/30 shadow-lg shadow-purple-900/30 hover:shadow-purple-500/20 transition-all flex items-center justify-center gap-2 text-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {isGenerating ? (
                          <>
                            <MorphingSquare className="w-3.5 h-3.5 text-white" />
                            <span>Regenerating Itinerary...</span>
                          </>
                        ) : (
                          <>
                            <RefreshCw className="w-3.5 h-3.5 text-amber-300" />
                            <span>Regenerate Itinerary</span>
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                )}
              </>
            )}

          </div>
        )}
      </div>

      {/* Client Details */}
      <div className="liquid-glass p-4 rounded-2xl">
        <div className="flex items-center justify-between mb-4">
          <h5 className="text-[9px] font-black text-primary uppercase tracking-[0.3em]">Client Details</h5>
          {onOpenAddClient && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onOpenAddClient}
              className="h-6 text-[10px] text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 hover:bg-slate-100 dark:hover:bg-white/5 px-2 rounded-md font-semibold gap-1"
            >
              <Plus className="w-3 h-3" />
              <span>Add Client</span>
            </Button>
          )}
        </div>
        {(() => {
          const selectedClient = clients.find(c => c.id === selectedClientId);
          if (!selectedClient) {
            return (
              <div className="flex flex-col items-center justify-center py-4 text-center">
                <div className="w-10 h-10 rounded-full bg-slate-100/80 dark:bg-white/5 flex items-center justify-center mb-3">
                  <PersonOff className="w-[18px] h-[18px] text-slate-500 dark:text-zinc-500" />
                </div>
                <p className="text-[11px] font-bold text-slate-700 dark:text-zinc-400">No Client Assigned</p>
                <p className="text-[9px] text-slate-500 dark:text-zinc-500 mt-0.5 mb-3">Assign a client from the dropdown above or create a new client.</p>
                {onOpenAddClient && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={onOpenAddClient}
                    className="h-7 text-[10px] bg-slate-100/80 hover:bg-slate-200 border-slate-300/80 text-slate-700 hover:text-slate-900 dark:bg-white/5 dark:border-white/10 dark:text-zinc-300 dark:hover:text-white dark:hover:bg-white/10 rounded-lg gap-1.5 font-medium"
                  >
                    <Plus className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                    <span>Create New Client</span>
                  </Button>
                )}
              </div>
            );
          }
          const initials = selectedClient.name
            .split(' ')
            .map((n:string) => n.charAt(0))
            .join('')
            .toUpperCase()
            .slice(0, 2);
          const memberSince = new Date(selectedClient.created_at).getFullYear();
          const tagList = selectedClient.tags || [];
          const dietaryTag = tagList.find((t:string) => /vegan|vegetarian|halal|kosher|gluten|dietary|gf|non.?veg/i.test(t));
          const paceTag = tagList.find((t:string) => /relaxed|adventure|luxury|budget|fast|slow|moderate|pace/i.test(t));
          
          return (
            <>
              <div className="flex items-center gap-4 mb-4">
                <div className="relative">
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-primary/30 to-accent/30 ring-2 ring-primary/40 flex items-center justify-center text-sm font-black text-white">
                    {initials}
                  </div>
                </div>
                <div className="min-w-0">
                  <p className="font-extrabold text-slate-900 dark:text-white text-base truncate">{selectedClient.name}</p>
                  <p className="text-[9px] font-bold text-slate-500 uppercase tracking-tighter">
                    Client since {memberSince}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 mb-3">
                {selectedClient.email && (
                  <div className="p-3 rounded-xl border border-slate-300/60 dark:border-white/5 bg-slate-100/50 dark:bg-white/5 flex flex-col justify-center col-span-2">
                    <p className="text-[8px] text-slate-500 font-black uppercase tracking-widest mb-0.5">Email</p>
                    <p className="text-[10px] font-bold text-slate-900 dark:text-slate-300 truncate">{selectedClient.email}</p>
                  </div>
                )}
                {selectedClient.phone && (
                  <div className="p-3 rounded-xl border border-slate-300/60 dark:border-white/5 bg-slate-100/50 dark:bg-white/5 flex flex-col justify-center col-span-2">
                    <p className="text-[8px] text-slate-500 font-black uppercase tracking-widest mb-0.5">Phone</p>
                    <p className="text-[10px] font-bold text-slate-900 dark:text-slate-300">{selectedClient.phone}</p>
                  </div>
                )}
                <div className="p-3 rounded-xl border border-slate-300/60 dark:border-white/5 bg-slate-100/50 dark:bg-white/5 flex flex-col justify-center">
                  <p className="text-[8px] text-slate-500 font-black uppercase tracking-widest mb-0.5">Dietary</p>
                  <p className="text-[10px] font-bold text-tertiary">{dietaryTag || "—"}</p>
                </div>
                <div className="p-3 rounded-xl border border-slate-300/60 dark:border-white/5 bg-slate-100/50 dark:bg-white/5 flex flex-col justify-center">
                  <p className="text-[8px] text-slate-500 font-black uppercase tracking-widest mb-0.5">Pace</p>
                  <p className="text-[10px] font-bold text-tertiary">{paceTag || "—"}</p>
                </div>
              </div>
              {selectedClient.notes && (
                <div className="p-3 rounded-xl border border-slate-300/60 dark:border-white/5 bg-slate-100/50 dark:bg-white/5">
                  <p className="text-[8px] text-slate-500 font-black uppercase tracking-widest mb-1">Notes</p>
                  <p className="text-[10px] leading-relaxed text-slate-600 dark:text-slate-400 line-clamp-3">{selectedClient.notes}</p>
                </div>
              )}
              {tagList.length > 0 && (
                <div className="flex flex-wrap gap-1 mt-3">
                  {tagList.map((tag: string, i: number) => (
                    <span key={i} className="px-2 py-0.5 rounded-full bg-primary/10 border border-primary/20 text-[8px] font-bold text-primary uppercase tracking-wider">
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </>
          );
        })()}
      </div>
      </div>
    </div>
  );
});

export default TheLabSummaryPanel;



