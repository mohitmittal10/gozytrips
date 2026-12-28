"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  MapPin, Calendar, Users, Compass, Zap, Loader2, ExternalLink, Clock,
  DollarSign, MessageSquare, Plane, Train, Bus, Car, Ship, Send,
  AlertCircle, CheckCircle2, Edit3, Save, Search, Upload, EyeOff,
  Check, Copy, ChevronDown, Sun, CheckCircle, XCircle, Archive,
  Sparkles, FileText, ArrowLeft, Hotel
} from "@/components/icons";
import { cn } from "@/lib/utils";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useClientMessages } from "@/hooks/use-client-messages";
import type {
  AgentEnquiryResponseItem,
  LabItinerarySummary,
  WorkflowStatus,
} from "@/types/enquiry";
import {
  WORKFLOW_STAGES,
  TERMINAL_WORKFLOW_STAGES,
  TRIP_TYPE_LABELS,
  QUICK_REPLY_TEMPLATES,
  LEADS_DROPDOWN_TRIGGER_CLS,
  LEADS_DROPDOWN_CONTENT_CLS,
  getTripDurationLabel,
  formatBudget,
  formatRelativeTime,
} from "./constants";
import { getCurrencySymbol } from "@/lib/utils/currency";

const METHOD_ICONS: Record<string, React.ReactNode> = {
  Flight: <Plane className="w-3.5 h-3.5" />,
  Train: <Train className="w-3.5 h-3.5" />,
  Bus: <Bus className="w-3.5 h-3.5" />,
  Cab: <Car className="w-3.5 h-3.5" />,
  Ferry: <Ship className="w-3.5 h-3.5" />,
};

interface EnquiryDetailWorkspaceProps {
  response: AgentEnquiryResponseItem;
  formId: string;
  labItineraries: LabItinerarySummary[];
  onPatchResponse: (
    responseId: string,
    payload: Record<string, any>
  ) => Promise<AgentEnquiryResponseItem | null>;
  onArchiveResponse: (responseId: string) => Promise<void>;
  onUnreadCountChange: (responseId: string, unreadCount: number) => void;
  onMobileBack?: () => void;
}

type WorkspaceTab = "brief" | "portal" | "messages";

// ── Live Messages Panel ───────────────────────────────────────────────────────
function LiveMessagesTab({
  response,
  onUnreadCountChange,
}: {
  response: AgentEnquiryResponseItem;
  onUnreadCountChange: (responseId: string, unreadCount: number) => void;
}) {
  const { messages, loading, sending, error, sendMessage, markAsRead, unreadCount } =
    useClientMessages(response.id, "agent");
  const [input, setInput] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  useEffect(() => {
    if (unreadCount > 0) {
      markAsRead();
      onUnreadCountChange(response.id, 0);
    }
  }, [unreadCount, markAsRead, onUnreadCountChange, response.id]);

  const handleSend = async (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    if (!text || sending) return;
    if (!overrideText) setInput("");
    await sendMessage(text);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const clientInitial = (response.client_name || response.client_email).charAt(0).toUpperCase();

  return (
    <div className="flex flex-col h-full min-h-[460px] bg-white dark:bg-[#090b10] rounded-2xl border border-slate-200 dark:border-white/[0.08] overflow-hidden">
      {/* Quick Reply Templates */}
      <div className="px-4 py-2.5 border-b border-slate-200 dark:border-white/[0.06] bg-slate-50/80 dark:bg-white/[0.02] flex items-center gap-2 overflow-x-auto no-scrollbar">
        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-500 shrink-0">
          Quick replies:
        </span>
        {QUICK_REPLY_TEMPLATES.map((tpl) => (
          <button
            key={tpl.label}
            type="button"
            onClick={() => setInput(tpl.text)}
            className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-white dark:bg-white/[0.05] border border-slate-200 dark:border-white/10 text-slate-700 dark:text-zinc-300 hover:border-[#FF5C33]/50 hover:text-[#FF5C33] transition-colors whitespace-nowrap cursor-pointer shrink-0"
          >
            {tpl.label}
          </button>
        ))}
      </div>

      {/* Messages Feed */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3 max-h-[420px]">
        {loading && (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-5 h-5 text-[#FF5C33] animate-spin" />
          </div>
        )}

        {!loading && messages.length === 0 && (
          <div className="flex flex-col items-center justify-center py-14 text-center">
            <MessageSquare className="w-8 h-8 text-[#FF5C33] mb-3" />
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              No messages yet
            </p>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1 max-w-xs">
              Send a message to {response.client_name || response.client_email}. They&apos;ll see it live in their portal.
            </p>
          </div>
        )}

        {messages.map((msg) => {
          const isAgent = msg.sender_role === "agent";
          return (
            <div key={msg.id} className={cn("flex", isAgent ? "justify-end" : "justify-start")}>
              {!isAgent && (
                <div className="w-7 h-7 rounded-full bg-slate-200 dark:bg-white/10 border border-slate-300 dark:border-white/15 flex items-center justify-center text-slate-800 dark:text-white text-xs font-bold shrink-0 mr-2 mt-0.5">
                  {clientInitial}
                </div>
              )}
              <div
                className={cn(
                  "max-w-[78%] rounded-2xl px-4 py-2.5 shadow-sm",
                  isAgent
                    ? "bg-gradient-to-br from-[#FF5C33] to-[#EC4899] text-white rounded-br-sm"
                    : "bg-slate-100 dark:bg-white/[0.07] border border-slate-200 dark:border-white/[0.08] text-slate-900 dark:text-zinc-100 rounded-bl-sm"
                )}
              >
                <p className="text-sm leading-relaxed break-words whitespace-pre-wrap">{msg.body}</p>
                <p
                  className={cn(
                    "text-[10px] mt-1",
                    isAgent ? "text-white/80 text-right" : "text-slate-500 dark:text-zinc-400"
                  )}
                >
                  {new Date(msg.created_at).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                  {isAgent && (
                    <span className="ml-1.5 font-medium">
                      {msg.is_read ? "• Read" : "• Sent"}
                    </span>
                  )}
                </p>
              </div>
            </div>
          );
        })}

        {error && (
          <div className="flex items-center gap-2 px-3 py-2 bg-rose-500/10 border border-rose-500/20 rounded-xl text-xs text-rose-500 dark:text-rose-400">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {error}
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Composer */}
      <div className="border-t border-slate-200 dark:border-white/[0.06] p-3 bg-slate-50/70 dark:bg-white/[0.02]">
        <div className="flex items-end gap-2 bg-white dark:bg-black/40 border border-slate-300 dark:border-white/10 rounded-xl p-1.5 pl-3 focus-within:border-[#FF5C33]/60 transition-colors">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={`Message ${response.client_name || "client"}… (Enter to send)`}
            rows={2}
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none resize-none py-1 leading-relaxed max-h-28 overflow-y-auto"
          />
          <button
            type="button"
            onClick={() => handleSend()}
            disabled={!input.trim() || sending}
            className="shrink-0 w-9 h-9 rounded-lg bg-gradient-to-br from-[#FF5C33] to-[#EC4899] text-white flex items-center justify-center hover:brightness-110 transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shadow-sm"
            aria-label="Send message"
          >
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Main Workspace Component ──────────────────────────────────────────────────
export function EnquiryDetailWorkspace({
  response,
  formId,
  labItineraries,
  onPatchResponse,
  onArchiveResponse,
  onUnreadCountChange,
  onMobileBack,
}: EnquiryDetailWorkspaceProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("brief");
  const [copiedEmail, setCopiedEmail] = useState(false);

  // Action states
  const [converting, setConverting] = useState(false);
  const [updatingStage, setUpdatingStage] = useState<WorkflowStatus | null>(null);
  const [archiving, setArchiving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // Portal & Itinerary tab states
  const [note, setNote] = useState(response.agent_note || "");
  const [shareUrlInput, setShareUrlInput] = useState(response.itinerary_share_url || "");
  const [savingNote, setSavingNote] = useState(false);
  const [noteSaved, setNoteSaved] = useState(false);
  const [showPicker, setShowPicker] = useState(false);
  const [itinSearch, setItinSearch] = useState("");
  const [selectedItinId, setSelectedItinId] = useState(response.converted_itinerary_id || "");
  const [pushing, setPushing] = useState(false);
  const [pushFeedback, setPushFeedback] = useState<string | null>(null);

  // Live itinerary preview state
  const [previewItin, setPreviewItin] = useState<any | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  // Sync local controlled inputs when selected response changes
  useEffect(() => {
    setNote(response.agent_note || "");
    setShareUrlInput(response.itinerary_share_url || "");
    setSelectedItinId(response.converted_itinerary_id || "");
    setShowPicker(false);
    setItinSearch("");
    setActionError(null);
    setPushFeedback(null);
    setPreviewItin(null);
  }, [response.id, response.agent_note, response.itinerary_share_url, response.converted_itinerary_id]);

  // Load linked itinerary preview when opening the Portal tab
  useEffect(() => {
    if (activeTab !== "portal" || !selectedItinId) return;
    let cancelled = false;
    setLoadingPreview(true);
    fetch(`/api/enquiry-forms/${formId}/responses/${response.id}/itinerary`)
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled && data?.available && data?.itinerary) {
          setPreviewItin(data.itinerary);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingPreview(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeTab, formId, response.id, selectedItinId]);

  const filteredItineraries = useMemo(() => {
    const q = itinSearch.trim().toLowerCase();
    if (!q) return labItineraries;
    return labItineraries.filter(
      (it) =>
        (it.title || "").toLowerCase().includes(q) ||
        (it.destinations || "").toLowerCase().includes(q)
    );
  }, [labItineraries, itinSearch]);

  const selectedItinerary = useMemo(
    () =>
      labItineraries.find((it) => it.id === selectedItinId) ||
      (response.linked_itinerary?.id === selectedItinId ? response.linked_itinerary : null),
    [labItineraries, selectedItinId, response.linked_itinerary]
  );

  const workflowStatus: WorkflowStatus = response.workflow_status || "submitted";
  const currentStageIdx = WORKFLOW_STAGES.findIndex((s) => s.key === workflowStatus);
  const totalPax = response.adult_pax + response.child_pax + response.infant_pax;
  const durationLabel = getTripDurationLabel(response.start_date, response.end_date);
  const formattedBudget = formatBudget(response.budget, response.currency);

  const handleCopyEmail = () => {
    navigator.clipboard.writeText(response.client_email);
    setCopiedEmail(true);
    setTimeout(() => setCopiedEmail(false), 1800);
  };

  const handleStageChange = async (stage: WorkflowStatus) => {
    if (stage === workflowStatus || updatingStage) return;
    setUpdatingStage(stage);
    setActionError(null);
    try {
      await onPatchResponse(response.id, { workflow_status: stage });
    } catch (err: any) {
      setActionError(err.message || "Failed to update stage");
    } finally {
      setUpdatingStage(null);
    }
  };

  const handleConvertToLab = async () => {
    if (response.converted_itinerary_id) {
      router.push(`/the-lab?itineraryId=${response.converted_itinerary_id}`);
      return;
    }
    setConverting(true);
    setActionError(null);
    try {
      const res = await fetch(
        `/api/enquiry-forms/${formId}/responses/${response.id}/convert`,
        { method: "POST" }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Conversion failed");
      if (!data.redirect_url) throw new Error("Missing redirect URL");
      router.push(data.redirect_url);
    } catch (err: any) {
      setActionError(err.message || "Could not open The Lab.");
      setConverting(false);
    }
  };

  const handleSavePortalNote = async () => {
    setSavingNote(true);
    setActionError(null);
    try {
      await onPatchResponse(response.id, {
        agent_note: note.trim() || null,
        itinerary_share_url: shareUrlInput.trim() || null,
      });
      setNoteSaved(true);
      setTimeout(() => setNoteSaved(false), 2000);
    } catch (err: any) {
      setActionError(err.message || "Failed to save note");
    } finally {
      setSavingNote(false);
    }
  };

  const handleSelectItinerary = async (itinId: string) => {
    setSelectedItinId(itinId);
    setShowPicker(false);
    setActionError(null);
    try {
      await onPatchResponse(response.id, { converted_itinerary_id: itinId });
    } catch (err: any) {
      setActionError(err.message || "Failed to link itinerary");
    }
  };

  const handleToggleClientVisibility = async (visible: boolean) => {
    if (visible && !selectedItinId) return;
    setPushing(true);
    setActionError(null);
    try {
      const payload: Record<string, any> = {
        itinerary_visible_to_client: visible,
      };
      if (visible) {
        payload.converted_itinerary_id = selectedItinId;
        if (workflowStatus === "submitted" || workflowStatus === "under_review") {
          payload.workflow_status = "itinerary_ready";
        }
      }
      await onPatchResponse(response.id, payload);
      setPushFeedback(visible ? "Live on Client Portal!" : "Hidden from Client Portal");
      setTimeout(() => setPushFeedback(null), 3000);
    } catch (err: any) {
      setActionError(err.message || "Failed to update client visibility");
    } finally {
      setPushing(false);
    }
  };

  const handleArchive = async () => {
    if (!confirm("Archive this enquiry? It will be hidden from active views.")) return;
    setArchiving(true);
    try {
      await onArchiveResponse(response.id);
    } catch (err: any) {
      setActionError(err.message || "Failed to archive enquiry");
      setArchiving(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-white dark:bg-[#0b0d14] border border-slate-200 dark:border-white/[0.08] rounded-2xl shadow-sm overflow-hidden">
      {/* ── Sticky Client & Action Header ── */}
      <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-white/[0.08] bg-slate-50/70 dark:bg-white/[0.02] space-y-4 shrink-0">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            {onMobileBack && (
              <button
                type="button"
                onClick={onMobileBack}
                className="lg:hidden p-2 -ml-1 rounded-lg text-slate-700 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer"
                aria-label="Back to enquiries"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#FF5C33] to-[#EC4899] flex items-center justify-center text-white font-black text-base shrink-0 shadow-md shadow-[#FF5C33]/20">
              {(response.client_name || response.client_email).charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                  {response.client_name || response.client_email}
                </h2>
                {response.status === "pending" && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/25">
                    New
                  </span>
                )}
                {response.itinerary_visible_to_client && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25 flex items-center gap-1">
                    <Sparkles className="w-2.5 h-2.5" /> Portal Live
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                <button
                  type="button"
                  onClick={handleCopyEmail}
                  className="text-xs text-slate-600 dark:text-zinc-400 hover:text-[#FF5C33] flex items-center gap-1 transition-colors cursor-pointer"
                  title="Copy client email"
                >
                  {response.client_email}
                  {copiedEmail ? (
                    <Check className="w-3 h-3 text-emerald-500" />
                  ) : (
                    <Copy className="w-3 h-3 opacity-60" />
                  )}
                </button>
                <span className="text-slate-300 dark:text-zinc-700">·</span>
                <span className="text-xs text-slate-500 dark:text-zinc-500">
                  Submitted {formatRelativeTime(response.submitted_at)}
                </span>
              </div>
            </div>
          </div>

          {/* Primary Actions */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleConvertToLab}
              disabled={converting}
              className="h-9 px-3.5 rounded-xl bg-gradient-to-r from-[#FF5C33] to-[#EC4899] text-white text-xs font-bold hover:brightness-110 transition-all shadow-md shadow-[#FF5C33]/20 flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {converting ? (
                <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Opening Lab…</>
              ) : response.converted_itinerary_id ? (
                <><ExternalLink className="w-3.5 h-3.5" /> Open in The Lab</>
              ) : (
                <><Zap className="w-3.5 h-3.5" /> Generate in The Lab</>
              )}
            </button>
            <button
              type="button"
              onClick={handleArchive}
              disabled={archiving}
              title="Archive enquiry"
              className="h-9 w-9 rounded-lg text-slate-500 dark:text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors flex items-center justify-center cursor-pointer"
            >
              {archiving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Archive className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Interactive Workflow Stage Stepper */}
        <div className="space-y-2">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {WORKFLOW_STAGES.map((stage, idx) => {
              const isActive = stage.key === workflowStatus;
              const isPast = currentStageIdx >= 0 && idx < currentStageIdx;
              const isBusy = updatingStage === stage.key;
              return (
                <button
                  key={stage.key}
                  type="button"
                  onClick={() => handleStageChange(stage.key)}
                  disabled={Boolean(updatingStage)}
                  className={cn(
                    "flex items-center gap-2 px-3 py-2 rounded-xl border text-left transition-all cursor-pointer",
                    isActive
                      ? cn(stage.badgeCls, "ring-1 ring-current/30 shadow-sm")
                      : isPast
                      ? "bg-slate-100/80 dark:bg-white/[0.04] border-slate-200 dark:border-white/10 text-slate-700 dark:text-zinc-300"
                      : "bg-white dark:bg-white/[0.02] border-slate-200 dark:border-white/[0.06] text-slate-500 dark:text-zinc-500 hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-white/15"
                  )}
                >
                  {isBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  ) : (
                    <span
                      className={cn(
                        "w-2 h-2 rounded-full shrink-0",
                        isActive || isPast ? stage.dotCls : "bg-slate-300 dark:bg-zinc-700"
                      )}
                    />
                  )}
                  <span className="text-xs font-semibold truncate">{stage.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500 mr-1">
              Outcome:
            </span>
            {TERMINAL_WORKFLOW_STAGES.map((stage) => {
              const isActive = stage.key === workflowStatus;
              const isBusy = updatingStage === stage.key;
              return (
                <button
                  key={stage.key}
                  type="button"
                  onClick={() => handleStageChange(stage.key)}
                  disabled={Boolean(updatingStage)}
                  className={cn(
                    "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-all cursor-pointer",
                    isActive
                      ? cn(stage.badgeCls, "ring-1 ring-current/30 shadow-sm")
                      : "bg-white dark:bg-white/[0.02] border-slate-200 dark:border-white/[0.06] text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-white/15"
                  )}
                >
                  {isBusy ? (
                    <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                  ) : (
                    <span
                      className={cn(
                        "w-1.5 h-1.5 rounded-full shrink-0",
                        isActive ? stage.dotCls : "bg-slate-300 dark:bg-zinc-700"
                      )}
                    />
                  )}
                  {stage.label}
                </button>
              );
            })}
          </div>
        </div>

        {actionError && (
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-500 dark:text-rose-400">
            <AlertCircle className="w-4 h-4 shrink-0" /> {actionError}
          </div>
        )}
      </div>

      {/* ── Workspace Tabs ── */}
      <div className="flex items-center gap-1 px-4 sm:px-5 border-b border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0b0d14] shrink-0 overflow-x-auto no-scrollbar">
        {(
          [
            { key: "brief", label: "Trip Brief", icon: FileText },
            { key: "portal", label: "Client Portal & Itinerary", icon: Compass },
            {
              key: "messages",
              label: "Messages",
              icon: MessageSquare,
              badge: response.unread_messages_count,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={cn(
                "flex items-center gap-1.5 px-3 sm:px-3.5 py-3 text-xs font-semibold border-b-2 -mb-px transition-all cursor-pointer whitespace-nowrap shrink-0",
                active
                  ? "border-[#FF5C33] text-slate-900 dark:text-white"
                  : "border-transparent text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
              )}
            >
              <Icon className={cn("w-3.5 h-3.5", active ? "text-[#FF5C33]" : "")} />
              {tab.label}
              {"badge" in tab && tab.badge ? (
                <span className="ml-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#FF5C33] text-white text-[10px] font-bold inline-flex items-center justify-center">
                  {tab.badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* ── Tab Body ── */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
        {activeTab === "brief" && (
          <>
            {/* Quick Summary Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.06]">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-500">
                  Route
                </p>
                <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white mt-1 line-clamp-2">
                  {response.starting_location || "—"} → {response.destinations || "—"}
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.06]">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-500">
                  Dates {durationLabel ? `(${durationLabel})` : ""}
                </p>
                <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white mt-1">
                  {response.start_date || "TBD"}
                  {response.end_date ? ` → ${response.end_date}` : ""}
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.06]">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-500">
                  Travellers
                </p>
                <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white mt-1">
                  {totalPax} Pax
                </p>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                  {response.adult_pax}A
                  {response.child_pax > 0 ? ` · ${response.child_pax}C` : ""}
                  {response.infant_pax > 0 ? ` · ${response.infant_pax}I` : ""}
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.06]">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-500">
                  Budget
                </p>
                <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white mt-1">
                  {formattedBudget || "Not specified"}
                </p>
                {formattedBudget && totalPax > 0 && response.budget && (
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                    ~{formatBudget(Math.round(response.budget / totalPax), response.currency)} / pax
                  </p>
                )}
              </div>
            </div>

            {/* Detailed Route & Preferences */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-2xl bg-slate-50/80 dark:bg-white/[0.02] border border-slate-200 dark:border-white/[0.06] space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400 flex items-center gap-1.5">
                  <Compass className="w-3.5 h-3.5 text-[#FF5C33]" /> Style &amp; Logistics
                </h3>

                <div className="space-y-2.5 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-slate-500 dark:text-zinc-400">Trip Style</span>
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20">
                      {response.trip_type
                        ? TRIP_TYPE_LABELS[response.trip_type] || response.trip_type
                        : "Not set"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-slate-500 dark:text-zinc-400">Return Location</span>
                    <span className="text-xs font-medium text-slate-800 dark:text-zinc-200">
                      {response.ending_location || response.starting_location || "Same as origin"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-slate-500 dark:text-zinc-400">Timing</span>
                    <span className="text-xs font-medium text-slate-800 dark:text-zinc-200 capitalize">
                      {(response.travel_time_preference || "no_preference").replace(/_/g, " ")}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-slate-500 dark:text-zinc-400">Leisure Day</span>
                    <span className="text-xs font-medium text-slate-800 dark:text-zinc-200 flex items-center gap-1">
                      {response.leisure_time ? (
                        <><Sun className="w-3.5 h-3.5 text-amber-500" /> Requested</>
                      ) : (
                        "No preference"
                      )}
                    </span>
                  </div>
                </div>

                {response.travel_methods && response.travel_methods.length > 0 && (
                  <div className="pt-2 border-t border-slate-200 dark:border-white/[0.06]">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-2">
                      Preferred Transport
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {response.travel_methods.map((m) => (
                        <span
                          key={m}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-white dark:bg-white/[0.06] border border-slate-200 dark:border-white/10 text-slate-800 dark:text-zinc-200"
                        >
                          {METHOD_ICONS[m]} {m}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Must Include / Avoid / Special Requests */}
              <div className="p-4 rounded-2xl bg-slate-50/80 dark:bg-white/[0.02] border border-slate-200 dark:border-white/[0.06] space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400 flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5 text-[#FF5C33]" /> Client Notes &amp; Guardrails
                </h3>

                {response.must_include ? (
                  <div className="p-3 rounded-xl bg-emerald-500/5 border border-emerald-500/20">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1 mb-1">
                      <CheckCircle className="w-3 h-3" /> Must Include
                    </p>
                    <p className="text-xs text-slate-800 dark:text-zinc-200 leading-relaxed">
                      {response.must_include}
                    </p>
                  </div>
                ) : null}

                {response.avoid ? (
                  <div className="p-3 rounded-xl bg-rose-500/5 border border-rose-500/20">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 flex items-center gap-1 mb-1">
                      <XCircle className="w-3 h-3" /> Things to Avoid
                    </p>
                    <p className="text-xs text-slate-800 dark:text-zinc-200 leading-relaxed">
                      {response.avoid}
                    </p>
                  </div>
                ) : null}

                {response.special_requests ? (
                  <div className="p-3 rounded-xl bg-white dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.06]">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-1">
                      Special Requests
                    </p>
                    <p className="text-xs text-slate-800 dark:text-zinc-200 leading-relaxed whitespace-pre-wrap">
                      {response.special_requests}
                    </p>
                  </div>
                ) : null}

                {!response.must_include && !response.avoid && !response.special_requests && (
                  <p className="text-xs text-slate-500 dark:text-zinc-500 py-4 text-center">
                    No special requests or restrictions specified by the client.
                  </p>
                )}
              </div>
            </div>

            {/* Activity Timeline */}
            <div className="p-4 rounded-2xl bg-slate-50/80 dark:bg-white/[0.02] border border-slate-200 dark:border-white/[0.06]">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-3 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#FF5C33]" /> Activity Log
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                {[
                  { label: "Submitted", ts: response.submitted_at },
                  { label: "Viewed", ts: response.viewed_at },
                  { label: "Converted to Lab", ts: response.converted_at },
                  { label: "Pushed to Client", ts: response.itinerary_last_pushed_at },
                ].map((ev) => (
                  <div
                    key={ev.label}
                    className="p-2.5 rounded-xl bg-white dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.06]"
                  >
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-500">
                      {ev.label}
                    </p>
                    <p className="font-medium text-slate-900 dark:text-zinc-200 mt-0.5">
                      {ev.ts
                        ? new Date(ev.ts).toLocaleDateString("en-IN", {
                            day: "numeric",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : "Pending"}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {activeTab === "portal" && (
          <div className="space-y-5">
            {/* Link & Push Itinerary Card */}
            <div className="p-4 sm:p-5 rounded-2xl bg-slate-50/80 dark:bg-white/[0.02] border border-slate-200 dark:border-white/[0.06] space-y-4">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Compass className="w-4 h-4 text-[#FF5C33]" /> Client Itinerary Delivery
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                    Link an itinerary from The Lab and push it live to this client&apos;s portal.
                  </p>
                </div>
                {response.itinerary_visible_to_client ? (
                  <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Visible to Client
                  </span>
                ) : (
                  <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-200/70 dark:bg-white/5 text-slate-600 dark:text-zinc-400 border border-slate-300 dark:border-white/10">
                    Hidden from Client
                  </span>
                )}
              </div>

              {/* Itinerary Picker */}
              <Popover open={showPicker} onOpenChange={setShowPicker}>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    className={cn(
                      LEADS_DROPDOWN_TRIGGER_CLS,
                      "group w-full flex items-center justify-between gap-3 p-3.5 text-left"
                    )}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Compass className="w-5 h-5 text-[#FF5C33] shrink-0" />
                      <div className="min-w-0">
                        {selectedItinerary ? (
                          <>
                            <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                              {selectedItinerary.title || "Untitled Itinerary"}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-zinc-400 truncate">
                              {selectedItinerary.destinations || "—"}
                              {selectedItinerary.client_price
                                ? ` · ${getCurrencySymbol(selectedItinerary.currency)}${Number(selectedItinerary.client_price).toLocaleString("en-IN")}`
                                : ""}
                            </p>
                          </>
                        ) : (
                          <p className="text-sm text-slate-500 dark:text-zinc-400">
                            Select an itinerary from The Lab…
                          </p>
                        )}
                      </div>
                    </div>
                    <ChevronDown className="w-4 h-4 opacity-60 shrink-0 transition-transform duration-200 group-data-[state=open]:rotate-180" />
                  </button>
                </PopoverTrigger>

                <PopoverContent
                  align="start"
                  sideOffset={6}
                  className={cn(
                    LEADS_DROPDOWN_CONTENT_CLS,
                    "w-[var(--radix-popover-trigger-width)] p-0 overflow-hidden z-50"
                  )}
                >
                  <div className="p-2.5 border-b border-slate-200 dark:border-white/[0.06] flex items-center gap-2">
                    <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <input
                      type="text"
                      autoFocus
                      value={itinSearch}
                      onChange={(e) => setItinSearch(e.target.value)}
                      placeholder="Search your itineraries…"
                      className="flex-1 bg-transparent text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none"
                    />
                  </div>
                  <div className="max-h-56 overflow-y-auto p-1 space-y-0.5">
                    {filteredItineraries.length === 0 ? (
                      <p className="p-4 text-xs text-center text-slate-500 dark:text-zinc-400">
                        No matching itineraries found.
                      </p>
                    ) : (
                      filteredItineraries.map((itin) => (
                        <button
                          key={itin.id}
                          type="button"
                          onClick={() => handleSelectItinerary(itin.id)}
                          className={cn(
                            "w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer",
                            selectedItinId === itin.id && "bg-[#FF5C33]/10 text-[#FF5C33]"
                          )}
                        >
                          <div className="min-w-0">
                            <p
                              className={cn(
                                "text-xs font-semibold truncate",
                                selectedItinId === itin.id
                                  ? "text-[#FF5C33]"
                                  : "text-slate-900 dark:text-white"
                              )}
                            >
                              {itin.title || "Untitled Itinerary"}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                              {itin.destinations || "—"}
                              {itin.start_date ? ` · ${itin.start_date}` : ""}
                            </p>
                          </div>
                          {selectedItinId === itin.id && (
                            <CheckCircle2 className="w-4 h-4 text-[#FF5C33] shrink-0" />
                          )}
                        </button>
                      ))
                    )}
                  </div>
                </PopoverContent>
              </Popover>

              {/* Push / Hide / Edit CTA row */}
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => handleToggleClientVisibility(true)}
                  disabled={!selectedItinId || pushing}
                  className="flex-1 min-w-[160px] sm:min-w-[200px] h-10 px-4 rounded-xl bg-gradient-to-r from-[#FF5C33] to-[#EC4899] text-white text-xs font-bold hover:brightness-110 transition-all disabled:opacity-45 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer shadow-md"
                >
                  {pushing ? (
                    <><Loader2 className="w-4 h-4 animate-spin" /> Updating Portal…</>
                  ) : (
                    <>
                      <Upload className="w-4 h-4" />
                      {response.itinerary_visible_to_client
                        ? "Refresh Live Itinerary"
                        : "Push Live to Client Portal"}
                    </>
                  )}
                </button>

                {response.itinerary_visible_to_client && (
                  <button
                    type="button"
                    onClick={() => handleToggleClientVisibility(false)}
                    disabled={pushing}
                    className="h-10 px-3.5 rounded-xl border border-slate-300 dark:border-white/10 bg-white dark:bg-white/5 text-slate-700 dark:text-zinc-300 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-white/10 transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <EyeOff className="w-3.5 h-3.5" /> Hide
                  </button>
                )}

                {selectedItinerary && (
                  <a
                    href={`/the-lab?itineraryId=${selectedItinerary.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-10 px-3.5 rounded-xl border border-slate-300 dark:border-white/10 bg-white dark:bg-white/5 text-slate-700 dark:text-zinc-300 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-white/10 transition-colors flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-[#FF5C33]" /> Edit in Lab
                  </a>
                )}
              </div>

              {pushFeedback && (
                <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" /> {pushFeedback}
                </p>
              )}

              {/* Live Itinerary Snapshot */}
              {selectedItinId && (
                <div className="p-3.5 rounded-xl bg-white dark:bg-black/30 border border-slate-200 dark:border-white/[0.06]">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-2">
                    Client Preview Snapshot
                  </p>
                  {loadingPreview ? (
                    <div className="flex items-center gap-2 text-xs text-slate-500 py-2">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading itinerary details…
                    </div>
                  ) : previewItin ? (
                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700 dark:text-zinc-300">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-[#FF5C33]" />
                        {(previewItin.itinerary_data?.itinerary || []).length} Days
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Hotel className="w-3.5 h-3.5 text-amber-500" />
                        {(previewItin.hotels || []).length} Hotels
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Plane className="w-3.5 h-3.5 text-sky-500" />
                        {(previewItin.flights || []).length} Flights
                      </span>
                      {previewItin.client_price > 0 && (
                        <span className="inline-flex items-center gap-1 font-bold text-slate-900 dark:text-white ml-auto">
                          <DollarSign className="w-3.5 h-3.5 text-emerald-500" />
                          {getCurrencySymbol(previewItin.currency)}
                          {Number(previewItin.client_price).toLocaleString("en-IN")}
                        </span>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500 dark:text-zinc-500">
                      Itinerary linked ({selectedItinerary?.title || selectedItinId}).
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Agent Note & External Link Card */}
            <div className="p-4 sm:p-5 rounded-2xl bg-slate-50/80 dark:bg-white/[0.02] border border-slate-200 dark:border-white/[0.06] space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-zinc-400 mb-1.5 flex items-center gap-1.5">
                  <Edit3 className="w-3.5 h-3.5 text-[#FF5C33]" /> Pinned Note on Client Dashboard
                </label>
                <textarea
                  rows={3}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g. Hi Rahul! We're finalizing hotel options in Paris & Rome and will share your itinerary by tomorrow."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-black/40 border border-slate-300 dark:border-white/10 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#FF5C33] resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-zinc-400 mb-1.5">
                  Optional External Share / Invoice URL
                </label>
                <input
                  type="text"
                  value={shareUrlInput}
                  onChange={(e) => setShareUrlInput(e.target.value)}
                  placeholder="https://... or /invoice/..."
                  className="w-full h-10 px-3.5 rounded-xl bg-white dark:bg-black/40 border border-slate-300 dark:border-white/10 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#FF5C33]"
                />
              </div>

              <button
                type="button"
                onClick={handleSavePortalNote}
                disabled={savingNote}
                className="h-10 px-4 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs font-bold hover:opacity-90 transition-all disabled:opacity-60 flex items-center gap-2 cursor-pointer"
              >
                {savingNote ? (
                  <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Saving…</>
                ) : noteSaved ? (
                  <><CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 dark:text-emerald-600" /> Saved to Client Portal!</>
                ) : (
                  <><Save className="w-3.5 h-3.5" /> Save Note &amp; Share Link</>
                )}
              </button>
            </div>
          </div>
        )}

        {activeTab === "messages" && (
          <LiveMessagesTab
            response={response}
            onUnreadCountChange={onUnreadCountChange}
          />
        )}
      </div>
    </div>
  );
}
