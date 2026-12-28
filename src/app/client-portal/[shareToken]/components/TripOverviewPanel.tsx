"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowRight,
  Bus,
  Calendar,
  Camera,
  Car,
  ChevronRight,
  Compass,
  ExternalLink,
  FileText,
  Heart,
  MapPin,
  MessageSquare,
  Mountain,
  Palmtree,
  Plane,
  Send,
  Ship,
  Sparkles,
  Star,
  Train,
  Users,
  Utensils,
} from "@/components/icons";
import { cn } from "@/lib/utils";
import type { ClientMessage } from "@/hooks/use-client-messages";
import { StatusBadge } from "./PortalHeader";
import { WorkflowStepper } from "./WorkflowStepper";
import {
  PORTAL_UI,
  TRIP_TYPE_LABELS,
  formatBudget,
  formatFriendlyDateRange,
  formatHumanDate,
  formatPaxSummary,
  formatRelativeTime,
  getFriendlyNightsLabel,
  getFriendlyStageCopy,
  type DashboardTab,
  type EnquiryResponseData,
} from "./portal-utils";

const TRIP_STYLE_ICONS: Record<string, React.ReactNode> = {
  adventurous: <Mountain className="w-4 h-4 text-orange-500" />,
  scenic: <Camera className="w-4 h-4 text-sky-500" />,
  relaxed: <Palmtree className="w-4 h-4 text-emerald-500" />,
  cultural: <Compass className="w-4 h-4 text-amber-500" />,
  romantic: <Heart className="w-4 h-4 text-pink-500" />,
  family: <Users className="w-4 h-4 text-purple-500" />,
  foodie: <Utensils className="w-4 h-4 text-amber-500" />,
};

const METHOD_ICONS: Record<string, React.ReactNode> = {
  Flight: <Plane className="w-3.5 h-3.5" />,
  Train: <Train className="w-3.5 h-3.5" />,
  Bus: <Bus className="w-3.5 h-3.5" />,
  Cab: <Car className="w-3.5 h-3.5" />,
  Ferry: <Ship className="w-3.5 h-3.5" />,
};

const TRAVEL_TIMING_LABELS: Record<string, string> = {
  no_preference: "Flexible departure times",
  avoid_night_travel: "Prefer daytime travel (no overnight)",
  prefer_morning_travel: "Morning departures preferred",
  prefer_afternoon_travel: "Afternoon departures preferred",
  prefer_night_travel: "Overnight travel preferred",
};

interface TripOverviewPanelProps {
  response: EnquiryResponseData;
  agentName: string;
  agentAvatarUrl?: string | null;
  messages: ClientMessage[];
  unreadCount: number;
  sendingMessage: boolean;
  onSendMessage: (body: string) => Promise<boolean>;
  onNavigateTab: (tab: DashboardTab) => void;
}

export const TripOverviewPanel = React.memo(function TripOverviewPanel({
  response,
  agentName,
  agentAvatarUrl,
  messages,
  unreadCount,
  sendingMessage,
  onSendMessage,
  onNavigateTab,
}: TripOverviewPanelProps) {
  const [quickMsg, setQuickMsg] = useState("");

  const totalPax = response.adult_pax + response.child_pax + response.infant_pax;
  const nightsLabel = useMemo(
    () => getFriendlyNightsLabel(response.start_date, response.end_date),
    [response.start_date, response.end_date]
  );
  const dateRangeLabel = useMemo(
    () => formatFriendlyDateRange(response.start_date, response.end_date),
    [response.start_date, response.end_date]
  );
  const budgetLabel = useMemo(
    () => formatBudget(response.budget, response.currency),
    [response.budget, response.currency]
  );
  const paxSummary = useMemo(
    () => formatPaxSummary(response.adult_pax, response.child_pax, response.infant_pax),
    [response.adult_pax, response.child_pax, response.infant_pax]
  );

  const stageCopy = useMemo(
    () => getFriendlyStageCopy(response.workflow_status, agentName),
    [response.workflow_status, agentName]
  );

  const latestMessage = messages.length > 0 ? messages[messages.length - 1] : null;
  const firstName = response.client_name ? response.client_name.trim().split(/\s+/)[0] : null;
  const tripStyleLabel = response.trip_type
    ? TRIP_TYPE_LABELS[response.trip_type] || response.trip_type
    : null;
  const isItineraryLive = Boolean(response.itinerary_visible_to_client);

  const handleQuickSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickMsg.trim() || sendingMessage) return;
    const text = quickMsg.trim();
    setQuickMsg("");
    const ok = await onSendMessage(text);
    if (!ok) setQuickMsg(text);
  };

  const wishlistRows = [
    {
      label: "Where you're going",
      value: response.destinations || "Open to suggestions",
      sub: response.starting_location
        ? `Departing from ${response.starting_location}${
            response.ending_location && response.ending_location !== response.starting_location
              ? ` · Returning to ${response.ending_location}`
              : ""
          }`
        : null,
      icon: <MapPin className="w-4 h-4 text-[#FF5C33]" />,
    },
    {
      label: "When you're travelling",
      value: dateRangeLabel || "Flexible dates",
      sub: nightsLabel,
      icon: <Calendar className="w-4 h-4 text-sky-500" />,
    },
    {
      label: "Who's coming",
      value: paxSummary,
      sub: totalPax > 1 ? `${totalPax} travellers total` : null,
      icon: <Users className="w-4 h-4 text-purple-500" />,
    },
    tripStyleLabel
      ? {
          label: "Trip vibe",
          value: tripStyleLabel,
          sub: response.leisure_time ? "With unhurried free time built in" : null,
          icon:
            (response.trip_type && TRIP_STYLE_ICONS[response.trip_type]) || (
              <Compass className="w-4 h-4 text-amber-500" />
            ),
        }
      : null,
    budgetLabel
      ? {
          label: "Target budget",
          value: budgetLabel,
          sub: "Estimated overall budget",
          icon: <Star className="w-4 h-4 text-amber-500" />,
        }
      : null,
    response.travel_time_preference
      ? {
          label: "Travel pace & timing",
          value:
            TRAVEL_TIMING_LABELS[response.travel_time_preference] ||
            response.travel_time_preference,
          sub: null,
          icon: <Plane className="w-4 h-4 text-indigo-500" />,
        }
      : null,
    response.meal_plan
      ? {
          label: "Meals",
          value: response.meal_plan,
          sub: null,
          icon: <Utensils className="w-4 h-4 text-emerald-500" />,
        }
      : null,
  ].filter(Boolean) as {
    label: string;
    value: string;
    sub: string | null;
    icon: React.ReactNode;
  }[];

  return (
    <div className="space-y-6">
      {/* ── Warm Personal Trip Hero ── */}
      <section className={cn(PORTAL_UI.card, "relative overflow-hidden p-6 sm:p-8")}>
        <div className="absolute -top-28 -right-24 w-72 h-72 rounded-full bg-gradient-to-br from-[#FF5C33]/12 via-[#EC4899]/10 to-purple-500/10 blur-3xl pointer-events-none" />

        <div className="relative z-10 space-y-6">
          {/* Status + Greeting */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2.5">
                <StatusBadge
                  status={response.workflow_status || "submitted"}
                  agentName={agentName}
                />
                {nightsLabel && (
                  <span className="text-xs font-medium text-slate-500 dark:text-zinc-400">
                    {nightsLabel}
                  </span>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight leading-tight">
                {firstName ? `Hi ${firstName}, ` : ""}
                {response.destinations ? (
                  <>
                    your trip to <span className="text-[#FF5C33]">{response.destinations}</span>
                  </>
                ) : (
                  stageCopy.headline
                )}
              </h1>

              <p className="text-sm sm:text-base text-slate-600 dark:text-zinc-300 leading-relaxed">
                {stageCopy.subtext}
              </p>

              {/* Quick trip highlights */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {dateRangeLabel && (
                  <span className={PORTAL_UI.pill}>
                    <Calendar className="w-3.5 h-3.5 text-[#FF5C33]" />
                    {dateRangeLabel}
                  </span>
                )}
                <span className={PORTAL_UI.pill}>
                  <Users className="w-3.5 h-3.5 text-purple-500" />
                  {paxSummary}
                </span>
                {budgetLabel && (
                  <span className={cn(PORTAL_UI.pill, "tabular-nums")}>
                    Budget ~{budgetLabel}
                  </span>
                )}
              </div>
            </div>

            {/* Primary Invitation CTA */}
            {(isItineraryLive || response.itinerary_share_url) && (
              <div className="flex flex-col sm:items-end gap-2 shrink-0">
                {isItineraryLive && (
                  <button
                    type="button"
                    onClick={() => onNavigateTab("itinerary")}
                    className="h-11 px-5 rounded-full bg-gradient-to-r from-[#FF5C33] to-[#EC4899] text-white text-sm font-bold shadow-lg shadow-[#FF5C33]/25 hover:brightness-110 active:scale-[0.98] transition-all inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    See Your Trip Plan
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}

                {response.itinerary_share_url && (
                  <a
                    href={response.itinerary_share_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    id="view-itinerary-btn"
                    className={cn(
                      "h-10 px-4 rounded-full text-xs font-semibold transition-all inline-flex items-center gap-1.5 border",
                      isItineraryLive
                        ? "bg-white dark:bg-white/[0.05] border-stone-200 dark:border-white/15 text-slate-700 dark:text-zinc-200 hover:border-purple-400"
                        : "bg-gradient-to-r from-[#7C3AED] to-[#EC4899] border-transparent text-white shadow-md hover:brightness-110"
                    )}
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open Trip Brochure
                  </a>
                )}
              </div>
            )}
          </div>

          {/* Calm Journey Progress */}
          <div className="pt-4 border-t border-stone-200/80 dark:border-white/[0.07]">
            <WorkflowStepper status={response.workflow_status || "submitted"} />
          </div>
        </div>
      </section>

      {/* ── Personal Note from Travel Planner (if set) ── */}
      {response.agent_note && (
        <section className="rounded-3xl p-5 sm:p-6 bg-gradient-to-br from-[#FF5C33]/[0.07] via-[#EC4899]/[0.03] to-white dark:to-[#0E1219] border border-[#FF5C33]/20 flex items-start gap-4 shadow-sm">
          {agentAvatarUrl ? (
            <img
              src={agentAvatarUrl}
              alt={agentName}
              className="w-10 h-10 rounded-full object-cover border border-[#FF5C33]/30 shrink-0 mt-0.5"
            />
          ) : (
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#FF5C33] to-[#EC4899] flex items-center justify-center text-white text-sm font-bold shrink-0 mt-0.5">
              {agentName.charAt(0).toUpperCase()}
            </div>
          )}
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1">
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                A note from {agentName}
              </p>
              {response.agent_note_updated_at && (
                <span className="text-xs text-slate-500 dark:text-zinc-400">
                  {formatHumanDate(response.agent_note_updated_at)}
                </span>
              )}
            </div>
            <p className="text-sm text-slate-700 dark:text-zinc-200 leading-relaxed whitespace-pre-wrap">
              {response.agent_note}
            </p>
          </div>
        </section>
      )}

      {/* ── Two-Column Traveler Story Layout ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: What You Asked For (7 cols) */}
        <section className={cn(PORTAL_UI.card, "lg:col-span-7 p-6 space-y-5")}>
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
              Your trip wishlist
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400 mt-0.5">
              Sent on {formatHumanDate(response.submitted_at)} · Here&apos;s everything you shared with {agentName}.
            </p>
          </div>

          <div className="divide-y divide-stone-200/80 dark:divide-white/[0.06]">
            {wishlistRows.map((row) => (
              <div key={row.label} className="py-3.5 first:pt-0 last:pb-0 flex items-start gap-3.5">
                <div className="w-9 h-9 rounded-2xl bg-stone-100 dark:bg-white/[0.05] flex items-center justify-center shrink-0 mt-0.5">
                  {row.icon}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-slate-500 dark:text-zinc-400">
                    {row.label}
                  </p>
                  <p className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white mt-0.5 break-words">
                    {row.value}
                  </p>
                  {row.sub && (
                    <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                      {row.sub}
                    </p>
                  )}
                </div>
              </div>
            ))}

            {response.travel_methods && response.travel_methods.length > 0 && (
              <div className="py-3.5 flex items-start gap-3.5">
                <div className="w-9 h-9 rounded-2xl bg-stone-100 dark:bg-white/[0.05] flex items-center justify-center shrink-0 mt-0.5">
                  <Plane className="w-4 h-4 text-[#FF5C33]" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-slate-500 dark:text-zinc-400 mb-2">
                    How you&apos;d like to get around
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {response.travel_methods.map((method) => (
                      <span key={method} className={PORTAL_UI.pill}>
                        <span className="text-[#FF5C33]">
                          {METHOD_ICONS[method] || <Plane className="w-3.5 h-3.5" />}
                        </span>
                        {method}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {(response.must_include || response.avoid || response.special_requests) && (
              <div className="pt-4 space-y-3">
                {response.must_include && (
                  <div className={cn(PORTAL_UI.subCard, "p-4")}>
                    <p className="text-xs font-semibold text-slate-600 dark:text-zinc-300">
                      Places &amp; experiences you don&apos;t want to miss
                    </p>
                    <p className="text-sm text-slate-800 dark:text-zinc-100 mt-1 leading-relaxed">
                      {response.must_include}
                    </p>
                  </div>
                )}

                {response.avoid && (
                  <div className={cn(PORTAL_UI.subCard, "p-4")}>
                    <p className="text-xs font-semibold text-slate-600 dark:text-zinc-300">
                      Things to skip
                    </p>
                    <p className="text-sm text-slate-800 dark:text-zinc-100 mt-1 leading-relaxed">
                      {response.avoid}
                    </p>
                  </div>
                )}

                {response.special_requests && (
                  <div className={cn(PORTAL_UI.subCard, "p-4")}>
                    <p className="text-xs font-semibold text-slate-600 dark:text-zinc-300">
                      Your extra notes
                    </p>
                    <p className="text-sm text-slate-800 dark:text-zinc-100 mt-1 leading-relaxed whitespace-pre-wrap">
                      {response.special_requests}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Right: Your Travel Planner + Plan Card (5 cols) */}
        <aside className="lg:col-span-5 lg:sticky lg:top-24 space-y-5">
          {/* Talk to Your Travel Planner */}
          <section className={cn(PORTAL_UI.card, "p-6 space-y-4")}>
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {agentAvatarUrl ? (
                  <img
                    src={agentAvatarUrl}
                    alt={agentName}
                    className="w-11 h-11 rounded-full object-cover border border-stone-200 dark:border-white/15 shrink-0"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-full bg-gradient-to-br from-[#FF5C33] to-[#EC4899] flex items-center justify-center text-white text-sm font-bold shrink-0">
                    {agentName.charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-base font-bold text-slate-900 dark:text-white truncate">
                    {agentName}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    Your personal travel planner
                  </p>
                </div>
              </div>

              {unreadCount > 0 && (
                <span className="px-2.5 py-1 rounded-full bg-[#FF5C33] text-white text-xs font-bold tabular-nums shrink-0">
                  {unreadCount} new
                </span>
              )}
            </div>

            {latestMessage ? (
              <div className={cn(PORTAL_UI.subCard, "p-3.5 space-y-1")}>
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400">
                  <span className="font-medium">
                    {latestMessage.sender_role === "client" ? "You wrote" : `${agentName} wrote`}
                  </span>
                  <span>{formatRelativeTime(latestMessage.created_at)}</span>
                </div>
                <p className="text-sm text-slate-800 dark:text-zinc-200 line-clamp-2 leading-relaxed">
                  “{latestMessage.body}”
                </p>
              </div>
            ) : (
              <p className="text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">
                Want to adjust dates, mention a special occasion, or ask a question? Send a quick note below.
              </p>
            )}

            <form onSubmit={handleQuickSend} className="flex items-center gap-2">
              <input
                type="text"
                value={quickMsg}
                onChange={(e) => setQuickMsg(e.target.value)}
                placeholder={`Write a quick note to ${agentName}…`}
                className="flex-1 h-10 px-4 rounded-full bg-stone-100 dark:bg-white/[0.05] border border-stone-200 dark:border-white/10 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-[#FF5C33]/50"
              />
              <button
                type="submit"
                disabled={!quickMsg.trim() || sendingMessage}
                aria-label="Send message"
                className="w-10 h-10 rounded-full bg-gradient-to-br from-[#FF5C33] to-[#EC4899] text-white flex items-center justify-center shrink-0 hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer shadow-sm"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>

            <button
              type="button"
              onClick={() => onNavigateTab("messages")}
              id="open-messages-btn"
              className="w-full h-10 px-4 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs sm:text-sm font-semibold hover:opacity-90 transition-opacity flex items-center justify-between cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <MessageSquare className="w-4 h-4" />
                Chat with {agentName}
              </span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </section>

          {/* Trip Plan Card */}
          <section className={cn(PORTAL_UI.card, "p-6 space-y-3")}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#FF5C33]" />
                Your Trip Plan
              </h3>
              {isItineraryLive && (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                  Ready to view
                </span>
              )}
            </div>

            <p className="text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">
              {isItineraryLive
                ? "Your day-by-day schedule, hotels, flights, and pricing are ready for you to explore."
                : `As soon as ${agentName} finishes designing your day-by-day plan, it will unlock right here.`}
            </p>

            <button
              type="button"
              onClick={() => onNavigateTab("itinerary")}
              className={cn(
                "w-full h-10 px-4 rounded-full text-xs sm:text-sm font-semibold border transition-all flex items-center justify-between cursor-pointer",
                isItineraryLive
                  ? "bg-[#FF5C33]/10 border-[#FF5C33]/25 text-[#FF5C33] hover:bg-[#FF5C33]/15"
                  : "bg-stone-100 dark:bg-white/[0.04] border-stone-200 dark:border-white/[0.08] text-slate-700 dark:text-zinc-300 hover:border-stone-300"
              )}
            >
              <span>{isItineraryLive ? "Open Day-by-Day Plan" : "Preview Trip Plan Tab"}</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </section>
        </aside>
      </div>
    </div>
  );
});
