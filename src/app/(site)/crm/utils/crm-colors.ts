/**
 * crm-colors.ts
 *
 * Centralized, authoritative color schema for the CRM.
 * Theme: Pure Black (#000000) background + Sleek Stealth Dark Shades (#0c0c0e / #18181b / #27272a).
 * All general UI (buttons, icons, tabs, inputs, cards) uses sleek dark zinc shades.
 * COLOR IS RESERVED EXCLUSIVELY FOR STATUS & PIPELINE STAGES.
 */

import {
  getUnifiedStatusLabel,
  normalizeItineraryStatus,
} from "@/services/itinerary";

export const CRM_COLORS = {
  bg: "#EFECE5", // Light mode default
  cardBg: "#ffffff", // Light mode default
  cardBorder: "border-zinc-200 dark:border-zinc-800",
  mutedText: "#71717a", // zinc-500
  headingText: "#18181b", // zinc-900
  primaryButton: "bg-zinc-900 hover:bg-zinc-800 text-white border-zinc-800 dark:bg-zinc-800 dark:hover:bg-zinc-700 dark:text-zinc-100 dark:border-zinc-700/80 font-medium shadow-sm transition-all",
  secondaryButton: "bg-white hover:bg-zinc-50 text-zinc-900 border border-zinc-200 dark:bg-zinc-900/80 dark:hover:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-800 font-medium transition-all",
} as const;

export interface StatusStyle {
  label: string;
  badgeClass: string;
  dotClass: string;
  hex: string;
  borderColor: string;
  bgColor: string;
}

const statusMap: Record<string, StatusStyle> = {
  draft: {
    label: "New Enquiry",
    badgeClass: "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/25 font-medium",
    dotClass: "bg-sky-500 dark:bg-sky-400",
    hex: "#0ea5e9",
    borderColor: "border-sky-500/30",
    bgColor: "bg-sky-500/10",
  },
  submitted: {
    label: "New Enquiry",
    badgeClass: "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/25 font-medium",
    dotClass: "bg-sky-500 dark:bg-sky-400",
    hex: "#0ea5e9",
    borderColor: "border-sky-500/30",
    bgColor: "bg-sky-500/10",
  },
  proposed: {
    label: "Under Review",
    badgeClass: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25 font-medium",
    dotClass: "bg-amber-500 dark:bg-amber-400",
    hex: "#f59e0b",
    borderColor: "border-amber-500/30",
    bgColor: "bg-amber-500/10",
  },
  under_review: {
    label: "Under Review",
    badgeClass: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25 font-medium",
    dotClass: "bg-amber-500 dark:bg-amber-400",
    hex: "#f59e0b",
    borderColor: "border-amber-500/30",
    bgColor: "bg-amber-500/10",
  },
  sent: {
    label: "Itinerary Ready",
    badgeClass: "bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/25 font-medium",
    dotClass: "bg-purple-500 dark:bg-purple-400",
    hex: "#8b5cf6",
    borderColor: "border-purple-500/30",
    bgColor: "bg-purple-500/10",
  },
  itinerary_ready: {
    label: "Itinerary Ready",
    badgeClass: "bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/25 font-medium",
    dotClass: "bg-purple-500 dark:bg-purple-400",
    hex: "#8b5cf6",
    borderColor: "border-purple-500/30",
    bgColor: "bg-purple-500/10",
  },
  booked: {
    label: "Booked",
    badgeClass: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25 font-medium",
    dotClass: "bg-emerald-600 dark:bg-emerald-400",
    hex: "#10b981",
    borderColor: "border-emerald-500/30",
    bgColor: "bg-emerald-500/10",
  },
  confirmed: {
    label: "Booked",
    badgeClass: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25 font-medium",
    dotClass: "bg-emerald-600 dark:bg-emerald-400",
    hex: "#10b981",
    borderColor: "border-emerald-500/30",
    bgColor: "bg-emerald-500/10",
  },
  completed: {
    label: "Completed",
    badgeClass: "bg-teal-500/10 text-teal-700 dark:text-teal-400 border-teal-500/25 font-medium",
    dotClass: "bg-teal-500 dark:bg-teal-400",
    hex: "#14b8a6",
    borderColor: "border-teal-500/30",
    bgColor: "bg-teal-500/10",
  },
  rejected: {
    label: "Rejected",
    badgeClass: "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/25 font-medium",
    dotClass: "bg-rose-500 dark:bg-rose-400",
    hex: "#f43f5e",
    borderColor: "border-rose-500/30",
    bgColor: "bg-rose-500/10",
  },
  cancelled: {
    label: "Rejected",
    badgeClass: "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/25 font-medium",
    dotClass: "bg-rose-500 dark:bg-rose-400",
    hex: "#f43f5e",
    borderColor: "border-rose-500/30",
    bgColor: "bg-rose-500/10",
  },
};

/** Get unified display label for any itinerary or lead status */
export function getStatusLabel(
  status?: string | null,
  referenceOptions?: Array<{ value: string; label: string }>
): string {
  return getUnifiedStatusLabel(status, referenceOptions);
}

/** Get Tailwind badge classes for any trip/booking status */
export function getStatusBadgeClasses(status: string): string {
  if (!status) return statusMap.draft.badgeClass;
  const key = normalizeItineraryStatus(status);
  return statusMap[key]?.badgeClass || statusMap.draft.badgeClass;
}

/** Get status dot class for status pill indicators */
export function getStatusDotClass(status: string): string {
  if (!status) return statusMap.draft.dotClass;
  const key = normalizeItineraryStatus(status);
  return statusMap[key]?.dotClass || statusMap.draft.dotClass;
}

/** Get status hex color code for charts, pipeline funnels, and markers */
export function getStatusHex(status: string): string {
  if (!status) return statusMap.draft.hex;
  const key = normalizeItineraryStatus(status);
  return statusMap[key]?.hex || statusMap.draft.hex;
}

/** Get full status style configuration */
export function getStatusStyle(status: string): StatusStyle {
  if (!status) return statusMap.draft;
  const key = normalizeItineraryStatus(status);
  return statusMap[key] || {
    label: getUnifiedStatusLabel(status),
    badgeClass: statusMap.draft.badgeClass,
    dotClass: statusMap.draft.dotClass,
    hex: statusMap.draft.hex,
    borderColor: statusMap.draft.borderColor,
    bgColor: statusMap.draft.bgColor,
  };
}

/** Clean avatar background class (enterprise dark neutral, no decorative colors) */
export const CRM_AVATAR_CLASS = "bg-zinc-100 text-zinc-600 border border-zinc-200 dark:bg-zinc-900 dark:text-zinc-200 dark:border-zinc-800 font-medium";
