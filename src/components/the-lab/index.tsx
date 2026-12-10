// Thin orchestrator shell for The Lab wiring hooks and components together (<150 lines)
"use client";

import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useForm } from "react-hook-form";
import { useSearchParams } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Sparkles, X, Zap, Eye, MapPin, Calendar, Users, DollarSign, Clock, CheckCircle2, MessageSquare, Compass } from "@/components/icons";
import UniqueLoading from "@/components/ui/morph-loading";
import { ShiningText } from "@/components/ui/shining-text";
import { cn } from "@/lib/utils";
import type { ClientEnquiryResponse } from "@/types/enquiry";

import { useAuth } from "@/contexts/auth-context";
import { createClient } from "@/lib/supabase/client";
import { updateItineraryStatus } from "@/lib/services/itinerary-status";
import { leadWorkflowToItineraryStatus } from "@/services/itinerary";
import { useClients } from "@/lib/hooks/use-clients";
import { useToast } from "@/hooks/use-toast";
import { ClientDialog } from "@/components/client-dialog";
import { formSchema, type TheLabFormValues, type ActiveLabTab, type TripMetadata } from "@/types/the-lab";
import { theLabSteps, loadingTexts } from "@/constants/the-lab";
import { useItineraryGeneration } from "@/hooks/the-lab/useItineraryGeneration";
import { useItineraryPersistence } from "@/hooks/the-lab/useItineraryPersistence";
import { useItinerarySave } from "@/hooks/the-lab/useItinerarySave";
import { useBaseCostCalculator } from "@/hooks/the-lab/useBaseCostCalculator";
import { formatTitleCase } from "@/components/pdf/utils";

import TheLabForm, { calculateCalendarDays } from "./TheLabForm";
import TheLabHeader from "./TheLabHeader";
import TheLabSidebar from "./TheLabSidebar";
import TheLabMobileTabs from "./TheLabMobileTabs";
import TheLabSummaryPanel from "./TheLabSummaryPanel";
import TheLabHero from "./TheLabHero";
import TheLabTabContent from "./TheLabTabContent";
import { TheLabPdfPreview } from "./TheLabPdfPreview";
import type { PdfPreviewEditorRef } from "@/components/pdf-preview-editor";
import type { PdfTheme } from "@/components/pdf-template";
import { PdfRenderOverlay } from "@/components/ui/pdf-render-overlay";

import { useLabStore } from "@/store/the-lab/labStore";
import { usePdfSync } from "@/hooks/the-lab/usePdfSync";

const EMPTY_ARRAY: any[] = [];
const EMPTY_OBJECT: any = {};

export default function TheLab() {
  const searchParams = useSearchParams();
  const itineraryIdFromUrl = searchParams.get('itineraryId');
  const queryFromUrl = searchParams.get('q');
  const enquiryIdFromUrl = searchParams.get('enquiry');

  const [activeLabTab, setActiveLabTabState] = useState<ActiveLabTab>(itineraryIdFromUrl ? 'itinerary' : 'new');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlTab = params.get("tab") as ActiveLabTab | null;
    const storedTab = localStorage.getItem("the_lab_active_tab") as ActiveLabTab | null;
    const validTabs: ActiveLabTab[] = ['new', 'itinerary', 'flights-hotels', 'inclusions', 'pricing', 'history'];

    if (urlTab && validTabs.includes(urlTab)) {
      setActiveLabTabState(urlTab);
    } else if (storedTab && validTabs.includes(storedTab)) {
      setActiveLabTabState(storedTab);
    }
  }, []);

  const setActiveLabTab = useCallback((tab: ActiveLabTab) => {
    activeLabTabRef.current = tab;
    setActiveLabTabState(tab);
    localStorage.setItem("the_lab_active_tab", tab);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", tab);
    window.history.replaceState({}, "", url.toString());
  }, []);

  const [enquiryBanner, setEnquiryBanner] = useState<{
    clientName: string;
    responseId: string;
    rawResponse?: ClientEnquiryResponse;
  } | null>(null);
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  const [isSidebarExpanded, setIsSidebarExpanded] = useState(false);
  const isEditing = useLabStore((state) => state.isEditing);
  const setStoreIsEditing = useLabStore((state) => state.setIsEditing);

  const handleSetIsEditing = useCallback((editing: boolean) => {
    setStoreIsEditing(editing);
    if (editing) {
      setActiveLabTab('itinerary');
    }
  }, [setActiveLabTab, setStoreIsEditing]);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  // PDF pre-render state (overlay shown before dialog opens)
  const previewRef = useRef<PdfPreviewEditorRef>(null);
  const [isPreRendering, setIsPreRendering] = useState(false);
  const [preRenderProgress, setPreRenderProgress] = useState(0);
  const [preRenderStage, setPreRenderStage] = useState('');

  // Modular Hooks
  const { toast } = useToast();
  const [isAddClientOpen, setIsAddClientOpen] = useState(false);
  const { clients, fetchClients, createClient: createNewClient } = useClients();
  const { user, agencySettings } = useAuth();
  const supabase = createClient();
  const [currentTripId, setCurrentTripId] = useState<string | null>(itineraryIdFromUrl);
  const { loadedData, isLoading, saveAll, saveNow, resetForNewTrip, syncSavedPayload } = useItineraryPersistence({ currentTripId, setCurrentTripId });
  const { isGenerating, itinerary, setItinerary, generate } = useItineraryGeneration();

  const handleCreateClient = useCallback(async (clientData: any) => {
    try {
      const newClient = await createNewClient(clientData);
      if (newClient?.id) {
        useLabStore.getState().setSelectedClientId(newClient.id);
      }
      toast({
        title: "Client Created",
        description: `Client "${clientData.name}" has been created and assigned to this trip.`,
      });
    } catch (err: any) {
      console.error("Failed to create client in The Lab:", err);
      toast({
        variant: "destructive",
        title: "Failed to Create Client",
        description: err?.message || "An error occurred while creating the client.",
      });
      throw err;
    }
  }, [createNewClient, toast]);

  // ── Itinerary History (undo / redo) ──────────────────────────────────────────
  // Stores previous itinerary snapshots so the user can revert one change at a time.
  const MAX_HISTORY = 20;
  const itineraryHistoryRef = useRef<any[]>([]);
  const itineraryRedoRef = useRef<any[]>([]);

  const setItineraryWithHistory = useCallback((next: any) => {
    // Push current itinerary to undo stack before overwriting
    if (itinerary !== null) {
      itineraryHistoryRef.current = [
        ...itineraryHistoryRef.current.slice(-(MAX_HISTORY - 1)),
        JSON.parse(JSON.stringify(itinerary)),
      ];
    }
    // Any new edit clears the redo stack
    itineraryRedoRef.current = [];
    // Update local state (used by child components for rendering)
    setItinerary(next);
    // CRITICAL: Also update the Zustand store so currentHash changes and
    // the autosave subscription fires → writes the edit to the database.
    useLabStore.getState().setItinerary(next);
  }, [itinerary, setItinerary]);

  const canUndoPrevious = itineraryHistoryRef.current.length > 0;
  const canRedoNext = itineraryRedoRef.current.length > 0;

  const handleUndoPrevious = useCallback(() => {
    const prev = itineraryHistoryRef.current.pop();
    if (!prev) return;
    // Push current to redo stack before reverting
    if (itinerary !== null) {
      itineraryRedoRef.current = [
        ...itineraryRedoRef.current.slice(-(MAX_HISTORY - 1)),
        JSON.parse(JSON.stringify(itinerary)),
      ];
    }
    // Update both local state and Zustand store so autosave fires
    setItinerary(prev);
    useLabStore.getState().setItinerary(prev);
  }, [itinerary, setItinerary]);

  const handleRedoNext = useCallback(() => {
    const next = itineraryRedoRef.current.pop();
    if (!next) return;
    // Push current to undo stack before re-applying
    if (itinerary !== null) {
      itineraryHistoryRef.current = [
        ...itineraryHistoryRef.current.slice(-(MAX_HISTORY - 1)),
        JSON.parse(JSON.stringify(itinerary)),
      ];
    }
    // Update both local state and Zustand store so autosave fires
    setItinerary(next);
    useLabStore.getState().setItinerary(next);
  }, [itinerary, setItinerary]);


  // Tracks which trip ID was last synced into the form so we only call
  // form.reset() when the user switches to a genuinely different trip.
  // undefined = form has never been reset for any trip yet.
  const formSyncedForIdRef = useRef<string | null | undefined>(undefined);
  // Always-current ref for activeLabTab — lets effects read the current tab
  // without adding it to their dep arrays (keeps dep array size constant).
  const activeLabTabRef = useRef<ActiveLabTab>(activeLabTab);
  activeLabTabRef.current = activeLabTab;

  // ─── Centralized Zustand Store Subscriptions ─────────────────────────────────
  const hotels = useLabStore((state) => state.hotels);
  const setHotels = useLabStore((state) => state.setHotels);
  const flights = useLabStore((state) => state.flights);
  const setFlights = useLabStore((state) => state.setFlights);
  const cabs = useLabStore((state) => state.cabs);
  const setCabs = useLabStore((state) => state.setCabs);
  const buses = useLabStore((state) => state.buses);
  const setBuses = useLabStore((state) => state.setBuses);

  const pricing = useLabStore((state) => state.pricing);
  const setPricing = useLabStore((state) => state.setPricing);

  const inclusions = useLabStore((state) => state.inclusions);
  const setInclusions = useLabStore((state) => state.setInclusionsText);
  const exclusions = useLabStore((state) => state.exclusions);
  const setExclusions = useLabStore((state) => state.setExclusionsText);
  const termsAndConditions = useLabStore((state) => state.termsAndConditions);
  const setTermsAndConditions = useLabStore((state) => state.setTermsAndConditionsText);
  const cancellationPolicy = useLabStore((state) => state.cancellationPolicy);
  const setCancellationPolicy = useLabStore((state) => state.setCancellationPolicyText);
  const paymentMethods = useLabStore((state) => state.paymentMethods);
  const setPaymentMethods = useLabStore((state) => state.setPaymentMethodsText);

  const showTimestamps = useLabStore((state) => state.showTimestamps);
  const setShowTimestamps = useLabStore((state) => state.setShowTimestamps);
  const selectedTheme = useLabStore((state) => state.selectedTheme);
  const setSelectedTheme = useLabStore((state) => state.setSelectedTheme);
  const pdfOverrides = useLabStore((state) => state.pdfOverrides);
  const setPdfOverrides = useLabStore((state) => state.setPdfOverrides);

  const selectedClientId = useLabStore((state) => state.selectedClientId);
  const setSelectedClientId = useLabStore((state) => state.setSelectedClientId);
  const selectedStatus = useLabStore((state) => state.selectedStatus);
  const setSelectedStatus = useLabStore((state) => state.setSelectedStatus);
  const tripMetadata = useLabStore((state) => state.tripMetadata);
  const setTripMetadata = useLabStore((state) => state.setTripMetadata);

  const loadStateFromPersistence = useLabStore((state) => state.loadStateFromPersistence);
  const resetStore = useLabStore((state) => state.resetStore);

  // ─── Debounced PDF Regeneration Sync ───────────────────────────────────────
  usePdfSync({ previewRef, isPreviewOpen, debounceMs: 400 });

  const { saveItinerary, isSaving: isManualSaving } = useItinerarySave({ currentTripId, setCurrentTripId, onSaved: syncSavedPayload });
  const storeIsSaving = useLabStore((state) => state.isSaving);
  const isSaving = storeIsSaving || isManualSaving;
  const { baseCost, finalTotal, currencySymbol } = useBaseCostCalculator({ itinerary, flights, hotels, cabs, buses, pricing });

  const tripTitle = useMemo(() => {
    // 1. First priority: AI-generated title on the itinerary or in tripMetadata
    const explicitTitle = (itinerary as any)?.title || (itinerary as any)?.tripTitle || (tripMetadata as any)?.title;
    if (explicitTitle && explicitTitle.trim()) {
      return formatTitleCase(explicitTitle.trim());
    }

    // 2. Fallback: destination-based default title
    const startLoc = tripMetadata?.startingLocation;
    const dests = tripMetadata?.destinations;
    if (dests) {
      let title = startLoc ? `${startLoc} to ${dests}` : `Trip to ${dests}`;
      if (tripMetadata?.startDate && tripMetadata?.endDate) {
        const s = new Date(tripMetadata.startDate);
        const e = new Date(tripMetadata.endDate);
        if (!isNaN(s.getTime()) && !isNaN(e.getTime()) && e > s) {
          const totalDays = Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24));
          title += ` ${totalDays}N ${totalDays + 1}D`;
        }
      }
      return formatTitleCase(title);
    }
    return formatTitleCase(`Trip to ${itinerary?.itinerary?.[0]?.areaFocus?.split(',')[0] || 'Destination'}`);
  }, [tripMetadata, itinerary]);

  const clientName = useMemo(() => {
    return clients.find(c => c.id === selectedClientId)?.name || "";
  }, [clients, selectedClientId]);

  const form = useForm<TheLabFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { startingLocation: "", endingLocation: "", startDate: undefined, endDate: undefined, destinations: "", travelTimePreference: "no_preference", tripType: "relaxed", mealPlan: (agencySettings as any)?.default_meal_plan || "CP", leisureTime: false, daywiseDestinations: "", hotels: [] },
  });

  // Hydrate store from persistence
  useEffect(() => {
    if (loadedData) {
      setItinerary(loadedData.itinerary);
      loadStateFromPersistence({
        itinerary: loadedData.itinerary,
        hotels: loadedData.hotels || [],
        flights: loadedData.flights || [],
        cabs: loadedData.cabs || [],
        buses: loadedData.buses || [],
        pricing: loadedData.pricing,
        selectedClientId: loadedData.selectedClientId,
        selectedStatus: loadedData.selectedStatus,
        tripMetadata: loadedData.tripMetadata,
        showTimestamps: loadedData.showTimestamps ?? true,
        selectedTheme: (loadedData.selectedTheme as PdfTheme) || 'classic',
        pdfOverrides: loadedData.pdfOverrides || {},
        inclusions: loadedData.inclusions || "",
        exclusions: loadedData.exclusions || "",
        termsAndConditions: loadedData.termsAndConditions || "",
        cancellationPolicy: loadedData.cancellationPolicy || "",
        paymentMethods: loadedData.paymentMethods || "",
      });

      if (loadedData.tripMetadata && currentTripId && currentTripId !== formSyncedForIdRef.current) {
        setCurrentStep(0);
        form.reset({
          ...loadedData.tripMetadata,
          hotels: loadedData.hotels || [],
        } as any);
        formSyncedForIdRef.current = currentTripId;
      }
    } else if (queryFromUrl) {
      const currentVals = form.getValues();
      if (!currentVals.destinations) {
        form.setValue('destinations', queryFromUrl);
      }
    }
  }, [loadedData, setItinerary, form, queryFromUrl, loadStateFromPersistence]);

  // Pre-fill form from ?enquiry=<responseId> (client enquiry → itinerary one-click flow)
  useEffect(() => {
    if (!enquiryIdFromUrl) return;

    const prefillFromEnquiry = async () => {
      try {
        const res = await fetch(`/api/enquiry-responses/${enquiryIdFromUrl}/prefill`);
        if (!res.ok) return;
        const { response }: { response: ClientEnquiryResponse } = await res.json();

        // Safe date parsing with fallbacks if dates are missing or invalid
        let startDate: Date;
        if (response.start_date) {
          const parsed = new Date(response.start_date);
          startDate = !isNaN(parsed.getTime()) ? parsed : new Date(Date.now() + 86400000);
        } else {
          startDate = new Date(Date.now() + 86400000);
        }

        let endDate: Date;
        if (response.end_date) {
          const parsed = new Date(response.end_date);
          endDate = !isNaN(parsed.getTime()) && parsed > startDate ? parsed : new Date(startDate.getTime() + 86400000 * 3);
        } else {
          endDate = new Date(startDate.getTime() + 86400000 * 3);
        }

        const prefillValues: Partial<any> = {
          startingLocation: response.starting_location || "New Delhi",
          destinations: response.destinations || "",
          endingLocation: response.ending_location || response.starting_location || "New Delhi",
          startDate,
          endDate,
          tripType: response.trip_type || "relaxed",
          travelMethods: response.travel_methods || [],
          mustInclude: response.must_include || "",
          avoid: response.avoid || "",
          leisureTime: response.leisure_time ?? false,
          leisureDay: response.leisure_day ?? undefined,
          travelTimePreference: response.travel_time_preference || "no_preference",
          mealPlan: (response as any).meal_plan || (response as any).raw_payload?.mealPlan || (agencySettings as any)?.default_meal_plan || "CP",
          daywiseDestinations: "",
        };

        form.reset(prefillValues as any);
        setEnquiryBanner({
          clientName: response.client_name || response.client_email || "Client",
          responseId: enquiryIdFromUrl,
          rawResponse: response,
        });
        if (response.client_id) {
          setSelectedClientId(response.client_id);
        }
        // Jump to Step 4 (final step) so Generate button is immediately accessible
        setCurrentStep(4);
      } catch (err) {
        console.error("[TheLab] Failed to pre-fill from enquiry:", err);
      }
    };

    prefillFromEnquiry();
  }, [enquiryIdFromUrl, form, setSelectedClientId, setCurrentStep]);

  // Cleanup legacy localStorage keys one-time
  useEffect(() => {
    const legacyKeys = [
      'travelItinerary', 'travelHotels', 'travelFlights', 'travelCabs',
      'travelBuses', 'travelPricing', 'optimizationCount', 'draft_client_id',
      'draft_status', 'travelMetadata'
    ];
    legacyKeys.forEach(k => localStorage.removeItem(k));
  }, []);

  // ─── Autosave: subscribe to currentHash changes instead of 15+ individual deps ────
  // The Zustand store recomputes currentHash whenever any meaningful data changes.
  // We subscribe directly to that hash so saveAll fires exactly once per real change,
  // not once per re-render or per individual React state update.
  const currentHash = useLabStore((state) => state.currentHash);
  useEffect(() => {
    // Read latest state at subscription time (not from stale closure)
    const s = useLabStore.getState();
    saveAll({
      itinerary: s.itinerary,
      hotels: s.hotels,
      flights: s.flights,
      cabs: s.cabs,
      buses: s.buses,
      pricing: s.pricing,
      selectedClientId: s.selectedClientId,
      selectedStatus: s.selectedStatus,
      tripMetadata: s.tripMetadata,
      showTimestamps: s.showTimestamps,
      selectedTheme: s.selectedTheme,
      pdfOverrides: s.pdfOverrides,
      inclusions: s.inclusions,
      exclusions: s.exclusions,
      termsAndConditions: s.termsAndConditions,
      cancellationPolicy: s.cancellationPolicy,
      paymentMethods: s.paymentMethods,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentHash, saveAll]);

  // Auto-sync form changes to persistence
  // Debounce setTripMetadata so continuous typing in the form wizard
  // doesn't fire a store write (and hash recompute) on every character.
  const formWatchDebounceRef = useRef<NodeJS.Timeout | null>(null);
  useEffect(() => {
    const subscription = form.watch((values) => {
      // Debounce metadata sync — 200 ms is imperceptible but eliminates
      // per-keystroke store writes when filling destination / dates etc.
      if (formWatchDebounceRef.current) clearTimeout(formWatchDebounceRef.current);
      formWatchDebounceRef.current = setTimeout(() => {
        setTripMetadata(values as any);
      }, 200);

      // Only sync wizard stay preferences into store while actively filling the wizard (tab 'new')
      if (activeLabTabRef.current === 'new' && values.hotels) {
        // Only update if they are different to prevent loop
        const formHotelsJson = JSON.stringify(values.hotels);
        const stateHotelsJson = JSON.stringify(hotels);
        if (formHotelsJson !== stateHotelsJson) {
          setHotels((values.hotels as any[]) || []);
        }
      }
    });
    return () => subscription.unsubscribe();
  }, [form, hotels]);

  // Sync hotels state from logistics tab back into the form.
  // IMPORTANT: Skip this sync when the user is on the 'new' tab (actively filling
  // the wizard). The StepStayOptions component uses useFieldArray to append hotel
  // slots based on selected dates. If hotels state is [] (from a previous reset)
  // and we sync it into the form, it wipes out the freshly appended slots before
  // the user can submit — causing the Generate button to fail at step 5.
  // We read activeLabTab via a ref so the dep array size stays constant (2 items).
  useEffect(() => {
    if (activeLabTabRef.current === 'new') return;
    const formHotelsJson = JSON.stringify(form.getValues("hotels") || []);
    const stateHotelsJson = JSON.stringify(hotels);
    if (formHotelsJson !== stateHotelsJson) {
      form.setValue("hotels", hotels, { shouldDirty: true });
    }
  }, [hotels, form]);

  const [loadingTextIndex, setLoadingTextIndex] = useState(0);
  useEffect(() => {
    if (!isGenerating) return;
    const interval = setInterval(() => setLoadingTextIndex(prev => (prev + 1) % loadingTexts.length), 2500);
    return () => clearInterval(interval);
  }, [isGenerating]);

  const handleCreateNew = useCallback(() => {
    form.reset({
      startingLocation: "", endingLocation: "", startDate: undefined, endDate: undefined, destinations: "", travelTimePreference: "no_preference", tripType: "relaxed", mealPlan: (agencySettings as any)?.default_meal_plan || "CP", leisureTime: false, daywiseDestinations: "", hotels: []
    });
    formSyncedForIdRef.current = null; // allow next history trip to reset the form
    setItinerary(null);
    resetStore();
    setCurrentTripId(null); setStoreIsEditing(false); setCurrentStep(0);
    // Reset persistence WITHOUT writing to DB. This cancels pending auto-save
    // timers and nulls the ref so no phantom records get created.
    resetForNewTrip();
    setActiveLabTab('new');
  }, [form, setItinerary, resetStore, resetForNewTrip]);

  const handleBackToForm = useCallback(() => {
    setActiveLabTab('new');
  }, [setActiveLabTab]);

  const handleStatusChangeAction = useCallback(async (newStatus: string) => {
    setSelectedStatus(newStatus);
    if (currentTripId && user?.id) {
      try {
        await updateItineraryStatus(currentTripId, newStatus, supabase, user.id);
      } catch (err) {
        console.error("Centralized status update fail:", err);
      }
    }
  }, [currentTripId, user?.id, supabase]);

  const handleNext = useCallback(async () => {
    const fields = theLabSteps[currentStep].fields;
    if (await form.trigger(fields as any) && currentStep < theLabSteps.length - 1) setCurrentStep(c => c + 1);
  }, [currentStep, form]);

  const onSubmit = useCallback(async (values: TheLabFormValues, feedback?: string) => {
    if (process.env.NODE_ENV === 'development') {
      console.log("[TheLab] onSubmit", { hasFeedback: !!feedback });
    }
    setTripMetadata(values);

    if (!feedback) {
      // Fresh generation: decouple from any existing record and clear previous itinerary
      // so background autosave never overwrites the new itinerary with stale state.
      setCurrentTripId(null);
      setItinerary(null);
      useLabStore.getState().setItinerary(null);
      setHotels((values.hotels as any[]) || []);
      setFlights([]);
      setCabs([]);
      setBuses([]);
      setPricing(undefined);
      setInclusions("");
      setExclusions("");
      setTermsAndConditions("");
      setCancellationPolicy("");
      setPaymentMethods("");
      resetForNewTrip();
    }

    // Run AI generation — no DB writes happen during this.
    const res = await generate(values, feedback, tripMetadata);

    if (res) {

      if (!feedback) {
        let resolvedClientId = "none";
        let shareToken = "";

        if (typeof window !== 'undefined') {
          shareToken = window.crypto?.randomUUID ? window.crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
            var r = Math.random() * 16 | 0, v = c == 'x' ? r : (r & 0x3 | 0x8);
            return v.toString(16);
          });
        }

        if (enquiryBanner?.responseId && user?.id) {
          try {
            // 1. Fetch enquiry response to get client email and name
            const { data: respData, error: respErr } = await supabase
              .from("client_enquiry_responses")
              .select("client_email, client_name, client_id")
              .eq("id", enquiryBanner.responseId)
              .single();

            if (respErr) throw respErr;

            if (respData?.client_id) {
              resolvedClientId = respData.client_id;
            } else if (respData?.client_email) {
              const email = respData.client_email.trim().toLowerCase();

              // 2. Check if client already exists by email and user_id (agent)
              const { data: existingClient, error: clientErr } = await supabase
                .from("clients")
                .select("id")
                .eq("email", email)
                .eq("user_id", user.id)
                .maybeSingle();

              if (clientErr) throw clientErr;

              if (existingClient) {
                resolvedClientId = existingClient.id;
              } else {
                // 3. Client doesn't exist, let's create one automatically
                const name = respData.client_name || email.split('@')[0] || "Unnamed Client";
                const { data: newClient, error: insertErr } = await supabase
                  .from("clients")
                  .insert([{
                    name,
                    email,
                    user_id: user.id
                  }])
                  .select("id")
                  .single();

                if (insertErr) throw insertErr;
                if (newClient) {
                  resolvedClientId = newClient.id;
                  await fetchClients(); // Refresh local list of clients
                }
              }
            }
          } catch (err) {
            console.error("Error auto-resolving client in The Lab generation:", err);
          }
        }

        const mappedHotels = (values.hotels || []).map((h, i) => ({
          id: h.id || `h-${Date.now()}-${i}`,
          dayIndex: typeof h.dayIndex === 'number' ? h.dayIndex : i,
          dayIndices: h.dayIndices?.length ? h.dayIndices : [typeof h.dayIndex === 'number' ? h.dayIndex : i],
          name: h.name || "",
          address: h.address || "",
          checkIn: h.checkIn || "2:00 PM",
          checkOut: h.checkOut || "11:00 AM",
          bookingRef: h.bookingRef || "",
          starRating: h.starRating || 3,
          nights: h.nights || 1,
          costAdult: h.costAdult,
          costChild: h.costChild,
          costInfant: h.costInfant,
          imageUrls: h.imageUrls,
        }));
        const nextTripMetadata = { ...values, title: (res as any)?.title || (res as any)?.tripTitle };
        setHotels(mappedHotels);
        setTripMetadata(nextTripMetadata);

        const enquiryWorkflowStatus = (enquiryBanner?.rawResponse as any)?.workflow_status || "submitted";
        const initialLabStatus = enquiryBanner?.responseId
          ? leadWorkflowToItineraryStatus(enquiryWorkflowStatus)
          : "draft";

        console.log("[TheLab index.tsx] Calling saveNow to insert new itinerary. values.hotels count:", values.hotels?.length || 0);
        const newTripId = await saveNow({
          itinerary: res,
          hotels: mappedHotels,
          flights: [],
          cabs: [],
          buses: [],
          pricing: undefined,
          tripMetadata: nextTripMetadata,
          selectedStatus: initialLabStatus,
          selectedClientId: resolvedClientId,
          share_token: shareToken || null,
          share_enabled: shareToken ? true : undefined,
          inclusions: "",
          exclusions: "",
          termsAndConditions: "",
          cancellationPolicy: "",
          paymentMethods: "",
        }, null); // explicitId=null → INSERT a new record
        console.log("[TheLab index.tsx] saveNow completed. newTripId:", newTripId);
        if (newTripId) {
          formSyncedForIdRef.current = newTripId;
          setSelectedStatus(initialLabStatus);
        }

        if (resolvedClientId !== "none") {
          setSelectedClientId(resolvedClientId);
        }

        if (newTripId && enquiryBanner?.responseId) {
          try {
            const shareUrl = shareToken ? `${window.location.origin}/invoice/${shareToken}` : null;
            await supabase
              .from("client_enquiry_responses")
              .update({
                converted_itinerary_id: newTripId,
                status: "converted",
                converted_at: new Date().toISOString(),
                workflow_status: enquiryWorkflowStatus,
                client_id: resolvedClientId === "none" ? null : resolvedClientId,
                ...(shareUrl ? { itinerary_share_url: shareUrl } : {})
              })
              .eq("id", enquiryBanner.responseId);
          } catch (err) {
            console.error("Failed to link generated itinerary to enquiry response:", err);
          }
        }
      }
      setEnquiryBanner(null);
      console.log("[TheLab index.tsx] Switching active tab to 'itinerary'");
      setActiveLabTab('itinerary');
      setCurrentStep(0);
    } else {
      console.warn("[TheLab index.tsx] Generation did not return a result.");
    }
  }, [generate, tripMetadata, setCurrentTripId, saveNow, resetForNewTrip, setHotels, setFlights, setCabs, setBuses, setPricing, setInclusions, setExclusions, enquiryBanner, fetchClients, user, supabase, setSelectedClientId, setEnquiryBanner]);

  const handleRegenerateItinerary = useCallback(async (updatedMetadata: TripMetadata, feedbackPrompt?: string) => {
    console.log("[TheLab index.tsx] handleRegenerateItinerary called. updatedMetadata:", updatedMetadata, "feedbackPrompt:", feedbackPrompt);

    if (feedbackPrompt && feedbackPrompt.trim()) {
      const wordCount = feedbackPrompt.trim().split(/\s+/).filter(Boolean).length;
      if (wordCount > 25) {
        toast({
          variant: "destructive",
          title: "Prompt Too Long",
          description: `Regeneration instructions cannot exceed 25 words (currently ${wordCount} words).`,
        });
        return;
      }
    }

    let sDate = updatedMetadata.startDate;
    let eDate = updatedMetadata.endDate;
    if (sDate && !(sDate instanceof Date)) sDate = new Date(sDate);
    if (eDate && !(eDate instanceof Date)) eDate = new Date(eDate);

    const sanitizedValues: TheLabFormValues = {
      startingLocation: updatedMetadata.startingLocation || "",
      endingLocation: updatedMetadata.endingLocation || updatedMetadata.startingLocation || "",
      startDate: sDate instanceof Date && !isNaN(sDate.getTime()) ? sDate : new Date(),
      endDate: eDate instanceof Date && !isNaN(eDate.getTime()) ? eDate : new Date(Date.now() + 86400000 * 3),
      destinations: updatedMetadata.destinations || "",
      tripType: (updatedMetadata.tripType as any) || "relaxed",
      travelMethods: updatedMetadata.travelMethods || [],
      mustInclude: updatedMetadata.mustInclude || "",
      avoid: updatedMetadata.avoid || "",
      leisureTime: !!updatedMetadata.leisureTime,
      leisureDay: updatedMetadata.leisureDay,
      travelTimePreference: (updatedMetadata.travelTimePreference as any) || "no_preference",
      mealPlan: (updatedMetadata as any).mealPlan || (agencySettings as any)?.default_meal_plan || "CP",
      daywiseDestinations: updatedMetadata.daywiseDestinations || "",
      hotels: (updatedMetadata.hotels || hotels || []) as any,
    };

    setTripMetadata(sanitizedValues);
    form.reset(sanitizedValues as any);

    const feedback = feedbackPrompt || "Regenerated itinerary based on updated trip requirements.";
    const res = await generate(sanitizedValues, feedback, sanitizedValues, currentTripId);

    if (res) {
      // Keep the loading state & progressive photo patches managed by generate()/patchDays()
      // instead of overwriting them with raw `res`.
      const latestItinerary = useLabStore.getState().itinerary || res;

      const formattedHotels = (sanitizedValues.hotels || hotels || []).map((h: any) => ({
        id: h.id,
        dayIndex: h.dayIndex,
        dayIndices: h.dayIndices?.length ? h.dayIndices : [h.dayIndex],
        name: h.name,
        address: h.address || "",
        checkIn: h.checkIn || "2:00 PM",
        checkOut: h.checkOut || "11:00 AM",
        bookingRef: h.bookingRef || "",
        starRating: h.starRating || 3,
        nights: h.nights || 1,
        costAdult: h.costAdult,
        costChild: h.costChild,
        costInfant: h.costInfant,
        imageUrls: h.imageUrls,
      }));

      const savePayload = {
        itinerary: latestItinerary,
        hotels: formattedHotels,
        flights,
        cabs,
        buses,
        pricing,
        tripMetadata: sanitizedValues,
        selectedStatus,
        selectedClientId,
        inclusions,
        exclusions,
        termsAndConditions,
        cancellationPolicy,
        paymentMethods,
      };

      if (currentTripId) {
        await saveNow(savePayload, currentTripId);
      } else {
        const newTripId = await saveNow(savePayload, null);
        if (newTripId) setCurrentTripId(newTripId);
      }

      toast({
        title: "Itinerary Regenerated",
        description: "Your itinerary has been updated with the new requirements.",
      });

      setActiveLabTab('itinerary');
    }
  }, [setTripMetadata, form, generate, setItinerary, currentTripId, saveNow, hotels, flights, cabs, buses, pricing, selectedStatus, selectedClientId, inclusions, exclusions, termsAndConditions, cancellationPolicy, paymentMethods, setCurrentTripId, setActiveLabTab, toast]);

  const handleUpdateTripMetadata = useCallback(async (updatedMetadata: TripMetadata) => {
    console.log("[TheLab index.tsx] handleUpdateTripMetadata called:", updatedMetadata);
    let sDate = updatedMetadata.startDate;
    let eDate = updatedMetadata.endDate;
    if (sDate && !(sDate instanceof Date)) sDate = new Date(sDate);
    if (eDate && !(eDate instanceof Date)) eDate = new Date(eDate);

    const merged = {
      ...tripMetadata,
      ...updatedMetadata,
      startDate: sDate instanceof Date ? sDate : tripMetadata?.startDate,
      endDate: eDate instanceof Date ? eDate : tripMetadata?.endDate,
    };

    setTripMetadata(merged as any);
    form.reset(merged as any);

    if (currentTripId) {
      await saveNow({ tripMetadata: merged as any }, currentTripId);
    }
    toast({
      title: "Trip Requirements Updated",
      description: "Saved requirements successfully.",
    });
  }, [tripMetadata, setTripMetadata, form, currentTripId, saveNow, toast]);

  const isDesigningNew = activeLabTab === 'new';
  const isViewingItinerary = ['itinerary', 'flights-hotels', 'pricing', 'inclusions'].includes(activeLabTab);
  const showItineraryHeader = isViewingItinerary && (itinerary?.itinerary?.length ?? 0) > 0;

  const setHasItineraryToolbar = useLabStore((state) => state.setHasItineraryToolbar);

  useEffect(() => {
    setHasItineraryToolbar(showItineraryHeader);
    return () => {
      setHasItineraryToolbar(false);
    };
  }, [showItineraryHeader, setHasItineraryToolbar]);

  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 10);
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Stable callback for TheLabTabContent's handleSaveItinerary prop.
  // An inline arrow here would create a new reference on every render and defeat
  // React.memo on TheLabTabContent, causing all tabs to re-render on any store update.
  const handleTabContentSaveItinerary = useCallback((latestPricing?: any) => {
    saveItinerary({}, form.getValues(), {
      itinerary,
      selectedClientId,
      selectedStatus,
      hotels,
      flights,
      cabs,
      buses,
      pricing: latestPricing || pricing,
      showTimestamps,
      selectedTheme,
      pdfOverrides,
      tripMetadata,
      inclusions,
      exclusions,
      termsAndConditions,
      cancellationPolicy,
      paymentMethods,
    });
  }, [saveItinerary, form, itinerary, selectedClientId, selectedStatus, hotels, flights, cabs, buses, pricing, showTimestamps, selectedTheme, pdfOverrides, tripMetadata, inclusions, exclusions, termsAndConditions, cancellationPolicy, paymentMethods]);

  // Stable callback for TheLabHeader's handleSaveItinerary prop.
  const handleHeaderSaveItinerary = useCallback(() => {
    saveItinerary({}, form.getValues(), {
      itinerary,
      selectedClientId,
      selectedStatus,
      hotels,
      flights,
      cabs,
      buses,
      pricing,
      showTimestamps,
      selectedTheme,
      pdfOverrides,
      tripMetadata,
      inclusions,
      exclusions,
      termsAndConditions,
      cancellationPolicy,
      paymentMethods,
    });
  }, [saveItinerary, form, itinerary, selectedClientId, selectedStatus, hotels, flights, cabs, buses, pricing, showTimestamps, selectedTheme, pdfOverrides, tripMetadata, inclusions, exclusions, termsAndConditions, cancellationPolicy, paymentMethods]);

  const handleDownloadPdf = useCallback(async () => {
    if (previewRef.current?.hasValidCache()) {
      setIsPreviewOpen(true);
      return;
    }
    setIsPreRendering(true);
    setPreRenderProgress(0);
    setPreRenderStage('Initializing…');
    try {
      await previewRef.current?.preRender((progress, stage) => {
        setPreRenderProgress(progress);
        setPreRenderStage(stage);
      });
    } finally {
      setIsPreRendering(false);
    }
    setIsPreviewOpen(true);
  }, []);

  const handleDirectGenerate = useCallback(async () => {
    const currentValues = form.getValues();

    // Sanitize and guarantee essential fields so generation never fails
    let startLoc = currentValues.startingLocation?.trim();
    if (!startLoc || startLoc.length < 2) startLoc = "New Delhi";

    let dests = currentValues.destinations?.trim();
    if (!dests || dests.length < 2) dests = "Destination";

    let sDate = currentValues.startDate;
    let eDate = currentValues.endDate;

    if (!sDate || !(sDate instanceof Date) || isNaN(sDate.getTime())) {
      sDate = new Date(Date.now() + 86400000);
    }
    if (!eDate || !(eDate instanceof Date) || isNaN(eDate.getTime()) || eDate <= sDate) {
      eDate = new Date(sDate.getTime() + 86400000 * 3);
    }

    // Clean hotels array from stale RHF fields, capped to exact staySlotsCount
    const rawHotels = currentValues.hotels || [];
    const cleanHotels = rawHotels.filter(
      (h: any) => h && typeof h.id === 'string' && h.id.length > 0 && typeof h.dayIndex === 'number'
    );
    const dayCount = calculateCalendarDays(sDate, eDate);
    const staySlotsCount = Math.max(0, dayCount - 1);
    const finalHotels = staySlotsCount > 0 ? cleanHotels.slice(0, staySlotsCount) : cleanHotels;

    form.setValue("startingLocation", startLoc, { shouldValidate: false });
    form.setValue("destinations", dests, { shouldValidate: false });
    form.setValue("startDate", sDate, { shouldValidate: false });
    form.setValue("endDate", eDate, { shouldValidate: false });
    form.setValue("hotels", finalHotels, { shouldValidate: false });

    setIsReviewModalOpen(false);

    const valuesToSubmit: TheLabFormValues = {
      ...form.getValues(),
      startingLocation: startLoc,
      destinations: dests,
      startDate: sDate,
      endDate: eDate,
      hotels: finalHotels,
    };

    onSubmit(valuesToSubmit);
  }, [form, onSubmit]);

  return (
    <section id="the-lab" className="w-full mx-auto pt-0 pb-10 bg-[#EFECE5] dark:bg-black min-h-screen">
      {/* Enquiry pre-fill banner */}
      {enquiryBanner && !itinerary && (
        <div className="w-full bg-gradient-to-r from-purple-950/80 via-indigo-950/80 to-zinc-950 border-b border-purple-500/30 px-4 py-3 shadow-lg">
          <div className="max-w-[1500px] mx-auto flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
            <div className="flex items-center gap-3 flex-wrap">
              <div className="w-8 h-8 rounded-lg bg-purple-500/20 flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4 text-purple-300" />
              </div>
              <div className="space-y-0.5">
                <p className="text-xs sm:text-sm font-semibold text-zinc-100">
                  Pre-filled from <span className="text-purple-300 font-bold">{enquiryBanner.clientName}</span>'s enquiry
                </p>
                <div className="flex items-center gap-3 text-[11px] text-slate-600 dark:text-zinc-400">
                  {enquiryBanner.rawResponse?.destinations && (
                    <span className="flex items-center gap-1 text-zinc-300">
                      <MapPin className="w-3 h-3 text-purple-400 shrink-0" />
                      {enquiryBanner.rawResponse.destinations}
                    </span>
                  )}
                  {enquiryBanner.rawResponse?.start_date && (
                    <span className="flex items-center gap-1 text-slate-600 dark:text-zinc-400">
                      <Calendar className="w-3 h-3 text-slate-600 dark:text-zinc-400 shrink-0" />
                      {new Date(enquiryBanner.rawResponse.start_date).toLocaleDateString()}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5 w-full md:w-auto justify-end">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsReviewModalOpen(true)}
                className="h-8 text-xs border-white/15 bg-white/5 text-zinc-200 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5 mr-1.5 text-purple-300" />
                <span>Review Details</span>
              </Button>

              <Button
                size="sm"
                onClick={handleDirectGenerate}
                disabled={isGenerating}
                className="h-8 text-xs aurora-gradient text-white font-bold rounded-lg cursor-pointer shadow-md hover:brightness-110"
              >
                <Zap className="w-3.5 h-3.5 mr-1.5" />
                <span>{isGenerating ? "Generating..." : "Generate Itinerary"}</span>
              </Button>

              <button
                onClick={() => setEnquiryBanner(null)}
                className="text-zinc-500 hover:text-white transition-colors p-1.5 rounded-lg hover:bg-white/10 shrink-0 cursor-pointer ml-1"
                title="Dismiss Banner"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}
      {showItineraryHeader && (
        <div className={cn("w-full fixed top-0 z-40 bg-[#EFECE5]/90 dark:bg-black/90 backdrop-blur-xl border-b border-slate-200 dark:border-white/5 transition-all duration-300 ease-in-out", scrolled ? "translate-y-0 opacity-100 pointer-events-auto" : "-translate-y-full opacity-0 pointer-events-none")}>
          <div className="max-w-[1500px] mx-auto px-4 sm:px-6 lg:px-8">
            <TheLabHeader
              itinerary={itinerary}
              clients={clients}
              selectedClientId={selectedClientId}
              setSelectedClientId={setSelectedClientId}
              selectedStatus={selectedStatus}
              setSelectedStatus={handleStatusChangeAction}
              showTimestamps={showTimestamps}
              setShowTimestamps={setShowTimestamps}
              isEditing={isEditing}
              setIsEditing={handleSetIsEditing}
              handleDownloadPdf={handleDownloadPdf}
              handleSaveItinerary={handleHeaderSaveItinerary}
              isSaving={isSaving}
              isPreRendering={isPreRendering}
              activeLabTab={activeLabTab}
              canUndoPrevious={canUndoPrevious}
              onUndoPrevious={handleUndoPrevious}
              canRedoNext={canRedoNext}
              onRedoNext={handleRedoNext}
              currentTripId={currentTripId}
              onOpenAddClient={() => setIsAddClientOpen(true)}
            />
          </div>
        </div>
      )}

      <div className={cn(
        "w-full max-w-[1500px] mx-auto px-4 sm:px-6 lg:px-8 pb-20 sm:pb-10",
        isDesigningNew ? "mt-4 lg:mt-0 lg:pt-4" : "mt-4 lg:mt-8"
      )}>
        <div className={cn("transition-all duration-500", isEditing && "blur-[1px] opacity-40 pointer-events-none")}>
          <TheLabMobileTabs activeLabTab={activeLabTab} setActiveLabTab={setActiveLabTab} clients={clients} selectedClientId={selectedClientId} setSelectedClientId={setSelectedClientId} selectedStatus={selectedStatus} setSelectedStatus={handleStatusChangeAction} handleCreateNew={handleCreateNew} onOpenAddClient={() => setIsAddClientOpen(true)} />
        </div>

        <div className="flex flex-row items-start gap-4 lg:gap-6 w-full">
          <div
            style={{ left: 'max(16px, calc((100vw - 1500px) / 2 + 32px))' }}
            className={cn(
              "hidden lg:flex flex-col shrink-0 fixed z-40 transition-all duration-300",
              showItineraryHeader && scrolled ? "top-20" : "top-28",
              isEditing && "blur-[1px] opacity-40 pointer-events-none",
              isSidebarExpanded ? "w-64" : "w-16"
            )}
          >
            <TheLabSidebar
              isSidebarExpanded={isSidebarExpanded}
              setIsSidebarExpanded={setIsSidebarExpanded}
              activeLabTab={activeLabTab}
              setActiveLabTab={setActiveLabTab}
              handleCreateNew={handleCreateNew}
              handleBackToForm={handleBackToForm}
              isGenerating={isGenerating}
              isLoading={isLoading}
            />
          </div>

          {/* Spacer to maintain flex layout column width */}
          <div className={cn("hidden lg:block shrink-0 transition-all duration-300 pointer-events-none", isSidebarExpanded ? "w-64" : "w-16")} />

          <div className={cn(
            "flex-1 min-w-0 flex flex-col",
            isDesigningNew || !itinerary || ['history', 'pricing'].includes(activeLabTab) ? "items-center justify-center" : "w-full"
          )}>
            <div className={cn(
              ['history', 'pricing'].includes(activeLabTab) ? "w-full" :
                (isDesigningNew || !itinerary ? "w-full max-w-5xl" : "w-full")
            )}>
              {/* Mobile / tablet: summary panel rendered in normal flow above itinerary */}
              {isViewingItinerary && itinerary && activeLabTab !== 'pricing' && (
                <div className={cn("lg:hidden w-full mb-6 transition-all duration-500", isEditing && "blur-[1px] opacity-40 pointer-events-none")}>
                  <TheLabSummaryPanel
                    itinerary={itinerary}
                    selectedStatus={selectedStatus}
                    clients={clients}
                    selectedClientId={selectedClientId}
                    isGenerating={isGenerating}
                    finalTotal={finalTotal}
                    currencySymbol={currencySymbol}
                    tripMetadata={tripMetadata}
                    title={tripTitle}
                    onOpenAddClient={() => setIsAddClientOpen(true)}
                    onRegenerateItinerary={handleRegenerateItinerary}
                    onUpdateTripMetadata={handleUpdateTripMetadata}
                  />
                </div>
              )}
              {(isGenerating && !itinerary) || (isLoading) ? (
                <div className="py-24 flex flex-col items-center min-h-[400px] justify-center space-y-12">
                  <UniqueLoading variant="morph" size="lg" />
                  <div className="h-8"><ShiningText text={isLoading ? "Restoring from Archive..." : loadingTexts[loadingTextIndex]} /></div>
                </div>
              ) : (
                <>
                  {isViewingItinerary && (itinerary?.itinerary?.length ?? 0) > 0 && (
                    <div className={cn("transition-all duration-500", isEditing && "blur-[1px] opacity-40 pointer-events-none")}>
                      <TheLabHero itinerary={itinerary} title={tripTitle} />
                    </div>
                  )}
                  <TheLabTabContent
                    currentTripId={currentTripId}
                    activeLabTab={activeLabTab}
                    isGenerating={isGenerating}
                    itinerary={itinerary}
                    setItinerary={setItineraryWithHistory}
                    isEditing={isEditing}
                    setIsEditing={handleSetIsEditing}
                    hotels={hotels}
                    setHotels={setHotels}
                    flights={flights}
                    setFlights={setFlights}
                    cabs={cabs}
                    setCabs={setCabs}
                    buses={buses}
                    setBuses={setBuses}
                    showTimestamps={showTimestamps}
                    pricing={pricing}
                    setPricing={setPricing}
                    agencySettings={null}
                    handleSaveItinerary={handleTabContentSaveItinerary}
                    isSaving={isSaving}
                    handleDownloadPdf={handleDownloadPdf}
                    setCurrentTripId={setCurrentTripId}
                    setActiveLabTab={setActiveLabTab}
                    form={form}
                    currentStep={currentStep}
                    setCurrentStep={setCurrentStep}
                    onNext={handleNext}
                    onSubmit={onSubmit}
                    handleCreateNew={handleCreateNew}
                    inclusions={inclusions}
                    setInclusions={setInclusions}
                    exclusions={exclusions}
                    setExclusions={setExclusions}
                    termsAndConditions={termsAndConditions}
                    setTermsAndConditions={setTermsAndConditions}
                    cancellationPolicy={cancellationPolicy}
                    setCancellationPolicy={setCancellationPolicy}
                    paymentMethods={paymentMethods}
                    setPaymentMethods={setPaymentMethods}
                  />
                </>
              )}
            </div>
          </div>

          {/* Spacer to maintain layout column width for the fixed right panel */}
          {isViewingItinerary && itinerary && activeLabTab !== 'pricing' && (
            <div className="hidden lg:block shrink-0 w-[340px] xl:w-[380px] 2xl:w-[420px] transition-all duration-300 pointer-events-none" />
          )}
        </div>
      </div>

      {/* Desktop fixed right panel -- behaves exactly like TheLabSidebar */}
      {isViewingItinerary && itinerary && activeLabTab !== 'pricing' && (
        <div
          style={{ right: 'max(16px, calc((100vw - 1500px) / 2 + 32px))' }}
          className={cn(
            "hidden lg:flex flex-col shrink-0 fixed z-30 transition-all duration-300",
            showItineraryHeader && scrolled ? "top-20" : "top-28",
            "w-[340px] xl:w-[380px] 2xl:w-[420px]",
            "max-h-[calc(100vh-140px)] overflow-y-auto no-scrollbar",
            isEditing && "blur-[1px] opacity-40 pointer-events-none"
          )}
        >
          <TheLabSummaryPanel
            itinerary={itinerary}
            selectedStatus={selectedStatus}
            clients={clients}
            selectedClientId={selectedClientId}
            isGenerating={isGenerating}
            finalTotal={finalTotal}
            currencySymbol={currencySymbol}
            tripMetadata={tripMetadata}
            title={tripTitle}
            onOpenAddClient={() => setIsAddClientOpen(true)}
            onRegenerateItinerary={handleRegenerateItinerary}
            onUpdateTripMetadata={handleUpdateTripMetadata}
          />
        </div>
      )}

      <TheLabPdfPreview
        ref={previewRef}
        isPreviewOpen={isPreviewOpen}
        setIsPreviewOpen={setIsPreviewOpen}
        itinerary={itinerary}
        hotels={hotels}
        flights={flights}
        cabs={cabs}
        buses={buses}
        pricing={pricing}
        baseCost={baseCost}
        tripTitle={tripTitle}
        clientName={clientName}
        showTimestamps={showTimestamps}
        inclusions={inclusions}
        exclusions={exclusions}
        termsAndConditions={termsAndConditions}
        cancellationPolicy={cancellationPolicy}
        paymentMethods={paymentMethods}
        agencySettings={agencySettings}
        itineraryId={currentTripId}
        pdfOverrides={pdfOverrides}
        onPdfOverridesChange={setPdfOverrides}
        theme={selectedTheme}
        onThemeChange={setSelectedTheme}
      />

      {/* Full-page blur overlay while PDF pre-renders before dialog opens */}
      <PdfRenderOverlay
        visible={isPreRendering}
        progress={preRenderProgress}
        stage={preRenderStage}
        title={tripTitle}
      />

      {/* Add Client Dialog */}
      <ClientDialog
        isOpen={isAddClientOpen}
        onOpenChange={setIsAddClientOpen}
        onSave={handleCreateClient}
      />

      {/* Enquiry Review Modal */}
      {enquiryBanner?.rawResponse && (
        <Dialog open={isReviewModalOpen} onOpenChange={setIsReviewModalOpen}>
          <DialogContent className="bg-[#0c0c0e]/98 backdrop-blur-2xl border border-white/10 text-white w-full sm:max-w-[580px] max-h-[90vh] overflow-y-auto shadow-2xl p-0">
            <DialogHeader className="p-6 pb-4 border-b border-white/10 sticky top-0 bg-[#0c0c0e]/95 backdrop-blur-xl z-10">
              <div className="flex items-center gap-2 text-purple-400 font-bold text-xs uppercase tracking-wider mb-1">
                <Sparkles className="w-4 h-4" /> Client Enquiry Parameters
              </div>
              <DialogTitle className="text-lg font-bold text-white">
                Review Enquiry — {enquiryBanner.clientName}
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-600 dark:text-zinc-400">
                Verify pre-filled parameters before generating the itinerary.
              </DialogDescription>
            </DialogHeader>

            <div className="p-6 space-y-4">
              {/* Client Info */}
              <div className="bg-white/5 border border-white/10 rounded-xl p-4 space-y-2">
                <p className="text-[10px] font-bold text-slate-600 dark:text-zinc-400 uppercase tracking-wider">Client Information</p>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-zinc-500 block text-[10px]">Name</span>
                    <span className="font-semibold text-white">{enquiryBanner.rawResponse.client_name || "N/A"}</span>
                  </div>
                  <div>
                    <span className="text-zinc-500 block text-[10px]">Email</span>
                    <span className="font-semibold text-white font-mono">{enquiryBanner.rawResponse.client_email || "N/A"}</span>
                  </div>
                </div>
              </div>

              {/* Trip Route & Dates */}
              <div className="bg-white/5 border border-white/10 rounded-xl p-4 space-y-3">
                <p className="text-[10px] font-bold text-slate-600 dark:text-zinc-400 uppercase tracking-wider flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-purple-400" /> Route & Schedule
                </p>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-zinc-500 block text-[10px]">Starting Location</span>
                    <span className="font-semibold text-zinc-200">{enquiryBanner.rawResponse.starting_location || "New Delhi"}</span>
                  </div>
                  <div>
                    <span className="text-zinc-500 block text-[10px]">Destinations</span>
                    <span className="font-semibold text-purple-300">{enquiryBanner.rawResponse.destinations}</span>
                  </div>
                  {enquiryBanner.rawResponse.ending_location && (
                    <div>
                      <span className="text-zinc-500 block text-[10px]">Ending Location</span>
                      <span className="font-semibold text-zinc-200">{enquiryBanner.rawResponse.ending_location}</span>
                    </div>
                  )}
                  {(enquiryBanner.rawResponse.start_date || enquiryBanner.rawResponse.end_date) && (
                    <div>
                      <span className="text-zinc-500 block text-[10px]">Travel Dates</span>
                      <span className="font-semibold text-zinc-200 flex items-center gap-1 mt-0.5">
                        <Calendar className="w-3.5 h-3.5 text-slate-600 dark:text-zinc-400" />
                        {[enquiryBanner.rawResponse.start_date, enquiryBanner.rawResponse.end_date].filter(Boolean).map(d => new Date(d!).toLocaleDateString()).join(" → ")}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Travellers & Style */}
              <div className="bg-white/5 border border-white/10 rounded-xl p-4 space-y-3">
                <p className="text-[10px] font-bold text-slate-600 dark:text-zinc-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-purple-400" /> Travellers & Style
                </p>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-zinc-500 block text-[10px]">Pax Breakdown</span>
                    <span className="font-semibold text-zinc-200">
                      {[
                        enquiryBanner.rawResponse.adult_pax ? `${enquiryBanner.rawResponse.adult_pax} Adult(s)` : "",
                        enquiryBanner.rawResponse.child_pax ? `${enquiryBanner.rawResponse.child_pax} Child(ren)` : "",
                        enquiryBanner.rawResponse.infant_pax ? `${enquiryBanner.rawResponse.infant_pax} Infant(s)` : "",
                      ].filter(Boolean).join(", ") || "Standard"}
                    </span>
                  </div>
                  {enquiryBanner.rawResponse.trip_type && (
                    <div>
                      <span className="text-zinc-500 block text-[10px]">Trip Style</span>
                      <span className="font-semibold text-zinc-200 capitalize">{enquiryBanner.rawResponse.trip_type}</span>
                    </div>
                  )}
                </div>

                {enquiryBanner.rawResponse.travel_methods && enquiryBanner.rawResponse.travel_methods.length > 0 && (
                  <div>
                    <span className="text-zinc-500 block text-[10px] mb-1">Travel Methods</span>
                    <div className="flex flex-wrap gap-1.5">
                      {enquiryBanner.rawResponse.travel_methods.map((m) => (
                        <span key={m} className="px-2 py-0.5 bg-white/10 border border-white/15 rounded text-[11px] font-medium text-zinc-200">
                          {m}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Preferences & Requests */}
              {(enquiryBanner.rawResponse.must_include || enquiryBanner.rawResponse.avoid || enquiryBanner.rawResponse.special_requests || enquiryBanner.rawResponse.budget) && (
                <div className="bg-white/5 border border-white/10 rounded-xl p-4 space-y-3">
                  <p className="text-[10px] font-bold text-slate-600 dark:text-zinc-400 uppercase tracking-wider">Preferences & Requests</p>
                  {enquiryBanner.rawResponse.budget && (
                    <div>
                      <span className="text-zinc-500 block text-[10px]">Budget</span>
                      <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                        {enquiryBanner.rawResponse.currency || "INR"} {enquiryBanner.rawResponse.budget.toLocaleString()}
                      </span>
                    </div>
                  )}
                  {enquiryBanner.rawResponse.must_include && (
                    <div>
                      <span className="text-zinc-500 block text-[10px]">Must Include</span>
                      <span className="text-xs text-zinc-200">{enquiryBanner.rawResponse.must_include}</span>
                    </div>
                  )}
                  {enquiryBanner.rawResponse.avoid && (
                    <div>
                      <span className="text-zinc-500 block text-[10px]">Things to Avoid</span>
                      <span className="text-xs text-zinc-200">{enquiryBanner.rawResponse.avoid}</span>
                    </div>
                  )}
                  {enquiryBanner.rawResponse.special_requests && (
                    <div>
                      <span className="text-zinc-500 block text-[10px]">Special Requests</span>
                      <span className="text-xs text-zinc-200">{enquiryBanner.rawResponse.special_requests}</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            <DialogFooter className="p-4 border-t border-white/10 bg-[#0c0c0e]/95 flex items-center justify-between gap-3">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsReviewModalOpen(false)}
                className="h-9 text-xs border-white/15 bg-white/5 text-zinc-300 hover:text-white rounded-xl cursor-pointer"
              >
                Close & Edit in Form
              </Button>
              <Button
                size="sm"
                onClick={handleDirectGenerate}
                disabled={isGenerating}
                className="h-9 text-xs aurora-gradient text-white font-bold rounded-xl cursor-pointer px-5"
              >
                <Zap className="w-3.5 h-3.5 mr-1.5" />
                <span>{isGenerating ? "Generating..." : "Generate Itinerary"}</span>
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

    </section>
  );
}


