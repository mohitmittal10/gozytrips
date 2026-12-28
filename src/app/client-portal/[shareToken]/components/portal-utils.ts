import type { ClientPortalEnquiryResponse, WorkflowStatus } from "@/types/enquiry";
import { calcItemClientPrice } from "@/services/financial";
import { getCurrencySymbol } from "@/lib/utils/currency";
import {
  WORKFLOW_STAGES,
  TRIP_TYPE_LABELS,
  getLeadStageMeta,
  getTripDurationLabel,
  formatBudget,
  formatRelativeTime,
} from "@/components/leads/constants";

export type { WorkflowStatus };
export type EnquiryResponseData = ClientPortalEnquiryResponse;
export type DashboardTab = "overview" | "itinerary" | "messages";
export type ItinSubTab = "days" | "logistics" | "financials" | "inclusions";

export {
  WORKFLOW_STAGES,
  TRIP_TYPE_LABELS,
  getLeadStageMeta,
  getTripDurationLabel,
  formatBudget,
  formatRelativeTime,
  getCurrencySymbol,
};

/**
 * Warm, approachable consumer travel surfaces with high contrast in both light and dark modes.
 */
export const PORTAL_UI = {
  card:
    "bg-white dark:bg-[#0E1219] border border-stone-200/90 dark:border-white/[0.08] rounded-3xl shadow-[0_8px_30px_-14px_rgba(15,23,42,0.08)] dark:shadow-[0_16px_40px_-18px_rgba(0,0,0,0.65)]",
  subCard:
    "bg-stone-50/90 dark:bg-white/[0.03] border border-stone-200/75 dark:border-white/[0.06] rounded-2xl",
  sectionTitle:
    "text-base font-bold text-slate-900 dark:text-white tracking-tight",
  mutedLabel:
    "text-xs font-medium text-slate-500 dark:text-zinc-400",
  pill:
    "inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-stone-100 dark:bg-white/[0.06] border border-stone-200/80 dark:border-white/[0.08] text-slate-700 dark:text-zinc-200",
} as const;

export interface FriendlyStageCopy {
  badgeLabel: string;
  headline: string;
  subtext: string;
  badgeCls: string;
  dotCls: string;
}

export function getFriendlyStageCopy(
  status: WorkflowStatus | string | null | undefined,
  agentName: string
): FriendlyStageCopy {
  const key = (status || "submitted").toLowerCase();
  switch (key) {
    case "under_review":
      return {
        badgeLabel: "Planning your trip",
        headline: `${agentName} is putting your trip together`,
        subtext: "We're handpicking routes, stays, and experiences that match your wishlist.",
        badgeCls: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25",
        dotCls: "bg-amber-500",
      };
    case "itinerary_ready":
      return {
        badgeLabel: "Trip plan ready",
        headline: "Your personalized trip plan is ready!",
        subtext: "Take a look through each day, your stays, and the pricing — message us if you'd like any tweaks.",
        badgeCls: "bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/25",
        dotCls: "bg-purple-500",
      };
    case "booked":
      return {
        badgeLabel: "Booked & confirmed",
        headline: "You're all booked and ready to go!",
        subtext: "Your reservations are confirmed. Keep your itinerary and chat handy anytime before you fly.",
        badgeCls: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25",
        dotCls: "bg-emerald-500",
      };
    case "completed":
      return {
        badgeLabel: "Trip completed",
        headline: "Welcome back from your trip!",
        subtext: `Thank you for travelling with ${agentName}. Your trip memories and details stay saved here.`,
        badgeCls: "bg-teal-500/10 text-teal-700 dark:text-teal-300 border-teal-500/25",
        dotCls: "bg-teal-500",
      };
    case "rejected":
      return {
        badgeLabel: "Closed",
        headline: "This trip request is closed",
        subtext: `Send a quick message to ${agentName} anytime if you'd like to start planning a new trip.`,
        badgeCls: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25",
        dotCls: "bg-rose-500",
      };
    case "submitted":
    default:
      return {
        badgeLabel: "Request received",
        headline: "We've got your travel wishlist!",
        subtext: `${agentName} will review your preferences shortly and start building your custom plan.`,
        badgeCls: "bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/25",
        dotCls: "bg-sky-500",
      };
  }
}

export interface PortalItineraryRecord {
  id: string;
  title?: string | null;
  status?: string | null;
  destinations?: string | null;
  starting_location?: string | null;
  ending_location?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  adult_pax?: number | null;
  child_pax?: number | null;
  infant_pax?: number | null;
  itinerary_data?: {
    itinerary?: any[];
    [key: string]: any;
  } | null;
  show_timestamps?: boolean;
  client_price?: number | null;
  currency?: string | null;
  markup_value?: number | null;
  markup_type?: string | null;
  tax_percentage?: number | null;
  inclusions?: string | null;
  exclusions?: string | null;
  termsAndConditions?: string | null;
  cancellationPolicy?: string | null;
  paymentMethods?: string | null;
  hotels?: any[];
  flights?: any[];
  cabs?: any[];
  buses?: any[];
  pricing?: any;
  updated_at?: string | null;
}

export interface PortalItineraryPayload {
  available: boolean;
  message?: string;
  itinerary?: PortalItineraryRecord;
  itinerary_last_pushed_at?: string | null;
}

export interface ComputedPricingSummary {
  currencySymbol: string;
  clientPrice: number;
  costWithMarkup: number;
  taxAmount: number;
  taxPct: number;
  adultPax: number;
  childPax: number;
  infantPax: number;
  totalPax: number;
  perPerson: number;
  lineItems: { name: string; qty: number; rate: number; amount: number; isPerPerson: boolean }[];
  milestones: { label: string; dueDate?: string; percentage: number; amount: number }[];
}

export function formatPortalNumber(n: number): string {
  return Math.round(n).toLocaleString("en-IN", { maximumFractionDigits: 0 });
}

export function formatHumanDate(dateStr?: string | null, withYear = true): string | null {
  if (!dateStr) return null;
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    ...(withYear ? { year: "numeric" } : {}),
  });
}

export function formatDateRange(start?: string | null, end?: string | null): string | null {
  const s = formatHumanDate(start, false);
  const e = formatHumanDate(end, true);
  if (s && e) return `${s} → ${e}`;
  return s || e || null;
}

export function formatFriendlyDateRange(start?: string | null, end?: string | null): string | null {
  const s = formatHumanDate(start, false);
  const e = formatHumanDate(end, true);
  if (s && e) return `${s} – ${e}`;
  return s || e || null;
}

export function getFriendlyNightsLabel(start?: string | null, end?: string | null): string | null {
  if (!start || !end) return null;
  const s = new Date(start);
  const e = new Date(end);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return null;
  const nights = Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24));
  if (nights <= 0) return null;
  return `${nights} night${nights !== 1 ? "s" : ""}`;
}

export function formatPaxSummary(adult: number, child: number, infant: number): string {
  const parts: string[] = [];
  if (adult > 0) parts.push(`${adult} Adult${adult !== 1 ? "s" : ""}`);
  if (child > 0) parts.push(`${child} Child${child !== 1 ? "ren" : ""}`);
  if (infant > 0) parts.push(`${infant} Infant${infant !== 1 ? "s" : ""}`);
  return parts.join(" · ") || "1 Traveller";
}

/**
 * Computes client-safe financial breakdown without ever exposing agency cost or markup internals.
 */
export function computePricingSummary(itin: PortalItineraryRecord): ComputedPricingSummary {
  const pricing = itin.pricing || {};
  const hotels = itin.hotels || [];
  const flights = itin.flights || [];
  const cabs = itin.cabs || [];
  const buses = itin.buses || [];

  const adultPax = itin.adult_pax ?? pricing.adultPax ?? 1;
  const childPax = itin.child_pax ?? pricing.childPax ?? 0;
  const infantPax = itin.infant_pax ?? pricing.infantPax ?? 0;
  const totalPax = Math.max(1, adultPax + childPax + infantPax);

  const markupType = itin.markup_type || pricing.markupType || "percentage";
  const markupValue = itin.markup_value ?? pricing.markupValue ?? 0;
  const taxPct = itin.tax_percentage ?? pricing.taxPercentage ?? 0;
  const currencySymbol = getCurrencySymbol(itin.currency || "INR");

  const effectivePricing = {
    ...pricing,
    markupType,
    markupValue,
    taxPercentage: taxPct,
  };

  let computedBaseCost = 0;
  const manualOptions: any[] = Array.isArray(pricing.manualOptions) ? pricing.manualOptions : [];
  for (const item of manualOptions) {
    const amount = Number(item.amount) || 0;
    computedBaseCost += item.type === "per-person" ? amount * totalPax : amount;
  }

  let clientPrice = Number(itin.client_price) || 0;
  if (clientPrice === 0 && computedBaseCost > 0) {
    const markupAmt =
      markupType === "percentage" ? (computedBaseCost * markupValue) / 100 : markupValue;
    clientPrice = (computedBaseCost + markupAmt) * (1 + taxPct / 100);
  }

  const taxFactor = 1 + taxPct / 100;
  const costWithMarkup = clientPrice / taxFactor;
  const taxAmount = Math.max(0, clientPrice - costWithMarkup);
  const perPerson = totalPax > 0 ? clientPrice / totalPax : clientPrice;

  const lineItems = manualOptions.map((item) => {
    const { qty, rate, amount } = calcItemClientPrice(item, totalPax, effectivePricing, {
      hotels,
      flights,
      cabs,
      buses,
      pax: { adultPax, childPax, infantPax },
    });
    return {
      name: item.name || item.category || "Package Item",
      qty,
      rate,
      amount,
      isPerPerson: item.type === "per-person",
    };
  });

  const rawMilestones: any[] = Array.isArray(pricing.milestones) ? pricing.milestones : [];
  const milestones = rawMilestones.map((m, idx) => {
    const percentage = Number(m.percentage) || 0;
    return {
      label: m.name || m.label || `Payment ${idx + 1}`,
      dueDate: m.dueDate,
      percentage,
      amount: (clientPrice * percentage) / 100,
    };
  });

  return {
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
  };
}

export function buildTripCopySummary(
  response: EnquiryResponseData,
  agentName: string
): string {
  const totalPax = response.adult_pax + response.child_pax + response.infant_pax;
  const duration = getTripDurationLabel(response.start_date, response.end_date);
  const budget = formatBudget(response.budget, response.currency);
  const lines = [
    `Trip Enquiry · ${agentName}`,
    response.destinations ? `Destination: ${response.destinations}` : null,
    response.starting_location ? `Origin: ${response.starting_location}` : null,
    response.start_date && response.end_date
      ? `Dates: ${response.start_date} to ${response.end_date}${duration ? ` (${duration})` : ""}`
      : null,
    `Travellers: ${totalPax} (${formatPaxSummary(response.adult_pax, response.child_pax, response.infant_pax)})`,
    budget ? `Target Budget: ${budget}` : null,
    response.travel_methods?.length ? `Transport: ${response.travel_methods.join(", ")}` : null,
    response.special_requests ? `Notes: ${response.special_requests}` : null,
  ].filter(Boolean);

  return lines.join("\n");
}
