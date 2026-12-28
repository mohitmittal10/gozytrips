"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import dynamic from "next/dynamic";
import {
  Inbox, Columns3, FileText, Mail, Plus, RefreshCw, Search, X,
  Copy, Check, Eye, Settings, Users, Calendar, MessageSquare,
  Sparkles, CheckCircle2, Clock, AlertTriangle, Loader2, MapPin,
  DollarSign, TrendingUp, ArrowRight, SlidersHorizontal, Send,
  Trash2, Edit3, ChevronDown, Heart, Plane, Compass
} from "@/components/icons";
import { cn } from "@/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { createClient } from "@/lib/supabase/client";
import { formatCurrencyCompact } from "@/lib/utils/currency";
import { leadWorkflowToItineraryStatus } from "@/services/itinerary";
import { CreateFormModal } from "./CreateFormModal";
import { useEnquiryForms } from "@/hooks/use-enquiry-forms";
import type {
  AgentEnquiryResponseItem,
  AgentLeadsWorkspaceData,
  ClientEnquiryForm,
} from "@/types/enquiry";
import {
  WORKFLOW_STAGES,
  FORM_STATUS_BADGES,
  LEADS_DROPDOWN_TRIGGER_CLS,
  LEADS_DROPDOWN_CONTENT_CLS,
  LEADS_DROPDOWN_ITEM_CLS,
  filterAndSortResponses,
  formatRelativeTime,
  formatBudget,
  getTripDurationLabel,
  getLeadStageMeta,
  type EnquiryFilterKey,
  type EnquirySortKey,
} from "./constants";
import { FormSettingsModal } from "./FormSettingsModal";
import { EnquiryDetailWorkspace } from "./EnquiryDetailWorkspace";

const VendorEnquiry = dynamic(() => import("@/components/vendor-enquiry"), {
  ssr: false,
  loading: () => (
    <div className="p-12 text-center text-slate-500 dark:text-zinc-400 flex flex-col items-center gap-3 bg-white/60 dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.08] rounded-2xl">
      <Loader2 className="w-6 h-6 text-[#FF5C33] animate-spin" />
      <span className="text-sm font-medium">Loading Vendor Enquiry system…</span>
    </div>
  ),
});

type LeadsSection = "leads" | "forms" | "vendor";
type LeadsViewMode = "inbox" | "pipeline";

function KpiCard({
  label,
  value,
  subtext,
  icon: Icon,
  accentCls,
}: {
  label: string;
  value: string | number;
  subtext?: string;
  icon: React.ComponentType<{ className?: string }>;
  accentCls: string;
}) {
  return (
    <div className="bg-white/75 dark:bg-white/[0.03] backdrop-blur-xl border border-slate-200 dark:border-white/[0.08] rounded-2xl p-4 shadow-sm hover:border-primary/40 transition-all">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
            {label}
          </p>
          <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight mt-1">
            {value}
          </p>
          {subtext && (
            <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 truncate font-medium">
              {subtext}
            </p>
          )}
        </div>
        <Icon className={cn("w-5 h-5 shrink-0", accentCls)} />
      </div>
    </div>
  );
}

function FormManageCard({
  form,
  shareUrl,
  onOpenLeads,
  onOpenSettings,
  onDelete,
  onRename,
}: {
  form: ClientEnquiryForm;
  shareUrl: string;
  onOpenLeads: (form: ClientEnquiryForm) => void;
  onOpenSettings: (form: ClientEnquiryForm) => void;
  onDelete: (formId: string) => void;
  onRename: (formId: string, title: string) => Promise<void>;
}) {
  const [copied, setCopied] = useState(false);
  const [showFields, setShowFields] = useState(false);
  const [editing, setEditing] = useState(false);
  const [titleVal, setTitleVal] = useState(form.title);
  const [savingTitle, setSavingTitle] = useState(false);

  useEffect(() => {
    setTitleVal(form.title);
  }, [form.title]);

  const isExpired = Boolean(form.expires_at && new Date(form.expires_at) < new Date());
  const effectiveStatus = isExpired && form.status === "active" ? "expired" : form.status;
  const badge = FORM_STATUS_BADGES[effectiveStatus] || FORM_STATUS_BADGES.active;

  const handleCopy = () => {
    navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSaveRename = async () => {
    const trimmed = titleVal.trim();
    if (trimmed.length < 2 || trimmed === form.title) {
      setTitleVal(form.title);
      setEditing(false);
      return;
    }
    setSavingTitle(true);
    try {
      await onRename(form.id, trimmed);
      setEditing(false);
    } finally {
      setSavingTitle(false);
    }
  };

  return (
    <div className="bg-white/80 dark:bg-white/[0.03] backdrop-blur-xl border border-slate-200 dark:border-white/[0.08] rounded-2xl p-5 hover:border-primary/40 transition-all shadow-sm flex flex-col justify-between group">
      <div>
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2">
            <span
              className={cn(
                "px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border",
                badge.cls
              )}
            >
              {badge.label}
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-primary/10 text-primary border border-primary/20">
              {form.response_count || 0} lead{(form.response_count || 0) === 1 ? "" : "s"}
            </span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onOpenSettings(form)}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer"
              title="Form settings & share"
            >
              <Settings className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onDelete(form.id)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
              title="Archive form"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {editing ? (
          <div className="flex items-center gap-1.5 mt-1">
            <input
              type="text"
              value={titleVal}
              onChange={(e) => setTitleVal(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleSaveRename();
                if (e.key === "Escape") {
                  setTitleVal(form.title);
                  setEditing(false);
                }
              }}
              autoFocus
              className="flex-1 h-8 px-2.5 rounded-lg bg-slate-100 dark:bg-white/5 border border-slate-300 dark:border-white/10 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-primary"
            />
            <button
              type="button"
              onClick={handleSaveRename}
              disabled={savingTitle}
              className="p-1.5 text-emerald-500 hover:bg-emerald-500/10 rounded-lg cursor-pointer"
            >
              {savingTitle ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 group/title">
            <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">
              {form.title}
            </h3>
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="opacity-100 md:opacity-0 md:group-hover/title:opacity-100 p-1 rounded text-slate-400 hover:text-slate-900 dark:hover:text-white transition-all cursor-pointer"
              title="Rename form"
            >
              <Edit3 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {form.description && (
          <p className="text-xs text-slate-600 dark:text-zinc-400 mt-1 line-clamp-2">
            {form.description}
          </p>
        )}

        <div className="mt-3">
          <button
            type="button"
            onClick={() => setShowFields((v) => !v)}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            {showFields ? "Hide Fields" : "View Collected Fields"}
            <ChevronDown
              className={cn(
                "w-3 h-3 text-primary transition-transform duration-200",
                showFields && "rotate-180"
              )}
            />
          </button>

          {showFields && (
            <div className="mt-2 p-3 rounded-xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.08] grid grid-cols-2 gap-1.5 text-[11px] text-slate-700 dark:text-zinc-300 animate-in fade-in-0 slide-in-from-top-1 duration-200">
              <div className="flex items-center gap-1.5"><MapPin className="w-3 h-3 text-primary" /> Start/End</div>
              <div className="flex items-center gap-1.5"><Compass className="w-3 h-3 text-primary" /> Destinations</div>
              <div className="flex items-center gap-1.5"><Calendar className="w-3 h-3 text-primary" /> Travel Dates</div>
              <div className="flex items-center gap-1.5"><Users className="w-3 h-3 text-primary" /> Travellers</div>
              <div className="flex items-center gap-1.5"><Heart className="w-3 h-3 text-primary" /> Trip Style</div>
              <div className="flex items-center gap-1.5"><Plane className="w-3 h-3 text-primary" /> Transport</div>
              <div className="flex items-center gap-1.5"><DollarSign className="w-3 h-3 text-primary" /> Budget</div>
              <div className="flex items-center gap-1.5"><MessageSquare className="w-3 h-3 text-primary" /> Requests</div>
            </div>
          )}
        </div>
      </div>

      <div className="mt-4 pt-3 border-t border-slate-200/80 dark:border-white/[0.06] flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleCopy}
          className={cn(
            "h-8 px-3 rounded-lg text-xs font-semibold border flex items-center gap-1.5 transition-all cursor-pointer",
            copied
              ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
              : "bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-zinc-300 border-slate-200 dark:border-white/10 hover:bg-slate-200 dark:hover:bg-white/10"
          )}
        >
          {copied ? <><Check className="w-3 h-3" /> Copied</> : <><Copy className="w-3 h-3" /> Copy Link</>}
        </button>

        <a
          href={`${shareUrl}?preview=1`}
          target="_blank"
          rel="noopener noreferrer"
          className="h-8 px-3 rounded-lg text-xs font-semibold border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-zinc-300 hover:bg-slate-200 dark:hover:bg-white/10 flex items-center gap-1.5 transition-colors"
        >
          <Eye className="w-3 h-3" /> Preview
        </a>

        <button
          type="button"
          onClick={() => onOpenLeads(form)}
          className="h-8 px-3 rounded-lg text-xs font-bold bg-gradient-to-r from-[#FF5C33] to-[#EC4899] text-white hover:brightness-110 flex items-center gap-1.5 ml-auto cursor-pointer shadow-sm"
        >
          <Inbox className="w-3 h-3" /> Open Leads
        </button>
      </div>
    </div>
  );
}

interface LeadsToolbarProps {
  inputRef: React.RefObject<HTMLInputElement>;
  search: string;
  onSearchChange: (value: string) => void;
  filter: EnquiryFilterKey;
  onFilterChange: (value: EnquiryFilterKey) => void;
  sort: EnquirySortKey;
  onSortChange: (value: EnquirySortKey) => void;
  viewMode: LeadsViewMode;
  onViewModeChange: (value: LeadsViewMode) => void;
  totalCount: number;
  needsActionCount: number;
  tabFocusable?: boolean;
  className?: string;
}

function LeadsToolbar({
  inputRef,
  search,
  onSearchChange,
  filter,
  onFilterChange,
  sort,
  onSortChange,
  viewMode,
  onViewModeChange,
  totalCount,
  needsActionCount,
  tabFocusable = true,
  className,
}: LeadsToolbarProps) {
  const tabIndex = tabFocusable ? undefined : -1;
  const [sortOpen, setSortOpen] = useState(false);

  useEffect(() => {
    if (!tabFocusable) setSortOpen(false);
  }, [tabFocusable]);

  return (
    <div
      className={cn(
        "flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white/75 dark:bg-white/[0.03] backdrop-blur-xl border border-slate-200 dark:border-white/[0.08] rounded-2xl p-3 shadow-sm",
        className
      )}
    >
      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1 min-w-0">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            ref={inputRef}
            type="text"
            tabIndex={tabIndex}
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search client, email, destination… (press /)"
            className="w-full h-9 pl-9 pr-8 rounded-xl bg-white dark:bg-black/40 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-primary/60"
          />
          {search && (
            <button
              type="button"
              tabIndex={tabIndex}
              onClick={() => onSearchChange("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          {(
            [
              { key: "all", label: `All (${totalCount})` },
              { key: "needs_action", label: `Needs Action (${needsActionCount})` },
              { key: "submitted", label: "New Enquiry" },
              { key: "under_review", label: "Under Review" },
              { key: "itinerary_ready", label: "Itinerary Ready" },
              { key: "booked", label: "Booked" },
              { key: "completed", label: "Completed" },
              { key: "rejected", label: "Rejected" },
            ] as { key: EnquiryFilterKey; label: string }[]
          ).map((pill) => (
            <button
              key={pill.key}
              type="button"
              tabIndex={tabIndex}
              onClick={() => onFilterChange(pill.key)}
              className={cn(
                "px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all whitespace-nowrap cursor-pointer border",
                filter === pill.key
                  ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900 border-transparent shadow-sm"
                  : "bg-white/60 dark:bg-white/[0.03] text-slate-600 dark:text-zinc-400 border-slate-200 dark:border-white/[0.06] hover:text-slate-900 dark:hover:text-white"
              )}
            >
              {pill.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <Select
          open={sortOpen}
          onOpenChange={(next) => setSortOpen(tabFocusable ? next : false)}
          value={sort}
          onValueChange={(value) => onSortChange(value as EnquirySortKey)}
        >
          <SelectTrigger
            tabIndex={tabIndex}
            aria-label="Sort leads"
            className={cn(
              LEADS_DROPDOWN_TRIGGER_CLS,
              "h-9 w-full sm:w-[195px] gap-1.5 px-2.5 text-xs font-medium"
            )}
          >
            <span className="flex items-center gap-1.5 min-w-0 truncate">
              <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <SelectValue />
            </span>
          </SelectTrigger>
          <SelectContent align="end" className={LEADS_DROPDOWN_CONTENT_CLS}>
            <SelectItem value="newest" className={LEADS_DROPDOWN_ITEM_CLS}>
              Newest First
            </SelectItem>
            <SelectItem value="oldest" className={LEADS_DROPDOWN_ITEM_CLS}>
              Oldest First
            </SelectItem>
            <SelectItem value="start_date" className={LEADS_DROPDOWN_ITEM_CLS}>
              Trip Date (Soonest)
            </SelectItem>
            <SelectItem value="budget_desc" className={LEADS_DROPDOWN_ITEM_CLS}>
              Highest Budget
            </SelectItem>
          </SelectContent>
        </Select>

        <div className="flex items-center p-1 rounded-xl bg-slate-100 dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.08]">
          <button
            type="button"
            tabIndex={tabIndex}
            onClick={() => onViewModeChange("inbox")}
            className={cn(
              "px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer",
              viewMode === "inbox"
                ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-sm"
                : "text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
            )}
          >
            <Inbox className="w-3.5 h-3.5" /> Inbox
          </button>
          <button
            type="button"
            tabIndex={tabIndex}
            onClick={() => onViewModeChange("pipeline")}
            className={cn(
              "px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer",
              viewMode === "pipeline"
                ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-sm"
                : "text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
            )}
          >
            <Columns3 className="w-3.5 h-3.5" /> Pipeline
          </button>
        </div>
      </div>
    </div>
  );
}

export function LeadsWorkspace({
  initialToken,
  initialSection,
}: {
  initialToken?: string | null;
  initialSection?: LeadsSection;
}) {
  const supabase = useMemo(() => createClient(), []);
  const searchRef = useRef<HTMLInputElement>(null);
  const fixedSearchRef = useRef<HTMLInputElement>(null);
  const inlineToolbarWrapRef = useRef<HTMLDivElement>(null);
  const fixedBarRef = useRef<HTMLDivElement>(null);
  const { createForm, updateForm, deleteForm } = useEnquiryForms();

  const [isToolbarDocked, setIsToolbarDocked] = useState(false);
  const [navHeight, setNavHeight] = useState(65);
  const [dockedBarHeight, setDockedBarHeight] = useState(80);

  const [data, setData] = useState<AgentLeadsWorkspaceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Navigation & view state
  const [activeSection, setActiveSectionState] = useState<LeadsSection>(initialSection || "leads");
  const [selectedFormId, setSelectedFormId] = useState<string>("all");
  const [viewMode, setViewMode] = useState<LeadsViewMode>("inbox");
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [mobileShowDetail, setMobileShowDetail] = useState(false);

  // Filters & sorting
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<EnquiryFilterKey>("all");
  const [sort, setSort] = useState<EnquirySortKey>("newest");

  // Modals & UI feedback
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [settingsForm, setSettingsForm] = useState<ClientEnquiryForm | null>(null);
  const [copiedFormLink, setCopiedFormLink] = useState(false);
  const [activatingForm, setActivatingForm] = useState(false);

  const origin = typeof window !== "undefined" ? window.location.origin : "";

  const setActiveSection = useCallback((section: LeadsSection) => {
    setActiveSectionState(section);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("section", section);
      window.history.replaceState({}, "", url.toString());
    }
  }, []);

  const fetchWorkspace = useCallback(
    async (silent = false) => {
      if (silent) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const res = await fetch("/api/enquiry-forms/agent", { cache: "no-store" });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Failed to load leads workspace.");
        setData(json);

        // Apply initialToken -> select matching form if present
        if (initialToken && json.forms?.length) {
          const matchedForm = json.forms.find(
            (f: ClientEnquiryForm) => f.share_token === initialToken
          );
          if (matchedForm) {
            setSelectedFormId(matchedForm.id);
          }
        }
      } catch (err: any) {
        setError(err.message || "Unable to load leads workspace.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [initialToken]
  );

  useEffect(() => {
    fetchWorkspace(false);
  }, [fetchWorkspace]);

  // Track top site navbar + docked search bar heights so the docked toolbar and sticky leads sidebar align cleanly
  useEffect(() => {
    if (typeof window === "undefined") return;

    const measureHeights = () => {
      const nav = document.querySelector("nav");
      if (nav) {
        const nextNavHeight = Math.round(nav.getBoundingClientRect().height);
        if (nextNavHeight > 0) {
          setNavHeight((prev) => (prev === nextNavHeight ? prev : nextNavHeight));
        }
      }
      if (fixedBarRef.current) {
        const nextBarHeight = Math.round(fixedBarRef.current.getBoundingClientRect().height);
        if (nextBarHeight > 0) {
          setDockedBarHeight((prev) => (prev === nextBarHeight ? prev : nextBarHeight));
        }
      }
    };

    measureHeights();
    window.addEventListener("resize", measureHeights, { passive: true });

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(measureHeights);
      const nav = document.querySelector("nav");
      if (nav) observer.observe(nav);
      if (fixedBarRef.current) observer.observe(fixedBarRef.current);
    }

    return () => {
      window.removeEventListener("resize", measureHeights);
      observer?.disconnect();
    };
  }, [activeSection, loading, error, data]);

  // Dock the search toolbar beneath the fixed top navbar on scroll (same reveal animation as the-lab, keeping top navbar visible)
  useEffect(() => {
    if (activeSection !== "leads" || loading || error || !data) {
      setIsToolbarDocked(false);
      return;
    }

    const updateDockState = () => {
      const slot = inlineToolbarWrapRef.current;
      if (!slot) {
        setIsToolbarDocked(false);
        return;
      }
      const nextDocked = slot.getBoundingClientRect().top <= navHeight;
      setIsToolbarDocked((prev) => (prev === nextDocked ? prev : nextDocked));
    };

    updateDockState();
    window.addEventListener("scroll", updateDockState, { passive: true });
    window.addEventListener("resize", updateDockState, { passive: true });
    return () => {
      window.removeEventListener("scroll", updateDockState);
      window.removeEventListener("resize", updateDockState);
    };
  }, [activeSection, loading, error, data, navHeight]);

  // Preserve active search focus & caret position if dock state changes while typing
  useEffect(() => {
    const active = document.activeElement;
    if (isToolbarDocked && active === searchRef.current && fixedSearchRef.current) {
      const target = fixedSearchRef.current;
      target.focus({ preventScroll: true });
      const end = target.value.length;
      target.setSelectionRange(end, end);
    } else if (!isToolbarDocked && active === fixedSearchRef.current && searchRef.current) {
      const target = searchRef.current;
      target.focus({ preventScroll: true });
      const end = target.value.length;
      target.setSelectionRange(end, end);
    }
  }, [isToolbarDocked]);

  // "/" focuses whichever search input is currently active in leads view
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === "/" &&
        activeSection === "leads" &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA" &&
        document.activeElement?.tagName !== "SELECT"
      ) {
        e.preventDefault();
        (isToolbarDocked ? fixedSearchRef.current : searchRef.current)?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeSection, isToolbarDocked]);

  // Supabase Realtime updates across all agent responses & messages
  useEffect(() => {
    if (!data?.forms?.length) return;

    const channel = supabase
      .channel("agent_leads_workspace_realtime")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "client_enquiry_responses",
        },
        (payload) => {
          const rec = (payload.new || payload.old) as any;
          if (!rec) return;
          if (data.forms.some((f) => f.id === rec.form_id)) {
            fetchWorkspace(true);
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "client_messages",
        },
        (payload) => {
          const msg = payload.new as any;
          if (!msg || msg.sender_role !== "client") return;
          setData((prev) => {
            if (!prev) return prev;
            if (!prev.responses.some((r) => r.id === msg.response_id)) return prev;
            return {
              ...prev,
              responses: prev.responses.map((r) =>
                r.id === msg.response_id
                  ? {
                      ...r,
                      unread_messages_count: (r.unread_messages_count || 0) + 1,
                      total_messages_count: (r.total_messages_count || 0) + 1,
                      last_message_at: msg.created_at,
                      last_message_preview: msg.body,
                    }
                  : r
              ),
            };
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [data?.forms, supabase, fetchWorkspace]);

  // Scope responses by selectedFormId
  const scopedResponses = useMemo(() => {
    if (!data) return [];
    if (selectedFormId === "all") return data.responses;
    return data.responses.filter((r) => r.form_id === selectedFormId);
  }, [data, selectedFormId]);

  // Keep selectedLeadId valid inside current form scope
  useEffect(() => {
    if (scopedResponses.length === 0) {
      setSelectedLeadId(null);
      return;
    }
    if (!selectedLeadId || !scopedResponses.some((r) => r.id === selectedLeadId)) {
      setSelectedLeadId(scopedResponses[0].id);
    }
  }, [scopedResponses, selectedLeadId]);

  const filteredResponses = useMemo(() => {
    return filterAndSortResponses(scopedResponses, { search, filter, sort });
  }, [scopedResponses, search, filter, sort]);

  const selectedResponse = useMemo(() => {
    if (!selectedLeadId) return null;
    return scopedResponses.find((r) => r.id === selectedLeadId) || null;
  }, [scopedResponses, selectedLeadId]);

  const activeForm = useMemo(() => {
    if (!data || selectedFormId === "all") return null;
    return data.forms.find((f) => f.id === selectedFormId) || null;
  }, [data, selectedFormId]);

  // Dynamic KPIs for the currently scoped form (or all forms)
  const scopedMetrics = useMemo(() => {
    const pipelineValueByCurrency: Record<string, number> = {};
    let pendingCount = 0;
    let underReviewCount = 0;
    let itineraryReadyCount = 0;
    let bookedCount = 0;
    let convertedCount = 0;
    let unreadMessagesTotal = 0;
    let needsActionCount = 0;

    for (const r of scopedResponses) {
      const wf = r.workflow_status || "submitted";
      if (r.status === "pending") pendingCount += 1;
      if (wf === "under_review") underReviewCount += 1;
      if (wf === "itinerary_ready") itineraryReadyCount += 1;
      if (wf === "booked") bookedCount += 1;
      if (r.status === "converted" || r.converted_itinerary_id) convertedCount += 1;
      unreadMessagesTotal += r.unread_messages_count || 0;
      if (r.status === "pending" || (r.unread_messages_count || 0) > 0) {
        needsActionCount += 1;
      }
      if (r.budget && Number(r.budget) > 0) {
        const cur = r.currency || data?.agent.default_currency || "INR";
        pipelineValueByCurrency[cur] = (pipelineValueByCurrency[cur] || 0) + Number(r.budget);
      }
    }

    const totalResponses = scopedResponses.length;
    const conversionRate =
      totalResponses > 0
        ? Math.round(((convertedCount + bookedCount) / totalResponses) * 100)
        : 0;

    return {
      totalResponses,
      pendingCount,
      underReviewCount,
      itineraryReadyCount,
      bookedCount,
      convertedCount,
      unreadMessagesTotal,
      needsActionCount,
      conversionRate,
      pipelineValueByCurrency,
    };
  }, [scopedResponses, data?.agent.default_currency]);

  const pipelineSummaryText = useMemo(() => {
    const entries = Object.entries(scopedMetrics.pipelineValueByCurrency);
    if (entries.length === 0) return "No budgets yet";
    return entries
      .slice(0, 2)
      .map(([cur, val]) => formatCurrencyCompact(val, cur as any))
      .join(" + ");
  }, [scopedMetrics.pipelineValueByCurrency]);

  const handlePatchResponse = useCallback(
    async (responseId: string, payload: Record<string, any>) => {
      if (!data) return null;
      const target = data.responses.find((r) => r.id === responseId);
      if (!target) return null;

      const res = await fetch(
        `/api/enquiry-forms/${target.form_id}/responses/${responseId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Update failed");

      let updatedItem: AgentEnquiryResponseItem | null = null;
      setData((prev) => {
        if (!prev) return prev;
        const nextResponses: AgentEnquiryResponseItem[] = prev.responses.map(
          (r): AgentEnquiryResponseItem => {
            if (r.id !== responseId) return r;
            const baseLinkedItin = json.response.converted_itinerary_id
              ? prev.labItineraries.find((it) => it.id === json.response.converted_itinerary_id) ||
                r.linked_itinerary
              : null;
            const syncedItinStatus = json.response.workflow_status
              ? leadWorkflowToItineraryStatus(json.response.workflow_status)
              : baseLinkedItin?.status ?? null;
            const linkedItin = baseLinkedItin
              ? { ...baseLinkedItin, status: syncedItinStatus }
              : null;
            const nextItem: AgentEnquiryResponseItem = {
              ...r,
              ...json.response,
              linked_itinerary: linkedItin,
            };
            updatedItem = nextItem;
            return nextItem;
          }
        );
        return { ...prev, responses: nextResponses };
      });
      return updatedItem;
    },
    [data]
  );

  const handleArchiveResponse = useCallback(
    async (responseId: string) => {
      if (!data) return;
      const target = data.responses.find((r) => r.id === responseId);
      if (!target) return;

      const res = await fetch(
        `/api/enquiry-forms/${target.form_id}/responses/${responseId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "archived" }),
        }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to archive");

      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          responses: prev.responses.filter((r) => r.id !== responseId),
        };
      });
      setMobileShowDetail(false);
    },
    [data]
  );

  const handleUnreadCountChange = useCallback((responseId: string, unreadCount: number) => {
    setData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        responses: prev.responses.map((r) =>
          r.id === responseId ? { ...r, unread_messages_count: unreadCount } : r
        ),
      };
    });
  }, []);

  const handleSelectEnquiry = useCallback(
    (r: AgentEnquiryResponseItem) => {
      setSelectedLeadId(r.id);
      setMobileShowDetail(true);
      if (r.status === "pending") {
        handlePatchResponse(r.id, { status: "viewed" }).catch(() => {});
      }
    },
    [handlePatchResponse]
  );

  const handleRenameForm = async (formId: string, newTitle: string) => {
    await updateForm(formId, { title: newTitle });
    await fetchWorkspace(true);
  };

  const handleDeleteForm = async (formId: string) => {
    if (!confirm("Archive this form? Clients won't be able to submit to it anymore.")) return;
    await deleteForm(formId);
    if (selectedFormId === formId) setSelectedFormId("all");
    await fetchWorkspace(true);
  };

  const handleActivateActiveForm = async () => {
    if (!activeForm) return;
    setActivatingForm(true);
    try {
      await updateForm(activeForm.id, { status: "active", expires_at: undefined });
      await fetchWorkspace(true);
    } finally {
      setActivatingForm(false);
    }
  };

  const activeFormShareUrl = activeForm
    ? `${origin}/client-portal/${activeForm.share_token}`
    : "";

  const activeFormExpired = Boolean(
    activeForm?.expires_at && new Date(activeForm.expires_at) < new Date()
  );
  const activeFormEffectiveStatus =
    activeForm && activeFormExpired && activeForm.status === "active"
      ? "expired"
      : activeForm?.status;

  if (loading) {
    return (
      <div className="max-w-[1500px] mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex items-center justify-between">
          <div className="h-9 w-56 rounded-xl bg-slate-200 dark:bg-white/10 animate-pulse" />
          <div className="h-10 w-44 rounded-xl bg-slate-200 dark:bg-white/10 animate-pulse" />
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className="h-24 rounded-2xl bg-white/60 dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.08] animate-pulse"
            />
          ))}
        </div>
        <div className="h-[540px] rounded-2xl bg-white/60 dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.08] animate-pulse" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center">
        <div className="bg-white/90 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 rounded-2xl p-8 shadow-xl">
          <AlertTriangle className="w-10 h-10 text-amber-500 mx-auto mb-3" />
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Could not load Leads Workspace
          </h2>
          <p className="text-sm text-slate-600 dark:text-zinc-400 mt-1.5">
            {error || "Please refresh and try again."}
          </p>
          <button
            type="button"
            onClick={() => fetchWorkspace(false)}
            className="mt-5 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#FF5C33] to-[#EC4899] text-white text-xs font-bold cursor-pointer"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const sidebarTopOffset = navHeight + dockedBarHeight + 16;
  const sidebarStyle = {
    "--leads-sidebar-top": `${sidebarTopOffset}px`,
    "--leads-sidebar-max-h": `calc(100vh - ${sidebarTopOffset + 20}px)`,
  } as React.CSSProperties;

  return (
    <>
      {activeSection === "leads" && (
        <div
          style={{ top: navHeight }}
          aria-hidden={!isToolbarDocked}
          className={cn(
            "w-full fixed left-0 right-0 z-40 bg-[#EFECE5]/90 dark:bg-black/90 backdrop-blur-xl border-b border-slate-200 dark:border-white/5 transition-all duration-300 ease-in-out",
            isToolbarDocked
              ? "translate-y-0 opacity-100 pointer-events-auto"
              : "-translate-y-full opacity-0 pointer-events-none"
          )}
        >
          <div ref={fixedBarRef} className="max-w-[1500px] mx-auto px-4 sm:px-6 lg:px-8 py-2">
            <LeadsToolbar
              inputRef={fixedSearchRef}
              search={search}
              onSearchChange={setSearch}
              filter={filter}
              onFilterChange={setFilter}
              sort={sort}
              onSortChange={setSort}
              viewMode={viewMode}
              onViewModeChange={setViewMode}
              totalCount={scopedResponses.length}
              needsActionCount={scopedMetrics.needsActionCount}
              tabFocusable={isToolbarDocked}
            />
          </div>
        </div>
      )}

      <div className="max-w-[1500px] mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
      {/* ── Page Header & Section Switcher ── */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5 sm:gap-3">
            <Inbox className="w-6 h-6 sm:w-8 sm:h-8 text-primary shrink-0" />
            Leads &amp; Enquiries
          </h1>
          <p className="text-slate-600 dark:text-zinc-400 text-xs sm:text-sm mt-1 font-medium">
            Manage client enquiry leads, shareable form links, and vendor RFQs in one place
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 max-w-full">
          {/* Primary Section Tabs */}
          <div className="flex items-center p-1 rounded-xl bg-white/70 dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.08] shadow-sm max-w-full overflow-x-auto no-scrollbar">
            {(
              [
                {
                  key: "leads",
                  label: "Client Leads",
                  icon: Inbox,
                  badge: data.metrics.totalResponses,
                },
                {
                  key: "forms",
                  label: "Enquiry Forms",
                  icon: FileText,
                  badge: data.forms.length,
                },
                {
                  key: "vendor",
                  label: "Vendor Enquiries",
                  icon: Mail,
                },
              ] as const
            ).map((sec) => {
              const Icon = sec.icon;
              const active = activeSection === sec.key;
              return (
                <button
                  key={sec.key}
                  type="button"
                  onClick={() => setActiveSection(sec.key)}
                  className={cn(
                    "px-3 sm:px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0",
                    active
                      ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-sm"
                      : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
                  )}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{sec.label}</span>
                  {"badge" in sec && (
                    <span
                      className={cn(
                        "px-1.5 py-0.2 rounded-full text-[10px] font-bold",
                        active
                          ? "bg-white/20 text-white dark:bg-slate-900/15 dark:text-slate-900"
                          : "bg-slate-200/80 dark:bg-white/10 text-slate-700 dark:text-zinc-300"
                      )}
                    >
                      {sec.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => fetchWorkspace(true)}
            disabled={refreshing}
            className="h-10 w-10 rounded-xl text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-white/5 flex items-center justify-center transition-colors cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className={cn("w-4 h-4", refreshing && "animate-spin")} />
          </button>

          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="h-10 px-4 rounded-xl bg-gradient-to-r from-[#FF5C33] to-[#EC4899] text-white text-xs font-bold hover:brightness-110 transition-all shadow-md shadow-[#FF5C33]/20 flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> New Form
          </button>
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* SECTION 1: CLIENT LEADS (Inbox + Pipeline + Messaging + Portal Push)   */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {activeSection === "leads" && (
        <div className="space-y-5">
          {/* Active Form Scope Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white/75 dark:bg-white/[0.03] backdrop-blur-xl border border-slate-200 dark:border-white/[0.08] rounded-2xl px-4 py-3 shadow-sm">
            <div className="flex items-center gap-3 flex-wrap">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                Form Scope:
              </span>
              <Select
                value={selectedFormId}
                onValueChange={(value) => {
                  setSelectedFormId(value);
                  setMobileShowDetail(false);
                }}
              >
                <SelectTrigger
                  aria-label="Filter leads by enquiry form"
                  className={cn(
                    LEADS_DROPDOWN_TRIGGER_CLS,
                    "h-9 w-full sm:w-auto sm:min-w-[220px] max-w-full sm:max-w-[340px] gap-2 px-3 text-xs font-semibold"
                  )}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className={cn(LEADS_DROPDOWN_CONTENT_CLS, "max-w-[360px]")}>
                  <SelectItem value="all" className={LEADS_DROPDOWN_ITEM_CLS}>
                    All Enquiry Forms ({data.responses.length} leads)
                  </SelectItem>
                  {data.forms.map((f) => (
                    <SelectItem key={f.id} value={f.id} className={LEADS_DROPDOWN_ITEM_CLS}>
                      {f.title} ({f.response_count || 0})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {activeForm && (
                <span
                  className={cn(
                    "px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border",
                    (FORM_STATUS_BADGES[activeFormEffectiveStatus || "active"] ||
                      FORM_STATUS_BADGES.active).cls
                  )}
                >
                  {(FORM_STATUS_BADGES[activeFormEffectiveStatus || "active"] ||
                    FORM_STATUS_BADGES.active).label}
                </span>
              )}
            </div>

            {activeForm && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(activeFormShareUrl);
                    setCopiedFormLink(true);
                    setTimeout(() => setCopiedFormLink(false), 2000);
                  }}
                  className={cn(
                    "h-8 px-3 rounded-lg text-xs font-semibold border flex items-center gap-1.5 cursor-pointer transition-colors",
                    copiedFormLink
                      ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                      : "bg-white dark:bg-white/5 text-slate-700 dark:text-zinc-300 border-slate-200 dark:border-white/10 hover:border-primary/40"
                  )}
                >
                  {copiedFormLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedFormLink ? "Link Copied" : "Copy Form Link"}
                </button>
                <a
                  href={`${activeFormShareUrl}?preview=1`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-8 px-3 rounded-lg text-xs font-semibold border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 text-slate-700 dark:text-zinc-300 hover:border-purple-500/40 flex items-center gap-1.5 transition-colors"
                >
                  <Eye className="w-3.5 h-3.5" /> Preview Form
                </a>
                <button
                  type="button"
                  onClick={() => setSettingsForm(activeForm)}
                  className="h-8 px-3 rounded-lg text-xs font-semibold border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/10 flex items-center gap-1.5 cursor-pointer"
                >
                  <Settings className="w-3.5 h-3.5" /> Form Settings
                </button>
              </div>
            )}
          </div>

          {/* Inactive/Expired Form Warning */}
          {activeForm && activeFormEffectiveStatus !== "active" && (
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-amber-800 dark:text-amber-200">
              <div className="flex items-center gap-2.5 text-xs sm:text-sm font-medium">
                <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                <span>
                  <strong>{activeForm.title}</strong> is currently paused/expired — clients opening
                  its link cannot submit until reactivated.
                </span>
              </div>
              <button
                type="button"
                onClick={handleActivateActiveForm}
                disabled={activatingForm}
                className="h-8 px-3.5 rounded-xl bg-amber-500 text-white text-xs font-bold hover:bg-amber-600 transition-colors cursor-pointer flex items-center gap-1.5"
              >
                {activatingForm && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Reactivate Form
              </button>
            </div>
          )}

          {/* KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <KpiCard
              label="Total Leads"
              value={scopedMetrics.totalResponses}
              subtext={`${scopedMetrics.conversionRate}% converted / booked`}
              icon={Inbox}
              accentCls="text-sky-600 dark:text-sky-400"
            />
            <KpiCard
              label="Needs Action"
              value={scopedMetrics.needsActionCount}
              subtext={`${scopedMetrics.pendingCount} new · ${scopedMetrics.unreadMessagesTotal} unread`}
              icon={MessageSquare}
              accentCls="text-[#FF5C33]"
            />
            <KpiCard
              label="In Progress"
              value={scopedMetrics.underReviewCount + scopedMetrics.itineraryReadyCount}
              subtext={`${scopedMetrics.underReviewCount} review · ${scopedMetrics.itineraryReadyCount} ready`}
              icon={Clock}
              accentCls="text-purple-600 dark:text-purple-400"
            />
            <KpiCard
              label="Booked Trips"
              value={scopedMetrics.bookedCount}
              subtext={`${scopedMetrics.convertedCount} linked to Lab`}
              icon={CheckCircle2}
              accentCls="text-emerald-600 dark:text-emerald-400"
            />
            <KpiCard
              label="Pipeline Budget"
              value={pipelineSummaryText}
              subtext="Reported client budgets"
              icon={TrendingUp}
              accentCls="text-amber-600 dark:text-amber-400"
            />
          </div>

          {/* Search + Filter + View Mode Toolbar */}
          <div
            ref={inlineToolbarWrapRef}
            aria-hidden={isToolbarDocked}
            className={cn(
              "transition-opacity duration-150",
              isToolbarDocked && "opacity-0 pointer-events-none"
            )}
          >
            <LeadsToolbar
              inputRef={searchRef}
              search={search}
              onSearchChange={setSearch}
              filter={filter}
              onFilterChange={setFilter}
              sort={sort}
              onSortChange={setSort}
              viewMode={viewMode}
              onViewModeChange={setViewMode}
              totalCount={scopedResponses.length}
              needsActionCount={scopedMetrics.needsActionCount}
              tabFocusable={!isToolbarDocked}
            />
          </div>

          {/* Empty State */}
          {scopedResponses.length === 0 ? (
            <div className="bg-white/80 dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.08] rounded-2xl p-12 text-center shadow-sm">
              <Send className="w-10 h-10 text-[#FF5C33] mx-auto mb-4" />
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {data.forms.length === 0
                  ? "Create your first client enquiry form"
                  : "No client leads yet"}
              </h2>
              <p className="text-sm text-slate-600 dark:text-zinc-400 max-w-md mx-auto mt-1.5">
                {data.forms.length === 0
                  ? "Generate a shareable enquiry link so clients can submit destinations, dates, style preferences, and budgets straight into your workspace."
                  : "Share your enquiry form link with clients. Submitted trips will appear here in real time."}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 mt-6">
                <button
                  type="button"
                  onClick={() =>
                    data.forms.length === 0
                      ? setShowCreateModal(true)
                      : setActiveSection("forms")
                  }
                  className="h-10 px-5 rounded-xl bg-gradient-to-r from-[#FF5C33] to-[#EC4899] text-white text-xs font-bold hover:brightness-110 transition-all shadow-md flex items-center gap-2 cursor-pointer"
                >
                  {data.forms.length === 0 ? (
                    <><Plus className="w-4 h-4" /> Create Enquiry Form</>
                  ) : (
                    <><FileText className="w-4 h-4" /> Manage &amp; Share Forms</>
                  )}
                </button>
              </div>
            </div>
          ) : viewMode === "inbox" ? (
            /* Split Inbox View */
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              <div
                style={sidebarStyle}
                className={cn(
                  "lg:col-span-4 space-y-2.5 lg:sticky lg:top-[var(--leads-sidebar-top)] lg:max-h-[var(--leads-sidebar-max-h)] lg:overflow-y-auto lg:pr-1",
                  mobileShowDetail ? "hidden lg:block" : "block"
                )}
              >
                {filteredResponses.length === 0 ? (
                  <div className="p-8 text-center bg-white/80 dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.08] rounded-2xl">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      No matching leads
                    </p>
                    <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
                      Adjust your search or filters to see leads.
                    </p>
                  </div>
                ) : (
                  filteredResponses.map((r) => {
                    const isSelected = r.id === selectedLeadId;
                    const wf = r.workflow_status || "submitted";
                    const stageMeta = getLeadStageMeta(wf);
                    const totalPax = r.adult_pax + r.child_pax + r.infant_pax;
                    const budgetStr = formatBudget(r.budget, r.currency);
                    const durStr = getTripDurationLabel(r.start_date, r.end_date);

                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => handleSelectEnquiry(r)}
                        className={cn(
                          "w-full text-left p-4 rounded-2xl border transition-all cursor-pointer",
                          isSelected
                            ? "bg-white dark:bg-[#111420] border-[#FF5C33]/60 ring-2 ring-[#FF5C33]/15 shadow-md"
                            : "bg-white/80 dark:bg-white/[0.03] border-slate-200 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/20"
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="relative w-9 h-9 rounded-xl bg-slate-100 dark:bg-white/[0.06] border border-slate-200 dark:border-white/10 flex items-center justify-center font-bold text-sm text-slate-800 dark:text-white shrink-0">
                              {(r.client_name || r.client_email).charAt(0).toUpperCase()}
                              {r.status === "pending" && (
                                <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-[#FF5C33] ring-2 ring-white dark:ring-[#0b0d14]" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                                {r.client_name || r.client_email}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                                {selectedFormId === "all" && r.form_title
                                  ? `${r.form_title} · ${r.client_email}`
                                  : r.client_email}
                              </p>
                            </div>
                          </div>
                          <span className="text-[10px] text-slate-400 dark:text-zinc-500 shrink-0 font-medium">
                            {formatRelativeTime(r.submitted_at)}
                          </span>
                        </div>

                        <div className="mt-2.5 flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-zinc-200">
                          <MapPin className="w-3.5 h-3.5 text-[#FF5C33] shrink-0" />
                          <span className="truncate">
                            {r.starting_location ? `${r.starting_location} → ` : ""}
                            {r.destinations || "Destination TBD"}
                          </span>
                        </div>

                        <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-slate-500 dark:text-zinc-400">
                          {r.start_date && (
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="w-3 h-3" /> {r.start_date}
                              {durStr ? ` (${durStr})` : ""}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1">
                            <Users className="w-3 h-3" /> {totalPax} pax
                          </span>
                          {budgetStr && (
                            <span className="inline-flex items-center gap-0.5 font-semibold text-slate-700 dark:text-zinc-300">
                              <DollarSign className="w-3 h-3 text-emerald-500" /> {budgetStr}
                            </span>
                          )}
                        </div>

                        <div className="mt-3 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={cn(
                                "px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border",
                                stageMeta.badgeCls
                              )}
                            >
                              {stageMeta.label}
                            </span>
                            {r.itinerary_visible_to_client && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center gap-1">
                                <Sparkles className="w-2.5 h-2.5" /> Live
                              </span>
                            )}
                          </div>

                          {r.unread_messages_count > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-[#FF5C33] text-white text-[10px] font-bold flex items-center gap-1">
                              <MessageSquare className="w-2.5 h-2.5" /> {r.unread_messages_count}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>

              <div
                className={cn(
                  "lg:col-span-8 min-h-[580px]",
                  mobileShowDetail ? "block" : "hidden lg:block"
                )}
              >
                {selectedResponse ? (
                  <EnquiryDetailWorkspace
                    response={selectedResponse}
                    formId={selectedResponse.form_id}
                    labItineraries={data.labItineraries}
                    onPatchResponse={handlePatchResponse}
                    onArchiveResponse={handleArchiveResponse}
                    onUnreadCountChange={handleUnreadCountChange}
                    onMobileBack={() => setMobileShowDetail(false)}
                  />
                ) : (
                  <div className="h-full min-h-[500px] flex flex-col items-center justify-center bg-white/80 dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.08] rounded-2xl p-8 text-center">
                    <Inbox className="w-10 h-10 text-slate-300 dark:text-zinc-700 mb-3" />
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      Select a lead to manage
                    </p>
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* Pipeline Kanban View */
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
              {WORKFLOW_STAGES.map((stage, stageIndex) => {
                const items = filteredResponses.filter(
                  (r) => (r.workflow_status || "submitted") === stage.key
                );
                const nextStage = WORKFLOW_STAGES[stageIndex + 1];

                return (
                  <div
                    key={stage.key}
                    className={cn(
                      "bg-white/80 dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.08] border-t-4 rounded-2xl p-3.5 space-y-3 min-h-[380px]",
                      stage.columnAccent
                    )}
                  >
                    <div className="flex items-center justify-between px-1">
                      <div>
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                          {stage.label}
                        </h3>
                        <p className="text-[11px] text-slate-500 dark:text-zinc-500">{stage.desc}</p>
                      </div>
                      <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-zinc-300">
                        {items.length}
                      </span>
                    </div>

                    <div className="space-y-2.5">
                      {items.length === 0 ? (
                        <div className="py-10 text-center border border-dashed border-slate-200 dark:border-white/[0.07] rounded-xl text-xs text-slate-400 dark:text-zinc-600">
                          No leads in {stage.label}
                        </div>
                      ) : (
                        items.map((r) => {
                          const budgetStr = formatBudget(r.budget, r.currency);
                          const totalPax = r.adult_pax + r.child_pax + r.infant_pax;
                          return (
                            <div
                              key={r.id}
                              className="p-3.5 rounded-xl bg-slate-50/90 dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.07] hover:border-[#FF5C33]/40 transition-all space-y-2.5"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedLeadId(r.id);
                                    setViewMode("inbox");
                                    setMobileShowDetail(true);
                                  }}
                                  className="text-left min-w-0 flex-1 cursor-pointer group"
                                >
                                  <p className="text-sm font-bold text-slate-900 dark:text-white group-hover:text-[#FF5C33] truncate transition-colors">
                                    {r.client_name || r.client_email}
                                  </p>
                                  <p className="text-xs text-slate-600 dark:text-zinc-300 truncate mt-0.5">
                                    {r.destinations || "Destination TBD"}
                                  </p>
                                </button>
                                {r.unread_messages_count > 0 && (
                                  <span className="px-1.5 py-0.5 rounded-full bg-[#FF5C33] text-white text-[10px] font-bold shrink-0">
                                    {r.unread_messages_count}
                                  </span>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-zinc-400">
                                {r.start_date && <span>{r.start_date}</span>}
                                <span>· {totalPax} pax</span>
                                {budgetStr && (
                                  <span className="font-semibold text-slate-700 dark:text-zinc-200">
                                    · {budgetStr}
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center justify-between pt-2 border-t border-slate-200/80 dark:border-white/[0.06]">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedLeadId(r.id);
                                    setViewMode("inbox");
                                    setMobileShowDetail(true);
                                  }}
                                  className="text-[11px] font-semibold text-[#FF5C33] hover:underline cursor-pointer"
                                >
                                  Open Workspace
                                </button>
                                {nextStage && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handlePatchResponse(r.id, { workflow_status: nextStage.key })
                                    }
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold bg-white dark:bg-white/[0.06] border border-slate-200 dark:border-white/10 text-slate-700 dark:text-zinc-200 hover:border-[#FF5C33]/40 cursor-pointer"
                                  >
                                    {nextStage.shortLabel} <ArrowRight className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* SECTION 2: ENQUIRY FORMS (Manage & Share Client Forms)                 */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {activeSection === "forms" && (
        <div className="space-y-4">
          {data.forms.length === 0 ? (
            <div className="bg-white/80 dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.08] rounded-2xl p-12 text-center shadow-sm">
              <Mail className="w-10 h-10 text-slate-400 mx-auto mb-3" />
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                No enquiry forms yet
              </h2>
              <p className="text-sm text-slate-600 dark:text-zinc-400 max-w-md mx-auto mt-1">
                Create a shareable form link to collect client travel preferences before building
                itineraries in The Lab.
              </p>
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="mt-5 h-10 px-5 rounded-xl bg-gradient-to-r from-[#FF5C33] to-[#EC4899] text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Create First Form
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {data.forms.map((form) => (
                <FormManageCard
                  key={form.id}
                  form={form}
                  shareUrl={`${origin}/client-portal/${form.share_token}`}
                  onOpenLeads={(f) => {
                    setSelectedFormId(f.id);
                    setActiveSection("leads");
                  }}
                  onOpenSettings={(f) => setSettingsForm(f)}
                  onDelete={handleDeleteForm}
                  onRename={handleRenameForm}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* SECTION 3: VENDOR ENQUIRIES (Consolidated from CRM Enquiry Tab)        */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {activeSection === "vendor" && (
        <div className="pt-1">
          <VendorEnquiry />
        </div>
      )}

      {/* Modals */}
      {showCreateModal && (
        <CreateFormModal
          onClose={() => setShowCreateModal(false)}
          onCreated={() => {
            fetchWorkspace(true);
          }}
          createForm={createForm}
        />
      )}

      {settingsForm && (
        <FormSettingsModal
          form={settingsForm}
          shareUrl={`${origin}/client-portal/${settingsForm.share_token}`}
          onClose={() => setSettingsForm(null)}
          onSaved={(updated) => {
            setData((prev) =>
              prev
                ? {
                    ...prev,
                    forms: prev.forms.map((f) =>
                      f.id === updated.id ? { ...f, ...updated } : f
                    ),
                  }
                : prev
            );
          }}
        />
      )}
      </div>
    </>
  );
}
