"use client";

import React from "react";
import { Check, CheckCircle2, XCircle } from "@/components/icons";
import { cn } from "@/lib/utils";
import type { WorkflowStatus } from "./portal-utils";

const STEPS: { key: WorkflowStatus; label: string }[] = [
  { key: "submitted", label: "Wishlist sent" },
  { key: "under_review", label: "Planning" },
  { key: "itinerary_ready", label: "Plan ready" },
  { key: "booked", label: "Booked" },
];

export const WorkflowStepper = React.memo(function WorkflowStepper({
  status,
}: {
  status: WorkflowStatus;
}) {
  if (status === "rejected") {
    return (
      <div className="flex items-start gap-3 p-4 rounded-2xl bg-rose-500/[0.08] border border-rose-500/20 text-rose-700 dark:text-rose-300">
        <XCircle className="w-5 h-5 shrink-0 mt-0.5 text-rose-500" />
        <p className="text-xs sm:text-sm leading-relaxed font-medium">
          This trip request was closed. Feel free to send a message anytime if you&apos;d like to start fresh.
        </p>
      </div>
    );
  }

  const isCompleted = status === "completed";
  const currentIdx = isCompleted
    ? STEPS.length - 1
    : Math.max(0, STEPS.findIndex((s) => s.key === status));
  const progressPct = isCompleted ? 100 : (currentIdx / (STEPS.length - 1)) * 100;

  return (
    <div className="pt-2">
      {/* Desktop Progress Track */}
      <div className="hidden sm:block relative">
        {/* Track background & active fill */}
        <div className="absolute top-3.5 left-[10%] right-[10%] h-0.5 bg-stone-200 dark:bg-white/10 rounded-full" />
        <div
          className="absolute top-3.5 left-[10%] h-0.5 bg-gradient-to-r from-[#FF5C33] to-[#EC4899] rounded-full transition-all duration-500"
          style={{ width: `${progressPct * 0.8}%` }}
        />

        <div className="grid grid-cols-4 relative z-10">
          {STEPS.map((step, idx) => {
            const done = idx < currentIdx || isCompleted;
            const active = !isCompleted && idx === currentIdx;
            return (
              <div key={step.key} className="flex flex-col items-center text-center gap-2">
                <div
                  className={cn(
                    "w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-all",
                    done
                      ? "bg-[#FF5C33] text-white shadow-sm"
                      : active
                      ? "bg-gradient-to-br from-[#FF5C33] to-[#EC4899] text-white ring-4 ring-[#FF5C33]/15 shadow-md"
                      : "bg-white dark:bg-[#0E1219] border-2 border-stone-300 dark:border-white/15 text-slate-400 dark:text-zinc-500"
                  )}
                >
                  {done ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : active ? (
                    <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                  ) : (
                    <span>{idx + 1}</span>
                  )}
                </div>
                <p
                  className={cn(
                    "text-xs font-semibold",
                    done || active
                      ? "text-slate-900 dark:text-white"
                      : "text-slate-400 dark:text-zinc-500"
                  )}
                >
                  {step.label}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Mobile Compact Step Track */}
      <div className="sm:hidden flex items-center justify-between gap-2 px-1">
        {STEPS.map((step, idx) => {
          const done = idx < currentIdx || isCompleted;
          const active = !isCompleted && idx === currentIdx;
          return (
            <div key={step.key} className="flex-1 flex flex-col items-center text-center gap-1.5">
              <div
                className={cn(
                  "w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold",
                  done
                    ? "bg-[#FF5C33] text-white"
                    : active
                    ? "bg-gradient-to-br from-[#FF5C33] to-[#EC4899] text-white ring-4 ring-[#FF5C33]/15"
                    : "bg-stone-200 dark:bg-white/10 text-slate-500 dark:text-zinc-400"
                )}
              >
                {done ? <Check className="w-3 h-3" /> : idx + 1}
              </div>
              <span
                className={cn(
                  "text-[11px] font-semibold leading-tight",
                  done || active ? "text-slate-900 dark:text-white" : "text-slate-400 dark:text-zinc-500"
                )}
              >
                {step.label}
              </span>
            </div>
          );
        })}
      </div>

      {isCompleted && (
        <div className="mt-4 flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl bg-teal-500/10 border border-teal-500/20 text-teal-700 dark:text-teal-300 text-xs font-medium">
          <CheckCircle2 className="w-4 h-4 text-teal-500 shrink-0" />
          <span>Trip complete — we hope you had an amazing time!</span>
        </div>
      )}
    </div>
  );
});
