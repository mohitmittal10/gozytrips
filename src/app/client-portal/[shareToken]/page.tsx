"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { PortalAccessResponse, PublicEnquiryFormMeta } from "@/types/enquiry";
import { EnquiryClientForm } from "./EnquiryClientForm";
import { ClientDashboard } from "./ClientDashboard";
import { DashboardSkeleton } from "./components/PortalSkeleton";
import {
  Loader2,
  MapPin,
  AlertCircle,
  CheckCircle2,
  Briefcase,
  ArrowLeft,
  Eye,
} from "@/components/icons";

// ─────────────────────────────────────────────────────────────────────────────
// Auth Gate: Client Sign In / Sign Up, Guest Entry, or Travel Agent Sign In
// ─────────────────────────────────────────────────────────────────────────────
function AuthGate({
  formMeta,
  shareToken,
  defaultAgentMode = false,
  onAuthenticated,
  onContinueAsGuest,
}: {
  formMeta: PublicEnquiryFormMeta;
  shareToken: string;
  defaultAgentMode?: boolean;
  onAuthenticated: () => void;
  onContinueAsGuest: () => void;
}) {
  const [mode, setMode] = useState<"signin" | "signup">(defaultAgentMode ? "signin" : "signup");
  const [agentHint, setAgentHint] = useState(defaultAgentMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const supabase = useMemo(() => createClient(), []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      if (mode === "signup") {
        const res = await fetch("/api/client-portal/signup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ shareToken, email, password, name }),
        });
        const payload = await res.json();
        if (!res.ok) {
          throw new Error(payload?.error || "Unable to create account.");
        }
        if (payload?.hasSession) {
          await supabase.auth.refreshSession();
        } else if (payload?.needsEmailConfirmation) {
          setError("Account created! Please check your email to confirm your address before signing in.");
          return;
        }
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
        if (signInError) throw signInError;
      }
      onAuthenticated();
    } catch (err: any) {
      const msg = String(err?.message || "");
      if (msg.toLowerCase().includes("rate limit")) {
        setError("Too many email requests in a short window. Please wait a few minutes and try again, or sign in with an existing account.");
      } else {
        setError(msg || "Something went wrong. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-14">
      {/* Agent branding header */}
      <div className="text-center mb-8">
        {formMeta.agent_avatar_url ? (
          <img
            src={formMeta.agent_avatar_url}
            alt="Agent"
            className="w-14 h-14 rounded-full mx-auto mb-3 border-2 border-slate-200 dark:border-white/10 object-cover"
          />
        ) : (
          <div className="w-14 h-14 rounded-full mx-auto mb-3 bg-gradient-to-br from-[#FF5C33] to-[#EC4899] flex items-center justify-center shadow-lg shadow-[#FF5C33]/20">
            <MapPin className="w-6 h-6 text-white" />
          </div>
        )}
        <p className="text-xs uppercase tracking-widest text-[#FF5C33] font-semibold mb-1">
          {formMeta.agent_brand_name}
        </p>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-1">
          {formMeta.title}
        </h1>
        {formMeta.description && (
          <p className="text-slate-600 dark:text-gray-400 text-sm mt-2 max-w-md mx-auto font-medium">
            {formMeta.description}
          </p>
        )}
      </div>

      {/* Auth card */}
      <div className="w-full max-w-md bg-white/90 dark:bg-white/[0.04] backdrop-blur-xl border border-slate-200 dark:border-white/10 rounded-2xl p-7 sm:p-8 shadow-2xl">
        <div className="flex items-start justify-between gap-3 mb-5">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              {agentHint
                ? "Travel Agent Sign In"
                : mode === "signup"
                ? "Create your account"
                : "Welcome back"}
            </h2>
            <p className="text-sm text-slate-600 dark:text-gray-400 mt-0.5 font-medium">
              {agentHint
                ? "Sign in with your agency account to open the Leads Workspace."
                : mode === "signup"
                ? "Sign up to fill in your travel preferences securely."
                : "Sign in to access your trip dashboard."}
            </p>
          </div>
          {agentHint && (
            <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[#FF5C33]/10 text-[#FF5C33] border border-[#FF5C33]/20 shrink-0">
              Agent
            </span>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "signup" && !agentHint && (
            <div>
              <label className="block text-xs font-semibold uppercase tracking-widest text-slate-600 dark:text-gray-400 mb-1.5">
                Your Name
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Rahul Sharma"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full h-11 px-4 rounded-xl bg-slate-100 dark:bg-black/40 border border-slate-300 dark:border-white/10 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-gray-600 focus:outline-none focus:border-[#FF5C33]/60 text-sm transition-colors"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold uppercase tracking-widest text-slate-600 dark:text-gray-400 mb-1.5">
              Email Address
            </label>
            <input
              type="email"
              required
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full h-11 px-4 rounded-xl bg-slate-100 dark:bg-black/40 border border-slate-300 dark:border-white/10 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-gray-600 focus:outline-none focus:border-[#FF5C33]/60 text-sm transition-colors"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-widest text-slate-600 dark:text-gray-400 mb-1.5">
              Password
            </label>
            <input
              type="password"
              required
              minLength={6}
              placeholder="Min 6 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full h-11 px-4 rounded-xl bg-slate-100 dark:bg-black/40 border border-slate-300 dark:border-white/10 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-gray-600 focus:outline-none focus:border-[#FF5C33]/60 text-sm transition-colors"
            />
          </div>

          {error && (
            <div className="flex items-start gap-2 p-3 bg-red-500/10 border border-red-500/20 rounded-lg">
              <AlertCircle className="w-4 h-4 text-red-500 dark:text-red-400 shrink-0 mt-0.5" />
              <p className="text-xs text-red-600 dark:text-red-400">{error}</p>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full h-11 rounded-xl bg-gradient-to-r from-[#FF5C33] to-[#EC4899] text-white font-semibold text-sm hover:brightness-110 transition-all disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2 mt-2 cursor-pointer"
          >
            {loading ? (
              <><Loader2 className="w-4 h-4 animate-spin" /> Please wait…</>
            ) : agentHint ? (
              "Sign In to Leads Workspace →"
            ) : mode === "signup" ? (
              "Create Account & Continue →"
            ) : (
              "Sign In & Continue →"
            )}
          </button>
        </form>

        <div className="mt-5 text-center space-y-2">
          {!agentHint && (
            <button
              type="button"
              onClick={() => {
                setMode(mode === "signup" ? "signin" : "signup");
                setError(null);
              }}
              className="text-xs text-slate-600 dark:text-gray-400 hover:text-[#FF5C33] transition-colors cursor-pointer block mx-auto"
            >
              {mode === "signup"
                ? "Already have an account? Sign in"
                : "New here? Create an account"}
            </button>
          )}
        </div>

        {!agentHint && (
          <>
            <div className="relative my-5">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-slate-200 dark:border-white/10" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-white dark:bg-[#121212] px-2 text-slate-500 dark:text-gray-400 font-medium">
                  Or
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onContinueAsGuest}
              className="w-full h-11 rounded-xl border border-slate-300 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] text-slate-700 dark:text-gray-200 font-semibold text-sm hover:bg-slate-100 dark:hover:bg-white/[0.08] transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              Fill Form as Guest →
            </button>
          </>
        )}

        <div className="mt-5 pt-4 border-t border-slate-200 dark:border-white/[0.08] text-center">
          <button
            type="button"
            onClick={() => {
              const nextAgent = !agentHint;
              setAgentHint(nextAgent);
              setMode(nextAgent ? "signin" : "signup");
              setError(null);
            }}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-zinc-400 hover:text-[#FF5C33] transition-colors cursor-pointer"
          >
            <Briefcase className="w-3.5 h-3.5" />
            {agentHint
              ? "Back to Client Portal entry"
              : "Travel Agent? Sign in to open Leads Workspace"}
          </button>
        </div>
      </div>

      <p className="text-xs text-slate-500 dark:text-gray-500 mt-6 text-center max-w-xs">
        Your information is shared only with {formMeta.agent_brand_name} and used to plan your trip.
      </p>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Main Page
// ─────────────────────────────────────────────────────────────────────────────
export default function ClientPortalPage({
  params,
}: {
  params: Promise<{ shareToken: string }>;
}) {
  const { shareToken } = React.use(params);
  const router = useRouter();

  const [access, setAccess] = useState<PortalAccessResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadingAccess, setLoadingAccess] = useState(true);

  const [isGuest, setIsGuest] = useState(false);
  const [guestSubmitted, setGuestSubmitted] = useState(false);
  const [isPreviewParam, setIsPreviewParam] = useState(false);
  const [previewSubmitted, setPreviewSubmitted] = useState(false);
  const [defaultAgentMode, setDefaultAgentMode] = useState(false);

  // Client post-submission transition state
  const [justSubmittedResponseId, setJustSubmittedResponseId] = useState<string | null>(null);
  const [showThankYou, setShowThankYou] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      if (sp.get("agent") === "1" || sp.get("role") === "agent") {
        setDefaultAgentMode(true);
      }
      if (sp.get("preview") === "1") {
        setIsPreviewParam(true);
      }
    }
  }, []);

  const loadAccess = useCallback(async () => {
    setLoadingAccess(true);
    setLoadError(null);
    try {
      const res = await fetch(`/api/enquiry-forms/public/${shareToken}/access`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        setLoadError(data.error || "Form unavailable");
        setAccess(null);
      } else {
        setAccess(data as PortalAccessResponse);
      }
    } catch {
      setLoadError("Unable to load the form. Please try again.");
    } finally {
      setLoadingAccess(false);
    }
  }, [shareToken]);

  useEffect(() => {
    loadAccess();
  }, [loadAccess]);

  // Redirect owning travel agents into the consolidated /leads page unless ?preview=1
  useEffect(() => {
    if (access?.viewerRole === "agent_owner" && !isPreviewParam) {
      router.replace(`/leads?token=${encodeURIComponent(shareToken)}`);
    }
  }, [access?.viewerRole, isPreviewParam, router, shareToken]);

  const handleClientSubmitted = useCallback(
    async (responseId?: string) => {
      setShowThankYou(true);
      setTimeout(async () => {
        if (responseId) {
          setJustSubmittedResponseId(responseId);
        } else {
          await loadAccess();
        }
        setShowThankYou(false);
      }, 900);
    },
    [loadAccess]
  );

  if (loadingAccess || (!access && !loadError)) {
    return <DashboardSkeleton />;
  }

  if (loadError || !access) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <div className="text-center">
          <div className="w-16 h-16 rounded-full bg-red-500/10 flex items-center justify-center mx-auto mb-4">
            <AlertCircle className="w-8 h-8 text-red-400" />
          </div>
          <h2 className="text-slate-900 dark:text-white font-semibold text-lg mb-2">
            Form Unavailable
          </h2>
          <p className="text-slate-600 dark:text-gray-400 text-sm max-w-sm">{loadError}</p>
        </div>
      </div>
    );
  }

  const { form: formMeta, viewerRole, existingResponseId, existingResponse } = access;

  // ── 1. Travel Agent Owner Route ───────────────────────────────────────────
  if (viewerRole === "agent_owner") {
    if (!isPreviewParam) {
      return (
        <div className="min-h-screen flex flex-col items-center justify-center px-4 text-center gap-4">
          <Loader2 className="w-8 h-8 text-[#FF5C33] animate-spin" />
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              Opening Leads Workspace…
            </p>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
              Redirecting you to your consolidated Leads &amp; Enquiries dashboard.
            </p>
          </div>
          <Link
            href={`/leads?token=${encodeURIComponent(shareToken)}`}
            className="text-xs font-semibold text-[#FF5C33] hover:underline"
          >
            Continue to Leads →
          </Link>
        </div>
      );
    }

    // Safe Client Form Preview Mode (?preview=1)
    return (
      <div className="min-h-screen flex flex-col">
        <div className="sticky top-0 z-40 bg-gradient-to-r from-[#FF5C33] to-[#EC4899] text-white px-4 py-2.5 shadow-md">
          <div className="max-w-4xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <Eye className="w-4 h-4 shrink-0" />
              <span>
                Preview Mode — Viewing as Client (submissions here won&apos;t pollute your live
                inbox)
              </span>
            </div>
            <Link
              href={`/leads?token=${encodeURIComponent(shareToken)}`}
              className="px-3 py-1 rounded-lg bg-white text-slate-900 text-xs font-bold hover:bg-white/90 transition-colors flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Leads
            </Link>
          </div>
        </div>

        {previewSubmitted ? (
          <div className="flex-1 flex flex-col items-center justify-center px-4 text-center py-16">
            <div className="w-16 h-16 rounded-full bg-emerald-500/15 flex items-center justify-center mb-4">
              <CheckCircle2 className="w-8 h-8 text-emerald-500" />
            </div>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
              Preview Complete!
            </h2>
            <p className="text-sm text-slate-600 dark:text-zinc-400 mt-2 max-w-md">
              That&apos;s the exact 4-step flow your clients experience. No test record was saved
              to your live responses.
            </p>
            <div className="flex items-center gap-3 mt-6">
              <button
                type="button"
                onClick={() => setPreviewSubmitted(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-zinc-300 cursor-pointer"
              >
                Test Again
              </button>
              <Link
                href={`/leads?token=${encodeURIComponent(shareToken)}`}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#FF5C33] to-[#EC4899] text-white text-xs font-bold"
              >
                Return to Leads
              </Link>
            </div>
          </div>
        ) : (
          <EnquiryClientForm
            formMeta={formMeta}
            shareToken={shareToken}
            isPreview={true}
            onSubmitted={() => setPreviewSubmitted(true)}
          />
        )}
      </div>
    );
  }

  // ── 2. Guest Post-Submission ──────────────────────────────────────────────
  if (guestSubmitted) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-4 text-center">
        <div className="w-20 h-20 rounded-full bg-gradient-to-br from-green-500/20 to-emerald-500/20 flex items-center justify-center mx-auto mb-6 animate-in zoom-in duration-500">
          <CheckCircle2 className="w-10 h-10 text-green-500 dark:text-green-400" />
        </div>
        <h1 className="text-3xl font-bold text-slate-900 dark:text-white mb-3">
          Enquiry Received!
        </h1>
        <p className="text-slate-600 dark:text-gray-400 text-base max-w-md mb-6 font-medium">
          Your travel preferences have been shared with{" "}
          <span className="text-[#FF5C33] font-semibold">{formMeta.agent_brand_name}</span>.
          They will craft your personalized itinerary and contact you shortly.
        </p>
        <button
          onClick={() => {
            setIsGuest(false);
            setGuestSubmitted(false);
          }}
          className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#FF5C33] to-[#EC4899] text-white font-semibold text-sm hover:brightness-110 transition-all shadow-md cursor-pointer"
        >
          Create an Account to Track Live Updates
        </button>
      </div>
    );
  }

  // ── 3. Anonymous Visitor ──────────────────────────────────────────────────
  if (viewerRole === "anonymous" && !isGuest) {
    return (
      <AuthGate
        formMeta={formMeta}
        shareToken={shareToken}
        defaultAgentMode={defaultAgentMode}
        onAuthenticated={loadAccess}
        onContinueAsGuest={() => setIsGuest(true)}
      />
    );
  }

  if (viewerRole === "anonymous" && isGuest) {
    return (
      <EnquiryClientForm
        formMeta={formMeta}
        shareToken={shareToken}
        isGuest={true}
        onSubmitted={() => setGuestSubmitted(true)}
      />
    );
  }

  // ── 4. Authenticated Client ───────────────────────────────────────────────
  if (showThankYou) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-4 text-center">
        <div className="w-20 h-20 rounded-full bg-gradient-to-br from-green-500/20 to-emerald-500/20 flex items-center justify-center mx-auto mb-6 animate-in zoom-in duration-500">
          <CheckCircle2 className="w-10 h-10 text-green-500 dark:text-green-400" />
        </div>
        <h1 className="text-3xl font-bold text-slate-900 dark:text-white mb-3">
          You&apos;re all set!
        </h1>
        <p className="text-slate-600 dark:text-gray-400 text-base max-w-md mb-2 font-medium">
          Your travel preferences have been shared with{" "}
          <span className="text-[#FF5C33] font-medium">{formMeta.agent_brand_name}</span>.
        </p>
        <p className="text-slate-500 dark:text-gray-500 text-sm max-w-sm mb-6">
          Opening your dashboard…
        </p>
        <Loader2 className="w-5 h-5 text-[#FF5C33] animate-spin" />
      </div>
    );
  }

  const dashboardResponseId = justSubmittedResponseId || existingResponseId;
  if (dashboardResponseId) {
    return (
      <ClientDashboard
        formMeta={formMeta}
        shareToken={shareToken}
        responseId={dashboardResponseId}
        initialResponse={existingResponse ?? null}
      />
    );
  }

  return (
    <EnquiryClientForm
      formMeta={formMeta}
      shareToken={shareToken}
      onSubmitted={handleClientSubmitted}
    />
  );
}
