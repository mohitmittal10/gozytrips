// Thin orchestrator shell for The Lab wiring hooks and components together (<150 lines)
"use client";

import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useForm } from "react-hook-form";
import { useSearchParams } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { ClipboardList, X, MapPin, Calendar, Users, DollarSign, CheckCircle2, ArrowLeft } from "@/components/icons";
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
import { theLabSteps, loadingTexts, REVIEW_STEP_INDEX } from "@/constants/the-lab";
import {
  buildEnquiryInitialPricing,
  buildEnquiryPrefillContext,
  mapEnquiryResponseToLabForm,
  parseEnquiryDate,
  resolveInitialLabTab,
  type EnquiryPrefillContext,
} from "@/lib/the-lab/enquiry-prefill";
import { getCurrencySymbol } from "@/lib/utils/currency";
import { useItineraryGeneration } from "@/hooks/the-lab/useItineraryGeneration";
import {
  useItineraryPersistence,
  shouldApplyLoadedPersistenceSnapshot,
} from "@/hooks/the-lab/useItineraryPersistence";
import { useItinerarySave } from "@/hooks/the-lab/useItinerarySave";
import { useBaseCostCalculator } from "@/hooks/the-lab/useBaseCostCalculator";
import { formatTitleCase } from "@/components/pdf/utils";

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

  const [activeLabTab, setActiveLabTabState] = useState<ActiveLabTab>(
    itineraryIdFromUrl ? 'itinerary' : 'new'
  );

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlTab = params.get("tab") as ActiveLabTab | null;
    const storedTab = localStorage.getItem("the_lab_active_tab") as ActiveLabTab | null;
    const resolved = resolveInitialLabTab({
      urlTab,
      hasEnquiry: Boolean(params.get("enquiry")),
      hasItinerary: Boolean(params.get("itineraryId")),
      storedTab,
    });
    activeLabTabRef.current = resolved;
    setActiveLabTabState(resolved);
    if (params.get("enquiry") && !params.get("itineraryId") && !urlTab) {
      localStorage.setItem("the_lab_active_tab", "new");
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

  const [enquiryContext, setEnquiryContext] = useState<EnquiryPrefillContext | null>(null);
  const [isPrefillingEnquiry, setIsPrefillingEnquiry] = useState<boolean>(
    Boolean(enquiryIdFromUrl && !itineraryIdFromUrl)
  );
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
  const agencySettingsRef = useRef(agencySettings);
  agencySettingsRef.current = agencySettings;
  const supabase = createClient();
  const [currentTripId, setCurrentTripId] = useState<string | null>(itineraryIdFromUrl);
  const { loadedData, isLoading, saveAll, saveNow, resetForNewTrip, syncSavedPayload } = useItineraryPersistence({
    currentTripId,
    setCurrentTripId,
    skipInitialDraftLoad: Boolean(enquiryIdFromUrl && !itineraryIdFromUrl),
  });
  const { isGenerating, itinerary, setItinerary, generate } = useItineraryGeneration();
  const [isFinalizingGeneration, setIsFinalizingGeneration] = useState(false);
  const isGeneratingOrFinalizing = isGenerating || isFinalizingGeneration;
  const isGeneratingRef = useRef(false);
  isGeneratingRef.current = isGeneratingOrFinalizing;
  const currentTripIdRef = useRef<string | null>(currentTripId);
  currentTripIdRef.current = currentTripId;
  const enquiryIdFromUrlRef = useRef<string | null>(enquiryIdFromUrl);
  enquiryIdFromUrlRef.current = enquiryIdFromUrl;
  const itineraryIdFromUrlRef = useRef<string | null>(itineraryIdFromUrl);
  itineraryIdFromUrlRef.current = itineraryIdFromUrl;
  const lastAppliedLoadedDataRef = useRef<typeof loadedData>(null);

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

  // Hydrate store from persistence (once per distinct loadedData snapshot)
  useEffect(() => {
    if (loadedData) {
      const hasActiveEnquiry = Boolean(
        enquiryIdFromUrlRef.current && !itineraryIdFromUrlRef.current
      );
      const hasLiveItinerary = Boolean(
        (useLabStore.getState().itinerary as any)?.itinerary?.length
      );
      const shouldApply = shouldApplyLoadedPersistenceSnapshot({
        loadedData,
        lastAppliedLoadedData: lastAppliedLoadedDataRef.current,
        isGenerating: isGeneratingRef.current,
        hasActiveEnquiry,
        hasLiveItinerary,
      });

      if (!shouldApply) {
        return;
      }

      lastAppliedLoadedDataRef.current = loadedData;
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

      const activeTripId = currentTripIdRef.current;
      if (loadedData.tripMetadata && activeTripId && activeTripId !== formSyncedForIdRef.current) {
        setCurrentStep(0);
        form.reset({
          ...loadedData.tripMetadata,
          endingLocation: loadedData.tripMetadata.endingLocation ?? "",
          mustInclude: loadedData.tripMetadata.mustInclude ?? "",
          avoid: loadedData.tripMetadata.avoid ?? "",
          daywiseDestinations: loadedData.tripMetadata.daywiseDestinations ?? "",
          leisureDay: loadedData.tripMetadata.leisureDay ?? undefined,
          hotels: loadedData.hotels || [],
        } as any);
        formSyncedForIdRef.current = activeTripId;
      }

      // If an existing trip record has no generated days yet (incomplete draft),
      // land on the form tab so the user can review/generate immediately.
      if (activeTripId && !(loadedData.itinerary as any)?.itinerary?.length && activeLabTabRef.current === 'itinerary') {
        setActiveLabTab('new');
      }
    } else if (queryFromUrl && !enquiryIdFromUrl) {
      const currentVals = form.getValues();
      if (!currentVals.destinations) {
        form.setValue('destinations', queryFromUrl);
      }
    }
  }, [loadedData, setItinerary, form, queryFromUrl, loadStateFromPersistence, enquiryIdFromUrl, setActiveLabTab]);

  // Pre-fill form from ?enquiry=<responseId> (Leads "Generate in The Lab" reviewable flow)
  useEffect(() => {
    if (!enquiryIdFromUrl || itineraryIdFromUrl) {
      setIsPrefillingEnquiry(false);
      return;
    }

    let cancelled = false;
    setIsPrefillingEnquiry(true);
    setActiveLabTab('new');

    // Clear any stale draft/trip state before prefilling the enquiry form
    formSyncedForIdRef.current = null;
    setItinerary(null);
    useLabStore.getState().resetStore();
    setCurrentTripId(null);
    useLabStore.getState().setIsEditing(false);
    resetForNewTrip();

    const prefillFromEnquiry = async () => {
      try {
        const res = await fetch(`/api/enquiry-responses/${enquiryIdFromUrl}/prefill`);
        if (!res.ok) {
          throw new Error("Could not load lead enquiry details.");
        }
        const { response }: { response: ClientEnquiryResponse } = await res.json();
        if (cancelled) return;

        const currentAgency = agencySettingsRef.current as any;
        const prefillValues = mapEnquiryResponseToLabForm(
          response,
          currentAgency?.default_meal_plan || "CP"
        );
        const context = buildEnquiryPrefillContext(response);
        const initialPricing = buildEnquiryInitialPricing(response, currentAgency);

        form.reset(prefillValues as any);
        useLabStore.getState().setTripMetadata({
          ...prefillValues,
          budget: response.budget ?? null,
        } as any);
        useLabStore.getState().setPricing(initialPricing);
        setEnquiryContext(context);

        if (response.client_id) {
          useLabStore.getState().setSelectedClientId(response.client_id);
        }

        // Open directly on the Review & Confirm section with top navigation enabled across all sections
        setCurrentStep(REVIEW_STEP_INDEX);
      } catch (err: any) {
        if (!cancelled) {
          console.error("[TheLab] Failed to pre-fill from enquiry:", err);
          toast({
            variant: "destructive",
            title: "Could Not Load Lead Enquiry",
            description: err?.message || "Please return to Leads and try again.",
          });
        }
      } finally {
        if (!cancelled) {
          setIsPrefillingEnquiry(false);
        }
      }
    };

    prefillFromEnquiry();
    return () => {
      cancelled = true;
    };
  }, [enquiryIdFromUrl, itineraryIdFromUrl, form, setActiveLabTab, setItinerary, resetForNewTrip, toast]);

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
        const existingBudget = useLabStore.getState().tripMetadata?.budget;
        setTripMetadata(
          existingBudget !== undefined
            ? ({ ...values, budget: existingBudget } as any)
            : (values as any)
        );
      }, 200);

      // Only sync wizard stay preferences into store while actively filling the wizard (tab 'new')
      if (activeLabTabRef.current === 'new' && values.hotels) {
        // Only update if they are different to prevent loop
        const formHotelsJson = JSON.stringify(values.hotels);
        const stateHotelsJson = JSON.stringify(useLabStore.getState().hotels);
        if (formHotelsJson !== stateHotelsJson) {
          setHotels((values.hotels as any[]) || []);
        }
      }
    });
    return () => {
      if (formWatchDebounceRef.current) {
        clearTimeout(formWatchDebounceRef.current);
        formWatchDebounceRef.current = null;
      }
      subscription.unsubscribe();
    };
  }, [form, setHotels, setTripMetadata]);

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

  const handleDismissEnquiry = useCallback(() => {
    setEnquiryContext(null);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.delete("enquiry");
      window.history.replaceState({}, "", url.toString());
    }
  }, []);

  const handleCreateNew = useCallback(() => {
    if (formWatchDebounceRef.current) {
      clearTimeout(formWatchDebounceRef.current);
      formWatchDebounceRef.current = null;
    }
    form.reset({
      startingLocation: "", endingLocation: "", startDate: undefined, endDate: undefined, destinations: "", travelTimePreference: "no_preference", tripType: "relaxed", mealPlan: (agencySettings as any)?.default_meal_plan || "CP", leisureTime: false, daywiseDestinations: "", hotels: []
    });
    formSyncedForIdRef.current = null; // allow next history trip to reset the form
    lastAppliedLoadedDataRef.current = null;
    setEnquiryContext(null);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.delete("enquiry");
      url.searchParams.delete("itineraryId");
      window.history.replaceState({}, "", url.toString());
    }
    setItinerary(null);
    resetStore();
    setCurrentTripId(null); setStoreIsEditing(false); setCurrentStep(0);
    // Reset persistence WITHOUT writing to DB. This cancels pending auto-save
    // timers and nulls the ref so no phantom records get created.
    resetForNewTrip();
    setActiveLabTab('new');
  }, [form, setItinerary, resetStore, resetForNewTrip, agencySettings, setStoreIsEditing, setActiveLabTab]);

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
  }, [currentTripId, user?.id, supabase, setSelectedStatus]);

  const handleNext = useCallback(async () => {
    const fields = theLabSteps[currentStep]?.fields || [];
    const isValid = fields.length === 0 ? true : await form.trigger(fields as any);
    if (isValid && currentStep < theLabSteps.length - 1) setCurrentStep(c => c + 1);
  }, [currentStep, form]);

  const onSubmit = useCallback(async (values: TheLabFormValues, feedback?: string) => {
    if (process.env.NODE_ENV === 'development') {
      console.log("[TheLab] onSubmit", { hasFeedback: !!feedback });
    }
    if (formWatchDebounceRef.current) {
      clearTimeout(formWatchDebounceRef.current);
      formWatchDebounceRef.current = null;
    }
    const activeEnquiry = enquiryContext;
    const enrichedMetadata: TripMetadata = {
      ...values,
      ...(activeEnquiry?.budget != null ? { budget: activeEnquiry.budget } : {}),
    };
    setTripMetadata(enrichedMetadata);

    const initialEnquiryPricing =
      !feedback && activeEnquiry?.rawResponse
        ? buildEnquiryInitialPricing(activeEnquiry.rawResponse, agencySettingsRef.current)
        : undefined;

    if (!feedback) {
      // Fresh generation: decouple from any existing record and clear previous itinerary
      // so background autosave never overwrites the new itinerary with stale state.
      lastAppliedLoadedDataRef.current = null;
      setCurrentTripId(null);
      setItinerary(null);
      useLabStore.getState().setItinerary(null);
      setHotels((values.hotels as any[]) || []);
      setFlights([]);
      setCabs([]);
      setBuses([]);
      setPricing(initialEnquiryPricing);
      setInclusions("");
      setExclusions("");
      setTermsAndConditions("");
      setCancellationPolicy("");
      setPaymentMethods("");
      resetForNewTrip();
    }

    // Run AI generation — no DB writes happen during this.
    const res = await generate(values, feedback, enrichedMetadata);

    if (res) {
      setIsFinalizingGeneration(true);
      try {
        if (!feedback) {
          let resolvedClientId = "none";
          let shareToken = "";

          if (typeof window !== 'undefined') {
            shareToken = window.crypto?.randomUUID ? window.crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
              const r = Math.random() * 16 | 0;
              const v = c == 'x' ? r : (r & 0x3 | 0x8);
              return v.toString(16);
            });
          }

          if (activeEnquiry?.responseId && user?.id) {
            try {
              // 1. Fetch enquiry response to get client email and name
              const { data: respData, error: respErr } = await supabase
                .from("client_enquiry_responses")
                .select("client_email, client_name, client_id")
                .eq("id", activeEnquiry.responseId)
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
          const nextTripMetadata: TripMetadata = {
            ...values,
            ...(activeEnquiry?.budget != null ? { budget: activeEnquiry.budget } : {}),
            title: (res as any)?.title || (res as any)?.tripTitle,
          };
          setHotels(mappedHotels);
          setTripMetadata(nextTripMetadata);

          const enquiryWorkflowStatus = activeEnquiry?.workflowStatus || "submitted";
          const initialLabStatus = activeEnquiry?.responseId
            ? leadWorkflowToItineraryStatus(enquiryWorkflowStatus)
            : "draft";

          // Merge any images already resolved in background while resolving client info
          const storeDays = (useLabStore.getState().itinerary as any)?.itinerary;
          const itineraryForSave = Array.isArray(storeDays) && Array.isArray((res as any).itinerary)
            ? {
                ...res,
                itinerary: (res as any).itinerary.map((day: any, idx: number) => {
                  const storeDay = storeDays[idx];
                  if (!storeDay?.imageUrl) return day;
                  return {
                    ...day,
                    imageUrl: storeDay.imageUrl,
                    imageStatus: storeDay.imageStatus,
                    imageConfidence: storeDay.imageConfidence,
                    imageScore: storeDay.imageScore,
                    imageAttribution: storeDay.imageAttribution,
                  };
                }),
              }
            : res;

          let newTripId: string | null = null;
          try {
            console.log("[TheLab index.tsx] Calling saveNow to insert new itinerary. values.hotels count:", values.hotels?.length || 0);
            newTripId = await saveNow({
              itinerary: itineraryForSave,
              hotels: mappedHotels,
              flights: [],
              cabs: [],
              buses: [],
              pricing: initialEnquiryPricing,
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
          } catch (saveErr) {
            console.error("[TheLab index.tsx] Failed to save newly generated itinerary:", saveErr);
            toast({
              variant: "destructive",
              title: "Itinerary Generated, Save Pending",
              description: "Your itinerary is ready below, but could not be saved to the cloud right now. Click Save to retry.",
            });
          }

          if (newTripId) {
            formSyncedForIdRef.current = newTripId;
            setSelectedStatus(initialLabStatus);
          }

          if (resolvedClientId !== "none") {
            setSelectedClientId(resolvedClientId);
          }

          if (newTripId && activeEnquiry?.responseId) {
            const shareUrl = shareToken ? `${window.location.origin}/invoice/${shareToken}` : null;
            try {
              const { error: linkErr } = await supabase
                .from("client_enquiry_responses")
                .update({
                  converted_itinerary_id: newTripId,
                  status: "converted",
                  converted_at: new Date().toISOString(),
                  workflow_status: enquiryWorkflowStatus,
                  client_id: resolvedClientId === "none" ? null : resolvedClientId,
                  ...(shareUrl ? { itinerary_share_url: shareUrl } : {})
                })
                .eq("id", activeEnquiry.responseId);

              if (linkErr) {
                throw linkErr;
              }
            } catch (err) {
              console.error("Failed to link generated itinerary to enquiry response via client SDK, retrying API:", err);
              if (activeEnquiry.formId) {
                try {
                  await fetch(`/api/enquiry-forms/${activeEnquiry.formId}/responses/${activeEnquiry.responseId}`, {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      status: "converted",
                      converted_itinerary_id: newTripId,
                      workflow_status: enquiryWorkflowStatus,
                      ...(shareUrl ? { itinerary_share_url: shareUrl } : {}),
                    }),
                  });
                } catch (apiErr) {
                  console.error("Fallback API link failed:", apiErr);
                }
              }
            }
          }

          if (newTripId && typeof window !== "undefined") {
            const url = new URL(window.location.href);
            url.searchParams.delete("enquiry");
            url.searchParams.set("itineraryId", newTripId);
            window.history.replaceState({}, "", url.toString());
          }
        }
        setEnquiryContext(null);
        console.log("[TheLab index.tsx] Switching active tab to 'itinerary'");
        setActiveLabTab('itinerary');
        setCurrentStep(0);
      } finally {
        setIsFinalizingGeneration(false);
      }
    } else {
      console.warn("[TheLab index.tsx] Generation did not return a result.");
    }
  }, [generate, setCurrentTripId, saveNow, resetForNewTrip, setHotels, setFlights, setCabs, setBuses, setPricing, setInclusions, setExclusions, setTermsAndConditions, setCancellationPolicy, setPaymentMethods, enquiryContext, fetchClients, user, supabase, setSelectedClientId, setSelectedStatus, setTripMetadata, setItinerary, setActiveLabTab, toast]);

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

  const handleJumpToReview = useCallback(() => {
    setActiveLabTab('new');
    setCurrentStep(REVIEW_STEP_INDEX);
  }, [setActiveLabTab]);

  return (
    <section id="the-lab" className="w-full mx-auto pt-0 pb-10 bg-[#EFECE5] dark:bg-black min-h-screen">
      {/* Enquiry pre-fill banner */}
      {enquiryContext && !itinerary && (
        <div className="mt-3 w-full bg-white/85 dark:bg-gradient-to-r dark:from-purple-950/80 dark:via-indigo-950/80 dark:to-zinc-950 border-b border-purple-500/20 dark:border-purple-500/30 px-3 sm:px-4 py-3 shadow-sm dark:shadow-lg backdrop-blur-xl">
          <div className="max-w-[1500px] mx-auto relative flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
            <div className="flex items-start sm:items-center gap-2.5 sm:gap-3 min-w-0 w-full md:w-auto pr-8 md:pr-0">
              <ClipboardList className="w-5 h-5 text-purple-600 dark:text-purple-300 shrink-0" />
              <div className="space-y-0.5 min-w-0 flex-1">
                <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-zinc-100 break-words">
                  Pre-filled from <span className="text-purple-600 dark:text-purple-300 font-bold break-all">{enquiryContext.clientName}</span>&apos;s lead enquiry
                </p>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-zinc-400">
                  {enquiryContext.rawResponse?.destinations && (
                    <span className="flex items-center gap-1 text-slate-700 dark:text-zinc-300">
                      <MapPin className="w-3 h-3 text-purple-500 dark:text-purple-400 shrink-0" />
                      {enquiryContext.rawResponse.destinations}
                    </span>
                  )}
                  {enquiryContext.rawResponse?.start_date && (
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3 h-3 shrink-0" />
                      {(parseEnquiryDate(enquiryContext.rawResponse.start_date) || new Date(enquiryContext.rawResponse.start_date)).toLocaleDateString()}
                    </span>
                  )}
                  <span className="flex items-center gap-1">
                    <Users className="w-3 h-3 shrink-0" />
                    {enquiryContext.adultPax + enquiryContext.childPax + enquiryContext.infantPax} Pax
                  </span>
                  {enquiryContext.budget ? (
                    <span className="flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                      <DollarSign className="w-3 h-3 shrink-0" />
                      {getCurrencySymbol(enquiryContext.currency as any)}
                      {Number(enquiryContext.budget).toLocaleString("en-IN")}
                    </span>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full md:w-auto justify-start sm:justify-end">
              <Button
                variant="outline"
                size="sm"
                asChild
                className="flex-1 sm:flex-initial h-8 text-xs border-slate-300 dark:border-white/15 bg-white dark:bg-white/5 text-slate-700 dark:text-zinc-200 hover:text-slate-900 dark:hover:text-white rounded-lg cursor-pointer"
              >
                <a href="/leads">
                  <ArrowLeft className="w-3.5 h-3.5 mr-1.5" />
                  <span>Back to Leads</span>
                </a>
              </Button>

              {!(activeLabTab === 'new' && currentStep === REVIEW_STEP_INDEX) && (
                <Button
                  size="sm"
                  onClick={handleJumpToReview}
                  className="flex-1 sm:flex-initial h-8 text-xs bg-primary text-white font-bold rounded-lg cursor-pointer shadow-sm hover:brightness-110"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
                  <span>Review &amp; Confirm</span>
                </Button>
              )}

              <button
                type="button"
                onClick={handleDismissEnquiry}
                className="absolute top-0 right-0 md:static text-slate-400 dark:text-zinc-500 hover:text-slate-900 dark:hover:text-white transition-colors p-1.5 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 shrink-0 cursor-pointer md:ml-1"
                title="Detach Lead Enquiry"
                aria-label="Detach Lead Enquiry"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}
      {showItineraryHeader && (
        <div className={cn("w-full fixed top-0 z-40 bg-[#EFECE5]/90 dark:bg-black/90 backdrop-blur-xl border-b border-slate-200 dark:border-white/5 transition-all duration-300 ease-in-out", scrolled ? "translate-y-0 opacity-100 pointer-events-auto" : "-translate-y-full opacity-0 pointer-events-none")}>
          <div className="max-w-[1500px] mx-auto px-4 sm:px-5 lg:px-6">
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
        "w-full max-w-[1500px] mx-auto px-4 sm:px-5 lg:px-6 pb-16 sm:pb-8",
        isDesigningNew ? "mt-3 lg:mt-0 lg:pt-3" : "mt-3 lg:mt-6"
      )}>
        <div className={cn("transition-all duration-500", isEditing && "blur-[1px] opacity-40 pointer-events-none")}>
          <TheLabMobileTabs activeLabTab={activeLabTab} setActiveLabTab={setActiveLabTab} clients={clients} selectedClientId={selectedClientId} setSelectedClientId={setSelectedClientId} selectedStatus={selectedStatus} setSelectedStatus={handleStatusChangeAction} handleCreateNew={handleCreateNew} onOpenAddClient={() => setIsAddClientOpen(true)} />
        </div>

        <div className="flex flex-row items-start gap-4 lg:gap-5 w-full">
          <div
            style={{ left: 'max(16px, calc((100vw - 1500px) / 2 + 24px))' }}
            className={cn(
              "hidden lg:flex flex-col shrink-0 fixed z-40 transition-all duration-300",
              showItineraryHeader && scrolled ? "top-20" : "top-24",
              isEditing && "blur-[1px] opacity-40 pointer-events-none",
              isSidebarExpanded ? "w-56" : "w-14"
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
          <div className={cn("hidden lg:block shrink-0 transition-all duration-300 pointer-events-none", isSidebarExpanded ? "w-56" : "w-14")} />

          <div className={cn(
            "flex-1 min-w-0 flex flex-col",
            isDesigningNew || !itinerary || ['history', 'pricing'].includes(activeLabTab) ? "items-center justify-center" : "w-full"
          )}>
            <div className={cn(
              ['history', 'pricing'].includes(activeLabTab) ? "w-full" :
                (isDesigningNew || !itinerary ? "w-full max-w-4xl" : "w-full")
            )}>
              {/* Mobile / tablet: summary panel rendered in normal flow above tab content */}
              {isViewingItinerary && itinerary && (
                <div className={cn(
                  activeLabTab === 'pricing' ? "min-[761px]:hidden" : "lg:hidden",
                  "w-full mb-4 sm:mb-6 transition-all duration-500",
                  isEditing && "blur-[1px] opacity-40 pointer-events-none"
                )}>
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
                    summaryOnly={activeLabTab !== 'itinerary'}
                    onOpenAddClient={() => setIsAddClientOpen(true)}
                    onRegenerateItinerary={handleRegenerateItinerary}
                    onUpdateTripMetadata={handleUpdateTripMetadata}
                  />
                </div>
              )}
              {(isGenerating && !itinerary) || (isFinalizingGeneration && activeLabTab === 'new') || isLoading || isPrefillingEnquiry ? (
                <div className="py-24 flex flex-col items-center min-h-[400px] justify-center space-y-12">
                  <UniqueLoading variant="morph" size="lg" />
                  <div className="h-8">
                    <ShiningText
                      text={
                        isPrefillingEnquiry
                          ? "Loading Lead Enquiry..."
                          : isLoading
                            ? "Restoring from Archive..."
                            : loadingTexts[loadingTextIndex]
                      }
                    />
                  </div>
                </div>
              ) : (
                <>
                  {isViewingItinerary && (itinerary?.itinerary?.length ?? 0) > 0 && (
                    <div className={cn(
                      "transition-all duration-500",
                      activeLabTab !== 'itinerary' && "max-[760px]:hidden",
                      isEditing && "blur-[1px] opacity-40 pointer-events-none"
                    )}>
                      <TheLabHero itinerary={itinerary} title={tripTitle} />
                    </div>
                  )}
                  <TheLabTabContent
                    currentTripId={currentTripId}
                    activeLabTab={activeLabTab}
                    isGenerating={isGeneratingOrFinalizing}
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
                    enquiryContext={enquiryContext}
                  />
                </>
              )}
            </div>
          </div>

          {/* Spacer to maintain layout column width for the fixed right panel */}
          {isViewingItinerary && itinerary && activeLabTab !== 'pricing' && (
            <div className="hidden lg:block shrink-0 w-[300px] xl:w-[330px] 2xl:w-[360px] transition-all duration-300 pointer-events-none" />
          )}
        </div>
      </div>

      {/* Desktop fixed right panel -- behaves exactly like TheLabSidebar */}
      {isViewingItinerary && itinerary && activeLabTab !== 'pricing' && (
        <div
          style={{ right: 'max(16px, calc((100vw - 1500px) / 2 + 24px))' }}
          className={cn(
            "hidden lg:flex flex-col shrink-0 fixed z-30 transition-all duration-300",
            showItineraryHeader && scrolled ? "top-20" : "top-24",
            "w-[300px] xl:w-[330px] 2xl:w-[360px]",
            "max-h-[calc(100vh-120px)] overflow-y-auto no-scrollbar",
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
    </section>
  );
}


