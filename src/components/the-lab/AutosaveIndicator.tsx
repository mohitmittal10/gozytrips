"use client";

import React from "react";
import { cn } from "@/lib/utils";
import { useLabStore } from "@/store/the-lab/labStore";
import type { AutosaveStatus } from "@/store/the-lab/types";

export type { AutosaveStatus };

interface AutosaveIndicatorProps {
  status?: AutosaveStatus;
  isSaving?: boolean;
  isDirty?: boolean;
  onRetry?: () => void;
  className?: string;
}

export const AutosaveIndicator = React.memo(function AutosaveIndicator({
  status,
  isSaving,
  isDirty,
  className,
}: AutosaveIndicatorProps) {
  const storeAutosaveStatus = useLabStore((state) => state.autosaveStatus);

  // Determine effective state from props or Zustand store
  let currentStatus: AutosaveStatus = status || storeAutosaveStatus || "saved";
  if (isSaving) {
    currentStatus = "saving";
  } else if (isDirty && currentStatus === "saved") {
    currentStatus = "saving";
  }

  if (currentStatus !== "saving") {
    return null;
  }

  return (
    <div
      className={cn(
        "inline-flex items-center justify-center w-9 h-9 rounded-xl border border-slate-300/60 dark:border-white/10 bg-slate-300/40 dark:bg-white/5 backdrop-blur-xl shadow-sm select-none transition-all duration-300",
        className
      )}
      role="status"
      aria-live="polite"
      aria-label="Saving changes"
      title="Saving changes..."
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className="w-4 h-4 animate-spin shrink-0"
        aria-hidden="true"
      >
        <circle
          cx="12"
          cy="12"
          r="9"
          stroke="currentColor"
          strokeWidth="2.5"
          className="text-slate-400/35 dark:text-white/15"
        />
        <circle
          cx="12"
          cy="12"
          r="9"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeDasharray="20 57"
          className="text-primary"
        />
      </svg>
    </div>
  );
});
