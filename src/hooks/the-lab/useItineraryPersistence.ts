// Handles debounced localized reading & writing of itinerary data using Supabase itineraries table
import { useState, useEffect, useRef, useCallback } from "react";
import { format } from "date-fns";
import type { LoadedPersistenceData } from "@/types/the-lab";
import { createClient } from "@/lib/supabase/client";
import { calcPricingBreakdown } from "@/services/financial";
import { defaultPricingConfig, DEFAULT_CURRENCY } from "@/types/pricing";
import { useLabStore } from "@/store/the-lab/labStore";

import { formatTitleCase } from "@/components/pdf/utils";
import { sanitizeItineraryObject } from "@/lib/sanitize-itinerary-html";
import {
  normalizeItineraryStatus,
  syncLeadWorkflowStatusFromItinerary,
} from "@/services/itinerary";

export function buildComparisonPayload(data: Partial<LoadedPersistenceData>) {
  const pricingCfg = {
    ...defaultPricingConfig,
    ...(data.pricing || {}),
    manualOptions: data.pricing?.manualOptions ?? [],
    milestones: data.pricing?.milestones ?? defaultPricingConfig.milestones,
  };

  const formValues = data.tripMetadata || {};
  const startLoc = formValues.startingLocation;
  const dests = formValues.destinations;

  let nightsDaysSuffix = "";
  if (formValues.startDate && formValues.endDate) {
    const s = new Date(formValues.startDate);
    const e = new Date(formValues.endDate);
    if (!isNaN(s.getTime()) && !isNaN(e.getTime()) && e > s) {
      const totalDays = Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24));
      nightsDaysSuffix = ` ${totalDays}N ${totalDays + 1}D`;
    }
  }

  let rawTitle = (data.itinerary as any)?.title || (data.itinerary as any)?.tripTitle || (data.tripMetadata as any)?.title || (data as any)?.title || "";
  if (!rawTitle && dests) {
    if (startLoc) {
      rawTitle = `${startLoc} to ${dests}${nightsDaysSuffix}`;
    } else {
      rawTitle = `Trip to ${dests}${nightsDaysSuffix}`;
    }
  }
  const generatedTitle = formatTitleCase(rawTitle || "Untitled Lab Draft");

  const cleanedItinerary = data.itinerary
    ? {
        ...data.itinerary,
        ...(Array.isArray((data.itinerary as any).itinerary)
          ? {
              itinerary: (data.itinerary as any).itinerary.map((day: any) => {
                if (!day || typeof day !== "object" || !("imageLoading" in day)) return day;
                const { imageLoading: _ignored, ...restDay } = day;
                return restDay;
              }),
            }
          : {}),
      }
    : {};

  const itineraryData = {
    ...cleanedItinerary,
    title: generatedTitle,
    tripTitle: generatedTitle,
    hotels: data.hotels || [],
    flights: data.flights || [],
    cabs: data.cabs || [],
    buses: data.buses || [],
    pricing: pricingCfg,
    inclusions: data.inclusions !== undefined ? data.inclusions : "",
    exclusions: data.exclusions !== undefined ? data.exclusions : "",
    termsAndConditions: data.termsAndConditions !== undefined ? data.termsAndConditions : "",
    cancellationPolicy: data.cancellationPolicy !== undefined ? data.cancellationPolicy : "",
    paymentMethods: data.paymentMethods !== undefined ? data.paymentMethods : "",
  };

  let startDate = null;
  let endDate = null;
  if (formValues.startDate) {
    const d = new Date(formValues.startDate);
    if (!isNaN(d.getTime())) startDate = format(d, "yyyy-MM-dd");
  }
  if (formValues.endDate) {
    const d = new Date(formValues.endDate);
    if (!isNaN(d.getTime())) endDate = format(d, "yyyy-MM-dd");
  }

  const { finalTotal } = calcPricingBreakdown({
    itinerary: (data.itinerary as any)?.itinerary || [],
    hotels: data.hotels || [],
    flights: data.flights || [],
    cabs: data.cabs || [],
    buses: data.buses || [],
    pricing: pricingCfg
  });

  const normalizedFormValues = {
    ...formValues,
    startDate: startDate,
    endDate: endDate,
  };

  return {
    title: generatedTitle,
    status: normalizeItineraryStatus(data.selectedStatus || "draft"),
    starting_location: formValues.startingLocation || "In Preparation",
    ending_location: formValues.endingLocation || formValues.startingLocation || "In Preparation",
    destinations: dests || "TBD",
    start_date: startDate || "1970-01-01",
    end_date: endDate || "1970-01-01",
    budget: formValues.budget || null,
    adult_pax: Number(pricingCfg.adultPax || 2),
    child_pax: Number(pricingCfg.childPax || 0),
    infant_pax: Number(pricingCfg.infantPax || 0),
    markup_value: Number(pricingCfg.markupValue || 15),
    markup_type: pricingCfg.markupType || 'percentage',
    tax_percentage: Number(pricingCfg.taxPercentage || 0),
    client_price: finalTotal > 0 ? finalTotal : null,
    itinerary_data: itineraryData,
    generation_preferences: normalizedFormValues,
    client_id: data.selectedClientId === "none" ? null : data.selectedClientId,
    show_timestamps: data.showTimestamps ?? true,
    selected_theme: data.selectedTheme || 'classic',
    pdf_overrides: data.pdfOverrides || {},
    draft_source_itinerary_id: data.draftSourceItineraryId || null,
    currency: pricingCfg.currency,
  };
}

export function getStorePersistenceSnapshot(): Partial<LoadedPersistenceData> {
  const s = useLabStore.getState();
  return {
    itinerary: s.itinerary as any,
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
  };
}

export function shouldSkipSilentRefetch({
  hasPendingSaveTimer,
  inFlightSaves,
  autosaveStatus,
  currentStorePayload,
  lastSavedPayload,
}: {
  hasPendingSaveTimer: boolean;
  inFlightSaves: number;
  autosaveStatus: string;
  currentStorePayload: string;
  lastSavedPayload: string;
}): boolean {
  if (hasPendingSaveTimer || inFlightSaves > 0 || autosaveStatus === "saving") {
    return true;
  }
  if (lastSavedPayload && currentStorePayload !== lastSavedPayload) {
    return true;
  }
  return false;
}

/**
 * Guards persistence → store hydration so a stale `loadedData` reference or a
 * delayed empty snapshot can never overwrite an in-flight generation, a live
 * generated itinerary, or a prefilled Lead enquiry.
 */
export function shouldApplyLoadedPersistenceSnapshot({
  loadedData,
  lastAppliedLoadedData,
  isGenerating,
  hasActiveEnquiry,
  hasLiveItinerary,
}: {
  loadedData: LoadedPersistenceData | null;
  lastAppliedLoadedData: LoadedPersistenceData | null;
  isGenerating: boolean;
  hasActiveEnquiry: boolean;
  hasLiveItinerary: boolean;
}): boolean {
  if (!loadedData || loadedData === lastAppliedLoadedData) {
    return false;
  }
  if (isGenerating) {
    return false;
  }
  const isEmptySnapshot =
    !loadedData.itinerary &&
    !loadedData.tripMetadata &&
    (!loadedData.hotels || loadedData.hotels.length === 0);
  if (isEmptySnapshot && (hasActiveEnquiry || hasLiveItinerary)) {
    return false;
  }
  return true;
}

function parseStoredDate(raw: any) {
  if (!raw) return raw;
  if (raw instanceof Date) return raw;
  if (typeof raw === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return new Date(`${raw}T00:00:00`);
  }
  return new Date(raw);
}

export function useItineraryPersistence({
  currentTripId,
  setCurrentTripId,
  skipInitialDraftLoad = false,
}: {
  currentTripId: string | null;
  setCurrentTripId: (id: string | null) => void;
  skipInitialDraftLoad?: boolean;
}) {
  const [loadedData, setLoadedData] = useState<LoadedPersistenceData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const saveTimer = useRef<NodeJS.Timeout | null>(null);
  const lastPayloadRef = useRef<string>("");
  const inFlightSavesRef = useRef(0);
  const supabase = createClient();
  const mounted = useRef(false);
  const initialized = useRef(false);
  const lastFetchedIdRef = useRef<string | null>(null);
  const suppressNextNullLoadRef = useRef(false);

  // Cached session ref — avoids async getSession() on every auto-save.
  // Refreshed when null or when the session has expired.
  const sessionRef = useRef<{ user: { id: string }; expires_at?: number } | null>(null);

  /** Returns a valid session, refreshing from Supabase only when necessary. */
  const getValidSession = useCallback(async () => {
    const now = Math.floor(Date.now() / 1000);
    // Use cached session if it exists and has at least 60 s of life remaining
    if (sessionRef.current && (sessionRef.current.expires_at === undefined || sessionRef.current.expires_at > now + 60)) {
      return sessionRef.current;
    }
    const { data: { session } } = await supabase.auth.getSession();
    sessionRef.current = session ?? null;
    return session ?? null;
  }, [supabase]);

  // Always-up-to-date ref so callbacks never capture stale closures.
  // This is the key fix: saveAll/saveNow read from this ref at call-time,
  // not from the closure-captured value at creation-time.
  const currentTripIdRef = useRef<string | null>(currentTripId);
  useEffect(() => {
    currentTripIdRef.current = currentTripId;
  }, [currentTripId]);

  // Update mounted ref
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  // Load purely on mount or when currentTripId changes
  useEffect(() => {
    let active = true;

    const loadDraft = async () => {
      // Prevent redundant fetches if we already fetched this exact ID
      if (currentTripId && lastFetchedIdRef.current === currentTripId) {
        suppressNextNullLoadRef.current = false;
        return;
      }

      if (currentTripId) {
        suppressNextNullLoadRef.current = false;
      } else {
        // Explicit resetForNewTrip() already cleared memory/store state; do not emit
        // a delayed empty snapshot that would wipe in-flight enquiry/generation state.
        if (suppressNextNullLoadRef.current) {
          suppressNextNullLoadRef.current = false;
          initialized.current = true;
          lastFetchedIdRef.current = null;
          if (active) setIsLoading(false);
          return;
        }

        // Initial mount with ?enquiry= skips loading an unrelated draft without
        // emitting an empty snapshot over the prefilled enquiry.
        if (skipInitialDraftLoad && !initialized.current) {
          initialized.current = true;
          lastFetchedIdRef.current = null;
          if (active) setIsLoading(false);
          return;
        }

        // If ID is null AND we've already initialized, we are switching to a blank trip.
        if (initialized.current) {
          if (active) {
            setLoadedData(getEmptyData());
            lastPayloadRef.current = "";
            lastFetchedIdRef.current = null;
            setIsLoading(false);
          }
          return;
        }
      }

      await _fetchAndApply(active);
    };

    const hasLocalPendingChanges = () => {
      const currentStorePayload = JSON.stringify(buildComparisonPayload(getStorePersistenceSnapshot()));
      return shouldSkipSilentRefetch({
        hasPendingSaveTimer: saveTimer.current !== null,
        inFlightSaves: inFlightSavesRef.current,
        autosaveStatus: useLabStore.getState().autosaveStatus,
        currentStorePayload,
        lastSavedPayload: lastPayloadRef.current,
      });
    };

    // Force-refetch from DB, bypassing the lastFetchedIdRef guard.
    // Used by the focus handler to pick up external changes (e.g. from
    // the HTML itinerary editor) without requiring a trip ID change.
    // Never refetch when local edits are unsaved, queued, or actively saving
    // (e.g. when returning focus from the OS file picker after adding a photo).
    const refetchDraft = async () => {
      if (!currentTripId) return;
      if (hasLocalPendingChanges()) return;
      await _fetchAndApply(active, { silent: true });
    };

    async function _fetchAndApply(isActive: boolean, opts?: { silent?: boolean }) {
      try {
        // Don't show the full-page loading spinner for background refetches
        // (e.g. focus handler). Only show it for initial / explicit loads.
        if (!opts?.silent) setIsLoading(true);
        const session = await getValidSession();

        // If not authenticated, we can't load from Supabase - default to empty state
        if (!session?.user) {
          if (isActive) setLoadedData(getEmptyData());
          return;
        }

        let query = supabase.from("itineraries").select("*").eq("user_id", session.user.id);

        if (currentTripId) {
          // Specific ID provided (from URL or navigation)
          query = query.eq("id", currentTripId);
        } else {
          // Initial mount with no ID -> Load the latest draft
          query = query.eq("status", "draft").order("last_activity_at", { ascending: false }).limit(1);
        }

        const { data, error } = await query.single();

        if (isActive && data) {
          // Abort silent background refetch if local edits or saves happened while fetching.
          if (opts?.silent && hasLocalPendingChanges()) {
            return;
          }

          lastFetchedIdRef.current = data.id;

          // Sync the ID if we just auto-loaded a draft
          if (!currentTripId) {
            currentTripIdRef.current = data.id;
            setCurrentTripId(data.id);
          }

          const rawItineraryData = data.itinerary_data || {};
          const itineraryData = sanitizeItineraryObject(rawItineraryData);
          const { hotels, flights, cabs, buses, pricing, ...itineraryObj } = itineraryData;

          const _tripMetadata = data.generation_preferences || {};

          if (_tripMetadata.startDate) _tripMetadata.startDate = parseStoredDate(_tripMetadata.startDate);
          if (_tripMetadata.endDate) _tripMetadata.endDate = parseStoredDate(_tripMetadata.endDate);
          if (!_tripMetadata.destinations && data.destinations) _tripMetadata.destinations = data.destinations;
          if (!_tripMetadata.startingLocation && data.starting_location) _tripMetadata.startingLocation = data.starting_location;

          const itineraryTitle = data.title || itineraryData.title || itineraryData.tripTitle;
          if (itineraryTitle && !_tripMetadata.title) {
            _tripMetadata.title = itineraryTitle;
          }

          const newData = {
            itinerary: (itineraryObj.itinerary ? { ...itineraryObj, title: itineraryTitle || itineraryObj.title } : null) as any,
            hotels: hotels || [],
            flights: flights || [],
            cabs: cabs || [],
            buses: buses || [],
            pricing: {
              ...defaultPricingConfig,
              ...pricing,
              // Ensure arrays are never undefined from old DB records
              manualOptions: pricing?.manualOptions ?? [],
              milestones: pricing?.milestones ?? defaultPricingConfig.milestones,

              // DB currency column always wins
              currency: data.currency || pricing?.currency || DEFAULT_CURRENCY,
            },
            selectedClientId: data.client_id || "none",
            selectedStatus: data.status || "draft",
            tripMetadata: _tripMetadata,
            showTimestamps: data.show_timestamps ?? true,
            selectedTheme: data.selected_theme || 'classic',
            pdfOverrides: data.pdf_overrides || {},
            draftSourceItineraryId: data.draft_source_itinerary_id,
            inclusions: itineraryData.inclusions || "",
            exclusions: itineraryData.exclusions || "",
            termsAndConditions: itineraryData.termsAndConditions || "",
            cancellationPolicy: itineraryData.cancellationPolicy || "",
            paymentMethods: itineraryData.paymentMethods || ""
          };

           // Seed the payload ref with canonical comparison structure so opening a
           // draft (or re-fetching after external edits) doesn't trigger an immediate
           // re-save that would overwrite the freshly-loaded DB data.
           const newPayload = JSON.stringify(buildComparisonPayload(newData));

           // Skip state update if DB data matches what's already in memory.
           // This prevents the visible "refresh" when switching browser tabs and
           // coming back — the focus handler fires refetchDraft(), but if nothing
           // changed externally we avoid the full loadedData → store hydration cycle.
           if (newPayload === lastPayloadRef.current) {
             return;
           }
           lastPayloadRef.current = newPayload;

           setLoadedData(newData);
        } else if (isActive && !opts?.silent) {
          setLoadedData(getEmptyData());
        }
      } catch (err) {
        console.warn("Failed to load itinerary from Supabase", err);
        if (isActive && !opts?.silent) {
          setLoadedData(getEmptyData());
          lastFetchedIdRef.current = null;
        }
      } finally {
        initialized.current = true;
        if (isActive && !opts?.silent) setIsLoading(false);
      }
    }

    loadDraft();

    // On window focus: always force-refetch from DB so we pick up any external
    // changes (e.g. edits made in the HTML itinerary editor tab) without requiring
    // a trip ID change. The lastPayloadRef is also updated, preventing the autosave
    // from re-writing stale in-memory data over the freshly-loaded DB state.
    const handleFocus = () => {
      if (currentTripId) {
        refetchDraft();
      }
    };
    window.addEventListener("focus", handleFocus);

    return () => {
      active = false;
      window.removeEventListener("focus", handleFocus);
    };
  }, [currentTripId, supabase, setCurrentTripId, skipInitialDraftLoad]);


  const executeSave = useCallback(async (data: Partial<LoadedPersistenceData>, id: string | null, allowInsert = true): Promise<{ id: string | null; ok: boolean }> => {
    inFlightSavesRef.current += 1;
    try {
      const session = await getValidSession();
      if (!session?.user) return { id: null, ok: true };

      const comparisonPayload = buildComparisonPayload(data);
      const payloadString = JSON.stringify(comparisonPayload);

      // Dirty check: Only skip if payload matches AND we aren't trying to perform 
      // an initial insertion that was previously blocked by a background no-op (allowInsert=false).
      if (payloadString === lastPayloadRef.current && (id || !allowInsert)) {
        return { id, ok: true };
      }

      const now = new Date().toISOString();
      const updatePayload: any = {
        user_id: session.user.id,
        ...comparisonPayload,
        start_date: comparisonPayload.start_date === "1970-01-01" ? format(new Date(), "yyyy-MM-dd") : comparisonPayload.start_date,
        end_date: comparisonPayload.end_date === "1970-01-01" ? format(new Date(), "yyyy-MM-dd") : comparisonPayload.end_date,
        ...(data.share_token !== undefined ? { share_token: data.share_token } : {}),
        ...(data.share_enabled !== undefined ? { share_enabled: data.share_enabled } : {}),
        last_activity_at: now,
        updated_financial_at: now
      };

      if (id) {
        // UPDATE existing record
        const { error } = await supabase.from("itineraries").update(updatePayload).eq("id", id);
        if (error) {
          console.error("[Persistence] Update failed:", error);
          throw error;
        }
        await syncLeadWorkflowStatusFromItinerary(id, comparisonPayload.status, supabase);
        lastPayloadRef.current = payloadString;
        return { id, ok: true };
      } else if (allowInsert) {
        // INSERT new record — only when explicitly permitted (e.g. pre-generation saveNow)
        const { data: newRow, error } = await supabase
          .from("itineraries")
          .insert([{ ...updatePayload, trip_id: `DRF-${Date.now()}` }])
          .select("id")
          .single();

        if (error) {
          console.error("[Persistence] Insert failed:", error);
          throw error;
        }
        if (newRow?.id) {
          // Mark ID as already synced before updating currentTripId so loadDraft()
          // does not immediately re-fetch and trigger stale hydration.
          lastPayloadRef.current = payloadString;
          lastFetchedIdRef.current = newRow.id;
          currentTripIdRef.current = newRow.id;
          setCurrentTripId(newRow.id);
          return { id: newRow.id, ok: true };
        }
      }
      // allowInsert=false and id=null → no-op: don't create a phantom empty record
      return { id, ok: true };
    } catch (err: any) {
      console.error("[Persistence] Supabase draft save failed", err);
      return { id, ok: false };
    } finally {
      inFlightSavesRef.current = Math.max(0, inFlightSavesRef.current - 1);
    }
  }, [supabase, getValidSession, setCurrentTripId]);

  // saveAll reads currentTripIdRef at *fire-time*, not at creation-time,
  // so it always uses the correct record ID even after an async INSERT.
  // allowInsert=false: background auto-save must NEVER create phantom empty records.
  const saveAll = useCallback((data: Partial<LoadedPersistenceData>) => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    // Capture data in the closure so the correct snapshot is used when the timer fires.
    const snapshot = data;
    saveTimer.current = setTimeout(async () => {
      saveTimer.current = null;
      useLabStore.getState().setAutosaveStatus("saving");
      try {
        const res = await executeSave(snapshot, currentTripIdRef.current, false);
        useLabStore.getState().setAutosaveStatus(res.ok ? "saved" : "error");
      } catch {
        useLabStore.getState().setAutosaveStatus("error");
      }
    }, 1500);
  }, [executeSave]);

  const saveNow = useCallback(async (data: Partial<LoadedPersistenceData>, explicitId?: string | null) => {
    if (saveTimer.current) {
      clearTimeout(saveTimer.current);
      saveTimer.current = null;
    }
    const targetId = explicitId !== undefined ? explicitId : currentTripIdRef.current;
    // Immediately sync the ref so any concurrent saveAll timers use the correct ID.
    if (explicitId !== undefined) {
      currentTripIdRef.current = explicitId;
    }
    useLabStore.getState().setAutosaveStatus("saving");
    try {
      const res = await executeSave(data, targetId, true);
      useLabStore.getState().setAutosaveStatus(res.ok ? "saved" : "error");
      return res.id;
    } catch (err) {
      useLabStore.getState().setAutosaveStatus("error");
      throw err;
    }
  }, [executeSave]);

  // Syncs lastPayloadRef when an external save (e.g. manual Save button) succeeds,
  // preventing focus-refetch from treating that DB write as an external overwrite.
  const syncSavedPayload = useCallback((data: Partial<LoadedPersistenceData>, savedTripId?: string | null) => {
    if (saveTimer.current) {
      clearTimeout(saveTimer.current);
      saveTimer.current = null;
    }
    if (savedTripId) {
      lastFetchedIdRef.current = savedTripId;
      currentTripIdRef.current = savedTripId;
    }
    lastPayloadRef.current = JSON.stringify(buildComparisonPayload(data));
  }, []);

  // Cleanly resets persistence state for a new trip WITHOUT writing to the DB.
  // This cancels any pending auto-save timers and nulls the ref, ensuring
  // that no phantom records are created when the user clicks "New Itinerary"
  // or starts filling a form before generation.
  const resetForNewTrip = useCallback(() => {
    if (saveTimer.current) {
      clearTimeout(saveTimer.current);
      saveTimer.current = null;
    }
    suppressNextNullLoadRef.current = true;
    currentTripIdRef.current = null;
    lastPayloadRef.current = ""; // Reset dirty-check so next real save always writes
    lastFetchedIdRef.current = null; // Allow a fresh fetch if needed
    setLoadedData(null);
    useLabStore.getState().setAutosaveStatus("saved");
  }, []);

  return { loadedData, isLoading, saveAll, saveNow, resetForNewTrip, syncSavedPayload };
}

function getEmptyData(): LoadedPersistenceData {
  return {
    itinerary: null,
    hotels: [],
    flights: [],
    cabs: [],
    buses: [],
    pricing: undefined,
    selectedClientId: "none",
    selectedStatus: "draft",
    tripMetadata: null,
    showTimestamps: true,
    selectedTheme: 'classic',
    pdfOverrides: {},
    draftSourceItineraryId: null,
    inclusions: "",
    exclusions: "",
    termsAndConditions: "",
    cancellationPolicy: "",
    paymentMethods: ""
  };
}


