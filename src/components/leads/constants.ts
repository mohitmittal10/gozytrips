import type { AgentEnquiryResponseItem, WorkflowStatus } from "@/types/enquiry";
import { getCurrencySymbol } from "@/lib/utils/currency";

export const WORKFLOW_STAGES: {
  key: WorkflowStatus;
  label: string;
  shortLabel: string;
  desc: string;
  badgeCls: string;
  dotCls: string;
  columnAccent: string;
}[] = [
  {
    key: "submitted",
    label: "New Enquiry",
    shortLabel: "New Enquiry",
    desc: "New enquiry awaiting initial triage",
    badgeCls: "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/25",
    dotCls: "bg-sky-500",
    columnAccent: "border-t-sky-500",
  },
  {
    key: "under_review",
    label: "Under Review",
    shortLabel: "Under Review",
    desc: "Curating options & pricing",
    badgeCls: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25",
    dotCls: "bg-amber-500",
    columnAccent: "border-t-amber-500",
  },
  {
    key: "itinerary_ready",
    label: "Itinerary Ready",
    shortLabel: "Itinerary Ready",
    desc: "Proposal shared with client",
    badgeCls: "bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/25",
    dotCls: "bg-purple-500",
    columnAccent: "border-t-purple-500",
  },
  {
    key: "booked",
    label: "Booked",
    shortLabel: "Booked",
    desc: "Confirmed & locked in",
    badgeCls: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25",
    dotCls: "bg-emerald-500",
    columnAccent: "border-t-emerald-500",
  },
];

export const TERMINAL_WORKFLOW_STAGES: {
  key: WorkflowStatus;
  label: string;
  shortLabel: string;
  desc: string;
  badgeCls: string;
  dotCls: string;
}[] = [
  {
    key: "completed",
    label: "Completed",
    shortLabel: "Completed",
    desc: "Trip fulfilled and archived",
    badgeCls: "bg-teal-500/10 text-teal-600 dark:text-teal-400 border-teal-500/25",
    dotCls: "bg-teal-500",
  },
  {
    key: "rejected",
    label: "Rejected",
    shortLabel: "Rejected",
    desc: "Declined or cancelled",
    badgeCls: "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/25",
    dotCls: "bg-rose-500",
  },
];

export function getLeadStageMeta(status?: string | null) {
  const key = (status || "submitted").toLowerCase();
  return (
    WORKFLOW_STAGES.find((s) => s.key === key) ||
    TERMINAL_WORKFLOW_STAGES.find((s) => s.key === key) ||
    WORKFLOW_STAGES[0]
  );
}

export const FORM_STATUS_BADGES: Record<string, { label: string; cls: string }> = {
  active: {
    label: "Active",
    cls: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25",
  },
  draft: {
    label: "Paused / Draft",
    cls: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25",
  },
  expired: {
    label: "Expired",
    cls: "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/25",
  },
  archived: {
    label: "Archived",
    cls: "bg-slate-500/10 text-slate-600 dark:text-zinc-400 border-slate-500/25",
  },
};

export const LEADS_DROPDOWN_TRIGGER_CLS =
  "rounded-xl bg-white/85 dark:bg-black/40 border border-slate-200/90 dark:border-white/10 text-slate-900 dark:text-white hover:border-primary/40 focus:outline-none focus:ring-2 focus:ring-primary/25 focus:ring-offset-0 focus:border-primary/60 data-[state=open]:border-primary/60 data-[state=open]:ring-2 data-[state=open]:ring-primary/20 transition-all duration-200 cursor-pointer";

export const LEADS_DROPDOWN_CONTENT_CLS =
  "rounded-xl bg-white/95 dark:bg-[#0c0c0e]/95 backdrop-blur-2xl border border-slate-200/90 dark:border-white/10 text-slate-900 dark:text-white shadow-xl duration-200";

export const LEADS_DROPDOWN_ITEM_CLS =
  "rounded-lg py-2 text-xs font-medium text-slate-700 dark:text-zinc-200 focus:bg-slate-100 hover:bg-slate-100 dark:focus:bg-white/10 dark:hover:bg-white/10 focus:text-slate-900 dark:focus:text-white data-[state=checked]:text-[#FF5C33] data-[state=checked]:font-semibold transition-colors";

export const TRIP_TYPE_LABELS: Record<string, string> = {
  adventurous: "Adventure",
  scenic: "Scenic",
  relaxed: "Relaxed",
  cultural: "Cultural",
  romantic: "Romantic",
  family: "Family",
  foodie: "Foodie",
};

export const QUICK_REPLY_TEMPLATES: { label: string; text: string }[] = [
  {
    label: "Acknowledge enquiry",
    text: "Thanks for sharing your travel preferences! We're reviewing your route and dates and will prepare a personalized itinerary for you shortly.",
  },
  {
    label: "Itinerary live",
    text: "Great news — your custom itinerary is now live in your portal! Take a look at the Itinerary tab and let us know if you'd like any tweaks.",
  },
  {
    label: "Clarify flexibility",
    text: "Could you let us know if your travel dates are flexible by +/- 1-2 days? That can help us unlock better flight and hotel options for your budget.",
  },
];

export type EnquiryFilterKey =
  | "all"
  | "needs_action"
  | "submitted"
  | "under_review"
  | "itinerary_ready"
  | "booked"
  | "completed"
  | "rejected"
  | "converted";

export type EnquirySortKey = "newest" | "oldest" | "start_date" | "budget_desc";

export function formatRelativeTime(isoDate: string): string {
  const diffMs = Date.now() - new Date(isoDate).getTime();
  if (Number.isNaN(diffMs) || diffMs < 0) return "just now";
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(isoDate).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export function getTripDurationLabel(startDate: string | null, endDate: string | null): string | null {
  if (!startDate || !endDate) return null;
  const start = new Date(startDate);
  const end = new Date(endDate);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;
  const nights = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  if (nights <= 0) return null;
  return `${nights}N / ${nights + 1}D`;
}

export function formatBudget(amount: number | null, currency: string): string | null {
  if (!amount || amount <= 0) return null;
  const sym = getCurrencySymbol(currency);
  return `${sym}${Number(amount).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
}

export function filterAndSortResponses(
  responses: AgentEnquiryResponseItem[],
  options: {
    search: string;
    filter: EnquiryFilterKey;
    sort: EnquirySortKey;
  }
): AgentEnquiryResponseItem[] {
  const q = options.search.trim().toLowerCase();

  const filtered = responses.filter((r) => {
    const wf = r.workflow_status || "submitted";

    if (options.filter === "needs_action") {
      if (r.status !== "pending" && (r.unread_messages_count || 0) === 0) return false;
    } else if (options.filter === "converted") {
      if (r.status !== "converted" && !r.converted_itinerary_id) return false;
    } else if (options.filter !== "all") {
      if (wf !== options.filter) return false;
    }

    if (!q) return true;

    const haystack = [
      r.client_name,
      r.client_email,
      r.destinations,
      r.starting_location,
      r.ending_location,
      r.special_requests,
      r.must_include,
      r.trip_type,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    return haystack.includes(q);
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    switch (options.sort) {
      case "oldest":
        return new Date(a.submitted_at).getTime() - new Date(b.submitted_at).getTime();
      case "start_date": {
        const ta = a.start_date ? new Date(a.start_date).getTime() : Number.MAX_SAFE_INTEGER;
        const tb = b.start_date ? new Date(b.start_date).getTime() : Number.MAX_SAFE_INTEGER;
        return ta - tb;
      }
      case "budget_desc":
        return (Number(b.budget) || 0) - (Number(a.budget) || 0);
      case "newest":
      default:
        return new Date(b.submitted_at).getTime() - new Date(a.submitted_at).getTime();
    }
  });

  return sorted;
}
