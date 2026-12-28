"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCheck,
  Loader2,
  MessageSquare,
  Send,
} from "@/components/icons";
import { cn } from "@/lib/utils";
import type { ClientMessage } from "@/hooks/use-client-messages";
import { PORTAL_UI } from "./portal-utils";

interface ConciergeChatPanelProps {
  agentName: string;
  agentAvatarUrl?: string | null;
  messages: ClientMessage[];
  loading: boolean;
  sending: boolean;
  error: string | null;
  onSendMessage: (body: string) => Promise<boolean>;
  onMarkAsRead: () => Promise<void>;
  onRefresh: () => void;
}

const SUGGESTED_PROMPTS = [
  "Can we look at a couple of different hotel options?",
  "What if we shift our dates by a day or two?",
  "Could we keep one afternoon relaxed to explore on our own?",
];

function getDateLabel(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfMsg = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((startOfToday - startOfMsg) / 86400000);
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export const ConciergeChatPanel = React.memo(function ConciergeChatPanel({
  agentName,
  agentAvatarUrl,
  messages,
  loading,
  sending,
  error,
  onSendMessage,
  onMarkAsRead,
  onRefresh,
}: ConciergeChatPanelProps) {
  const [input, setInput] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  useEffect(() => {
    const hasUnread = messages.some((m) => !m.is_read && m.sender_role !== "client");
    if (hasUnread) {
      onMarkAsRead();
    }
  }, [messages, onMarkAsRead]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 112)}px`;
  }, [input]);

  const groupedMessages = useMemo(() => {
    const groups: { dateLabel: string; items: ClientMessage[] }[] = [];
    for (const msg of messages) {
      const label = getDateLabel(msg.created_at);
      const last = groups[groups.length - 1];
      if (!last || last.dateLabel !== label) {
        groups.push({ dateLabel: label, items: [msg] });
      } else {
        last.items.push(msg);
      }
    }
    return groups;
  }, [messages]);

  const handleSend = async (override?: string) => {
    const body = (override ?? input).trim();
    if (!body || sending) return;
    if (!override) setInput("");
    const ok = await onSendMessage(body);
    if (!ok && !override) {
      setInput(body);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div
      className={cn(PORTAL_UI.card, "overflow-hidden flex flex-col")}
      style={{ height: "calc(100vh - 170px)", minHeight: 460 }}
    >
      {/* Header */}
      <div className="shrink-0 flex items-center gap-3 px-6 py-4 border-b border-stone-200/80 dark:border-white/[0.07] bg-stone-50/70 dark:bg-white/[0.02]">
        {agentAvatarUrl ? (
          <img
            src={agentAvatarUrl}
            alt={agentName}
            className="w-10 h-10 rounded-full border border-stone-200 dark:border-white/15 object-cover shrink-0"
          />
        ) : (
          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#FF5C33] to-[#EC4899] flex items-center justify-center text-white text-sm font-bold shrink-0">
            {agentName.charAt(0).toUpperCase()}
          </div>
        )}
        <div className="min-w-0">
          <p className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
            {agentName}
          </p>
          <p className="text-xs text-slate-500 dark:text-zinc-400 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />
            Your travel planner · Ask anything about your trip
          </p>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-5 min-h-0">
        {loading && messages.length === 0 && (
          <div className="flex flex-col items-center justify-center py-16 gap-2.5">
            <Loader2 className="w-6 h-6 text-[#FF5C33] animate-spin" />
            <p className="text-xs text-slate-500 dark:text-zinc-400">Loading messages…</p>
          </div>
        )}

        {!loading && messages.length === 0 && (
          <div className="flex flex-col items-center justify-center py-12 text-center max-w-md mx-auto">
            <div className="w-14 h-14 rounded-full bg-[#FF5C33]/10 flex items-center justify-center mb-4">
              <MessageSquare className="w-6 h-6 text-[#FF5C33]" />
            </div>
            <p className="text-base font-bold text-slate-900 dark:text-white">
              Say hello to {agentName}
            </p>
            <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1 leading-relaxed">
              Have a question about stays, flights, pace, or anything special you&apos;d like to celebrate? Drop a note here anytime.
            </p>

            <div className="mt-6 w-full space-y-2">
              <p className="text-xs font-medium text-slate-400 dark:text-zinc-500">
                Or start with one of these:
              </p>
              <div className="flex flex-col gap-2">
                {SUGGESTED_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => setInput(prompt)}
                    className="text-left px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-medium bg-stone-100 dark:bg-white/[0.04] hover:bg-stone-200/70 dark:hover:bg-white/[0.08] border border-stone-200/80 dark:border-white/[0.08] text-slate-700 dark:text-zinc-200 transition-colors cursor-pointer"
                  >
                    “{prompt}”
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {groupedMessages.map((group) => (
          <div key={group.dateLabel} className="space-y-3">
            <div className="flex items-center justify-center">
              <span className="px-3 py-0.5 rounded-full text-[11px] font-medium bg-stone-100 dark:bg-white/[0.06] text-slate-500 dark:text-zinc-400">
                {group.dateLabel}
              </span>
            </div>

            {group.items.map((msg) => {
              const isMe = msg.sender_role === "client";
              const isOptimistic = msg.id.startsWith("temp-");
              return (
                <div key={msg.id} className={cn("flex items-end gap-2", isMe ? "justify-end" : "justify-start")}>
                  {!isMe && (
                    <div className="w-7 h-7 rounded-full bg-gradient-to-br from-[#FF5C33] to-[#EC4899] flex items-center justify-center text-white text-xs font-bold shrink-0 mb-0.5">
                      {agentName.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div
                    className={cn(
                      "max-w-[82%] sm:max-w-[72%] rounded-3xl px-4 py-2.5 shadow-sm",
                      isMe
                        ? "bg-gradient-to-br from-[#FF5C33] to-[#EC4899] text-white rounded-br-md"
                        : "bg-stone-100 dark:bg-white/[0.07] border border-stone-200/80 dark:border-white/[0.08] text-slate-900 dark:text-zinc-100 rounded-bl-md"
                    )}
                  >
                    <p className="text-sm leading-relaxed break-words whitespace-pre-wrap">
                      {msg.body}
                    </p>
                    <div
                      className={cn(
                        "flex items-center gap-1.5 text-[10px] mt-1 tabular-nums",
                        isMe ? "text-white/80 justify-end" : "text-slate-500 dark:text-zinc-400"
                      )}
                    >
                      <span>
                        {new Date(msg.created_at).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                      {isMe && (
                        isOptimistic ? (
                          <span>Sending…</span>
                        ) : msg.is_read ? (
                          <span className="inline-flex items-center gap-0.5 font-medium">
                            <CheckCheck className="w-3 h-3" /> Read
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-0.5">
                            <Check className="w-3 h-3" /> Sent
                          </span>
                        )
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ))}

        {error && (
          <div className="flex items-center justify-between gap-2 px-4 py-2.5 bg-rose-500/10 border border-rose-500/20 rounded-2xl text-xs text-rose-600 dark:text-rose-400">
            <span className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" /> {error}
            </span>
            <button
              type="button"
              onClick={onRefresh}
              className="font-semibold underline hover:no-underline cursor-pointer shrink-0"
            >
              Try again
            </button>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Composer */}
      <div className="shrink-0 border-t border-stone-200/80 dark:border-white/[0.07] p-3.5 bg-stone-50/70 dark:bg-white/[0.02]">
        <div className="flex items-end gap-2 bg-white dark:bg-white/[0.05] border border-stone-300/90 dark:border-white/[0.1] rounded-3xl p-1.5 pl-4 focus-within:border-[#FF5C33]/50 focus-within:ring-2 focus-within:ring-[#FF5C33]/15 transition-all shadow-sm">
          <textarea
            ref={textareaRef}
            id="client-message-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={`Message ${agentName}…`}
            rows={1}
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none resize-none py-2 leading-relaxed max-h-28 overflow-y-auto"
            style={{ minHeight: 36 }}
          />
          <button
            type="button"
            onClick={() => handleSend()}
            disabled={!input.trim() || sending}
            id="send-client-message-btn"
            aria-label="Send message"
            className="shrink-0 w-9 h-9 rounded-full bg-gradient-to-br from-[#FF5C33] to-[#EC4899] text-white flex items-center justify-center hover:brightness-110 active:scale-[0.97] transition-all disabled:opacity-40 disabled:cursor-not-allowed shadow-sm cursor-pointer"
          >
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          </button>
        </div>
        {input.length > 3000 && (
          <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1 text-right tabular-nums">
            {input.length}/4000
          </p>
        )}
      </div>
    </div>
  );
});
