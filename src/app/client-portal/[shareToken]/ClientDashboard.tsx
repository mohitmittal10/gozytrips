"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, RefreshCw } from "@/components/icons";
import { createClient } from "@/lib/supabase/client";
import { useClientMessages } from "@/hooks/use-client-messages";
import type { PublicEnquiryFormMeta } from "@/types/enquiry";
import { PortalHeader } from "./components/PortalHeader";
import { DashboardSkeleton } from "./components/PortalSkeleton";
import { TripOverviewPanel } from "./components/TripOverviewPanel";
import { ItineraryWorkspace } from "./components/ItineraryWorkspace";
import { ConciergeChatPanel } from "./components/ConciergeChatPanel";
import type {
  DashboardTab,
  EnquiryResponseData,
  PortalItineraryPayload,
} from "./components/portal-utils";

interface ClientDashboardProps {
  formMeta: PublicEnquiryFormMeta;
  shareToken: string;
  responseId: string;
  initialResponse?: EnquiryResponseData | null;
}

const VALID_TABS: DashboardTab[] = ["overview", "messages", "itinerary"];

export function ClientDashboard({
  formMeta,
  shareToken: _shareToken,
  responseId,
  initialResponse = null,
}: ClientDashboardProps) {
  const supabase = useMemo(() => createClient(), []);

  const hasMatchingInitial = Boolean(initialResponse && initialResponse.id === responseId);
  const [response, setResponse] = useState<EnquiryResponseData | null>(
    hasMatchingInitial ? initialResponse : null
  );
  const [loadingResponse, setLoadingResponse] = useState(!hasMatchingInitial);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeTab, setActiveTabState] = useState<DashboardTab>("overview");

  // Single shared messaging hook instance for the entire client portal
  const {
    messages,
    loading: loadingMessages,
    sending: sendingMessage,
    error: messagesError,
    sendMessage,
    markAsRead,
    refetch: refetchMessages,
    unreadCount,
  } = useClientMessages(responseId, "client", { markReadOnFetch: false });

  // Cached itinerary & photos state
  const [itineraryData, setItineraryData] = useState<PortalItineraryPayload | null>(null);
  const [loadingItinerary, setLoadingItinerary] = useState(false);
  const [itineraryError, setItineraryError] = useState<string | null>(null);
  const [dayPhotos, setDayPhotos] = useState<string[]>([]);
  const [loadingPhotos, setLoadingPhotos] = useState(false);

  const itineraryAbortRef = useRef<AbortController | null>(null);
  const photosAbortRef = useRef<AbortController | null>(null);
  const responseAbortRef = useRef<AbortController | null>(null);
  const prefetchedForVersionRef = useRef<string | null>(null);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const urlTab = params.get("tab") as DashboardTab | null;
      const storedTab = localStorage.getItem(
        `client_portal_active_tab_${responseId}`
      ) as DashboardTab | null;

      if (urlTab && VALID_TABS.includes(urlTab)) {
        setActiveTabState(urlTab);
      } else if (storedTab && VALID_TABS.includes(storedTab)) {
        setActiveTabState(storedTab);
      }
    } catch {
      // Ignore storage errors in restricted environments
    }
  }, [responseId]);

  const setActiveTab = useCallback(
    (tab: DashboardTab) => {
      setActiveTabState(tab);
      try {
        localStorage.setItem(`client_portal_active_tab_${responseId}`, tab);
        const url = new URL(window.location.href);
        url.searchParams.set("tab", tab);
        window.history.replaceState({}, "", url.toString());
      } catch {
        // Ignore history/storage errors
      }
    },
    [responseId]
  );

  const fetchDayPhotos = useCallback(async (fId: string, rId: string, days: any[]) => {
    if (!days || days.length === 0) return;
    photosAbortRef.current?.abort();
    const controller = new AbortController();
    photosAbortRef.current = controller;

    setLoadingPhotos(true);
    try {
      const searchTerms = days.map((d: any) => d.imageSearchTerm || d.areaFocus || "");
      const areaNames = days.map((d: any) => d.areaFocus || "");
      const res = await fetch(
        `/api/enquiry-forms/${fId}/responses/${rId}/itinerary/photos`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ searchTerms, areaNames }),
          signal: controller.signal,
        }
      );
      if (res.ok) {
        const { photos } = await res.json();
        setDayPhotos(photos || []);
      }
    } catch (err: any) {
      if (err?.name !== "AbortError") {
        console.warn("Failed to fetch day photos", err);
      }
    } finally {
      if (photosAbortRef.current === controller) {
        setLoadingPhotos(false);
      }
    }
  }, []);

  const fetchItinerary = useCallback(
    async (fId: string, rId: string) => {
      itineraryAbortRef.current?.abort();
      const controller = new AbortController();
      itineraryAbortRef.current = controller;

      setLoadingItinerary(true);
      setItineraryError(null);
      try {
        const res = await fetch(
          `/api/enquiry-forms/${fId}/responses/${rId}/itinerary`,
          { signal: controller.signal }
        );
        const data: PortalItineraryPayload & { error?: string } = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to load trip plan");

        setItineraryData(data);
        const days = data?.itinerary?.itinerary_data?.itinerary || [];
        if (data.available && days.length > 0) {
          fetchDayPhotos(fId, rId, days);
        }
      } catch (err: any) {
        if (err?.name !== "AbortError") {
          setItineraryError(err.message || "Failed to load trip plan");
        }
      } finally {
        if (itineraryAbortRef.current === controller) {
          setLoadingItinerary(false);
        }
      }
    },
    [fetchDayPhotos]
  );

  const loadResponse = useCallback(async () => {
    responseAbortRef.current?.abort();
    const controller = new AbortController();
    responseAbortRef.current = controller;

    setLoadingResponse(true);
    setLoadError(null);

    try {
      const res = await fetch(
        `/api/enquiry-forms/${formMeta.id}/responses/${responseId}`,
        { signal: controller.signal }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load your trip.");
      setResponse(data.response);
    } catch (err: any) {
      if (err?.name !== "AbortError") {
        setLoadError(err.message || "Unable to load your trip right now.");
      }
    } finally {
      if (responseAbortRef.current === controller) {
        setLoadingResponse(false);
      }
    }
  }, [formMeta.id, responseId]);

  useEffect(() => {
    if (!hasMatchingInitial) {
      loadResponse();
    }

    const channel = supabase
      .channel(`response:${responseId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "client_enquiry_responses",
          filter: `id=eq.${responseId}`,
        },
        (payload) => {
          const updated = payload.new as Partial<EnquiryResponseData>;
          setResponse((prev) => {
            if (!prev) return prev;
            const pushedChanged =
              updated.itinerary_last_pushed_at !== prev.itinerary_last_pushed_at ||
              updated.itinerary_visible_to_client !== prev.itinerary_visible_to_client;

            if (pushedChanged && updated.itinerary_visible_to_client) {
              prefetchedForVersionRef.current = null;
              fetchItinerary(formMeta.id, responseId);
            }
            return { ...prev, ...updated };
          });
        }
      )
      .subscribe();

    return () => {
      responseAbortRef.current?.abort();
      itineraryAbortRef.current?.abort();
      photosAbortRef.current?.abort();
      supabase.removeChannel(channel);
    };
  }, [hasMatchingInitial, loadResponse, supabase, responseId, formMeta.id, fetchItinerary]);

  // Background prefetch itinerary when pushed & visible, or immediately when opening Trip Plan
  useEffect(() => {
    if (!response) return;

    const versionKey = `${response.itinerary_visible_to_client}:${response.itinerary_last_pushed_at || ""}:${response.converted_itinerary_id || ""}`;
    const shouldPrefetch =
      Boolean(response.itinerary_visible_to_client) &&
      prefetchedForVersionRef.current !== versionKey;
    const needsOnDemand =
      activeTab === "itinerary" && !itineraryData && !loadingItinerary && !itineraryError;

    if (shouldPrefetch || needsOnDemand) {
      prefetchedForVersionRef.current = versionKey;
      fetchItinerary(formMeta.id, responseId);
    }
  }, [
    response,
    activeTab,
    itineraryData,
    loadingItinerary,
    itineraryError,
    formMeta.id,
    responseId,
    fetchItinerary,
  ]);

  const handleTabChange = useCallback(
    (tab: DashboardTab) => {
      setActiveTab(tab);
      if (tab === "itinerary" && response && !itineraryData && !loadingItinerary) {
        fetchItinerary(formMeta.id, responseId);
      }
    },
    [setActiveTab, response, itineraryData, loadingItinerary, fetchItinerary, formMeta.id, responseId]
  );

  const handleSignOut = useCallback(async () => {
    await supabase.auth.signOut();
    window.location.reload();
  }, [supabase]);

  const agentName = formMeta.agent_brand_name || "Your Travel Planner";

  if (loadingResponse) {
    return <DashboardSkeleton />;
  }

  if (loadError || !response) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 text-center">
        <div className="max-w-sm bg-white dark:bg-[#0E1219] border border-stone-200 dark:border-white/[0.08] rounded-3xl p-6 shadow-sm">
          <div className="w-12 h-12 rounded-full bg-rose-500/10 flex items-center justify-center mx-auto mb-3">
            <AlertCircle className="w-6 h-6 text-rose-500" />
          </div>
          <p className="text-slate-900 dark:text-white font-bold text-base">
            We couldn&apos;t load your trip
          </p>
          <p className="text-slate-600 dark:text-zinc-400 text-xs sm:text-sm mt-1.5 leading-relaxed">
            {loadError || "Please check your connection and try again."}
          </p>
          <button
            type="button"
            onClick={loadResponse}
            className="mt-4 h-10 px-5 rounded-full bg-gradient-to-r from-[#FF5C33] to-[#EC4899] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Try again
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] dark:bg-[#07090D] text-slate-900 dark:text-white transition-colors">
      <PortalHeader
        agentName={agentName}
        agentAvatarUrl={formMeta.agent_avatar_url}
        formTitle={formMeta.title}
        activeTab={activeTab}
        onTabChange={handleTabChange}
        itineraryReady={Boolean(response.itinerary_visible_to_client)}
        unreadCount={unreadCount}
        onSignOut={handleSignOut}
      />

      <main className="flex-1 max-w-5xl mx-auto w-full px-4 sm:px-6 py-6 sm:py-8">
        {activeTab === "overview" && (
          <TripOverviewPanel
            response={response}
            agentName={agentName}
            agentAvatarUrl={formMeta.agent_avatar_url}
            messages={messages}
            unreadCount={unreadCount}
            sendingMessage={sendingMessage}
            onSendMessage={sendMessage}
            onNavigateTab={handleTabChange}
          />
        )}

        {activeTab === "itinerary" && (
          <ItineraryWorkspace
            agentName={agentName}
            itineraryData={itineraryData}
            loading={loadingItinerary}
            error={itineraryError}
            dayPhotos={dayPhotos}
            loadingPhotos={loadingPhotos}
            shareUrl={response.itinerary_share_url}
            onRefresh={() => fetchItinerary(formMeta.id, responseId)}
            onOpenMessages={() => handleTabChange("messages")}
          />
        )}

        {activeTab === "messages" && (
          <div className="max-w-3xl mx-auto">
            <ConciergeChatPanel
              agentName={agentName}
              agentAvatarUrl={formMeta.agent_avatar_url}
              messages={messages}
              loading={loadingMessages}
              sending={sendingMessage}
              error={messagesError}
              onSendMessage={sendMessage}
              onMarkAsRead={markAsRead}
              onRefresh={refetchMessages}
            />
          </div>
        )}
      </main>
    </div>
  );
}
