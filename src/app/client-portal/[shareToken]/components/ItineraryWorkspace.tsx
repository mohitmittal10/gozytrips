"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  Bus,
  Calendar,
  Car,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CreditCard,
  ExternalLink,
  Hotel,
  MapPin,
  MessageSquare,
  Plane,
  Printer,
  RefreshCw,
  ScrollText,
  ShieldAlert,
  Sparkles,
  Users,
  X,
  XCircle,
} from "@/components/icons";
import { cn } from "@/lib/utils";
import { renderActivityText } from "@/components/pdf/utils";
import { isSafeHttpOrRelativeUrl } from "@/lib/security/html-sanitizer";
import { ItinerarySkeleton } from "./PortalSkeleton";
import {
  PORTAL_UI,
  computePricingSummary,
  formatFriendlyDateRange,
  formatPortalNumber,
  formatRelativeTime,
  type ItinSubTab,
  type PortalItineraryPayload,
} from "./portal-utils";

interface ItineraryWorkspaceProps {
  agentName: string;
  itineraryData: PortalItineraryPayload | null;
  loading: boolean;
  error: string | null;
  dayPhotos: string[];
  loadingPhotos: boolean;
  shareUrl: string | null;
  onRefresh: () => void;
  onOpenMessages: () => void;
}

const DayCoverImage = React.memo(function DayCoverImage({
  src,
  alt,
  priority = false,
}: {
  src?: string;
  alt: string;
  priority?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return null;

  return (
    <img
      src={src}
      alt={alt}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      fetchPriority={priority ? "high" : "auto"}
      onError={() => setFailed(true)}
      className="w-full h-full object-cover"
    />
  );
});

export const ItineraryWorkspace = React.memo(function ItineraryWorkspace({
  agentName,
  itineraryData,
  loading,
  error,
  dayPhotos,
  loadingPhotos,
  shareUrl,
  onRefresh,
  onOpenMessages,
}: ItineraryWorkspaceProps) {
  const [subTab, setSubTab] = useState<ItinSubTab>("days");
  const [collapsedDays, setCollapsedDays] = useState<Record<number, boolean>>({});
  const [activeDayIdx, setActiveDayIdx] = useState<number>(0);

  const itin = itineraryData?.available ? itineraryData.itinerary : undefined;
  const days = useMemo<any[]>(() => itin?.itinerary_data?.itinerary || [], [itin]);
  const hotels = useMemo<any[]>(() => itin?.hotels || [], [itin]);
  const flights = useMemo<any[]>(() => itin?.flights || [], [itin]);
  const cabs = useMemo<any[]>(() => itin?.cabs || [], [itin]);
  const buses = useMemo<any[]>(() => itin?.buses || [], [itin]);
  const showTimestamps = itin?.show_timestamps !== false;

  const pricingSummary = useMemo(
    () => (itin ? computePricingSummary(itin) : null),
    [itin]
  );

  const logisticsCount = flights.length + hotels.length + cabs.length + buses.length;

  const toggleDay = (idx: number) => {
    setCollapsedDays((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const allCollapsed = days.length > 0 && days.every((_, idx) => Boolean(collapsedDays[idx]));
  const toggleAllDays = () => {
    if (allCollapsed) {
      setCollapsedDays({});
    } else {
      const next: Record<number, boolean> = {};
      days.forEach((_, idx) => {
        next[idx] = true;
      });
      setCollapsedDays(next);
    }
  };

  const scrollToDay = (idx: number) => {
    setActiveDayIdx(idx);
    setCollapsedDays((prev) => ({ ...prev, [idx]: false }));
    const el = document.getElementById(`portal-day-${idx}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  if (loading && !itineraryData) {
    return <ItinerarySkeleton />;
  }

  if (!loading && error) {
    return (
      <div className={cn(PORTAL_UI.card, "p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-rose-500/25 bg-rose-500/[0.04]")}>
        <div className="flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-bold text-slate-900 dark:text-white">
              We couldn&apos;t load your trip plan right now
            </p>
            <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5">{error}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          className="h-10 px-5 rounded-full bg-rose-500 text-white text-xs font-bold hover:bg-rose-600 transition-colors inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Try again
        </button>
      </div>
    );
  }

  if (!loading && !error && itineraryData && !itineraryData.available) {
    return (
      <div className={cn(PORTAL_UI.card, "py-16 px-6 flex flex-col items-center justify-center text-center gap-4")}>
        <div className="w-16 h-16 rounded-full bg-gradient-to-br from-[#FF5C33]/15 to-[#EC4899]/15 border border-[#FF5C33]/20 flex items-center justify-center">
          <Sparkles className="w-7 h-7 text-[#FF5C33]" />
        </div>
        <div className="max-w-md space-y-1.5">
          <p className="text-lg font-bold text-slate-900 dark:text-white">
            Your custom trip plan is on the way
          </p>
          <p className="text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">
            {agentName} is still putting together your stays, routes, and daily experiences. As soon as it&apos;s ready, you&apos;ll see every detail right here.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2.5 mt-1">
          <button
            type="button"
            onClick={onOpenMessages}
            className="h-10 px-5 rounded-full bg-gradient-to-r from-[#FF5C33] to-[#EC4899] text-white text-xs sm:text-sm font-bold shadow-md shadow-[#FF5C33]/20 hover:brightness-110 transition-all inline-flex items-center gap-2 cursor-pointer"
          >
            <MessageSquare className="w-4 h-4" /> Ask {agentName}
          </button>
          <button
            type="button"
            onClick={onRefresh}
            className="h-10 px-4 rounded-full bg-stone-100 dark:bg-white/[0.05] border border-stone-200 dark:border-white/10 text-xs sm:text-sm font-semibold text-slate-700 dark:text-zinc-200 hover:bg-stone-200/70 dark:hover:bg-white/[0.08] transition-colors inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} /> Check for updates
          </button>
        </div>
      </div>
    );
  }

  if (!itin || !pricingSummary) return null;

  const {
    currencySymbol,
    clientPrice,
    costWithMarkup,
    taxAmount,
    taxPct,
    adultPax,
    childPax,
    infantPax,
    totalPax,
    perPerson,
    lineItems,
    milestones,
  } = pricingSummary;

  const dateRange = formatFriendlyDateRange(itin.start_date, itin.end_date);
  const heroPhoto = dayPhotos[0];

  const subTabDefs: { key: ItinSubTab; label: string; count?: number }[] = [
    { key: "days", label: "Day by Day", count: days.length },
    { key: "logistics", label: "Flights & Stays", count: logisticsCount || undefined },
    { key: "financials", label: "Price & Payments" },
    { key: "inclusions", label: "Good to Know" },
  ];

  const logisticsSections = [
    {
      key: "flights",
      icon: <Plane className="w-4 h-4 text-sky-500" />,
      label: "Your Flights",
      items: flights,
      renderItem: (f: any, i: number) => (
        <div key={i} className="px-5 py-4 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
              {f.origin || f.from || "Origin"} → {f.destination || f.to || "Destination"}
            </p>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              {[f.date, f.airline, f.flightNumber].filter(Boolean).join(" · ") || "Flight details"}
            </p>
          </div>
          {(f.departureTime || f.arrivalTime) && (
            <div className="text-right shrink-0 tabular-nums">
              {f.departureTime && (
                <p className="text-sm font-bold text-slate-900 dark:text-white">{f.departureTime}</p>
              )}
              {f.arrivalTime && (
                <p className="text-xs text-slate-500 dark:text-zinc-400">{f.arrivalTime}</p>
              )}
            </div>
          )}
        </div>
      ),
    },
    {
      key: "hotels",
      icon: <Hotel className="w-4 h-4 text-amber-500" />,
      label: "Where You're Staying",
      items: hotels,
      renderItem: (h: any, i: number) => (
        <div key={i} className="px-5 py-4 space-y-2">
          <p className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
            {h.name || h.hotelName || "Hotel Stay"}
          </p>
          {h.location && (
            <p className="text-xs text-slate-500 dark:text-zinc-400 flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 shrink-0 text-[#FF5C33]" /> {h.location}
            </p>
          )}
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {h.checkIn && <span className={PORTAL_UI.pill}>Check-in {h.checkIn}</span>}
            {h.checkOut && <span className={PORTAL_UI.pill}>Check-out {h.checkOut}</span>}
            {h.nights && (
              <span className={PORTAL_UI.pill}>
                {h.nights} night{h.nights !== 1 ? "s" : ""}
              </span>
            )}
            {h.roomType && <span className={PORTAL_UI.pill}>{h.roomType}</span>}
          </div>
        </div>
      ),
    },
    {
      key: "cabs",
      icon: <Car className="w-4 h-4 text-emerald-500" />,
      label: "Rides & Transfers",
      items: cabs,
      renderItem: (c: any, i: number) => (
        <div key={i} className="px-5 py-4 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
              {c.from || "Pickup"} → {c.to || "Drop-off"}
            </p>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              {[c.date, c.serviceType].filter(Boolean).join(" · ") || "Private ride"}
            </p>
          </div>
          {c.duration && (
            <span className="text-xs font-semibold text-slate-700 dark:text-zinc-200 shrink-0 tabular-nums">
              {c.duration}
            </span>
          )}
        </div>
      ),
    },
    {
      key: "buses",
      icon: <Bus className="w-4 h-4 text-purple-500" />,
      label: "Coaches & Buses",
      items: buses,
      renderItem: (b: any, i: number) => (
        <div key={i} className="px-5 py-4 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
              {b.from || "Origin"} → {b.to || "Destination"}
            </p>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              {[b.date, b.operator, b.busType].filter(Boolean).join(" · ") || "Coach transfer"}
            </p>
          </div>
          {(b.departureTime || b.arrivalTime) && (
            <div className="text-right shrink-0 tabular-nums">
              {b.departureTime && (
                <p className="text-sm font-bold text-slate-900 dark:text-white">{b.departureTime}</p>
              )}
              {b.arrivalTime && (
                <p className="text-xs text-slate-500 dark:text-zinc-400">{b.arrivalTime}</p>
              )}
            </div>
          )}
        </div>
      ),
    },
  ];

  const activeLogistics = logisticsSections.filter((s) => s.items.length > 0);
  const policies = [
    {
      icon: <ScrollText className="w-4 h-4 text-sky-500" />,
      title: "Booking terms",
      content: itin.termsAndConditions,
    },
    {
      icon: <ShieldAlert className="w-4 h-4 text-amber-500" />,
      title: "Cancellation policy",
      content: itin.cancellationPolicy,
    },
    {
      icon: <CreditCard className="w-4 h-4 text-purple-500" />,
      title: "How to pay",
      content: itin.paymentMethods,
    },
  ].filter((p) => Boolean(p.content && String(p.content).trim()));

  return (
    <div className="space-y-6 pb-12">
      {/* ── Editorial Trip Cover Header ── */}
      <section
        className={cn(
          "relative overflow-hidden rounded-3xl border shadow-sm",
          heroPhoto
            ? "border-stone-800/30 dark:border-white/[0.1] bg-slate-900 text-white"
            : cn(PORTAL_UI.card, "text-slate-900 dark:text-white")
        )}
      >
        {heroPhoto && (
          <div className="absolute inset-0 pointer-events-none">
            <DayCoverImage src={heroPhoto} alt={itin.title || "Trip cover"} priority />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/65 to-slate-950/35" />
          </div>
        )}

        <div className="relative z-10 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-end justify-between gap-5">
          <div className="space-y-3 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-[#FF8566] sm:text-[#FF5C33]">
                Curated by {agentName}
              </span>
              {itineraryData?.itinerary_last_pushed_at && (
                <span className={heroPhoto ? "text-zinc-300" : "text-slate-500 dark:text-zinc-400"}>
                  · Updated {formatRelativeTime(itineraryData.itinerary_last_pushed_at)}
                </span>
              )}
            </div>

            <div>
              <h2 className="text-2xl sm:text-3xl font-black tracking-tight leading-tight">
                {itin.title || "Your Curated Trip"}
              </h2>
              {itin.destinations && (
                <p
                  className={cn(
                    "text-sm sm:text-base mt-1 font-medium",
                    heroPhoto ? "text-zinc-200" : "text-slate-600 dark:text-zinc-300"
                  )}
                >
                  {itin.destinations}
                </p>
              )}
            </div>

            <div className="flex flex-wrap gap-2 pt-0.5">
              {dateRange && (
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border",
                    heroPhoto
                      ? "bg-white/15 border-white/20 text-white backdrop-blur-md"
                      : PORTAL_UI.pill
                  )}
                >
                  <Calendar className="w-3.5 h-3.5 text-[#FF5C33]" />
                  {dateRange}
                </span>
              )}

              <span
                className={cn(
                  "inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border tabular-nums",
                  heroPhoto
                    ? "bg-white/15 border-white/20 text-white backdrop-blur-md"
                    : PORTAL_UI.pill
                )}
              >
                <Users className="w-3.5 h-3.5 text-[#FF5C33]" />
                {totalPax} traveller{totalPax !== 1 ? "s" : ""}
              </span>

              {days.length > 0 && (
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border tabular-nums",
                    heroPhoto
                      ? "bg-white/15 border-white/20 text-white backdrop-blur-md"
                      : PORTAL_UI.pill
                  )}
                >
                  <MapPin className="w-3.5 h-3.5 text-[#FF5C33]" />
                  {days.length} day{days.length !== 1 ? "s" : ""}
                </span>
              )}

              {clientPrice > 0 && (
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border tabular-nums",
                    heroPhoto
                      ? "bg-white text-slate-900 border-white"
                      : "bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-transparent"
                  )}
                >
                  {currencySymbol}{formatPortalNumber(clientPrice)} total
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 print:hidden">
            <button
              type="button"
              onClick={() => window.print()}
              className={cn(
                "h-9 px-3.5 rounded-full text-xs font-semibold border transition-colors inline-flex items-center gap-1.5 cursor-pointer",
                heroPhoto
                  ? "bg-white/15 border-white/25 text-white hover:bg-white/25 backdrop-blur-md"
                  : "bg-stone-100 dark:bg-white/[0.06] border-stone-200 dark:border-white/10 text-slate-700 dark:text-zinc-200 hover:bg-stone-200/70"
              )}
            >
              <Printer className="w-3.5 h-3.5" />
              Print / Save PDF
            </button>
          </div>
        </div>
      </section>

      {/* ── Traveler Sub-Tabs ── */}
      <div
        role="tablist"
        aria-label="Trip plan sections"
        className="flex gap-1.5 p-1.5 rounded-full bg-stone-200/70 dark:bg-white/[0.04] border border-stone-200/90 dark:border-white/[0.08] overflow-x-auto no-scrollbar print:hidden"
      >
        {subTabDefs.map((t) => {
          const isActive = subTab === t.key;
          return (
            <button
              key={t.key}
              role="tab"
              type="button"
              aria-selected={isActive}
              onClick={() => setSubTab(t.key)}
              className={cn(
                "flex-1 min-w-fit px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all whitespace-nowrap inline-flex items-center justify-center gap-2 cursor-pointer",
                isActive
                  ? "bg-white dark:bg-white/[0.12] text-slate-900 dark:text-white shadow-sm"
                  : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
              )}
            >
              <span>{t.label}</span>
              {typeof t.count === "number" && (
                <span
                  className={cn(
                    "px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums leading-none",
                    isActive
                      ? "bg-[#FF5C33]/12 text-[#FF5C33]"
                      : "bg-stone-300/70 dark:bg-white/[0.07] text-slate-600 dark:text-zinc-300"
                  )}
                >
                  {t.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ── DAY BY DAY ── */}
      {subTab === "days" && (
        days.length === 0 ? (
          <div className={cn(PORTAL_UI.card, "py-14 px-6 flex flex-col items-center justify-center text-center gap-3")}>
            <div className="w-12 h-12 rounded-full bg-[#FF5C33]/10 flex items-center justify-center">
              <Calendar className="w-5 h-5 text-[#FF5C33]" />
            </div>
            <div>
              <p className="text-base font-bold text-slate-900 dark:text-white">
                Day-by-day plan coming soon
              </p>
              <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1">
                {agentName} is still adding your daily activities.
              </p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Sticky Day Jump Guide */}
            <aside className="hidden lg:block lg:col-span-3 lg:sticky lg:top-24">
              <div className={cn(PORTAL_UI.card, "p-3.5 space-y-2")}>
                <div className="flex items-center justify-between px-1.5 pb-1">
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    Jump to a day
                  </p>
                  <button
                    type="button"
                    onClick={toggleAllDays}
                    className="text-xs font-medium text-[#FF5C33] hover:underline cursor-pointer"
                  >
                    {allCollapsed ? "Expand all" : "Collapse all"}
                  </button>
                </div>

                <div className="space-y-1 max-h-[60vh] overflow-y-auto pr-0.5">
                  {days.map((day: any, idx: number) => {
                    const isFocused = activeDayIdx === idx;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => scrollToDay(idx)}
                        className={cn(
                          "w-full text-left px-3 py-2 rounded-2xl transition-all flex items-center gap-2.5 cursor-pointer",
                          isFocused
                            ? "bg-[#FF5C33]/10 text-slate-900 dark:text-white"
                            : "hover:bg-stone-100 dark:hover:bg-white/[0.04] text-slate-600 dark:text-zinc-400"
                        )}
                      >
                        <span
                          className={cn(
                            "w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 tabular-nums",
                            isFocused
                              ? "bg-[#FF5C33] text-white"
                              : "bg-stone-200/80 dark:bg-white/[0.08] text-slate-700 dark:text-zinc-300"
                          )}
                        >
                          {idx + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold truncate">
                            {day.areaFocus || `Day ${idx + 1}`}
                          </p>
                          {day.date && (
                            <p className="text-[11px] opacity-75 truncate">{day.date}</p>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </aside>

            {/* Editorial Day Cards */}
            <div className="lg:col-span-9 space-y-5">
              {days.map((day: any, idx: number) => {
                const timelineItems: any[] = day.timeline || day.activities || [];
                const photo = dayPhotos[idx];
                const isCollapsed = Boolean(collapsedDays[idx]);

                return (
                  <article
                    key={idx}
                    id={`portal-day-${idx}`}
                    className={cn(PORTAL_UI.card, "overflow-hidden scroll-mt-24")}
                  >
                    <button
                      type="button"
                      onClick={() => toggleDay(idx)}
                      className={cn(
                        "w-full text-left relative overflow-hidden transition-colors cursor-pointer block",
                        photo
                          ? "h-48 sm:h-56 bg-slate-900 text-white"
                          : "px-6 py-4 bg-stone-50 dark:bg-white/[0.03] border-b border-stone-200/80 dark:border-white/[0.06] text-slate-900 dark:text-white"
                      )}
                    >
                      {photo ? (
                        <>
                          <DayCoverImage
                            src={photo}
                            alt={day.areaFocus || `Day ${idx + 1}`}
                            priority={idx === 0}
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/30 to-transparent" />
                        </>
                      ) : loadingPhotos ? (
                        <div className="absolute right-14 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 dark:text-zinc-500">
                          Loading photo…
                        </div>
                      ) : null}

                      <div
                        className={cn(
                          "flex items-center justify-between gap-3",
                          photo ? "absolute inset-x-5 bottom-4 z-10" : "relative"
                        )}
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#FF5C33] to-[#EC4899] flex items-center justify-center text-white text-sm font-black shadow-md shrink-0 tabular-nums">
                            {idx + 1}
                          </div>
                          <div className="min-w-0">
                            <p className="text-base sm:text-lg font-bold leading-snug truncate">
                              Day {idx + 1}
                              {day.date ? ` · ${day.date}` : ""}
                            </p>
                            {day.areaFocus && (
                              <p
                                className={cn(
                                  "text-xs sm:text-sm font-medium truncate",
                                  photo ? "text-zinc-200" : "text-[#FF5C33]"
                                )}
                              >
                                {day.areaFocus}
                              </p>
                            )}
                          </div>
                        </div>

                        <span
                          className={cn(
                            "w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors",
                            photo
                              ? "bg-white/20 text-white backdrop-blur-md"
                              : "bg-stone-200/80 dark:bg-white/[0.07] text-slate-600 dark:text-zinc-300"
                          )}
                        >
                          {isCollapsed ? (
                            <ChevronDown className="w-4 h-4" />
                          ) : (
                            <ChevronUp className="w-4 h-4" />
                          )}
                        </span>
                      </div>
                    </button>

                    {!isCollapsed && (
                      <div className="px-6 py-5 space-y-0">
                        {timelineItems.length === 0 ? (
                          <p className="text-sm text-slate-500 dark:text-zinc-400 py-3 text-center">
                            Activities for this day will be added soon.
                          </p>
                        ) : (
                          timelineItems.map((item: any, aIdx: number) => {
                            const title = item.details || item.activityName || item.name || "";
                            const time = item.time || item.startTime || "";
                            const desc = item.description || "";
                            const isLast = aIdx === timelineItems.length - 1;
                            return (
                              <div key={aIdx} className="flex gap-4">
                                <div className="flex flex-col items-center pt-1.5" style={{ width: 18 }}>
                                  <div className="w-2.5 h-2.5 rounded-full bg-[#FF5C33] shrink-0 ring-4 ring-[#FF5C33]/12" />
                                  {!isLast && (
                                    <div
                                      className="w-px flex-1 bg-stone-200 dark:bg-white/10 mt-1.5"
                                      style={{ minHeight: 24 }}
                                    />
                                  )}
                                </div>
                                <div className={cn("flex-1 min-w-0", !isLast ? "pb-5" : "pb-1")}>
                                  {showTimestamps && time && (
                                    <p className="text-xs text-[#FF5C33] font-semibold mb-0.5 tabular-nums">
                                      {time}
                                    </p>
                                  )}
                                  <div className="text-sm sm:text-base font-semibold text-slate-900 dark:text-zinc-100 leading-snug">
                                    {renderActivityText(title)}
                                  </div>
                                  {desc && (
                                    <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-400 mt-1 leading-relaxed">
                                      {desc}
                                    </p>
                                  )}
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </div>
        )
      )}

      {/* ── FLIGHTS & STAYS ── */}
      {subTab === "logistics" && (
        activeLogistics.length === 0 ? (
          <div className={cn(PORTAL_UI.card, "py-14 px-6 flex flex-col items-center justify-center text-center gap-3")}>
            <div className="w-12 h-12 rounded-full bg-sky-500/10 flex items-center justify-center">
              <Plane className="w-5 h-5 text-sky-500" />
            </div>
            <div>
              <p className="text-base font-bold text-slate-900 dark:text-white">
                Flights &amp; stays not added yet
              </p>
              <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1 max-w-sm">
                Your flights, hotel stays, and airport pickups will appear here once {agentName} adds them.
              </p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {activeLogistics.map((section) => (
              <section key={section.key} className={cn(PORTAL_UI.card, "overflow-hidden")}>
                <div className="flex items-center justify-between gap-2 px-5 py-4 border-b border-stone-200/80 dark:border-white/[0.07] bg-stone-50/70 dark:bg-white/[0.02]">
                  <div className="flex items-center gap-2.5">
                    {section.icon}
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      {section.label}
                    </h3>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-stone-200/80 dark:bg-white/[0.07] text-slate-700 dark:text-zinc-200 tabular-nums">
                    {section.items.length}
                  </span>
                </div>
                <div className="divide-y divide-stone-200/70 dark:divide-white/[0.06]">
                  {section.items.map(section.renderItem)}
                </div>
              </section>
            ))}
          </div>
        )
      )}

      {/* ── PRICE & PAYMENTS ── */}
      {subTab === "financials" && (
        clientPrice > 0 ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <section className={cn(PORTAL_UI.card, "lg:col-span-7 overflow-hidden")}>
              <div className="px-6 pt-6 pb-5 border-b border-stone-200/80 dark:border-white/[0.07] bg-gradient-to-br from-[#FF5C33]/[0.05] via-transparent to-purple-500/[0.04]">
                <p className="text-xs font-semibold text-slate-500 dark:text-zinc-400 mb-1">
                  Total trip price
                </p>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-white tracking-tight tabular-nums">
                    {currencySymbol}{formatPortalNumber(clientPrice)}
                  </p>
                  {totalPax > 0 && (
                    <p className="text-sm font-semibold text-slate-600 dark:text-zinc-300 tabular-nums">
                      {currencySymbol}{formatPortalNumber(perPerson)}{" "}
                      <span className="text-slate-400 dark:text-zinc-500 font-normal">per person</span>
                    </p>
                  )}
                </div>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1.5">
                  For {[
                    adultPax > 0 ? `${adultPax} adult${adultPax !== 1 ? "s" : ""}` : null,
                    childPax > 0 ? `${childPax} child${childPax !== 1 ? "ren" : ""}` : null,
                    infantPax > 0 ? `${infantPax} infant${infantPax !== 1 ? "s" : ""}` : null,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </p>
              </div>

              <div className="px-6 py-4 space-y-2.5">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-600 dark:text-zinc-400">Trip package</span>
                  <span className="text-slate-900 dark:text-zinc-100 font-semibold tabular-nums">
                    {currencySymbol}{formatPortalNumber(costWithMarkup || clientPrice - taxAmount)}
                  </span>
                </div>
                {taxAmount > 0 && (
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-600 dark:text-zinc-400">
                      Taxes &amp; GST ({taxPct}%)
                    </span>
                    <span className="text-slate-900 dark:text-zinc-100 font-semibold tabular-nums">
                      + {currencySymbol}{formatPortalNumber(taxAmount)}
                    </span>
                  </div>
                )}
                <div className="border-t border-stone-200/80 dark:border-white/[0.07] pt-3 flex items-center justify-between">
                  <span className="text-base font-bold text-slate-900 dark:text-white">Total</span>
                  <span className="text-base font-black text-[#FF5C33] tabular-nums">
                    {currencySymbol}{formatPortalNumber(clientPrice)}
                  </span>
                </div>
              </div>

              {lineItems.length > 0 && (
                <div className="px-6 pb-6 pt-3 border-t border-stone-200/70 dark:border-white/[0.06]">
                  <p className="text-xs font-semibold text-slate-500 dark:text-zinc-400 mb-3">
                    What&apos;s included in the price
                  </p>
                  <div className="space-y-2">
                    {lineItems.map((item, idx) => (
                      <div
                        key={idx}
                        className={cn(
                          PORTAL_UI.subCard,
                          "px-4 py-3 flex items-center justify-between gap-3"
                        )}
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {item.name}
                          </p>
                          {item.isPerPerson && (
                            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                              {currencySymbol}{formatPortalNumber(item.rate)} × {totalPax} travellers
                            </p>
                          )}
                        </div>
                        <p className="text-sm font-bold text-slate-900 dark:text-white shrink-0 tabular-nums">
                          {currencySymbol}{formatPortalNumber(item.amount)}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>

            <div className="lg:col-span-5 space-y-4">
              {milestones.length > 0 && (
                <section className={cn(PORTAL_UI.card, "p-6 space-y-3")}>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-[#FF5C33]" />
                    Payment schedule
                  </h3>
                  <div className="space-y-2.5">
                    {milestones.map((m, idx) => (
                      <div
                        key={idx}
                        className={cn(
                          PORTAL_UI.subCard,
                          "px-4 py-3 flex items-center justify-between gap-3"
                        )}
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {m.label}
                          </p>
                          {m.dueDate && (
                            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                              Due by {m.dueDate}
                            </p>
                          )}
                        </div>
                        <div className="text-right shrink-0 tabular-nums">
                          <p className="text-sm font-black text-[#FF5C33]">
                            {currencySymbol}{formatPortalNumber(m.amount)}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-zinc-400">{m.percentage}%</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {isSafeHttpOrRelativeUrl(shareUrl) && (
                <a
                  href={shareUrl!}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(
                    PORTAL_UI.card,
                    "flex items-center justify-between p-5 hover:border-purple-400/50 transition-all group"
                  )}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-purple-500/12 flex items-center justify-center shrink-0">
                      <ExternalLink className="w-4 h-4 text-[#7C3AED] dark:text-purple-400" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-slate-900 dark:text-white">
                        Open Full Trip Brochure &amp; Quote
                      </p>
                      <p className="text-xs text-slate-500 dark:text-zinc-400">
                        View printable quote and details
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-slate-900 dark:group-hover:text-white transition-colors" />
                </a>
              )}
            </div>
          </div>
        ) : (
          <div className={cn(PORTAL_UI.card, "py-14 px-6 flex flex-col items-center justify-center text-center gap-3")}>
            <div className="w-12 h-12 rounded-full bg-purple-500/10 flex items-center justify-center">
              <CreditCard className="w-5 h-5 text-purple-500" />
            </div>
            <div>
              <p className="text-base font-bold text-slate-900 dark:text-white">
                Price quote coming soon
              </p>
              <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1 max-w-sm">
                {agentName} is finalizing rates with hotels and partners. We&apos;ll post your quote here shortly.
              </p>
            </div>
          </div>
        )
      )}

      {/* ── GOOD TO KNOW ── */}
      {subTab === "inclusions" && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <section className={cn(PORTAL_UI.card, "overflow-hidden")}>
              <div className="flex items-center gap-2.5 px-5 py-4 border-b border-stone-200/80 dark:border-white/[0.07] bg-emerald-500/[0.06]">
                <CheckCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <h3 className="text-sm font-bold text-emerald-800 dark:text-emerald-300">
                  Included in your trip
                </h3>
              </div>
              {itin.inclusions ? (
                <div className="px-5 py-4 space-y-2.5">
                  {itin.inclusions
                    .split("\n")
                    .filter((l) => Boolean(l.trim()))
                    .map((line, idx) => (
                      <div key={idx} className="flex items-start gap-2.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                        <p className="text-sm text-slate-700 dark:text-zinc-200 leading-relaxed">
                          {line.replace(/^[-•*]\s*/, "")}
                        </p>
                      </div>
                    ))}
                </div>
              ) : (
                <p className="px-5 py-8 text-sm text-slate-500 dark:text-zinc-400 text-center">
                  Inclusions will be listed here soon.
                </p>
              )}
            </section>

            <section className={cn(PORTAL_UI.card, "overflow-hidden")}>
              <div className="flex items-center gap-2.5 px-5 py-4 border-b border-stone-200/80 dark:border-white/[0.07] bg-rose-500/[0.06]">
                <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                <h3 className="text-sm font-bold text-rose-800 dark:text-rose-300">
                  Not included (on your own)
                </h3>
              </div>
              {itin.exclusions ? (
                <div className="px-5 py-4 space-y-2.5">
                  {itin.exclusions
                    .split("\n")
                    .filter((l) => Boolean(l.trim()))
                    .map((line, idx) => (
                      <div key={idx} className="flex items-start gap-2.5">
                        <X className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                        <p className="text-sm text-slate-700 dark:text-zinc-200 leading-relaxed">
                          {line.replace(/^[-•*]\s*/, "")}
                        </p>
                      </div>
                    ))}
                </div>
              ) : (
                <p className="px-5 py-8 text-sm text-slate-500 dark:text-zinc-400 text-center">
                  Exclusions will be listed here soon.
                </p>
              )}
            </section>
          </div>

          {policies.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {policies.map((policy) => (
                <section key={policy.title} className={cn(PORTAL_UI.card, "overflow-hidden")}>
                  <div className="flex items-center gap-2 px-5 py-3.5 border-b border-stone-200/80 dark:border-white/[0.07] bg-stone-50/70 dark:bg-white/[0.02]">
                    {policy.icon}
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      {policy.title}
                    </h3>
                  </div>
                  <div className="px-5 py-4">
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-300 whitespace-pre-wrap leading-relaxed">
                      {policy.content}
                    </p>
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
});
