"use client";

import React, { useState, useEffect } from "react";
import {
  X, Copy, Check, Calendar, Loader2, AlertCircle, ExternalLink,
  Share2, Mail, MessageCircle, Globe, ShieldCheck
} from "@/components/icons";
import { cn } from "@/lib/utils";
import { GlassDatePicker } from "@/components/ui/glass-date-picker";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  LEADS_DROPDOWN_TRIGGER_CLS,
  LEADS_DROPDOWN_CONTENT_CLS,
  LEADS_DROPDOWN_ITEM_CLS,
} from "./constants";
import type { ClientEnquiryForm, EnquiryFormStatus } from "@/types/enquiry";

interface FormSettingsModalProps {
  form: ClientEnquiryForm;
  shareUrl: string;
  onClose: () => void;
  onSaved: (updatedForm: ClientEnquiryForm) => void;
}

export function FormSettingsModal({
  form,
  shareUrl,
  onClose,
  onSaved,
}: FormSettingsModalProps) {
  const [title, setTitle] = useState(form.title);
  const [description, setDescription] = useState(form.description || "");
  const [status, setStatus] = useState<EnquiryFormStatus>(form.status);
  const [expiresAt, setExpiresAt] = useState(
    form.expires_at ? new Date(form.expires_at).toISOString().split("T")[0] : ""
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) {
        const hasOpenPopup = Boolean(
          document.querySelector('[data-radix-popper-content-wrapper]')
        );
        if (!hasOpenPopup) onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const handleCopy = () => {
    navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || title.trim().length < 2) {
      setError("Form title must be at least 2 characters.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/enquiry-forms/${form.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim() || null,
          status,
          expires_at: expiresAt ? new Date(`${expiresAt}T23:59:59.000Z`).toISOString() : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update form settings.");
      onSaved(data.form);
      onClose();
    } catch (err: any) {
      setError(err.message || "Failed to save changes.");
    } finally {
      setSaving(false);
    }
  };

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(
    `Hi! Please share your travel preferences using this quick enquiry form (${form.title}): ${shareUrl}`
  )}`;
  const mailtoUrl = `mailto:?subject=${encodeURIComponent(
    `${form.title} — Share Your Travel Preferences`
  )}&body=${encodeURIComponent(
    `Hi,\n\nPlease fill in your travel preferences here so we can craft your custom itinerary:\n${shareUrl}\n`
  )}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="form-settings-title"
        className="relative w-full max-w-lg bg-white dark:bg-[#0c0e14] border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-white/[0.08]">
          <div>
            <h2 id="form-settings-title" className="text-base font-bold text-slate-900 dark:text-white">
              Form Settings &amp; Sharing
            </h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Manage availability, client link, and form details
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer"
            aria-label="Close settings"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {/* Shareable Link Box */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.08] space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-zinc-400 flex items-center gap-1.5">
                <Share2 className="w-3.5 h-3.5 text-[#FF5C33]" /> Client Form Link
              </span>
              <span className="text-[10px] text-slate-500 dark:text-zinc-500 flex items-center gap-1">
                <ShieldCheck className="w-3 h-3 text-emerald-500" /> Auto-opens Agent Dashboard for you
              </span>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={shareUrl}
                onClick={(e) => (e.target as HTMLInputElement).select()}
                className="flex-1 h-9 px-3 rounded-lg bg-white dark:bg-black/40 border border-slate-200 dark:border-white/10 text-xs font-mono text-slate-700 dark:text-zinc-300 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleCopy}
                className={cn(
                  "h-9 px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 border transition-all cursor-pointer shrink-0",
                  copied
                    ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                    : "bg-slate-900 text-white dark:bg-white dark:text-slate-900 border-transparent hover:opacity-90"
                )}
              >
                {copied ? <><Check className="w-3.5 h-3.5" /> Copied</> : <><Copy className="w-3.5 h-3.5" /> Copy</>}
              </button>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20 hover:bg-emerald-500/20 transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
              </a>
              <a
                href={mailtoUrl}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-sky-500/10 text-sky-700 dark:text-sky-400 border border-sky-500/20 hover:bg-sky-500/20 transition-colors"
              >
                <Mail className="w-3.5 h-3.5" /> Email
              </a>
              <a
                href={shareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-200/70 dark:bg-white/5 text-slate-700 dark:text-zinc-300 border border-slate-300 dark:border-white/10 hover:bg-slate-200 dark:hover:bg-white/10 transition-colors ml-auto"
              >
                <ExternalLink className="w-3.5 h-3.5" /> Open in Tab
              </a>
            </div>
          </div>

          {/* Form Title */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-zinc-400 mb-1.5">
              Form Title
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full h-10 px-3.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-300 dark:border-white/10 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#FF5C33]"
            />
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-zinc-400 mb-1.5">
              Client Welcome Message <span className="font-normal normal-case text-slate-400">(optional)</span>
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Shown at the top of the client enquiry page…"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-300 dark:border-white/10 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#FF5C33] resize-none"
            />
          </div>

          {/* Status + Expiry */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-zinc-400 mb-1.5">
                <Globe className="inline w-3.5 h-3.5 mr-1 text-[#FF5C33]" /> Availability
              </label>
              <Select
                value={status}
                onValueChange={(value) => setStatus(value as EnquiryFormStatus)}
              >
                <SelectTrigger
                  aria-label="Availability"
                  className={cn(LEADS_DROPDOWN_TRIGGER_CLS, "w-full h-10 px-3 text-sm")}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className={cn(LEADS_DROPDOWN_CONTENT_CLS, "z-[70]")}>
                  <SelectItem value="active" className={cn(LEADS_DROPDOWN_ITEM_CLS, "text-sm")}>
                    Active (Accepting responses)
                  </SelectItem>
                  <SelectItem value="draft" className={cn(LEADS_DROPDOWN_ITEM_CLS, "text-sm")}>
                    Paused / Draft (Clients blocked)
                  </SelectItem>
                  <SelectItem value="archived" className={cn(LEADS_DROPDOWN_ITEM_CLS, "text-sm")}>
                    Archived
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-zinc-400 mb-1.5">
                <Calendar className="inline w-3.5 h-3.5 mr-1 text-[#FF5C33]" /> Expiry Date
              </label>
              <GlassDatePicker
                value={expiresAt}
                onChange={setExpiresAt}
                clearable
                placeholder="No expiry date"
                className={cn(LEADS_DROPDOWN_TRIGGER_CLS, "w-full h-10 px-3 text-sm")}
              />
            </div>
          </div>

          {error && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-500 dark:text-rose-400">
              <AlertCircle className="w-4 h-4 shrink-0" /> {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-200 dark:border-white/[0.08]">
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 rounded-xl border border-slate-300 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-10 px-5 rounded-xl bg-gradient-to-r from-[#FF5C33] to-[#EC4899] text-white text-xs font-bold hover:brightness-110 transition-all disabled:opacity-60 flex items-center gap-2 cursor-pointer shadow-md"
            >
              {saving ? <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Saving…</> : "Save Settings"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
