"use client";

import type { TravelItineraryOutput } from "@/ai/flows/generate-travel-itinerary";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { Trash2, Plus, Minus, Sparkles, Camera, Users, Building2, Utensils, Clock, GripVertical, Pencil, Check, X, ChevronDown, ChevronsUpDown } from "@/components/icons";
import { uploadItineraryPhoto } from "@/lib/upload-itinerary-photo";
import React, { useState, useCallback, useContext, useEffect, useRef, useMemo } from "react";
import { CustomTabs } from "@/components/ui/custom-tabs";
import { ItineraryContext } from "@/contexts/itinerary-context";
import { getCurrencySymbol } from "@/lib/utils/currency";
import { renderFormattedText, stripLeadingActivityTimestamp } from "./pdf/utils";
import { useAuth } from "@/contexts/auth-context";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import UniqueLoading from "@/components/ui/morph-loading";
import { regenerateItineraryDay } from "@/ai/flows/generate-travel-itinerary";
import {
  containsTransitNoise,
  pickVerifiedImageFromSelection,
  sanitizePhotoSearchTerm,
  stripTransitFromDescription,
} from "@/lib/photo-search-sanitizer";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragOverlay,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";

import { InlineEdit } from "@/components/ui/inline-edit";
import { useItineraryDnd } from "@/hooks/use-itinerary-dnd";
import { cleanHtmlToBulletText } from "@/lib/sanitize-itinerary-html";

import { PhotoSelectDialog } from "@/components/itinerary/PhotoSelectDialog";
import { fetchVerifiedItineraryStopImages } from "@/ai/flows/fetch-itinerary-images";
import {
  parseTimelineDetails,
  parseInlineBold,
  countCollapsibleItems,
  decodeHtmlEntities,
} from "@/lib/utils/timeline-details";

// ── Types ──────────────────────────────────────────────────────────────────────

export type DayData = TravelItineraryOutput["itinerary"][number] & { 
  imageUrl?: string;
  imageLoading?: boolean;
  imageStatus?: string;
  imageConfidence?: string | null;
  imageScore?: number | null;
  imageAttribution?: { creator: string; licence: string; licence_url: string; credit_text: string } | null;
  imageCandidates?: Array<{ url: string; thumbnail_url: string; score: number; confidence: string; commons_title: string; attribution?: any }>;
};
export type TimelineStep = DayData["timeline"][number] & { imageUrl?: string };

type ItineraryTimelineProps = {
  itinerary: DayData[];
  isLoading?: boolean;
  showDecorations?: boolean;
  editable?: boolean;
  onItineraryChange?: (itinerary: TravelItineraryOutput["itinerary"]) => void;
  onEditingChange?: (editing: boolean) => void;
  showTimestamps?: boolean;
  currency?: string;
  destinations?: string;
  adultPax?: number;
  childPax?: number;
  infantPax?: number;
  onPaxChange?: (pax: { adultPax: number; childPax: number; infantPax: number }) => void;
};

// ── Helpers ────────────────────────────────────────────────────────────────────

/** Generate a unique ID for drag-and-drop. Format: "day-{dayIndex}-step-{stepIndex}" */
const stepId = (dayIndex: number, stepIndex: number) =>
  `day-${dayIndex}-step-${stepIndex}`;

/** Parse a step ID back into day and step indices */
const parseStepId = (id: string): { dayIndex: number; stepIndex: number } | null => {
  const m = id.match(/^day-(\d+)-step-(\d+)$/);
  if (!m) return null;
  return { dayIndex: Number(m[1]), stepIndex: Number(m[2]) };
};

// ── Timeline Step Details (rich bullet & subpoint rendering) ─────────────────────

function renderRichInline(text: string) {
  const segments = parseInlineBold(text);
  return segments.map((seg, idx) =>
    seg.bold ? (
      <strong key={idx} className="font-semibold text-slate-900 dark:text-zinc-100">
        {seg.text}
      </strong>
    ) : (
      <span key={idx}>{seg.text}</span>
    )
  );
}

function parseNoteSubpoint(sub: string): string | null {
  const parenMatch = sub.match(/^\(\s*Note:\s*([\s\S]+?)\s*\)$/i);
  if (parenMatch) return parenMatch[1].trim();
  const prefixMatch = sub.match(/^Note:\s*([\s\S]+)$/i);
  if (prefixMatch) return prefixMatch[1].trim();
  return null;
}

export function TimelineStepDetails({
  details,
  showSubpoints = true,
}: {
  details: string;
  showSubpoints?: boolean;
}) {
  const blocks = useMemo(() => parseTimelineDetails(details), [details]);
  if (blocks.length === 0) return null;

  if (blocks.length === 1 && blocks[0].type === 'plain') {
    return (
      <p className="text-[12.5px] sm:text-[13px] leading-[1.65] text-slate-700 dark:text-zinc-300 font-normal whitespace-pre-line m-0">
        {renderRichInline(blocks[0].text)}
      </p>
    );
  }

  const hasAnyNestedSubpoints = blocks.some(
    (b) => b.type === 'group' && b.subpoints.length > 0
  );
  const visibleBlocks =
    !showSubpoints && !hasAnyNestedSubpoints && blocks.length > 1
      ? blocks.slice(0, 1)
      : blocks;

  return (
    <div className="space-y-3">
      {visibleBlocks.map((block, blockIdx) => {
        if (block.type === 'plain') {
          return (
            <p
              key={blockIdx}
              className="text-[12.5px] sm:text-[13px] leading-[1.6] text-slate-700 dark:text-zinc-300 font-normal m-0"
            >
              {renderRichInline(block.text)}
            </p>
          );
        }

        const hasParent = Boolean(block.heading || block.text);
        const shouldRenderSubpoints = block.subpoints.length > 0 && showSubpoints;

        return (
          <div key={blockIdx} className="group/group">
            {hasParent && (
              <div className="flex items-start gap-2.5">
                <span
                  aria-hidden="true"
                  className="mt-[7px] w-1.5 h-1.5 rounded-full bg-slate-400 dark:bg-zinc-500 flex-shrink-0"
                />
                <div className="flex-1 min-w-0 text-[12.5px] sm:text-[13px] leading-[1.55]">
                  {block.heading && !block.text && (
                    <span className="font-semibold text-slate-900 dark:text-zinc-100 tracking-[-0.01em]">
                      {block.heading}
                    </span>
                  )}
                  {block.heading && block.text && (
                    <span className="text-slate-700 dark:text-zinc-200">
                      <strong className="font-semibold text-slate-900 dark:text-white">
                        {block.heading}:
                      </strong>{' '}
                      {renderRichInline(block.text)}
                    </span>
                  )}
                  {!block.heading && block.text && (
                    <span className="font-medium text-slate-800 dark:text-zinc-100">
                      {renderRichInline(block.text)}
                    </span>
                  )}
                </div>
              </div>
            )}

            {shouldRenderSubpoints && (
              <ul
                className={cn(
                  "list-none flex flex-col gap-1.5",
                  hasParent ? "pl-5 mt-1.5" : "pl-0 mt-0"
                )}
              >
                {block.subpoints.map((sub, subIdx) => {
                  const noteBody = parseNoteSubpoint(sub);
                  if (noteBody) {
                    return (
                      <li
                        key={subIdx}
                        className="block rounded-lg bg-amber-500/[0.07] dark:bg-amber-400/[0.06] border border-amber-500/20 dark:border-amber-400/15 px-2.5 py-1.5 text-[12px] leading-[1.55] text-amber-900 dark:text-amber-200/90"
                      >
                        <span className="font-semibold text-amber-700 dark:text-amber-300 mr-1">
                          Note:
                        </span>
                        {renderRichInline(noteBody)}
                      </li>
                    );
                  }

                  return (
                    <li
                      key={subIdx}
                      className="flex items-start gap-2 text-[12.5px] leading-[1.6] text-slate-600 dark:text-zinc-300/95"
                    >
                      <span
                        aria-hidden="true"
                        className="text-slate-400 dark:text-zinc-500 select-none flex-shrink-0 leading-[1.6]"
                      >
                        –
                      </span>
                      <span className="flex-1 min-w-0 block">{renderRichInline(sub)}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ── Sortable Activity Item ─────────────────────────────────────────────────────

function SortableActivity({
  id,
  stepIndex,
  isLast = false,
  step,
  isEditable,
  onUpdateStep,
  onDeleteStep,
  onEditingChange,
  showTimestamps,
  defaultSubpointsExpanded = true,
  subpointsResetKey = 0,
}: {
  id: string;
  stepIndex: number;
  isLast?: boolean;
  step: TimelineStep;
  isEditable: boolean;
  onUpdateStep: (field: keyof TimelineStep, value: string | number | undefined) => void;
  onDeleteStep: () => void;
  onEditingChange?: (editing: boolean) => void;
  showTimestamps?: boolean;
  currencySymbol?: string;
  defaultSubpointsExpanded?: boolean;
  subpointsResetKey?: number;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id, disabled: !isEditable });

  const [isEditingTime, setIsEditingTime] = useState(false);
  const [timeDraft, setTimeDraft] = useState(decodeHtmlEntities(step.time) || "");
  const timeInputRef = useRef<HTMLInputElement>(null);

  const [isEditingDetails, setIsEditingDetails] = useState(false);
  const [detailsDraft, setDetailsDraft] = useState(() => cleanHtmlToBulletText(step.details));
  const detailsTextareaRef = useRef<HTMLTextAreaElement>(null);
  const detailsEditorRef = useRef<HTMLDivElement>(null);

  const [isSubpointsOpen, setIsSubpointsOpen] = useState(defaultSubpointsExpanded);

  useEffect(() => {
    setIsSubpointsOpen(defaultSubpointsExpanded);
  }, [defaultSubpointsExpanded, subpointsResetKey]);

  const collapsibleCount = useMemo(
    () => countCollapsibleItems(parseTimelineDetails(step.details)),
    [step.details]
  );

  useEffect(() => {
    if (!isEditable) {
      setIsEditingTime(false);
      setIsEditingDetails(false);
    }
  }, [isEditable]);

  useEffect(() => {
    if (!isEditingTime) setTimeDraft(decodeHtmlEntities(step.time) || "");
  }, [step.time, isEditingTime]);

  useEffect(() => {
    if (!isEditingDetails) setDetailsDraft(cleanHtmlToBulletText(step.details));
  }, [step.details, isEditingDetails]);

  useEffect(() => {
    if (isEditingTime && timeInputRef.current) {
      timeInputRef.current.focus();
      timeInputRef.current.select();
    }
  }, [isEditingTime]);

  useEffect(() => {
    if (isEditingDetails && detailsTextareaRef.current) {
      detailsTextareaRef.current.focus();
    }
  }, [isEditingDetails]);

  const commitTime = () => {
    const trimmed = timeDraft.trim();
    if (trimmed && trimmed !== (step.time || "").trim()) {
      onUpdateStep("time", trimmed);
    } else {
      setTimeDraft(step.time || "");
    }
    setIsEditingTime(false);
  };

  const cancelTime = () => {
    setTimeDraft(step.time || "");
    setIsEditingTime(false);
  };

  const commitDetails = () => {
    const cleaned = cleanHtmlToBulletText(detailsDraft).trim();
    const current = cleanHtmlToBulletText(step.details).trim();
    if (cleaned && cleaned !== current) {
      onUpdateStep("details", cleaned);
    } else {
      setDetailsDraft(cleanHtmlToBulletText(step.details));
    }
    setIsEditingDetails(false);
  };

  const cancelDetails = () => {
    setDetailsDraft(cleanHtmlToBulletText(step.details));
    setIsEditingDetails(false);
  };

  const insertMarker = (marker: "• " | "  - ") => {
    const textarea = detailsTextareaRef.current;
    if (!textarea) {
      setDetailsDraft((prev) => (prev ? `${prev.trimEnd()}\n${marker}` : marker));
      return;
    }
    const start = textarea.selectionStart ?? detailsDraft.length;
    const end = textarea.selectionEnd ?? detailsDraft.length;
    const before = detailsDraft.slice(0, start);
    const after = detailsDraft.slice(end);
    const needsNewline = before.length > 0 && !before.endsWith("\n");
    const insertion = `${needsNewline ? "\n" : ""}${marker}`;
    const next = before + insertion + after;
    setDetailsDraft(next);
    const caret = before.length + insertion.length;
    requestAnimationFrame(() => {
      if (detailsTextareaRef.current) {
        detailsTextareaRef.current.focus();
        detailsTextareaRef.current.setSelectionRange(caret, caret);
      }
    });
  };

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
  };

  const displayTime = decodeHtmlEntities(step.time).trim();
  const showHeaderStrip = showTimestamps !== false || isEditable || collapsibleCount > 0;
  const lineCount = (detailsDraft.match(/\n/g)?.length ?? 0) + 1;

  return (
    <div ref={setNodeRef} style={style} className="relative group/step">
      {/* Activity card */}
      <div
        className={cn(
          "rounded-xl overflow-hidden transition-all duration-200",
          "bg-white/75 dark:bg-white/[0.025]",
          "border border-slate-200/80 dark:border-white/[0.06]",
          "hover:border-slate-300 dark:hover:border-white/[0.12] hover:bg-white/95 dark:hover:bg-white/[0.04]",
          "shadow-[0_1px_2px_rgba(0,0,0,0.03)] dark:shadow-none",
          isEditingDetails && "ring-1 ring-primary/40 border-primary/40 bg-white dark:bg-white/[0.04]"
        )}
      >
          {/* Timestamp & step controls header */}
          {showHeaderStrip && (
            <div className="px-3.5 py-2 sm:px-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/60 dark:border-white/[0.05] bg-slate-100/55 dark:bg-white/[0.015]">
              <div className="flex items-center gap-2 min-w-0">
                {showTimestamps !== false ? (
                  isEditingTime && isEditable ? (
                    <div className="inline-flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-primary shrink-0" />
                      <input
                        ref={timeInputRef}
                        type="text"
                        value={timeDraft}
                        onChange={(e) => setTimeDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            commitTime();
                          } else if (e.key === "Escape") {
                            e.preventDefault();
                            cancelTime();
                          }
                        }}
                        onBlur={commitTime}
                        placeholder="e.g. 09:00 AM"
                        aria-label="Activity time"
                        className="h-7 w-36 sm:w-44 rounded-lg bg-white dark:bg-zinc-900 border border-primary/50 px-2.5 text-xs font-semibold tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary/30"
                      />
                    </div>
                  ) : isEditable ? (
                    <button
                      type="button"
                      onClick={() => {
                        onEditingChange?.(true);
                        setTimeDraft(displayTime);
                        setIsEditingTime(true);
                      }}
                      title="Click to edit time"
                      className={cn(
                        "group/time inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold tabular-nums tracking-tight transition-all cursor-pointer",
                        displayTime
                          ? "bg-primary/10 dark:bg-primary/15 text-primary border border-primary/20 dark:border-primary/25 hover:bg-primary/15 dark:hover:bg-primary/25 hover:border-primary/40"
                          : "bg-slate-200/70 dark:bg-white/5 text-slate-500 dark:text-zinc-400 border border-dashed border-slate-300 dark:border-white/15 hover:border-primary/40 hover:text-primary"
                      )}
                    >
                      <Clock className="w-3.5 h-3.5 shrink-0 text-primary/85" />
                      <span>{displayTime || "Add time"}</span>
                      <Pencil className="w-2.5 h-2.5 text-primary/60 opacity-100 md:opacity-0 md:group-hover/time:opacity-100 transition-opacity ml-0.5" />
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold tabular-nums tracking-tight bg-primary/10 dark:bg-primary/15 text-primary border border-primary/20 dark:border-primary/25">
                      <Clock className="w-3.5 h-3.5 shrink-0 text-primary/85" />
                      <span>{displayTime || "Flexible"}</span>
                    </span>
                  )
                ) : (
                  <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                    Activity {String(stepIndex + 1).padStart(2, "0")}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {collapsibleCount > 0 && !isEditingDetails && (
                  <button
                    type="button"
                    onClick={() => setIsSubpointsOpen((prev) => !prev)}
                    aria-expanded={isSubpointsOpen}
                    title={isSubpointsOpen ? "Hide subpoints" : "Expand subpoints"}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium text-slate-600 dark:text-zinc-300 bg-slate-200/70 dark:bg-white/[0.06] hover:bg-primary/10 hover:text-primary border border-slate-300/60 dark:border-white/[0.08] transition-colors cursor-pointer"
                  >
                    <ChevronDown
                      className={cn(
                        "w-3 h-3 transition-transform duration-200",
                        !isSubpointsOpen && "-rotate-90"
                      )}
                    />
                    <span>
                      {isSubpointsOpen
                        ? "Hide"
                        : `${collapsibleCount} ${collapsibleCount === 1 ? "subpoint" : "subpoints"}`}
                    </span>
                  </button>
                )}

                {showTimestamps !== false && (
                  <span className="hidden sm:inline-block text-[10px] font-mono font-medium text-slate-400 dark:text-zinc-500 tabular-nums mr-0.5">
                    #{String(stepIndex + 1).padStart(2, "0")}
                  </span>
                )}

                {isEditable && (
                  <>
                    {!isEditingDetails && (
                      <button
                        type="button"
                        onClick={() => {
                          onEditingChange?.(true);
                          setDetailsDraft(cleanHtmlToBulletText(step.details));
                          setIsEditingDetails(true);
                        }}
                        className="p-1 rounded-md text-slate-400 hover:text-primary hover:bg-primary/10 transition-colors opacity-70 group-hover/step:opacity-100 cursor-pointer"
                        title="Edit activity details"
                        aria-label="Edit activity details"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      className="p-1 rounded-md cursor-grab active:cursor-grabbing text-slate-400 hover:text-primary hover:bg-primary/10 transition-colors opacity-70 group-hover/step:opacity-100"
                      {...attributes}
                      {...listeners}
                      tabIndex={-1}
                      aria-label="Drag to reorder"
                      title="Drag to reorder"
                    >
                      <GripVertical className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={onDeleteStep}
                      className="p-1 rounded-md text-slate-400 hover:text-red-500 dark:hover:text-red-400 hover:bg-red-500/10 transition-colors opacity-70 group-hover/step:opacity-100 cursor-pointer"
                      title="Delete activity"
                      aria-label="Delete activity"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Structured details body */}
          <div className="px-3.5 py-3 sm:px-4 sm:py-3.5">
            {isEditable && isEditingDetails ? (
              <div
                ref={detailsEditorRef}
                className="space-y-2"
                onBlur={(e) => {
                  if (!detailsEditorRef.current?.contains(e.relatedTarget as Node)) {
                    commitDetails();
                  }
                }}
              >
                <textarea
                  ref={detailsTextareaRef}
                  value={detailsDraft}
                  onChange={(e) => setDetailsDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                      e.preventDefault();
                      commitDetails();
                    } else if (e.key === "Escape") {
                      e.preventDefault();
                      cancelDetails();
                    }
                  }}
                  rows={Math.min(12, Math.max(4, lineCount + 1))}
                  placeholder="• Highlights & Experience:&#10;  - Add key activity details..."
                  className="w-full rounded-lg bg-slate-50 dark:bg-zinc-900/90 border border-primary/35 px-3 py-2 text-[12.5px] leading-relaxed text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-primary/30 resize-y"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => insertMarker("• ")}
                      className="px-2 py-1 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-white/5 hover:bg-primary/10 hover:text-primary border border-slate-200 dark:border-white/10 text-slate-600 dark:text-zinc-300 transition-colors cursor-pointer"
                    >
                      + Point (•)
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => insertMarker("  - ")}
                      className="px-2 py-1 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-white/5 hover:bg-primary/10 hover:text-primary border border-slate-200 dark:border-white/10 text-slate-600 dark:text-zinc-300 transition-colors cursor-pointer"
                    >
                      + Sub-point (-)
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="hidden sm:inline text-[10px] text-slate-400 dark:text-zinc-500 mr-1">
                      Ctrl+Enter to save
                    </span>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={cancelDetails}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium text-slate-600 dark:text-zinc-400 hover:bg-slate-200/70 dark:hover:bg-white/10 transition-colors cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                      Cancel
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={commitDetails}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-primary text-white hover:bg-primary/90 transition-colors cursor-pointer"
                    >
                      <Check className="w-3 h-3" />
                      Save
                    </button>
                  </div>
                </div>
              </div>
            ) : isEditable ? (
              <div
                role="button"
                tabIndex={0}
                onClick={() => {
                  onEditingChange?.(true);
                  setDetailsDraft(cleanHtmlToBulletText(step.details));
                  setIsEditingDetails(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onEditingChange?.(true);
                    setDetailsDraft(cleanHtmlToBulletText(step.details));
                    setIsEditingDetails(true);
                  }
                }}
                title="Click to edit activity details"
                className="cursor-pointer rounded-lg -m-1.5 p-1.5 transition-colors hover:bg-slate-200/45 dark:hover:bg-white/[0.03] focus:outline-none focus:ring-2 focus:ring-primary/30"
              >
                <TimelineStepDetails details={step.details} showSubpoints={isSubpointsOpen} />
              </div>
            ) : (
              <TimelineStepDetails details={step.details} showSubpoints={isSubpointsOpen} />
            )}
          </div>
      </div>
    </div>
  );
}

// ── Activity Overlay (shown while dragging) ────────────────────────────────────

function ActivityOverlay({ step, showTimestamps }: { step: TimelineStep, showTimestamps?: boolean }) {
  const displayTime = decodeHtmlEntities(step.time).trim();
  return (
    <div className="bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md border border-primary/40 rounded-xl px-4 py-3 shadow-2xl max-w-md space-y-1.5">
      {showTimestamps !== false && displayTime && (
        <span className="inline-flex items-center gap-1.5 rounded-lg px-2 py-0.5 text-xs font-semibold tabular-nums bg-primary/15 text-primary border border-primary/25">
          <Clock className="w-3 h-3" />
          {displayTime}
        </span>
      )}
      <div className="text-slate-700 dark:text-zinc-300 text-xs line-clamp-2">
        {renderFormattedText(cleanHtmlToBulletText(step.details))}
      </div>
    </div>
  );
}

// ── Add Activity Button ────────────────────────────────────────────────────────

function AddActivityButton({ onClick }: { onClick: () => void }) {
  return (
    <div className="mt-3">
      <button
        type="button"
        onClick={onClick}
        className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border border-dashed border-primary/25 text-primary/65 hover:border-primary/50 hover:text-primary hover:bg-primary/5 transition-all text-xs font-semibold cursor-pointer"
      >
        <Plus className="w-4 h-4" />
        Add Activity
      </button>
    </div>
  );
}

// ── Skeleton ───────────────────────────────────────────────────────────────────

const ItineraryTimelineSkeleton = () => (
  <div className="space-y-6">
    {[...Array(3)].map((_, index) => (
      <Card key={index} className="glass-panel rounded-2xl animate-pulse">
        <CardHeader className="py-3 px-4 sm:px-6">
          <Skeleton className="h-5 w-1/4" />
        </CardHeader>
        <CardContent className="space-y-3 py-3 px-4 sm:px-6">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-3/4" />
        </CardContent>
      </Card>
    ))}
  </div>
);

// ── Main Component ─────────────────────────────────────────────────────────────

const ItineraryTimeline = ({
  itinerary,
  isLoading,
  showDecorations = true,
  editable = false,
  onItineraryChange,
  onEditingChange,
  showTimestamps = true,
  currency,
  destinations,
  adultPax,
  childPax,
  infantPax,
  onPaxChange,
}: ItineraryTimelineProps) => {
  const { toast } = useToast();

  const [regeneratingDayIndex, setRegeneratingDayIndex] = useState<number | null>(null);
  const [promptText, setPromptText] = useState("");
  const [isRegeneratingDay, setIsRegeneratingDay] = useState(false);
  const [allSubpointsExpanded, setAllSubpointsExpanded] = useState(true);
  const [subpointsResetKey, setSubpointsResetKey] = useState(0);

  const hasAnySubpoints = useMemo(
    () =>
      Array.isArray(itinerary) &&
      itinerary.some((day) =>
        day.timeline?.some((step) => countCollapsibleItems(parseTimelineDetails(step.details)) > 0)
      ),
    [itinerary]
  );

  const MAX_WORDS = 25;
  const getWordCount = (text: string) => {
    return text.trim().split(/\s+/).filter(Boolean).length;
  };
  const wordCount = getWordCount(promptText);
  const isOverLimit = wordCount > MAX_WORDS;

  const { agencySettings } = useAuth();
  const itineraryCtx = useContext(ItineraryContext);

  // Resolve current Pax composition (from props or ItineraryContext)
  const currentAdultPax = adultPax ?? itineraryCtx?.state.pricing.adultPax ?? 2;
  const currentChildPax = childPax ?? itineraryCtx?.state.pricing.childPax ?? 0;
  const currentInfantPax = infantPax ?? itineraryCtx?.state.pricing.infantPax ?? 0;

  const handlePaxUpdate = (field: "adultPax" | "childPax" | "infantPax", val: number) => {
    const newAdult = field === "adultPax" ? val : currentAdultPax;
    const newChild = field === "childPax" ? val : currentChildPax;
    const newInfant = field === "infantPax" ? val : currentInfantPax;

    if (itineraryCtx?.dispatch) {
      itineraryCtx.dispatch({
        type: "UPDATE_PRICING",
        payload: { adultPax: newAdult, childPax: newChild, infantPax: newInfant },
      });
    }
    if (onPaxChange) {
      onPaxChange({ adultPax: newAdult, childPax: newChild, infantPax: newInfant });
    }
  };
  
  // Resolve currency code
  const currencyCode = currency 
    || itineraryCtx?.state.pricing.currency 
    || (agencySettings as any)?.default_currency;

  const currencySymbol = getCurrencySymbol((currencyCode || "INR") as any);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  // ── Mutation helpers (all call onItineraryChange) ──

  const [photoPickerDayIndex, setPhotoPickerDayIndex] = useState<number | null>(null);
  const [uploadingDayIndex, setUploadingDayIndex] = useState<number | null>(null);
  const dayFileInputRefs = useRef<{ [key: number]: HTMLInputElement | null }>({});

  const handleDayPhotoUpload = async (dayIndex: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) return;
    if (file.size > 5 * 1024 * 1024) {
      toast({
        variant: "destructive",
        title: "Photo too large",
        description: "Photo must be under 5MB.",
      });
      return;
    }
    setUploadingDayIndex(dayIndex);
    try {
      const publicUrl = await uploadItineraryPhoto(file);
      
      // Wait for image to preload in browser before dismissing the loading state
      await new Promise<void>((resolve) => {
        const img = new Image();
        img.onload = () => resolve();
        img.onerror = () => resolve();
        img.src = publicUrl;
      });

      if (onEditingChange) onEditingChange(true);
      updateItinerary((days) => {
        days[dayIndex] = {
          ...days[dayIndex],
          imageUrl: publicUrl,
        };
        return days;
      });
      toast({
        title: "Photo updated",
        description: `Photo for Day ${itinerary[dayIndex].day} updated.`,
      });
    } catch (err) {
      console.error('[PhotoUpload] Failed to upload day photo:', err);
      toast({
        variant: "destructive",
        title: "Upload failed",
        description: "Could not upload photo. Please try again.",
      });
    } finally {
      setUploadingDayIndex(null);
      if (dayFileInputRefs.current[dayIndex]) {
        dayFileInputRefs.current[dayIndex]!.value = '';
      }
    }
  };

  const handleRegenerateDay = async () => {
    if (regeneratingDayIndex === null) return;
    setIsRegeneratingDay(true);
    try {
      const dayIndex = regeneratingDayIndex;
      const targetDay = itinerary[dayIndex];
      const otherDays = itinerary
        .filter((_, idx) => idx !== dayIndex)
        .map((day) => `Day ${day.day}: ${day.areaFocus} - ${day.timeline.map(t => t.details).join(', ')}`)
        .join('\n');

      const tripDestinations = destinations || itinerary[0]?.areaFocus || "Destination";

      const res = await regenerateItineraryDay({
        day: targetDay.day,
        destinations: tripDestinations,
        currentDayData: {
          day: targetDay.day,
          date: targetDay.date,
          areaFocus: targetDay.areaFocus,
          timeline: targetDay.timeline.map(step => ({
            time: step.time,
            details: step.details,
            cost: step.cost
          }))
        },
        prompt: promptText.trim(),
        otherDaysSummary: otherDays
      });

      if (!res.success) {
        toast({
          variant: "destructive",
          title: "Regeneration Failed",
          description: res.error,
        });
        return;
      }

      const result = res.data;

      // Fetch verified site photo for newly regenerated day
      let newImageUrl: string | undefined = undefined;
      let imageResultMeta: Record<string, any> = {};
      try {
        const cleanCity =
          result.stayCity && !containsTransitNoise(result.stayCity)
            ? result.stayCity
            : tripDestinations;
        const cleanAreaFocus =
          sanitizePhotoSearchTerm(result.areaFocus, cleanCity) || cleanCity;
        const searchTerm = sanitizePhotoSearchTerm(
          result.imageSearchTerm || result.areaFocus,
          cleanCity
        );
        const [imgRes] = await fetchVerifiedItineraryStopImages([{
          destination_name: tripDestinations || cleanAreaFocus,
          attraction_name: searchTerm || cleanAreaFocus,
          stop_name: cleanAreaFocus,
          stop_description:
            stripTransitFromDescription(
              result.timeline?.map((t: any) => t.details).join("; ") || ""
            ).slice(0, 600) || null,
          city: cleanCity || cleanAreaFocus,
          force_refresh: true,
        }]);
        const picked = pickVerifiedImageFromSelection(imgRes, targetDay.imageUrl);
        if (picked.url) {
          newImageUrl = picked.url;
        }
        if (imgRes) {
          imageResultMeta = {
            imageStatus: imgRes.status,
            imageConfidence: picked.confidence,
            imageScore: picked.score,
            imageAttribution: picked.attribution,
          };
        }
      } catch (imgErr) {
        console.warn('[handleRegenerateDay] Failed to fetch image for regenerated day:', imgErr);
      }

      updateItinerary((days) => {
        days[dayIndex] = {
          ...days[dayIndex],
          areaFocus: result.areaFocus,
          timeline: result.timeline,
          imageUrl: newImageUrl || targetDay.imageUrl,
          ...imageResultMeta,
        };
        return days;
      });

      toast({
        title: "Day Regenerated",
        description: `Day ${targetDay.day} regenerated successfully.`,
      });

      setRegeneratingDayIndex(null);
    } catch (err: any) {
      console.error("Day regeneration error:", err);
      toast({
        variant: "destructive",
        title: "Regeneration Failed",
        description: err?.message || "Something went wrong while regenerating the day.",
      });
    } finally {
      setIsRegeneratingDay(false);
    }
  };

  const updateItinerary = useCallback(
    (updater: (days: DayData[]) => DayData[]) => {
      if (!onItineraryChange) return;
      const updated = updater(JSON.parse(JSON.stringify(itinerary)));
      onItineraryChange(updated);
    },
    [itinerary, onItineraryChange]
  );

  // Stable ref so toast action closures always call the *latest* updateItinerary
  // (avoids stale-closure double-add bug when undoing delete from a toast)
  const updateItineraryRef = useRef(updateItinerary);
  useEffect(() => { updateItineraryRef.current = updateItinerary; }, [updateItinerary]);

  const {
    activeStepId,
    findStepByDragId,
    handleDragStart,
    handleDragOver,
    handleDragEnd,
  } = useItineraryDnd({
    itinerary,
    updateItinerary,
    onEditingChange,
    parseStepId,
  });

  const updateStep = (dayIndex: number, stepIndex: number, field: keyof TimelineStep, value: string | number | undefined) => {
    if (onEditingChange) onEditingChange(true);
    updateItinerary((days) => {
      days[dayIndex].timeline[stepIndex] = {
        ...days[dayIndex].timeline[stepIndex],
        [field]: value,
      };
      return days;
    });
  };

  const deleteStep = (dayIndex: number, stepIndex: number) => {
    const deleted = itinerary[dayIndex].timeline[stepIndex];
    if (onEditingChange) onEditingChange(true);
    updateItinerary((days) => {
      days[dayIndex].timeline.splice(stepIndex, 1);
      return days;
    });
    toast({
      title: "Activity removed",
      description: `"${deleted.time}" was deleted.`,
      action: (
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            // Use stable ref to avoid stale closure using pre-deletion itinerary
            updateItineraryRef.current((days) => {
              days[dayIndex].timeline.splice(stepIndex, 0, deleted);
              return days;
            });
          }}
        >
          Undo
        </Button>
      ),
    });
  };

  const addStep = (dayIndex: number, insertAt?: number) => {
    if (onEditingChange) onEditingChange(true);
    updateItinerary((days) => {
      const newStep: TimelineStep = { time: "12:00 PM", details: "New activity — click to edit" };
      const idx = insertAt ?? days[dayIndex].timeline.length;
      days[dayIndex].timeline.splice(idx, 0, newStep);
      return days;
    });
  };

  const updateDayField = (dayIndex: number, field: "areaFocus" | "date" | "stayCity" | "meals", value: string) => {
    if (onEditingChange) onEditingChange(true);
    updateItinerary((days) => {
      (days[dayIndex] as Record<string, unknown>)[field] = value;
      return days;
    });
  };


  const addDay = () => {
    if (onEditingChange) onEditingChange(true);
    updateItinerary((days) => {
      const lastDay = days[days.length - 1];
      const newDay: DayData = {
        day: days.length + 1,
        date: `Day ${days.length + 1}`,
        areaFocus: "New Area — click to edit",
        stayCity: "",
        meals: "",
        imageSearchTerm: "",
        timeline: [{ time: "9:00 AM", details: "First activity — click to edit" }],
      };
      days.push(newDay);
      return days;
    });
  };

  const deleteDay = (dayIndex: number) => {
    if (itinerary.length <= 1) return;
    if (onEditingChange) onEditingChange(true);
    const deleted = itinerary[dayIndex];
    updateItinerary((days) => {
      days.splice(dayIndex, 1);
      // Re-number remaining days
      days.forEach((d, i) => { d.day = i + 1; });
      return days;
    });
    toast({
      title: "Day removed",
      description: `Day ${deleted.day} — ${deleted.areaFocus} was deleted.`,
      action: (
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            // Use stable ref to avoid stale closure using pre-deletion itinerary
            updateItineraryRef.current((days) => {
              days.splice(dayIndex, 0, deleted);
              days.forEach((d, i) => { d.day = i + 1; });
              return days;
            });
          }}
        >
          Undo
        </Button>
      ),
    });
  };

  // ── Render ──

  if (isLoading) return <ItineraryTimelineSkeleton />;
  if (!itinerary || itinerary.length === 0) return null;

  const activeStep = activeStepId ? findStepByDragId(activeStepId) : null;

  // Collect all sortable IDs for the DndContext
  const allSortableIds = itinerary.flatMap((day, dayIdx) =>
    day.timeline.map((_, stepIdx) => stepId(dayIdx, stepIdx))
  );

  return (
    <div className="relative w-full max-w-5xl mx-auto py-4">
      {/* Travelers / Pax Configuration Header */}
      <div className="mb-6 p-4 sm:p-5 rounded-2xl bg-white/[0.03] backdrop-blur-xl shadow-2xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="p-2.5 rounded-xl bg-primary/10 text-primary shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white tracking-wide">
                  Travelers &amp; Pax Composition
                </h3>
                <span className="text-[11px] font-semibold bg-primary/15 text-primary px-2.5 py-0.5 rounded-full font-mono">
                  Total: {currentAdultPax + currentChildPax + currentInfantPax} Pax
                </span>
              </div>
              <p className="text-xs text-foreground/50 mt-0.5">Configure adult, child, and infant counts for this itinerary</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full lg:w-auto">
            {/* Adults */}
            <div className="space-y-1.5">
              <div className="flex items-baseline justify-between px-0.5">
                <label className="text-[10px] uppercase font-bold tracking-wider text-foreground/50">Adults</label>
                <span className="text-[9px] text-foreground/30 font-medium">12+ yrs</span>
              </div>
              <div className="flex items-center justify-between bg-slate-200/50 dark:bg-black/30 rounded-xl p-1 shadow-inner">
                <button
                  type="button"
                  onClick={() => handlePaxUpdate("adultPax", Math.max(1, currentAdultPax - 1))}
                  disabled={currentAdultPax <= 1}
                  className="w-7 h-7 flex items-center justify-center rounded-lg bg-slate-100/50 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 active:scale-95 text-slate-700 dark:text-white/80 hover:text-slate-900 dark:hover:text-white transition-all disabled:opacity-20 disabled:cursor-not-allowed cursor-pointer"
                  aria-label="Decrease Adults"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <input
                  type="number"
                  min={1}
                  value={currentAdultPax}
                  onChange={(e) => handlePaxUpdate("adultPax", Math.max(1, Number(e.target.value)))}
                  className="w-8 text-center font-mono font-bold text-xs text-slate-900 dark:text-white bg-transparent focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
                <button
                  type="button"
                  onClick={() => handlePaxUpdate("adultPax", currentAdultPax + 1)}
                  className="w-7 h-7 flex items-center justify-center rounded-lg bg-slate-100/50 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 active:scale-95 text-slate-700 dark:text-white/80 hover:text-slate-900 dark:hover:text-white transition-all cursor-pointer"
                  aria-label="Increase Adults"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Children */}
            <div className="space-y-1.5">
              <div className="flex items-baseline justify-between px-0.5">
                <label className="text-[10px] uppercase font-bold tracking-wider text-foreground/50">Children</label>
                <span className="text-[9px] text-foreground/30 font-medium">2-11 yrs</span>
              </div>
              <div className="flex items-center justify-between bg-slate-200/50 dark:bg-black/30 rounded-xl p-1 shadow-inner">
                <button
                  type="button"
                  onClick={() => handlePaxUpdate("childPax", Math.max(0, currentChildPax - 1))}
                  disabled={currentChildPax <= 0}
                  className="w-7 h-7 flex items-center justify-center rounded-lg bg-slate-100/50 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 active:scale-95 text-slate-700 dark:text-white/80 hover:text-slate-900 dark:hover:text-white transition-all disabled:opacity-20 disabled:cursor-not-allowed cursor-pointer"
                  aria-label="Decrease Children"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <input
                  type="number"
                  min={0}
                  value={currentChildPax}
                  onChange={(e) => handlePaxUpdate("childPax", Math.max(0, Number(e.target.value)))}
                  className="w-8 text-center font-mono font-bold text-xs text-slate-900 dark:text-white bg-transparent focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
                <button
                  type="button"
                  onClick={() => handlePaxUpdate("childPax", currentChildPax + 1)}
                  className="w-7 h-7 flex items-center justify-center rounded-lg bg-slate-100/50 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 active:scale-95 text-slate-700 dark:text-white/80 hover:text-slate-900 dark:hover:text-white transition-all cursor-pointer"
                  aria-label="Increase Children"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Infants */}
            <div className="space-y-1.5">
              <div className="flex items-baseline justify-between px-0.5">
                <label className="text-[10px] uppercase font-bold tracking-wider text-foreground/50">Infants</label>
                <span className="text-[9px] text-foreground/30 font-medium">0-23 mos</span>
              </div>
              <div className="flex items-center justify-between bg-slate-200/50 dark:bg-black/30 rounded-xl p-1 shadow-inner">
                <button
                  type="button"
                  onClick={() => handlePaxUpdate("infantPax", Math.max(0, currentInfantPax - 1))}
                  disabled={currentInfantPax <= 0}
                  className="w-7 h-7 flex items-center justify-center rounded-lg bg-slate-100/50 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 active:scale-95 text-slate-700 dark:text-white/80 hover:text-slate-900 dark:hover:text-white transition-all disabled:opacity-20 disabled:cursor-not-allowed cursor-pointer"
                  aria-label="Decrease Infants"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <input
                  type="number"
                  min={0}
                  value={currentInfantPax}
                  onChange={(e) => handlePaxUpdate("infantPax", Math.max(0, Number(e.target.value)))}
                  className="w-8 text-center font-mono font-bold text-xs text-slate-900 dark:text-white bg-transparent focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
                <button
                  type="button"
                  onClick={() => handlePaxUpdate("infantPax", currentInfantPax + 1)}
                  className="w-7 h-7 flex items-center justify-center rounded-lg bg-slate-100/50 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 active:scale-95 text-slate-700 dark:text-white/80 hover:text-slate-900 dark:hover:text-white transition-all cursor-pointer"
                  aria-label="Increase Infants"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Horizontal Day Selector */}
      <div className="flex gap-3 overflow-x-auto pb-6 mb-8 mt-2 snap-x">
        {itinerary.map((day, dIdx) => (
          <button
            key={dIdx}
            onClick={() => {
              document.getElementById(`day-container-${dIdx}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            className="flex-shrink-0 liquid-glass p-2.5 sm:p-3 rounded-2xl w-48 text-left transition-all group hover:border-primary/40 focus:outline-none focus:ring-2 focus:ring-primary/50 snap-start flex items-center gap-3 border border-slate-300/60 dark:border-white/5 bg-slate-50/50 dark:bg-white/[0.02] hover:bg-white/[0.05]"
          >
            <div className="w-11 h-11 rounded-xl overflow-hidden flex-shrink-0 bg-zinc-900/60 border border-slate-300/60 dark:border-white/10 relative flex items-center justify-center">
              {day.imageLoading ? (
                <Skeleton className="absolute inset-0 w-full h-full rounded-xl" />
              ) : day.imageUrl ? (
                <img
                  className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500 brightness-[0.85]"
                  src={day.imageUrl}
                  alt={`Day ${dIdx + 1}`}
                  decoding="async"
                  title={(day as any).imageAttribution?.credit_text || undefined}
                />
              ) : (
                <Camera className="w-4 h-4 text-slate-400 dark:text-zinc-500" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-semibold text-primary uppercase tracking-wider mb-0.5 transition-colors">
                Day {String(dIdx + 1).padStart(2, '0')}
              </p>
              <p className="text-xs font-medium text-slate-800 dark:text-white/90 truncate">
                {decodeHtmlEntities(day.areaFocus)}
              </p>
            </div>
          </button>
        ))}
        {editable && (
          <button
            onClick={addDay}
            className="flex-shrink-0 p-3 rounded-2xl w-36 text-left transition-all border-2 border-dashed border-slate-300/60 dark:border-white/10 hover:border-primary/40 hover:bg-slate-100/50 dark:bg-white/5 flex items-center justify-center gap-2 text-zinc-500 hover:text-primary snap-start"
          >
            <Plus className="w-5 h-5" />
            <span className="text-xs font-semibold uppercase tracking-wider">Add Day</span>
          </button>
        )}
      </div>

      {hasAnySubpoints && (
        <div className="flex items-center justify-end mb-4">
          <button
            type="button"
            onClick={() => {
              setAllSubpointsExpanded((prev) => !prev);
              setSubpointsResetKey((k) => k + 1);
            }}
            aria-expanded={allSubpointsExpanded}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-white/80 dark:bg-white/[0.04] hover:bg-primary/10 text-slate-700 dark:text-zinc-200 hover:text-primary border border-slate-300/60 dark:border-white/10 transition-all cursor-pointer shadow-sm"
          >
            <ChevronsUpDown className="w-3.5 h-3.5 text-primary" />
            <span>{allSubpointsExpanded ? "Hide All Subpoints" : "Expand All Subpoints"}</span>
          </button>
        </div>
      )}

      {editable && (
        <div className="mb-6 px-4 py-3 rounded-xl border border-primary/20 bg-primary/5 text-slate-900 dark:text-zinc-300 text-xs sm:text-sm flex items-center gap-2.5 animate-in fade-in duration-300">
          <span className="flex h-2 w-2 relative shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-primary"></span>
          </span>
          <span>
            <strong className="text-primary font-semibold">Edit Mode Active:</strong> Click directly on any day title, activity details, or time to edit them inline. Drag cards to reorder. All changes are saved automatically.
          </span>
        </div>
      )}

      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
      >
        <div className="space-y-6">
          {itinerary.map((day, dayIndex) => {
            const dayStepIds = day.timeline.map((_, stepIdx) => stepId(dayIndex, stepIdx));
            return (
              <div
                id={`day-container-${dayIndex}`}
                key={`day-${dayIndex}`}
                className={cn(
                  "relative flex items-start gap-6 sm:gap-12",
                  dayIndex % 2 === 0 ? "sm:flex-row" : "sm:flex-row-reverse"
                )}
              >

                <div className="flex-1 min-w-0">
                  <Card className={cn(
                    "glass-panel rounded-2xl overflow-hidden transition-all shadow-xl border border-slate-300/60 dark:border-white/5",
                    editable && "ring-1 ring-primary/20"
                  )}>
                    <CardHeader className="bg-obsidian-dark/40 py-4 px-4 sm:px-6">
                      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                        {/* Photo and Heading Group */}
                        <div className="flex items-center gap-4 w-full sm:w-auto">
                          {/* Day Photo */}
                          <div className="w-24 h-24 sm:w-32 sm:h-24 rounded-2xl overflow-hidden bg-zinc-900/60 border border-slate-300/60 dark:border-white/10 flex-shrink-0 relative group/dayphoto shadow-md flex items-center justify-center">
                            {day.imageLoading ? (
                              <div className="w-full h-full relative flex items-center justify-center">
                                <Skeleton className="absolute inset-0 w-full h-full rounded-2xl" />
                                <div className="relative z-10 flex flex-col items-center gap-1">
                                  <div className="w-4 h-4 border-2 border-primary/60 border-t-transparent rounded-full animate-spin" />
                                </div>
                              </div>
                            ) : day.imageUrl ? (
                              <img
                                className="w-full h-full object-cover group-hover/dayphoto:scale-105 transition-transform duration-500 brightness-[0.85]"
                                src={day.imageUrl}
                                alt={`Day ${day.day} - ${day.areaFocus}`}
                                decoding="async"
                                title={(day as any).imageAttribution?.credit_text || undefined}
                              />
                            ) : (
                              <div className="flex flex-col items-center justify-center gap-1 text-center px-2">
                                <Camera className="w-5 h-5 text-slate-400 dark:text-zinc-500" />
                                <span className="text-[9px] font-medium text-slate-400 dark:text-zinc-500 leading-tight">
                                  No verified photo
                                </span>
                              </div>
                            )}
                            {editable && (
                              <>
                                <input
                                  ref={(el) => { dayFileInputRefs.current[dayIndex] = el; }}
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={(e) => handleDayPhotoUpload(dayIndex, e)}
                                />
                                <button
                                  type="button"
                                  onClick={(e) => { e.stopPropagation(); setPhotoPickerDayIndex(dayIndex); }}
                                  disabled={uploadingDayIndex === dayIndex}
                                  title="Upload custom photo for this day"
                                  className={cn(
                                    "absolute inset-0 flex flex-col items-center justify-center transition-all duration-200 cursor-pointer",
                                    uploadingDayIndex === dayIndex
                                      ? "bg-black/75 opacity-100 pointer-events-none"
                                      : "bg-black/45 md:bg-black/60 opacity-100 md:opacity-0 md:group-hover/dayphoto:opacity-100"
                                  )}
                                >
                                  {uploadingDayIndex === dayIndex ? (
                                    <div className="flex flex-col items-center gap-1.5">
                                      <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                                      <span className="text-[9px] text-white/90 font-medium tracking-wide drop-shadow">Updating…</span>
                                    </div>
                                  ) : (
                                    <>
                                      <Camera className="w-5 h-5 text-white drop-shadow" />
                                      <span className="text-[10px] text-white font-medium mt-1 drop-shadow">Change</span>
                                    </>
                                  )}
                                </button>
                              </>
                            )}
                          </div>

                          {/* Day Heading Info */}
                          <div className="flex-1 min-w-0">
                            {editable ? (
                              <>
                                <InlineEdit
                                  value={decodeHtmlEntities(day.date)}
                                  onSave={(v) => updateDayField(dayIndex, "date", v)}
                                  onEditStart={() => onEditingChange?.(true)}
                                  className="text-[11px] font-normal text-slate-600 dark:text-zinc-400 uppercase tracking-wider block"
                                  inputClassName="text-[11px] font-normal"
                                />
                                <div className="flex items-baseline gap-2 mt-0.5">
                                  <span className="text-base font-semibold text-slate-900 dark:text-white tracking-tight flex-shrink-0">
                                    Day {String(day.day).padStart(2, '0')}:
                                  </span>
                                  <InlineEdit
                                    value={decodeHtmlEntities(day.areaFocus)}
                                    onSave={(v) => updateDayField(dayIndex, "areaFocus", v)}
                                    onEditStart={() => onEditingChange?.(true)}
                                    className="text-base font-semibold text-slate-900 dark:text-white tracking-tight block"
                                    inputClassName="text-base font-semibold"
                                    placeholder="Area focus..."
                                  />
                                </div>
                              </>
                            ) : (
                              <>
                                <span className="text-[11px] font-normal text-slate-600 dark:text-zinc-400 uppercase tracking-wider block">
                                  {decodeHtmlEntities(day.date) || `Day ${String(day.day).padStart(2, '0')}`}
                                </span>
                                <h3 className="text-base font-semibold text-slate-900 dark:text-white tracking-tight mt-0.5">
                                  Day {String(day.day).padStart(2, '0')}: <span className="text-slate-800 dark:text-zinc-200 font-medium">{decodeHtmlEntities(day.areaFocus)}</span>
                                </h3>
                              </>
                            )}

                            {/* Stay City & Meals Info Bar */}
                            <div className="flex flex-wrap items-center gap-2 mt-2">
                              {(day.stayCity || editable) && (
                                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400 text-xs">
                                  <Building2 className="w-3.5 h-3.5 flex-shrink-0" />
                                  <span className="text-[10px] uppercase font-bold tracking-wider opacity-75">Stay:</span>
                                  {editable ? (
                                    <InlineEdit
                                      value={decodeHtmlEntities(day.stayCity || "")}
                                      onSave={(v) => updateDayField(dayIndex, "stayCity", v)}
                                      onEditStart={() => onEditingChange?.(true)}
                                      className="font-medium text-xs text-blue-700 dark:text-blue-300"
                                      placeholder="e.g. Jaipur"
                                    />
                                  ) : (
                                    <span className="font-medium">{decodeHtmlEntities(day.stayCity) || "Not specified"}</span>
                                  )}
                                </div>
                              )}

                              {(day.meals || editable) && (
                                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-400 text-xs">
                                  <Utensils className="w-3.5 h-3.5 flex-shrink-0" />
                                  <span className="text-[10px] uppercase font-bold tracking-wider opacity-75">Meals:</span>
                                  {editable ? (
                                    <InlineEdit
                                      value={decodeHtmlEntities(day.meals || "")}
                                      onSave={(v) => updateDayField(dayIndex, "meals", v)}
                                      onEditStart={() => onEditingChange?.(true)}
                                      className="font-medium text-xs text-amber-800 dark:text-amber-300"
                                      placeholder="e.g. Breakfast included"
                                    />
                                  ) : (
                                    <span className="font-medium">{decodeHtmlEntities(day.meals) || "Not specified"}</span>
                                  )}
                                </div>
                              )}

                              <p className="text-xs text-zinc-500">
                                {day.timeline.length} {day.timeline.length === 1 ? 'activity' : 'activities'} planned
                              </p>
                            </div>
                          </div>
                        </div>

                        {/* Actions (Sparkles & Delete) */}
                        <div className="flex items-center gap-2 self-end sm:self-center">
                          {/* Sparkles button */}
                          {editable && (
                            <button
                              onClick={() => {
                                setRegeneratingDayIndex(dayIndex);
                                setPromptText("");
                              }}
                              className="p-1.5 rounded-lg text-purple-400 hover:text-purple-300 hover:bg-purple-500/10 transition-colors"
                              title="Regenerate this day with AI"
                            >
                              <Sparkles className="w-5 h-5 animate-pulse" />
                            </button>
                          )}

                          {/* Delete day button */}
                          {editable && itinerary.length > 1 && (
                            <button
                              onClick={() => deleteDay(dayIndex)}
                              className="p-1.5 rounded-lg text-red-400/50 hover:text-red-400 hover:bg-red-400/10 transition-colors"
                              title="Delete this day"
                            >
                              <Trash2 className="w-5 h-5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </CardHeader>

                    <CardContent className="py-4 px-4 sm:px-6 font-body">
                      <SortableContext
                        items={dayStepIds}
                        strategy={verticalListSortingStrategy}
                        disabled={!editable}
                      >
                        <div className="space-y-3">
                          {day.timeline.map((step, stepIndex) => (
                            <SortableActivity
                              key={stepId(dayIndex, stepIndex)}
                              id={stepId(dayIndex, stepIndex)}
                              stepIndex={stepIndex}
                              isLast={stepIndex === day.timeline.length - 1}
                              step={step}
                              isEditable={editable}
                              onUpdateStep={(field, value) => updateStep(dayIndex, stepIndex, field, value)}
                              onDeleteStep={() => deleteStep(dayIndex, stepIndex)}
                              onEditingChange={onEditingChange}
                              showTimestamps={showTimestamps}
                              currencySymbol={currencySymbol}
                              defaultSubpointsExpanded={allSubpointsExpanded}
                              subpointsResetKey={subpointsResetKey}
                            />
                          ))}
                        </div>
                      </SortableContext>

                      {/* Add activity button */}
                      {editable && (
                        <AddActivityButton onClick={() => addStep(dayIndex)} />
                      )}
                    </CardContent>

                  </Card>
                </div>
              </div>
            );
          })}
        </div>

        {/* Drag overlay */}
        <DragOverlay>
          {activeStep ? <ActivityOverlay step={activeStep} showTimestamps={showTimestamps} /> : null}
        </DragOverlay>
      </DndContext>



      {/* Add day button */}
      {editable && (
        <div className="mt-8 flex justify-center">
          <button
            onClick={addDay}
            className="flex items-center gap-2 px-6 py-3 rounded-xl border-2 border-dashed border-primary/20 text-primary/50 hover:border-primary/40 hover:text-primary/80 hover:bg-primary/5 transition-all text-sm font-medium"
          >
            <Plus className="w-5 h-5" />
            Add Day {itinerary.length + 1}
          </button>
        </div>
      )}
      {/* AI Day Regeneration Dialog */}
      <Dialog open={regeneratingDayIndex !== null} onOpenChange={(open) => { if (!open) setRegeneratingDayIndex(null); }}>
        <DialogContent className="max-w-md w-full bg-white/95 dark:bg-[#0a0a0b]/95 border border-slate-300/60 dark:border-white/10 text-slate-900 dark:text-white p-6 rounded-2xl shadow-2xl backdrop-blur-xl">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold flex items-center gap-2 text-purple-400">
              <Sparkles className="w-5 h-5 animate-pulse" />
              Regenerate Day {regeneratingDayIndex !== null ? regeneratingDayIndex + 1 : ""}
            </DialogTitle>
            <DialogDescription className="text-slate-600 dark:text-zinc-400 text-xs mt-1">
              Provide instructions to reshape this day's timeline. E.g. "include a scenic hike", "more outdoor adventure", "relaxed morning".
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 my-4">
            <Textarea
              placeholder="Type your prompt..."
              value={promptText}
              onChange={(e) => setPromptText(e.target.value)}
              className="bg-black/40 border border-slate-300/60 dark:border-white/10 text-slate-900 dark:text-white placeholder-zinc-500 rounded-xl focus:border-purple-500 min-h-[80px] w-full p-3 text-sm resize-none"
              maxLength={200}
              disabled={isRegeneratingDay}
            />
            <div className="flex justify-between items-center text-xs">
              <span className={cn(
                "font-semibold",
                isOverLimit ? "text-red-400" : "text-zinc-500"
              )}>
                {wordCount} / {MAX_WORDS} words
              </span>
              {isOverLimit && (
                <span className="text-red-400 font-medium">Prompt is too long (limit: {MAX_WORDS} words)</span>
              )}
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0 mt-6 flex justify-end">
            <Button
              variant="ghost"
              onClick={() => setRegeneratingDayIndex(null)}
              disabled={isRegeneratingDay}
              className="text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/50 dark:bg-white/5 border border-slate-300/60 dark:border-white/10"
            >
              Cancel
            </Button>
            <Button
              onClick={handleRegenerateDay}
              disabled={isRegeneratingDay || !promptText.trim() || isOverLimit}
              className="bg-white/10 hover:bg-slate-300 dark:hover:bg-white/15 text-slate-900 dark:text-white border border-slate-300/60 dark:border-white/10 font-medium flex items-center gap-2 transition-all cursor-pointer"
            >
              {isRegeneratingDay ? (
                <>
                  <UniqueLoading variant="morph" size="sm" />
                  Regenerating...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Regenerate Day
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {photoPickerDayIndex !== null && (
        <PhotoSelectDialog
          open={photoPickerDayIndex !== null}
          onClose={() => setPhotoPickerDayIndex(null)}
          dayNumber={itinerary[photoPickerDayIndex]?.day}
          dayTitle={itinerary[photoPickerDayIndex]?.areaFocus}
          destination={destinations || itinerary[photoPickerDayIndex]?.areaFocus}
          currentPhotoUrl={itinerary[photoPickerDayIndex]?.imageUrl}
          onSelectPhoto={(url) => {
            if (photoPickerDayIndex === null) return;
            const dayIdx = photoPickerDayIndex;
            if (onEditingChange) onEditingChange(true);
            updateItinerary((days) => {
              days[dayIdx] = {
                ...days[dayIdx],
                imageUrl: url,
              };
              return days;
            });
            toast({
              title: "Photo updated",
              description: `Photo for Day ${itinerary[dayIdx]?.day} updated successfully.`,
            });
          }}
        />
      )}
    </div>
  );
};

export default ItineraryTimeline;

