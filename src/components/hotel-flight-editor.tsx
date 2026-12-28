"use client";

import React, { useState, useRef, useEffect, useMemo } from "react";
import { getCurrencySymbol } from "@/lib/utils/currency";
import { DEFAULT_CURRENCY } from "@/types/pricing";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  Hotel, Plane, Plus, Minus, Trash2, Star, ChevronDown, X, Camera, Car, Bus, Minimize2, Maximize2, AlertCircle, AlertTriangle, Calculator, Receipt, Coins, DollarSign, CheckCircle2, Check, Calendar
} from "@/components/icons";
import { CustomTabs } from "@/components/ui/custom-tabs";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Popover, PopoverContent, PopoverTrigger,
} from "@/components/ui/popover";
import {
  validateLogisticsEntry,
  isEntryCompleteForExport,
  filterCompleteEntriesForExport,
  LOGISTICS_REQUIRED_FIELDS,
} from "@/lib/validation/logistics-validation";
import { uploadItineraryPhoto } from "@/lib/upload-itinerary-photo";

// ── Types ──────────────────────────────────────────────────────────────────────

export type HotelInfo = {
  id: string;
  dayIndex: number;        // primary day (first selected day, for backward compat)
  dayIndices?: number[];   // all selected days (undefined = just dayIndex)
  name: string;
  address: string;
  checkIn: string;
  checkOut: string;
  bookingRef: string;
  starRating: number;
  nights?: number;
  costType?: 'per-person' | 'flat';
  flatCost?: number;
  costAdult?: number;
  costChild?: number;
  costInfant?: number;
  imageUrls?: string[];
};

export type FlightInfo = {
  id: string;
  dayIndex: number;
  dayIndices?: number[];
  airline: string;
  flightNumber: string;
  departure: string;
  arrival: string;
  departureAirport: string;
  arrivalAirport: string;
  terminal: string;
  pnr: string;
  layover?: string;
  flightType?: 'direct' | 'connecting';
  connectingAirline?: string;
  connectingFlightNumber?: string;
  connectingDeparture?: string;
  connectingArrival?: string;
  connectingDepartureAirport?: string;
  connectingArrivalAirport?: string;
  connectingTerminal?: string;
  connectingPnr?: string;
  costType?: 'per-person' | 'flat';
  flatCost?: number;
  costAdult?: number;
  costChild?: number;
  costInfant?: number;
};

export type CabInfo = {
  id: string;
  dayIndex: number;
  dayIndices?: number[];
  vehicleType: string;
  route: string;
  pickupTime: string;
  driverName: string;
  driverContact: string;
  bookingRef: string;
  costType?: 'per-person' | 'flat';
  flatCost?: number;
  costAdult?: number;
  costChild?: number;
  costInfant?: number;
  totalCost?: number;
};

export type BusInfo = {
  id: string;
  dayIndex: number;
  dayIndices?: number[];
  busType: string;
  route: string;
  reportingTime: string;
  departureTime: string;
  pnr: string;
  costType?: 'per-person' | 'flat';
  flatCost?: number;
  costAdult?: number;
  costChild?: number;
  costInfant?: number;
};

// ── Helpers ────────────────────────────────────────────────────────────────────

let _idCounter = 0;
const uid = () => `hf-${Date.now()}-${++_idCounter}`;

/**
 * Ensures every logistics entry has a stable, unique `id`.
 * Hotels loaded from the DB or from the form wizard (pre-generation) can arrive
 * without an id, which makes id-based delete / update operations unreliable.
 */
const getAssignedDays = (entry: { dayIndex?: number; dayIndices?: number[] } | undefined | null): number[] => {
  if (!entry) return [];
  if (Array.isArray(entry.dayIndices)) return entry.dayIndices;
  if (typeof entry.dayIndex === "number" && entry.dayIndex >= 0) return [entry.dayIndex];
  return [];
};

export const getHotelDays = (h: Partial<HotelInfo> | undefined | null): number[] =>
  getAssignedDays(h);

export const normalizeHotels = (arr: HotelInfo[]): HotelInfo[] =>
  arr.map((h) => {
    const days = getHotelDays(h);
    const stableId = h?.id ? h.id : uid();
    return {
      ...h,
      id: stableId,
      dayIndices: days,
      dayIndex: days.length > 0 ? days[0] : (typeof h?.dayIndex === "number" && h.dayIndex >= 0 ? h.dayIndex : -1),
      nights: typeof h?.nights === "number" && h.nights > 0 ? h.nights : days.length,
    };
  });
export const normalizeFlights = (arr: FlightInfo[]): FlightInfo[] => arr.map(f => f?.id ? f : { ...f, id: uid() });
export const normalizeCabs    = (arr: CabInfo[]):    CabInfo[]    => arr.map(c => c?.id ? c : { ...c, id: uid() });
export const normalizeBuses   = (arr: BusInfo[]):    BusInfo[]    => arr.map(b => b?.id ? b : { ...b, id: uid() });

const emptyHotel = (dayIndex = -1): HotelInfo => ({
  id: uid(),
  dayIndex: dayIndex >= 0 ? dayIndex : -1,
  dayIndices: dayIndex >= 0 ? [dayIndex] : [],
  nights: dayIndex >= 0 ? 1 : 0,
  name: "",
  address: "",
  checkIn: "2:00 PM",
  checkOut: "11:00 AM",
  bookingRef: "",
  starRating: 3,
});

const emptyFlight = (dayIndex: number): FlightInfo => ({
  id: uid(), dayIndex, dayIndices: [], airline: "", flightNumber: "", departure: "", arrival: "", departureAirport: "", arrivalAirport: "", terminal: "", pnr: "", layover: "", flightType: "direct",
  connectingAirline: "", connectingFlightNumber: "", connectingDeparture: "", connectingArrival: "", connectingDepartureAirport: "", connectingArrivalAirport: "", connectingTerminal: "", connectingPnr: "",
});

const emptyCab = (dayIndex: number): CabInfo => ({
  id: uid(), dayIndex, dayIndices: [], vehicleType: "SUV", route: "", pickupTime: "9:00 AM", driverName: "", driverContact: "", bookingRef: "", totalCost: undefined,
});

const emptyBus = (dayIndex: number): BusInfo => ({
  id: uid(), dayIndex, dayIndices: [], busType: "Volvo AC", route: "", reportingTime: "8:30 AM", departureTime: "9:00 AM", pnr: "",
});

// ── Star Rating ────────────────────────────────────────────────────────────────

function StarRating({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <div className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((s) => (
        <button
          key={s}
          type="button"
          onClick={() => onChange(s)}
          className="p-0.5 transition-colors"
        >
          <Star
            className={cn(
              "w-4 h-4 transition-colors",
              s <= value ? "text-yellow-400 fill-yellow-400" : "text-gray-600"
            )}
          />
        </button>
      ))}
    </div>
  );
}

// ── Field Row ──────────────────────────────────────────────────────────────────

function Field({
  label,
  value,
  onChange,
  onBlur,
  placeholder,
  className,
  type = "text",
  required = false,
  error,
  id,
}: {
  label: string;
  value: string | number | undefined;
  onChange: (v: string) => void;
  onBlur?: () => void;
  placeholder?: string;
  className?: string;
  type?: string;
  required?: boolean;
  error?: string;
  id?: string;
}) {
  const fieldId = id || `field-${label.toLowerCase().replace(/[^a-z0-9]/g, "-")}`;

  return (
    <div className={cn("space-y-1", className)}>
      <label htmlFor={fieldId} className="text-[11px] uppercase tracking-wider text-slate-600 dark:text-gray-400 font-semibold flex items-center">
        <span>{label}</span>
        {required && <span className="text-rose-400 font-bold ml-0.5" title="Required field">*</span>}
      </label>
      <Input
        id={fieldId}
        type={type}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        placeholder={placeholder}
        aria-invalid={!!error}
        aria-describedby={error ? `${fieldId}-error` : undefined}
        className={cn(
          "the-lab-input h-8 text-sm transition-colors",
          error
            ? "border-rose-500/60 focus:border-rose-500 focus:ring-1 focus:ring-rose-500/20 bg-rose-500/5 text-rose-200 placeholder:text-rose-400/40"
            : "bg-white dark:bg-transparent border-slate-300/60 dark:border-white/10 text-slate-900 dark:text-white placeholder:text-slate-600 dark:text-slate-400 dark:placeholder:text-gray-500"
        )}
      />
      {error && (
        <p id={`${fieldId}-error`} className="text-[11px] text-rose-400 font-medium mt-0.5 flex items-center gap-1 animate-in fade-in duration-150">
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}

// ── Day Multi Picker ──────────────────────────────────────────────────────────

function DayMultiPicker({ selectedDays, onChange, totalDays, label = "Select Days", occupiedInfo, onClaimDay }: {
  selectedDays: number[];
  onChange: (days: number[]) => void;
  totalDays: number;
  label?: string;
  occupiedInfo?: Map<number, string>;
  // onClaimDay: called with the dayIndex being claimed; it should atomically
  // remove that day from the previous owner AND add it to the current hotel.
  // When provided, DayMultiPicker will NOT call onChange for that day.
  onClaimDay?: (dayIndex: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const [conflictPending, setConflictPending] = useState<{ dayIndex: number; existingHotelName: string } | null>(null);

  const validSelectedDays = useMemo(
    () =>
      Array.from(
        new Set(
          selectedDays.filter(
            (d) => typeof d === "number" && d >= 0 && (totalDays <= 0 || d < totalDays)
          )
        )
      ).sort((a, b) => a - b),
    [selectedDays, totalDays]
  );

  const doToggle = (idx: number, proceedClaim = false) => {
    if (proceedClaim && onClaimDay) {
      // The claim handler atomically removes the day from the old hotel AND
      // adds it to this hotel — so we must NOT call onChange separately here.
      onClaimDay(idx);
      return;
    }
    const current = new Set(validSelectedDays);
    if (current.has(idx)) {
      current.delete(idx);
    } else {
      current.add(idx);
    }
    onChange(Array.from(current).sort((a, b) => a - b));
  };

  const handleDayClick = (i: number) => {
    if (validSelectedDays.includes(i)) {
      setConflictPending(null);
      doToggle(i);
      return;
    }
    const ownerLabel = occupiedInfo?.get(i);
    if (ownerLabel) {
      setConflictPending({ dayIndex: i, existingHotelName: ownerLabel });
      setOpen(false);
    } else {
      setConflictPending(null);
      doToggle(i);
    }
  };

  return (
    <div className="space-y-1.5 relative">
      <div className="flex items-center justify-between">
        <label className="text-[11px] uppercase tracking-wider text-slate-600 dark:text-gray-400 font-semibold flex items-center gap-1.5">
          <span>{label}</span>
        </label>
        <span className="text-[11px] font-semibold text-primary bg-primary/10 border border-primary/20 px-2 py-0.5 rounded-md">
          {validSelectedDays.length} Day{validSelectedDays.length !== 1 ? "s" : ""}
        </span>
      </div>

      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            disabled={totalDays <= 0}
            aria-haspopup="listbox"
            aria-expanded={open}
            aria-label={label}
            className={cn(
              "the-lab-input w-full min-h-9 px-3 py-1.5 rounded-lg border text-sm flex items-center justify-between gap-2 text-left transition-all",
              totalDays <= 0
                ? "opacity-60 cursor-not-allowed"
                : "cursor-pointer hover:border-primary/40 focus:outline-none focus:ring-2 focus:ring-primary/25",
              open && "ring-2 ring-primary/25"
            )}
          >
            <div className="flex items-center gap-1.5 flex-wrap min-w-0 flex-1">
              {validSelectedDays.length === 0 ? (
                <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-gray-400 text-xs sm:text-sm">
                  <Calendar className="w-3.5 h-3.5 opacity-70 shrink-0" />
                  <span>{totalDays > 0 ? "Select days from dropdown..." : "No days available"}</span>
                </span>
              ) : (
                validSelectedDays.map((d) => (
                  <span
                    key={d}
                    className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold bg-primary/15 text-primary border border-primary/25"
                  >
                    Day {d + 1}
                  </span>
                ))
              )}
            </div>
            <ChevronDown
              className={cn(
                "w-4 h-4 shrink-0 text-slate-500 dark:text-zinc-400 transition-transform duration-200",
                open && "rotate-180 text-primary"
              )}
            />
          </button>
        </PopoverTrigger>

        <PopoverContent
          align="start"
          sideOffset={6}
          onWheel={(e) => e.stopPropagation()}
          onTouchMove={(e) => e.stopPropagation()}
          className="w-[var(--radix-popover-trigger-width)] p-0 rounded-xl border border-slate-300/70 dark:border-white/15 bg-white dark:bg-[#141417] text-slate-900 dark:text-zinc-200 shadow-2xl z-[100] pointer-events-auto overflow-hidden"
        >
          {totalDays <= 0 ? (
            <div className="px-3 py-4 text-center text-xs text-slate-500 dark:text-zinc-400">
              No itinerary days available yet.
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between px-3 py-2 border-b border-slate-200/80 dark:border-white/10 bg-slate-50/80 dark:bg-white/[0.03]">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-400 uppercase tracking-wider">
                  {validSelectedDays.length} of {totalDays} selected
                </span>
                <div className="flex items-center gap-2.5">
                  {(!occupiedInfo || occupiedInfo.size === 0) && validSelectedDays.length < totalDays && (
                    <button
                      type="button"
                      onClick={() => {
                        setConflictPending(null);
                        onChange(Array.from({ length: totalDays }, (_, idx) => idx));
                      }}
                      className="text-[11px] font-semibold text-primary hover:text-primary/80 transition-colors cursor-pointer"
                    >
                      Select All
                    </button>
                  )}
                  {validSelectedDays.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setConflictPending(null);
                        onChange([]);
                      }}
                      className="text-[11px] font-semibold text-slate-500 hover:text-rose-500 dark:text-zinc-400 dark:hover:text-rose-400 transition-colors cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              <div
                role="listbox"
                aria-multiselectable="true"
                aria-label={label}
                className="max-h-60 overflow-y-auto p-1.5 space-y-0.5 custom-scrollbar"
              >
                {Array.from({ length: totalDays }, (_, i) => {
                  const isSelected = validSelectedDays.includes(i);
                  const ownerLabel = !isSelected ? occupiedInfo?.get(i) : undefined;
                  const isOccupied = !!ownerLabel;
                  const isPending = conflictPending?.dayIndex === i;

                  return (
                    <button
                      key={i}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => handleDayClick(i)}
                      className={cn(
                        "w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer select-none text-left",
                        isSelected
                          ? "bg-primary/10 text-primary font-semibold dark:bg-primary/15 dark:text-primary"
                          : isPending
                            ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                            : isOccupied
                              ? "text-amber-700 dark:text-amber-300/90 hover:bg-amber-500/10"
                              : "text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                      )}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={cn(
                            "w-4 h-4 rounded flex items-center justify-center border shrink-0 transition-colors",
                            isSelected
                              ? "bg-primary border-primary text-white"
                              : isOccupied
                                ? "border-amber-500/60 bg-amber-500/10 text-amber-500 dark:text-amber-400"
                                : "border-slate-300 dark:border-white/25 bg-transparent"
                          )}
                        >
                          {isSelected ? (
                            <Check className="w-3 h-3 stroke-[2.5]" />
                          ) : isOccupied ? (
                            <AlertCircle className="w-2.5 h-2.5" />
                          ) : null}
                        </span>
                        <span className="font-semibold">Day {i + 1}</span>
                      </div>

                      {isOccupied && ownerLabel ? (
                        <span
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25 max-w-[180px] truncate"
                          title={`Assigned to ${ownerLabel}`}
                        >
                          <span className="truncate">{ownerLabel}</span>
                        </span>
                      ) : isSelected ? (
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-primary/80">
                          Selected
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between px-3 py-1.5 border-t border-slate-200/80 dark:border-white/10 bg-slate-50/60 dark:bg-white/[0.02]">
                <span className="text-[10px] text-slate-500 dark:text-zinc-500">
                  Click days to select multiple
                </span>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="text-[11px] font-semibold text-primary hover:text-primary/80 px-2 py-0.5 rounded hover:bg-primary/10 transition-colors cursor-pointer"
                >
                  Done
                </button>
              </div>
            </>
          )}
        </PopoverContent>
      </Popover>

      {/* Same Day Hotel Warning Modal / Confirmation Banner */}
      {conflictPending !== null && (
        <div className="mt-2 p-4 rounded-2xl bg-[#EFECE5] dark:bg-zinc-950/90 border border-amber-500/25 text-xs space-y-3 animate-in fade-in zoom-in-95 duration-200 shadow-2xl backdrop-blur-2xl">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-xl bg-amber-500/10 shrink-0">
              <AlertCircle className="w-4 h-4 text-amber-500 dark:text-amber-400" />
            </div>
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-sm text-slate-900 dark:text-zinc-100">Hotel Selection Conflict</span>
                <span className="px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 text-[10px] font-bold uppercase tracking-wider">
                  Day {conflictPending.dayIndex + 1}
                </span>
              </div>
              <p className="text-slate-700 dark:text-zinc-400 leading-relaxed text-[12px]">
                Day {conflictPending.dayIndex + 1} is currently assigned to <strong className="text-slate-900 dark:text-zinc-100 font-semibold px-1.5 py-0.5 rounded bg-slate-100/50 dark:bg-white/5 border border-slate-300/60 dark:border-white/10">{conflictPending.existingHotelName}</strong>. Would you like to reassign this day to the current hotel?
              </p>
            </div>
          </div>
          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-300/60 dark:border-white/5">
            <button
              type="button"
              onClick={() => setConflictPending(null)}
              className="px-4 py-2 rounded-xl border border-slate-300/60 dark:border-white/10 text-slate-700 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-white/5 text-xs font-semibold transition-all cursor-pointer select-none"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                doToggle(conflictPending.dayIndex, true);
                setConflictPending(null);
              }}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-black text-xs font-bold transition-all shadow-lg shadow-amber-500/20 active:scale-95 flex items-center gap-1.5 cursor-pointer select-none"
            >
              Proceed & Reassign
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Hotel Card ────────────────────────────────────────────────────────────────

function readFileAsDataUrl(file: Blob): Promise<string> {
  return new Promise<string>((resolve) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ""));
    reader.onerror = () => resolve("");
    reader.readAsDataURL(file);
  });
}

async function compressImageFile(file: File, maxDim = 1400, quality = 0.82): Promise<Blob | null> {
  if (typeof document === "undefined" || typeof Image === "undefined") return null;
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = objectUrl;
    });
    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, width, height);
    return await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((blob) => resolve(blob), "image/jpeg", quality)
    );
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function processHotelPhotoUpload(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) return "";

  let uploadCandidate: File = file;
  if (file.size > 4 * 1024 * 1024) {
    const compressed = await compressImageFile(file);
    if (compressed) {
      const baseName = file.name.replace(/\.[^/.]+$/, "") || "hotel-photo";
      uploadCandidate = new File([compressed], `${baseName}.jpg`, { type: "image/jpeg" });
    }
  }

  try {
    if (uploadCandidate.size <= 5 * 1024 * 1024) {
      const publicUrl = await uploadItineraryPhoto(uploadCandidate);
      if (publicUrl) return publicUrl;
    }
  } catch {
    // Fall back to a compact local data URL when storage upload is unavailable.
  }

  const fallbackBlob =
    uploadCandidate.size > 500 * 1024
      ? (await compressImageFile(uploadCandidate, 1200, 0.78)) || uploadCandidate
      : uploadCandidate;
  return readFileAsDataUrl(fallbackBlob);
}

function HotelCard({ hotel, totalDays, onChange, onDelete, isCollapsed, allHotels = [], onClaimDay }: {
  hotel: HotelInfo; totalDays: number;
  onChange: (updated: HotelInfo) => void; onDelete: () => void;
  isCollapsed?: boolean;
  allHotels?: HotelInfo[];
  onClaimDay?: (dayIndex: number) => void;
}) {
  const [touched, setTouched] = useState(false);
  const selectedDays = getHotelDays(hotel);

  const hotelRef = useRef(hotel);
  hotelRef.current = hotel;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const validation = validateLogisticsEntry(hotel, "hotel");
  const isComplete = validation.isValid;
  const errors = touched ? validation.errors : {};

  const handleBlur = () => setTouched(true);

  const update = (field: keyof HotelInfo, value: any) =>
    onChangeRef.current({ ...hotelRef.current, [field]: value } as any);

  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const existingCount = (hotelRef.current.imageUrls || []).length;
    const remainingSlots = 3 - existingCount;
    if (remainingSlots <= 0) return;

    const filesToRead = files.slice(0, remainingSlots);
    setIsUploadingPhoto(true);
    try {
      const urls = await Promise.all(filesToRead.map(processHotelPhotoUpload));
      const validNew = urls.filter(Boolean);
      if (validNew.length > 0) {
        const latestUrls = hotelRef.current.imageUrls || [];
        const mergedUrls = [...latestUrls, ...validNew].slice(0, 3);
        onChangeRef.current({ ...hotelRef.current, imageUrls: mergedUrls });
      }
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  const removeImage = (index: number) => {
    const currentUrls = hotelRef.current.imageUrls || [];
    const newUrls = [...currentUrls];
    newUrls.splice(index, 1);
    update("imageUrls", newUrls.length > 0 ? newUrls : undefined);
  };

  const occupiedInfo = useMemo(() => {
    const map = new Map<number, string>();
    allHotels.forEach((h) => {
      if (h.id === hotel.id) return;
      const days = getHotelDays(h);
      const nameLabel = h.name.trim() || "Another Hotel";
      days.forEach((d) => {
        map.set(d, nameLabel);
      });
    });
    return map;
  }, [allHotels, hotel.id, hotel.name]);

  if (isCollapsed) {
    return (
      <div className="rounded-xl border border-slate-300/60 dark:border-white/5 bg-[#EFECE5] dark:bg-white/[0.02] p-4 flex items-center justify-between gap-4 transition-all animate-in fade-in duration-200 select-none">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-2 bg-primary/10 rounded-lg shrink-0">
            <Hotel className="w-5 h-5 text-primary" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-semibold text-slate-900 dark:text-white">{hotel.name || "Untitled Hotel"}</span>
              {!isComplete && (
                <span className="inline-flex items-center gap-1.5 text-[10px] font-bold tracking-wide uppercase text-amber-300 bg-amber-500/[0.12] border-l-2 border-amber-400 pl-1.5 pr-2 py-0.5">
                  <AlertTriangle className="w-3 h-3 shrink-0" />
                  Incomplete — excluded from PDF
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
              {selectedDays.length > 0 ? (
                selectedDays.map((d) => (
                  <span key={d} className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-primary/10 text-primary border border-primary/20">
                    Day {d + 1}
                  </span>
                ))
              ) : (
                <span className="text-[10px] text-slate-500 dark:text-zinc-500 italic">No days assigned</span>
              )}
              {hotel.address && (
                <span className="text-[10px] text-slate-500 dark:text-zinc-500 hidden sm:inline truncate">· {hotel.address}</span>
              )}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <StarRating value={hotel.starRating} onChange={(v) => update("starRating", v)} />
          <button type="button" onClick={onDelete} className="text-red-400/50 hover:text-red-400 transition-colors p-1.5 hover:bg-white/5 rounded-lg">
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-300/60 dark:border-white/10 bg-[#EFECE5] dark:bg-white/5 p-4 space-y-3 group">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-2 flex-wrap">
          <Hotel className="w-4 h-4 text-primary shrink-0" />
          <span className="text-sm font-semibold text-primary">Hotel</span>
          {!isComplete && (
            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold tracking-wide uppercase text-amber-300 bg-amber-500/[0.12] border-l-2 border-amber-400 pl-1.5 pr-2 py-0.5">
              <AlertTriangle className="w-3 h-3 shrink-0" />
              Incomplete — excluded from PDF
            </span>
          )}
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <StarRating value={hotel.starRating} onChange={(v) => update("starRating", v)} />
          <button type="button" onClick={onDelete} className="text-red-400/50 hover:text-red-400 transition-colors">
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      <DayMultiPicker
        selectedDays={selectedDays}
        onChange={(days) =>
          onChange({
            ...hotel,
            dayIndices: days,
            dayIndex: days.length > 0 ? days[0] : -1,
            nights: days.length,
          })
        }
        totalDays={totalDays}
        label="Select Stay Days"
        occupiedInfo={occupiedInfo}
        onClaimDay={onClaimDay}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label="Hotel Name" required value={hotel.name} onChange={(v) => update("name", v)} onBlur={handleBlur} error={errors.name} placeholder="e.g. The Taj Palace" className="sm:col-span-2" />
        <Field label="Address / Location" required value={hotel.address} onChange={(v) => update("address", v)} onBlur={handleBlur} error={errors.address} placeholder="123 Main Street, City" className="sm:col-span-2" />
        <Field label="Check In Time" required value={hotel.checkIn} onChange={(v) => update("checkIn", v)} onBlur={handleBlur} error={errors.checkIn} placeholder="2:00 PM" />
        <Field label="Check Out Time" required value={hotel.checkOut} onChange={(v) => update("checkOut", v)} onBlur={handleBlur} error={errors.checkOut} placeholder="11:00 AM" />
        <Field label="Booking Ref (Optional)" value={hotel.bookingRef} onChange={(v) => update("bookingRef", v)} placeholder="CONF-12345" className="sm:col-span-2" />
      </div>

      <div className="pt-2 border-t border-slate-300/60 dark:border-white/5 space-y-2 mt-2!">
        <div className="flex items-center justify-between">
          <label className="text-xs font-semibold text-slate-600 dark:text-gray-400 flex items-center">
            <span>Cost to Agent</span>
            <span className="text-rose-400 font-bold ml-0.5" title="Required field">*</span>
          </label>
          <div className="flex items-center gap-2">
            <span className="text-[10px] uppercase font-bold text-slate-600 dark:text-zinc-400">Cost Type:</span>
            <Select value={hotel.costType || "per-person"} onValueChange={(v: 'per-person' | 'flat') => update("costType", v)}>
              <SelectTrigger className="the-lab-input h-7 text-xs bg-[#EFECE5] dark:bg-black/30 border-slate-300/60 dark:border-white/10 w-28 text-slate-900 dark:text-white">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-white dark:bg-obsidian-dark border-slate-300/60 dark:border-white/10 text-slate-900 dark:text-zinc-300">
                <SelectItem value="per-person">Per Person</SelectItem>
                <SelectItem value="flat">Flat Cost</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        {(hotel.costType || "per-person") === "flat" ? (
          <div className="grid grid-cols-1 gap-3">
            <Field label="Cost to Agent (Flat)" required type="number" value={hotel.flatCost} onChange={(v) => update("flatCost", v ? Number(v) : undefined)} onBlur={handleBlur} error={errors.flatCost} placeholder="0" />
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label="Cost to Agent (Adult)" required type="number" value={hotel.costAdult} onChange={(v) => update("costAdult", v ? Number(v) : undefined)} onBlur={handleBlur} error={errors.costAdult} placeholder="0" />
            <Field label="Cost to Agent (Child)" type="number" value={hotel.costChild} onChange={(v) => update("costChild", v ? Number(v) : undefined)} placeholder="0" />
            <Field label="Cost to Agent (Infant)" type="number" value={hotel.costInfant} onChange={(v) => update("costInfant", v ? Number(v) : undefined)} placeholder="0" />
          </div>
        )}
      </div>

      {/* Photo Upload — Explicitly Optional */}
      <div className="pt-2 border-t border-slate-300/60 dark:border-white/5 space-y-2 mt-2!">
        <div className="flex items-center justify-between">
          <label className="text-xs font-semibold text-slate-600 dark:text-gray-400 flex items-center gap-1.5">
            <span>Hotel Photos</span>
            <span className="text-[10px] text-zinc-500 font-normal">(Optional — Max 3 images)</span>
          </label>
        </div>
        <div className="flex flex-col gap-2">
          <div className="flex items-start gap-4 flex-wrap">
            {(hotel.imageUrls || []).map((url, idx) => (
              <div key={idx} className="relative w-24 h-24 rounded-lg overflow-hidden border border-white/10 group/img flex-shrink-0">
                <img src={url} alt={`Preview ${idx + 1}`} className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={() => removeImage(idx)}
                  className="absolute top-1 right-1 bg-black/60 p-1 rounded-full text-white opacity-100 md:opacity-0 md:group-hover/img:opacity-100 transition-opacity hover:bg-red-500"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
            {isUploadingPhoto && (
              <div className="relative flex items-center justify-center w-24 h-24 flex-shrink-0 rounded-lg border border-primary/40 bg-black/60 shadow-inner">
                <div className="flex flex-col items-center gap-1.5 text-primary">
                  <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                  <span className="text-[9px] font-semibold text-white/90">Loading…</span>
                </div>
              </div>
            )}
            {(!hotel.imageUrls || hotel.imageUrls.length < 3) && !isUploadingPhoto && (
              <div className="relative flex items-center justify-center w-24 h-24 flex-shrink-0 rounded-lg border-2 border-dashed border-slate-300/60 dark:border-white/20 bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 transition-colors cursor-pointer group/upload">
                <div className="flex flex-col items-center gap-1 text-slate-600 dark:text-gray-400 group-hover/upload:text-slate-700 dark:group-hover/upload:text-white transition-colors">
                  <Camera className="w-5 h-5" />
                  <span className="text-[10px] uppercase font-semibold text-center leading-tight">Upload<br />({(hotel.imageUrls || []).length}/3)</span>
                </div>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleImageUpload}
                  className="absolute top-0 left-0 w-full h-full opacity-0 cursor-pointer"
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Flight Card ───────────────────────────────────────────────────────────────

function FlightCard({ flight, totalDays, onChange, onDelete, isCollapsed, allFlights = [] }: {
  flight: FlightInfo; totalDays: number;
  onChange: (updated: FlightInfo) => void; onDelete: () => void;
  isCollapsed?: boolean;
  allFlights?: FlightInfo[];
}) {
  const [touched, setTouched] = useState(false);
  const selectedDays = getAssignedDays(flight);

  const validation = validateLogisticsEntry(flight, "flight");
  const isComplete = validation.isValid;
  const errors = touched ? validation.errors : {};

  const handleBlur = () => setTouched(true);

  const update = (field: keyof FlightInfo, value: string | number | undefined) =>
    onChange({ ...flight, [field]: value } as any);

  if (isCollapsed) {
    return (
      <div className="rounded-xl border border-slate-300/60 dark:border-white/5 bg-[#EFECE5] dark:bg-white/[0.02] p-4 flex items-center justify-between gap-4 transition-all animate-in fade-in duration-200 select-none">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-primary/10 rounded-lg shrink-0">
            <Plane className="w-5 h-5 text-primary" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-semibold text-slate-900 dark:text-white">
                {flight.airline || "Untitled Airline"} {flight.flightNumber}
              </span>
              {!isComplete && (
                <span className="inline-flex items-center gap-1.5 text-[10px] font-bold tracking-wide uppercase text-amber-300 bg-amber-500/[0.12] border-l-2 border-amber-400 pl-1.5 pr-2 py-0.5">
                  <AlertTriangle className="w-3 h-3 shrink-0" />
                  Incomplete — excluded from PDF
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 dark:text-gray-400 mt-1">
              {flight.departureAirport || "DEP"} → {flight.arrivalAirport || "ARR"}
            </p>
          </div>
        </div>
        <button onClick={onDelete} className="text-red-400/50 hover:text-red-400 transition-colors p-1.5 hover:bg-white/5 rounded-lg">
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-300/60 dark:border-white/10 bg-[#EFECE5] dark:bg-white/5 p-4 space-y-3 group">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 flex-wrap">
          <Plane className="w-4 h-4 text-primary shrink-0" />
          <span className="text-sm font-semibold text-primary">Flight</span>
          {!isComplete && (
            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold tracking-wide uppercase text-amber-300 bg-amber-500/[0.12] border-l-2 border-amber-400 pl-1.5 pr-2 py-0.5">
              <AlertTriangle className="w-3 h-3 shrink-0" />
              Incomplete — excluded from PDF
            </span>
          )}
        </div>
        <button onClick={onDelete} className="text-red-400/50 hover:text-red-400 transition-colors">
          <Trash2 className="w-4 h-4" />
        </button>
      </div>

      <DayMultiPicker selectedDays={selectedDays} onChange={(days) => onChange({ ...flight, dayIndices: days, dayIndex: days[0] ?? 0 })} totalDays={totalDays} label="Select Flight Day(s)" />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label="Airline" required value={flight.airline} onChange={(v) => update("airline", v)} onBlur={handleBlur} error={errors.airline} placeholder="Air India" />
        <Field label="Flight No." required value={flight.flightNumber} onChange={(v) => update("flightNumber", v)} onBlur={handleBlur} error={errors.flightNumber} placeholder="AI 302" />
        <Field label="From (Airport)" required value={flight.departureAirport} onChange={(v) => update("departureAirport", v)} onBlur={handleBlur} error={errors.departureAirport} placeholder="DEL — Delhi" />
        <Field label="To (Airport)" required value={flight.arrivalAirport} onChange={(v) => update("arrivalAirport", v)} onBlur={handleBlur} error={errors.arrivalAirport} placeholder="BOM — Mumbai" />
        <Field label="Departure Time" required value={flight.departure} onChange={(v) => update("departure", v)} onBlur={handleBlur} error={errors.departure} placeholder="06:30 AM" />
        <Field label="Arrival Time" required value={flight.arrival} onChange={(v) => update("arrival", v)} onBlur={handleBlur} error={errors.arrival} placeholder="09:15 AM" />

        <div className="space-y-1">
          <label className="text-[11px] uppercase tracking-wider text-slate-600 dark:text-gray-400 font-semibold">Flight Type</label>
          <Select value={flight.flightType || "direct"} onValueChange={(v) => update("flightType", v as any)}>
            <SelectTrigger className="the-lab-input h-8 text-sm bg-[#EFECE5] dark:bg-black/20 border-slate-300/60 dark:border-white/10 text-slate-900 dark:text-white">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="bg-white dark:bg-obsidian-dark border-slate-300/60 dark:border-white/5 text-slate-900 dark:text-zinc-300">
              <SelectItem value="direct">Direct</SelectItem>
              <SelectItem value="connecting">Connecting</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <Field label="Terminal (Optional)" value={flight.terminal} onChange={(v) => update("terminal", v)} placeholder="T3" />
        <Field label="PNR / Booking Ref (Optional)" value={flight.pnr} onChange={(v) => update("pnr", v)} placeholder="PNR-1234" className="sm:col-span-2" />

        {flight.flightType === 'connecting' && (
          <div className="sm:col-span-2 space-y-3 pt-2 border-t border-slate-300/60 dark:border-white/5 mt-2!">
            <label className="text-xs font-semibold text-primary">Connecting Flight Leg Details</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Connecting Airline" required value={flight.connectingAirline} onChange={(v) => update("connectingAirline", v)} onBlur={handleBlur} error={errors.connectingAirline} placeholder="e.g. Emirates" />
              <Field label="Connecting Flight No." required value={flight.connectingFlightNumber} onChange={(v) => update("connectingFlightNumber", v)} onBlur={handleBlur} error={errors.connectingFlightNumber} placeholder="e.g. EK 501" />
              <Field label="Connecting From" required value={flight.connectingDepartureAirport} onChange={(v) => update("connectingDepartureAirport", v)} onBlur={handleBlur} error={errors.connectingDepartureAirport} placeholder="e.g. DXB" />
              <Field label="Connecting To" required value={flight.connectingArrivalAirport} onChange={(v) => update("connectingArrivalAirport", v)} onBlur={handleBlur} error={errors.connectingArrivalAirport} placeholder="e.g. LHR" />
              <Field label="Connecting Departure" required value={flight.connectingDeparture} onChange={(v) => update("connectingDeparture", v)} onBlur={handleBlur} error={errors.connectingDeparture} placeholder="e.g. 02:15 PM" />
              <Field label="Connecting Arrival" required value={flight.connectingArrival} onChange={(v) => update("connectingArrival", v)} onBlur={handleBlur} error={errors.connectingArrival} placeholder="e.g. 06:40 PM" />
            </div>
          </div>
        )}
      </div>

      <div className="pt-2 border-t border-slate-300/60 dark:border-white/5 space-y-2 mt-2!">
        <div className="flex items-center justify-between">
          <label className="text-xs font-semibold text-slate-600 dark:text-gray-400 flex items-center">
            <span>Cost to Agent</span>
            <span className="text-rose-400 font-bold ml-0.5" title="Required field">*</span>
          </label>
          <div className="flex items-center gap-2">
            <span className="text-[10px] uppercase font-bold text-slate-600 dark:text-zinc-400">Cost Type:</span>
            <Select value={flight.costType || "per-person"} onValueChange={(v: 'per-person' | 'flat') => update("costType", v)}>
              <SelectTrigger className="the-lab-input h-7 text-xs bg-[#EFECE5] dark:bg-black/30 border-slate-300/60 dark:border-white/10 w-28 text-slate-900 dark:text-white">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-white dark:bg-obsidian-dark border-slate-300/60 dark:border-white/10 text-slate-900 dark:text-zinc-300">
                <SelectItem value="per-person">Per Person</SelectItem>
                <SelectItem value="flat">Flat Cost</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        {(flight.costType || "per-person") === "flat" ? (
          <div className="grid grid-cols-1 gap-3">
            <Field label="Cost to Agent (Flat)" required type="number" value={flight.flatCost} onChange={(v) => update("flatCost", v ? Number(v) : undefined)} onBlur={handleBlur} error={errors.flatCost} placeholder="0" />
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label="Cost to Agent (Adult)" required type="number" value={flight.costAdult} onChange={(v) => update("costAdult", v ? Number(v) : undefined)} onBlur={handleBlur} error={errors.costAdult} placeholder="0" />
            <Field label="Cost to Agent (Child)" type="number" value={flight.costChild} onChange={(v) => update("costChild", v ? Number(v) : undefined)} placeholder="0" />
            <Field label="Cost to Agent (Infant)" type="number" value={flight.costInfant} onChange={(v) => update("costInfant", v ? Number(v) : undefined)} placeholder="0" />
          </div>
        )}
      </div>
    </div>
  );
}

// ── Cab Card ─────────────────────────────────────────────────────────────────

function CabCard({ cab, totalDays, onChange, onDelete, isCollapsed, allCabs = [] }: {
  cab: CabInfo; totalDays: number;
  onChange: (updated: CabInfo) => void; onDelete: () => void;
  isCollapsed?: boolean;
  allCabs?: CabInfo[];
}) {
  const [touched, setTouched] = useState(false);
  const selectedDays = getAssignedDays(cab);

  const validation = validateLogisticsEntry(cab, "cab");
  const isComplete = validation.isValid;
  const errors = touched ? validation.errors : {};

  const handleBlur = () => setTouched(true);

  const update = (field: keyof CabInfo, value: any) =>
    onChange({ ...cab, [field]: value } as any);

  if (isCollapsed) {
    return (
      <div className="rounded-xl border border-slate-300/60 dark:border-white/5 bg-[#EFECE5] dark:bg-white/[0.02] p-4 flex items-center justify-between gap-4 transition-all animate-in fade-in duration-200 select-none">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-primary/10 rounded-lg shrink-0">
            <Car className="w-5 h-5 text-primary" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-semibold text-slate-900 dark:text-white">{cab.vehicleType || "Cab Transfer"}</span>
              {!isComplete && (
                <span className="inline-flex items-center gap-1.5 text-[10px] font-bold tracking-wide uppercase text-amber-300 bg-amber-500/[0.12] border-l-2 border-amber-400 pl-1.5 pr-2 py-0.5">
                  <AlertTriangle className="w-3 h-3 shrink-0" />
                  Incomplete — excluded from PDF
                </span>
              )}
            </div>
            {cab.route && <p className="text-xs text-slate-600 dark:text-gray-400 mt-1">{cab.route}</p>}
          </div>
        </div>
        <button onClick={onDelete} className="text-red-400/50 hover:text-red-400 transition-colors p-1.5 hover:bg-white/5 rounded-lg">
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-300/60 dark:border-white/10 bg-[#EFECE5] dark:bg-white/5 p-4 space-y-3 group">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 flex-wrap">
          <Car className="w-4 h-4 text-primary shrink-0" />
          <span className="text-sm font-semibold text-primary">Cab / Taxi</span>
          {!isComplete && (
            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold tracking-wide uppercase text-amber-300 bg-amber-500/[0.12] border-l-2 border-amber-400 pl-1.5 pr-2 py-0.5">
              <AlertTriangle className="w-3 h-3 shrink-0" />
              Incomplete — excluded from PDF
            </span>
          )}
        </div>
        <button onClick={onDelete} className="text-red-400/50 hover:text-red-400 transition-colors">
          <Trash2 className="w-4 h-4" />
        </button>
      </div>

      <DayMultiPicker selectedDays={selectedDays} onChange={(days) => onChange({ ...cab, dayIndices: days, dayIndex: days[0] ?? 0 })} totalDays={totalDays} label="Select Transfer Day(s)" />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label="Vehicle Type" required value={cab.vehicleType} onChange={(v) => update("vehicleType", v)} onBlur={handleBlur} error={errors.vehicleType} placeholder="Sedan / SUV" />
        <Field label="Route" required value={cab.route} onChange={(v) => update("route", v)} onBlur={handleBlur} error={errors.route} placeholder="Delhi — Agra" />
        <Field label="Pickup Time" required value={cab.pickupTime} onChange={(v) => update("pickupTime", v)} onBlur={handleBlur} error={errors.pickupTime} placeholder="09:00 AM" />
        <Field label="Driver Name" required value={cab.driverName} onChange={(v) => update("driverName", v)} onBlur={handleBlur} error={errors.driverName} placeholder="Rajesh Kumar" />
        <Field label="Driver Contact" required value={cab.driverContact} onChange={(v) => update("driverContact", v)} onBlur={handleBlur} error={errors.driverContact} placeholder="+91 98765 43210" className="sm:col-span-2" />
      </div>

      <div className="pt-2 border-t border-slate-300/60 dark:border-white/5 space-y-2 mt-2!">
        <div className="flex items-center justify-between">
          <label className="text-xs font-semibold text-slate-600 dark:text-gray-400 flex items-center">
            <span>Cost to Agent</span>
            <span className="text-rose-400 font-bold ml-0.5" title="Required field">*</span>
          </label>
          <div className="flex items-center gap-2">
            <span className="text-[10px] uppercase font-bold text-slate-600 dark:text-zinc-400">Cost Type:</span>
            <Select value={cab.costType || "flat"} onValueChange={(v: 'per-person' | 'flat') => update("costType", v)}>
              <SelectTrigger className="the-lab-input h-7 text-xs bg-[#EFECE5] dark:bg-black/30 border-slate-300/60 dark:border-white/10 w-28 text-slate-900 dark:text-white">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-white dark:bg-obsidian-dark border-slate-300/60 dark:border-white/10 text-slate-900 dark:text-zinc-300">
                <SelectItem value="flat">Flat Cost</SelectItem>
                <SelectItem value="per-person">Per Person</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        {(cab.costType || "flat") === "flat" ? (
          <div className="grid grid-cols-1 gap-3">
            <Field label="Cost to Agent (Flat)" required type="number" value={cab.totalCost ?? cab.flatCost} onChange={(v) => { const num = v ? Number(v) : undefined; update("totalCost", num); update("flatCost", num); }} onBlur={handleBlur} error={errors.totalCost || errors.flatCost} placeholder="0" />
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label="Cost to Agent (Adult)" required type="number" value={cab.costAdult} onChange={(v) => update("costAdult", v ? Number(v) : undefined)} onBlur={handleBlur} error={errors.costAdult} placeholder="0" />
            <Field label="Cost to Agent (Child)" type="number" value={cab.costChild} onChange={(v) => update("costChild", v ? Number(v) : undefined)} placeholder="0" />
            <Field label="Cost to Agent (Infant)" type="number" value={cab.costInfant} onChange={(v) => update("costInfant", v ? Number(v) : undefined)} placeholder="0" />
          </div>
        )}
      </div>
    </div>
  );
}

// ── Bus Card ──────────────────────────────────────────────────────────────────

function BusCard({ bus, totalDays, onChange, onDelete, isCollapsed, allBuses = [] }: {
  bus: BusInfo; totalDays: number;
  onChange: (updated: BusInfo) => void; onDelete: () => void;
  isCollapsed?: boolean;
  allBuses?: BusInfo[];
}) {
  const [touched, setTouched] = useState(false);
  const selectedDays = getAssignedDays(bus);

  const validation = validateLogisticsEntry(bus, "bus");
  const isComplete = validation.isValid;
  const errors = touched ? validation.errors : {};

  const handleBlur = () => setTouched(true);

  const update = (field: keyof BusInfo, value: any) =>
    onChange({ ...bus, [field]: value } as any);

  if (isCollapsed) {
    return (
      <div className="rounded-xl border border-slate-300/60 dark:border-white/5 bg-[#EFECE5] dark:bg-white/[0.02] p-4 flex items-center justify-between gap-4 transition-all animate-in fade-in duration-200 select-none">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-primary/10 rounded-lg shrink-0">
            <Bus className="w-5 h-5 text-primary" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-semibold text-slate-900 dark:text-white">{bus.busType || "Bus Transfer"}</span>
              {!isComplete && (
                <span className="inline-flex items-center gap-1.5 text-[10px] font-bold tracking-wide uppercase text-amber-300 bg-amber-500/[0.12] border-l-2 border-amber-400 pl-1.5 pr-2 py-0.5">
                  <AlertTriangle className="w-3 h-3 shrink-0" />
                  Incomplete — excluded from PDF
                </span>
              )}
            </div>
            {bus.route && <p className="text-xs text-slate-600 dark:text-gray-400 mt-1">{bus.route}</p>}
          </div>
        </div>
        <button onClick={onDelete} className="text-red-400/50 hover:text-red-400 transition-colors p-1.5 hover:bg-white/5 rounded-lg">
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-300/60 dark:border-white/10 bg-[#EFECE5] dark:bg-white/5 p-4 space-y-3 group">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 flex-wrap">
          <Bus className="w-4 h-4 text-primary shrink-0" />
          <span className="text-sm font-semibold text-primary">Tourist Bus</span>
          {!isComplete && (
            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold tracking-wide uppercase text-amber-300 bg-amber-500/[0.12] border-l-2 border-amber-400 pl-1.5 pr-2 py-0.5">
              <AlertTriangle className="w-3 h-3 shrink-0" />
              Incomplete — excluded from PDF
            </span>
          )}
        </div>
        <button onClick={onDelete} className="text-red-400/50 hover:text-red-400 transition-colors">
          <Trash2 className="w-4 h-4" />
        </button>
      </div>

      <DayMultiPicker selectedDays={selectedDays} onChange={(days) => onChange({ ...bus, dayIndices: days, dayIndex: days[0] ?? 0 })} totalDays={totalDays} label="Select Journey Day(s)" />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label="Bus Type / Name" required value={bus.busType} onChange={(v) => update("busType", v)} onBlur={handleBlur} error={errors.busType} placeholder="Volvo Multi-Axle AC" />
        <Field label="Route / Destination" required value={bus.route} onChange={(v) => update("route", v)} onBlur={handleBlur} error={errors.route} placeholder="Manali — Chandigarh" />
        <Field label="Reporting Time" required value={bus.reportingTime} onChange={(v) => update("reportingTime", v)} onBlur={handleBlur} error={errors.reportingTime} placeholder="08:30 PM" />
        <Field label="Departure Time" required value={bus.departureTime} onChange={(v) => update("departureTime", v)} onBlur={handleBlur} error={errors.departureTime} placeholder="09:00 PM" />
        <Field label="PNR / Ticket No." required value={bus.pnr} onChange={(v) => update("pnr", v)} onBlur={handleBlur} error={errors.pnr} placeholder="BUS-PNR-123" className="sm:col-span-2" />
      </div>

      <div className="pt-2 border-t border-white/5 space-y-2 mt-2!">
        <div className="flex items-center justify-between">
          <label className="text-xs font-semibold text-slate-600 dark:text-gray-400 flex items-center">
            <span>Cost to Agent</span>
            <span className="text-rose-400 font-bold ml-0.5" title="Required field">*</span>
          </label>
          <div className="flex items-center gap-2">
            <span className="text-[10px] uppercase font-bold text-slate-600 dark:text-zinc-400">Cost Type:</span>
            <Select value={bus.costType || "per-person"} onValueChange={(v: 'per-person' | 'flat') => update("costType", v)}>
              <SelectTrigger className="the-lab-input h-7 text-xs bg-[#EFECE5] dark:bg-black/30 border-slate-300/60 dark:border-white/10 w-28 text-slate-900 dark:text-white">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-white dark:bg-obsidian-dark border-slate-300/60 dark:border-white/10 text-slate-900 dark:text-zinc-300">
                <SelectItem value="per-person">Per Person</SelectItem>
                <SelectItem value="flat">Flat Cost</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        {(bus.costType || "per-person") === "flat" ? (
          <div className="grid grid-cols-1 gap-3">
            <Field label="Cost to Agent (Flat)" required type="number" value={bus.flatCost} onChange={(v) => update("flatCost", v ? Number(v) : undefined)} onBlur={handleBlur} error={errors.flatCost} placeholder="0" />
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label="Cost to Agent (Adult)" required type="number" value={bus.costAdult} onChange={(v) => update("costAdult", v ? Number(v) : undefined)} onBlur={handleBlur} error={errors.costAdult} placeholder="0" />
            <Field label="Cost to Agent (Child)" type="number" value={bus.costChild} onChange={(v) => update("costChild", v ? Number(v) : undefined)} placeholder="0" />
            <Field label="Cost to Agent (Infant)" type="number" value={bus.costInfant} onChange={(v) => update("costInfant", v ? Number(v) : undefined)} placeholder="0" />
          </div>
        )}
      </div>
    </div>
  );
}

// ── Main HotelFlightEditor Component ──────────────────────────────────────────

interface HotelFlightEditorProps {
  hotels: HotelInfo[];
  flights: FlightInfo[];
  cabs: CabInfo[];
  buses: BusInfo[];
  totalDays: number;
  currency?: string;
  onHotelsChange: (hotels: HotelInfo[]) => void;
  onFlightsChange: (flights: FlightInfo[]) => void;
  onCabsChange: (cabs: CabInfo[]) => void;
  onBusesChange: (buses: BusInfo[]) => void;
}

export default function HotelFlightEditor({
  hotels: rawHotels = [],
  flights: rawFlights = [],
  cabs: rawCabs = [],
  buses: rawBuses = [],
  totalDays,
  currency,
  onHotelsChange,
  onFlightsChange,
  onCabsChange,
  onBusesChange,
}: HotelFlightEditorProps) {
  // Normalize on entry so every item always has a stable id.
  // useMemo keeps the references stable across re-renders when data is unchanged.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const hotels  = React.useMemo(() => normalizeHotels(rawHotels),   [JSON.stringify(rawHotels)]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const flights = React.useMemo(() => normalizeFlights(rawFlights), [JSON.stringify(rawFlights)]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const cabs    = React.useMemo(() => normalizeCabs(rawCabs),       [JSON.stringify(rawCabs)]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const buses   = React.useMemo(() => normalizeBuses(rawBuses),     [JSON.stringify(rawBuses)]);
  const [selectedEditorTab, setSelectedEditorTab] = useState<string>("hotels");
  const [slideDir, setSlideDir] = useState<"left" | "right">("right");
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [indicator, setIndicator] = useState({ left: 0, width: 0 });
  const firstRender = useRef(true);
  const [isCollapsed, setIsCollapsed] = useState(false);

  const completeHotels = useMemo(() => filterCompleteEntriesForExport(hotels, "hotel"), [hotels]);
  const completeFlights = useMemo(() => filterCompleteEntriesForExport(flights, "flight"), [flights]);
  const completeCabs = useMemo(() => filterCompleteEntriesForExport(cabs, "cab"), [cabs]);
  const completeBuses = useMemo(() => filterCompleteEntriesForExport(buses, "bus"), [buses]);

  const TAB_CONFIG = useMemo(() => [
    { value: "hotels", label: "Hotels", icon: Hotel, description: "Manage accommodation for each day", count: hotels.length },
    { value: "flights", label: "Flights", icon: Plane, description: "Manage flight transfers", count: flights.length },
    { value: "cabs", label: "Cabs", icon: Car, description: "Manage private transfers", count: cabs.length },
    { value: "buses", label: "Buses", icon: Bus, description: "Manage bus tickets", count: buses.length },
    { value: "costing", label: "Cost to Agent", icon: Calculator, description: "Logistics cost to agent overview referred in Financials", count: completeHotels.length + completeFlights.length + completeCabs.length + completeBuses.length },
  ], [hotels.length, flights.length, cabs.length, buses.length, completeHotels.length, completeFlights.length, completeCabs.length, completeBuses.length]);

  useEffect(() => {
    const idx = TAB_CONFIG.findIndex(t => t.value === selectedEditorTab);
    const el = tabRefs.current[idx];
    if (el) setIndicator({ left: el.offsetLeft, width: el.offsetWidth });
    firstRender.current = false;
  }, [selectedEditorTab, TAB_CONFIG]);

  const handleTabClick = (tabKey: string) => {
    if (tabKey === "hotels") onHotelsChange([...hotels, emptyHotel(-1)]);
    else if (tabKey === "flights") onFlightsChange([...flights, emptyFlight(0)]);
    else if (tabKey === "cabs") onCabsChange([...cabs, emptyCab(0)]);
    else if (tabKey === "buses") onBusesChange([...buses, emptyBus(0)]);
  };

  const handleTabSelect = (value: string) => {
    const oldIdx = TAB_CONFIG.findIndex(t => t.value === selectedEditorTab);
    const newIdx = TAB_CONFIG.findIndex(t => t.value === value);
    setSlideDir(newIdx > oldIdx ? "right" : "left");
    setSelectedEditorTab(value);
  };

  const updateHotel = (id: string, updated: HotelInfo) =>
    onHotelsChange(hotels.map((h) => (h.id === id ? updated : h)));

  const updateFlight = (id: string, updated: FlightInfo) =>
    onFlightsChange(flights.map((f) => (f.id === id ? updated : f)));

  const updateCab = (id: string, updated: CabInfo) =>
    onCabsChange(cabs.map((c) => (c.id === id ? updated : c)));

  const updateBus = (id: string, updated: BusInfo) =>
    onBusesChange(buses.map((b) => (b.id === id ? updated : b)));

  const deleteHotel = (id: string) => onHotelsChange(hotels.filter((h) => h.id !== id));
  const deleteFlight = (id: string) => onFlightsChange(flights.filter((f) => f.id !== id));
  const deleteCab = (id: string) => onCabsChange(cabs.filter((c) => c.id !== id));
  const deleteBus = (id: string) => onBusesChange(buses.filter((b) => b.id !== id));

  const claimDayForHotel = (claimingHotelId: string, dayIndex: number) => {
    // Single atomic update: remove day from previous owner AND add it to
    // the claiming hotel. This avoids stale-closure overwrites from two
    // separate onHotelsChange calls.
    const updatedHotels = hotels.map((h) => {
      if (h.id === claimingHotelId) {
        // Add the claimed day to this hotel
        const currentDays = getHotelDays(h);
        if (!currentDays.includes(dayIndex)) {
          const newDays = [...currentDays, dayIndex].sort((a, b) => a - b);
          return {
            ...h,
            dayIndices: newDays,
            dayIndex: newDays[0] ?? dayIndex,
            nights: newDays.length,
          };
        }
        return h;
      }
      // Remove the claimed day from any other hotel that owns it
      const days = getHotelDays(h);
      if (days.includes(dayIndex)) {
        const newDays = days.filter((d) => d !== dayIndex);
        return {
          ...h,
          dayIndices: newDays,
          dayIndex: newDays.length > 0 ? newDays[0] : -1,
          nights: newDays.length,
        };
      }
      return h;
    });
    onHotelsChange(updatedHotels);
  };

  // Costing calculations for the Costing Module overview (only complete entities)
  const hotelsTotal = useMemo(() => completeHotels.reduce((sum, h) => {
    const isFlat = h.costType === 'flat';
    const nightsCount = typeof h.nights === 'number' && h.nights > 0
      ? h.nights
      : (getHotelDays(h).length || 1);
    return sum + (isFlat ? (h.flatCost || 0) : (h.costAdult || 0) * nightsCount);
  }, 0), [completeHotels]);

  const flightsTotal = useMemo(() => completeFlights.reduce((sum, f) => {
    const isFlat = f.costType === 'flat';
    return sum + (isFlat ? (f.flatCost || 0) : (f.costAdult || 0));
  }, 0), [completeFlights]);

  const cabsTotal = useMemo(() => completeCabs.reduce((sum, c) => {
    const isFlat = (c.costType || 'flat') === 'flat';
    return sum + (isFlat ? (c.totalCost ?? c.flatCost ?? 0) : (c.costAdult || 0));
  }, 0), [completeCabs]);

  const busesTotal = useMemo(() => completeBuses.reduce((sum, b) => {
    const isFlat = b.costType === 'flat';
    return sum + (isFlat ? (b.flatCost || 0) : (b.costAdult || 0));
  }, 0), [completeBuses]);

  const grandLogisticsTotal = hotelsTotal + flightsTotal + cabsTotal + busesTotal;

  const allLogisticsItems = useMemo(() => [
    ...completeHotels.map((h) => {
      const days = getHotelDays(h);
      const nightsCount = typeof h.nights === 'number' && h.nights > 0
        ? h.nights
        : (days.length || 1);
      return {
        id: h.id,
        category: 'Hotel',
        icon: <Hotel className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />,
        name: h.name || 'Untitled Hotel',
        subtitle: `${days.length} Day(s)${nightsCount ? ` • ${nightsCount} Night(s)` : ''}`,
        costType: h.costType || 'per-person',
        unitRate: h.costType === 'flat' ? (h.flatCost || 0) : (h.costAdult || 0),
        calculatedTotal: h.costType === 'flat' ? (h.flatCost || 0) : (h.costAdult || 0) * nightsCount,
      };
    }),
    ...completeFlights.map((f) => ({
      id: f.id,
      category: 'Flight',
      icon: <Plane className="w-3.5 h-3.5 text-sky-500 dark:text-sky-400" />,
      name: `${f.airline || 'Flight'} ${f.flightNumber || ''}`.trim(),
      subtitle: `${f.departureAirport || 'DEP'} → ${f.arrivalAirport || 'ARR'}`,
      costType: f.costType || 'per-person',
      unitRate: f.costType === 'flat' ? (f.flatCost || 0) : (f.costAdult || 0),
      calculatedTotal: f.costType === 'flat' ? (f.flatCost || 0) : (f.costAdult || 0),
    })),
    ...completeCabs.map((c) => ({
      id: c.id,
      category: 'Cab',
      icon: <Car className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-400" />,
      name: c.vehicleType || 'Cab Transfer',
      subtitle: c.route || 'Local Route',
      costType: c.costType || 'flat',
      unitRate: (c.costType || 'flat') === 'flat' ? (c.totalCost ?? c.flatCost ?? 0) : (c.costAdult || 0),
      calculatedTotal: (c.costType || 'flat') === 'flat' ? (c.totalCost ?? c.flatCost ?? 0) : (c.costAdult || 0),
    })),
    ...completeBuses.map((b) => ({
      id: b.id,
      category: 'Bus',
      icon: <Bus className="w-3.5 h-3.5 text-purple-500 dark:text-purple-400" />,
      name: b.busType || 'Bus Transfer',
      subtitle: b.route || 'Bus Route',
      costType: b.costType || 'per-person',
      unitRate: b.costType === 'flat' ? (b.flatCost || 0) : (b.costAdult || 0),
      calculatedTotal: b.costType === 'flat' ? (b.flatCost || 0) : (b.costAdult || 0),
    })),
  ], [completeHotels, completeFlights, completeCabs, completeBuses]);

  const active = TAB_CONFIG.find(t => t.value === selectedEditorTab)!;
  const Icon = active.icon;

  return (
    <div className="max-w-5xl mx-auto w-full animate-in fade-in duration-300">
      <style>{`
        @keyframes slideFromRight { from { opacity:0; transform:translateX(12px); } to { opacity:1; transform:translateX(0); } }
        @keyframes slideFromLeft  { from { opacity:0; transform:translateX(-12px); } to { opacity:1; transform:translateX(0); } }
      `}</style>

      {/* Required Legend Bar */}
      <div className="flex items-center justify-between px-2 mb-3 text-xs text-slate-600 dark:text-zinc-400">
        <div className="flex items-center gap-1.5 font-medium">
          <span className="text-rose-400 font-bold text-sm">*</span>
          <span>Indicates required field</span>
          <span className="text-zinc-600 font-normal">| Only fully-completed entries are exported to PDF</span>
        </div>
      </div>

      {/* Tab bar */}
      <div className="bg-[#EFECE5]/95 dark:bg-obsidian-dark/95 backdrop-blur-xl border border-primary/20 rounded-2xl p-3 sm:p-4 mb-6 shadow-[0_0_25px_rgba(255,92,51,0.12)]">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="relative flex gap-1 pb-[1px] max-w-full overflow-x-auto no-scrollbar border-b border-primary/15 dark:border-white/[0.08]">
            {TAB_CONFIG.map((tab, i) => {
              const isSelected = selectedEditorTab === tab.value;
              const TabIcon = tab.icon;
              return (
                <button
                  key={tab.value}
                  ref={el => { tabRefs.current[i] = el; }}
                  onClick={() => handleTabSelect(tab.value)}
                  type="button"
                  className={`flex items-center gap-1.5 px-2.5 sm:px-3 pb-[8px] pt-1 cursor-pointer font-sans text-xs sm:text-sm font-semibold transition-colors duration-200 select-none rounded-t-sm whitespace-nowrap shrink-0 ${
                    isSelected
                      ? "text-primary"
                      : "text-slate-600 dark:text-zinc-400 hover:text-primary"
                  }`}
                >
                  <TabIcon className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">{tab.label}</span>
                  <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full transition-colors ${
                    isSelected ? "bg-primary/20 text-primary" : "bg-slate-200/80 dark:bg-primary/5 text-slate-700 dark:text-zinc-400"
                  }`}>{tab.count}</span>
                </button>
              );
            })}
            <div
              className="absolute bottom-0 h-[2px] rounded-full bg-primary shadow-[0_0_8px_rgba(255,92,51,0.5)]"
              style={{
                left: indicator.left,
                width: indicator.width,
                transition: firstRender.current ? 'none' : 'left 0.3s cubic-bezier(0.4,0,0.2,1), width 0.3s cubic-bezier(0.4,0,0.2,1)',
              }}
            />
          </div>

          <div className="flex items-center gap-4 flex-wrap">
            <div className="flex items-center gap-2.5">
              <div className="p-1.5 bg-primary/10 rounded-lg border border-primary/20">
                <Icon className="w-4 h-4 text-primary" />
              </div>
              <div>
                <p className="text-xs font-bold text-slate-900 dark:text-white leading-none">{active.label}</p>
                <p className="text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5 leading-none">{active.description}</p>
              </div>
            </div>

            <div className="h-6 w-[1px] bg-slate-300/60 dark:bg-white/[0.08] hidden sm:block" />

            <button
              type="button"
              onClick={() => setIsCollapsed(!isCollapsed)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-primary/20 text-primary hover:bg-primary/10 text-xs font-semibold transition-all cursor-pointer select-none animate-in fade-in duration-200"
            >
              {isCollapsed ? (
                <>
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>Edit Mode</span>
                </>
              ) : (
                <>
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span>Collapse View</span>
                </>
              )}
            </button>

            {selectedEditorTab !== "costing" && (
              <>
                <div className="h-6 w-[1px] bg-white/[0.08] hidden sm:block" />

                <button
                  type="button"
                  onClick={() => handleTabClick(selectedEditorTab)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-primary/30 text-primary text-xs font-bold hover:bg-primary/10 transition-all cursor-pointer animate-in fade-in duration-200"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add {selectedEditorTab === "flights" ? "Flight" : selectedEditorTab === "hotels" ? "Hotel" : selectedEditorTab === "cabs" ? "Cab" : "Bus"}
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Content pane */}
      <div
        key={selectedEditorTab}
        className="bg-[#EFECE5]/95 dark:bg-[#0A0A0B]/95 backdrop-blur-xl border border-slate-300/60 dark:border-white/[0.08] rounded-2xl shadow-2xl overflow-hidden"
        style={{ animation: `${slideDir === 'right' ? 'slideFromRight' : 'slideFromLeft'} 0.22s cubic-bezier(0.4,0,0.2,1) both` }}
      >
        <div className="p-6 lg:p-8">
          <div className="space-y-4 max-h-[600px] overflow-y-auto pr-2 custom-scrollbar min-h-[200px]">
            {selectedEditorTab === "hotels"
              ? hotels.map((hotel) => (
                  <HotelCard
                    key={hotel.id}
                    hotel={hotel}
                    totalDays={totalDays}
                    onChange={(updated) => updateHotel(hotel.id, updated)}
                    onDelete={() => deleteHotel(hotel.id)}
                    isCollapsed={isCollapsed}
                    allHotels={hotels}
                    onClaimDay={(dayIdx) => claimDayForHotel(hotel.id, dayIdx)}
                  />
                ))
              : null}

            {selectedEditorTab === "flights"
              ? flights.map((flight) => (
                  <FlightCard
                    key={flight.id}
                    flight={flight}
                    totalDays={totalDays}
                    onChange={(updated) => updateFlight(flight.id, updated)}
                    onDelete={() => deleteFlight(flight.id)}
                    isCollapsed={isCollapsed}
                    allFlights={flights}
                  />
                ))
              : null}

            {selectedEditorTab === "cabs"
              ? cabs.map((cab) => (
                  <CabCard
                    key={cab.id}
                    cab={cab}
                    totalDays={totalDays}
                    onChange={(updated) => updateCab(cab.id, updated)}
                    onDelete={() => deleteCab(cab.id)}
                    isCollapsed={isCollapsed}
                    allCabs={cabs}
                  />
                ))
              : null}

            {selectedEditorTab === "buses"
              ? buses.map((bus) => (
                  <BusCard
                    key={bus.id}
                    bus={bus}
                    totalDays={totalDays}
                    onChange={(updated) => updateBus(bus.id, updated)}
                    onDelete={() => deleteBus(bus.id)}
                    isCollapsed={isCollapsed}
                    allBuses={buses}
                  />
                ))
              : null}

            {selectedEditorTab === "costing" && (
              <div className="space-y-6 animate-in fade-in duration-200">
                {/* Information banner */}
                <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-800 dark:text-emerald-300 text-xs flex items-center justify-between flex-wrap gap-3">
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <div>
                      <p className="font-bold text-slate-900 dark:text-white text-sm">Logistics Cost to Agent Overview</p>
                      <p className="text-emerald-800/90 dark:text-emerald-300/80 mt-0.5">
                        These cost to agent figures are dynamically referenced in the Financials section. Rates can be set per person or as a flat cost per item.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Summary stat cards */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  <div className="p-3 rounded-xl border border-slate-300/70 dark:border-white/10 bg-white/80 dark:bg-white/5 shadow-xs space-y-1">
                    <span className="text-[10px] uppercase font-bold text-slate-600 dark:text-gray-400">Hotels ({completeHotels.length})</span>
                    <p className="text-sm font-bold text-amber-600 dark:text-amber-400 font-mono">
                      {getCurrencySymbol(currency || DEFAULT_CURRENCY)}{hotelsTotal.toLocaleString()}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl border border-slate-300/70 dark:border-white/10 bg-white/80 dark:bg-white/5 shadow-xs space-y-1">
                    <span className="text-[10px] uppercase font-bold text-slate-600 dark:text-gray-400">Flights ({completeFlights.length})</span>
                    <p className="text-sm font-bold text-sky-600 dark:text-sky-400 font-mono">
                      {getCurrencySymbol(currency || DEFAULT_CURRENCY)}{flightsTotal.toLocaleString()}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl border border-slate-300/70 dark:border-white/10 bg-white/80 dark:bg-white/5 shadow-xs space-y-1">
                    <span className="text-[10px] uppercase font-bold text-slate-600 dark:text-gray-400">Cabs ({completeCabs.length})</span>
                    <p className="text-sm font-bold text-indigo-600 dark:text-indigo-400 font-mono">
                      {getCurrencySymbol(currency || DEFAULT_CURRENCY)}{cabsTotal.toLocaleString()}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl border border-slate-300/70 dark:border-white/10 bg-white/80 dark:bg-white/5 shadow-xs space-y-1">
                    <span className="text-[10px] uppercase font-bold text-slate-600 dark:text-gray-400">Buses ({completeBuses.length})</span>
                    <p className="text-sm font-bold text-purple-600 dark:text-purple-400 font-mono">
                      {getCurrencySymbol(currency || DEFAULT_CURRENCY)}{busesTotal.toLocaleString()}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl border border-primary/30 bg-primary/10 col-span-2 sm:col-span-1 space-y-1">
                    <span className="text-[10px] uppercase font-bold text-primary">Total Cost to Agent</span>
                    <p className="text-base font-extrabold text-slate-900 dark:text-white font-mono">
                      {getCurrencySymbol(currency || DEFAULT_CURRENCY)}{grandLogisticsTotal.toLocaleString()}
                    </p>
                  </div>
                </div>

                {/* Items costing table */}
                <div className="rounded-xl border border-slate-300/70 dark:border-white/10 overflow-x-auto bg-white/80 dark:bg-black/20 shadow-xs">
                  <table className="w-full min-w-[540px] text-left text-xs text-slate-700 dark:text-zinc-300">
                    <thead className="bg-slate-100/90 dark:bg-white/5 text-[10px] uppercase text-slate-600 dark:text-zinc-400 border-b border-slate-300/70 dark:border-white/10 font-bold">
                      <tr>
                        <th className="p-3">Category</th>
                        <th className="p-3">Item Details</th>
                        <th className="p-3">Cost Type</th>
                        <th className="p-3 text-right">Cost to Agent (Rate)</th>
                        <th className="p-3 text-right">Total Cost to Agent</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-white/5">
                      {allLogisticsItems.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="p-6 text-center text-slate-500 dark:text-zinc-500 italic">
                            {hotels.length + flights.length + cabs.length + buses.length > 0
                              ? "No complete logistics items yet. Complete all required fields on hotels, flights, cabs, or buses to include them in cost to agent."
                              : "No logistics items added yet. Add hotels, flights, cabs, or buses to see cost to agent breakdown."}
                          </td>
                        </tr>
                      ) : (
                        allLogisticsItems.map((item) => (
                          <tr key={item.id} className="hover:bg-slate-50/80 dark:hover:bg-white/[0.02] transition-colors">
                            <td className="p-3">
                              <span className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                                {item.icon}
                                {item.category}
                              </span>
                            </td>
                            <td className="p-3 font-medium text-slate-900 dark:text-white">
                              {item.name}
                              {item.subtitle && <p className="text-[10px] text-slate-500 dark:text-zinc-500">{item.subtitle}</p>}
                            </td>
                            <td className="p-3">
                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                item.costType === 'flat'
                                  ? 'bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30'
                                  : 'bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'
                              }`}>
                                {item.costType === 'flat' ? 'Flat Cost' : 'Per Person'}
                              </span>
                            </td>
                            <td className="p-3 text-right font-mono font-medium text-slate-800 dark:text-zinc-200">
                              {getCurrencySymbol(currency || DEFAULT_CURRENCY)}{item.unitRate.toLocaleString()}
                            </td>
                            <td className="p-3 text-right font-mono font-bold text-primary">
                              {getCurrencySymbol(currency || DEFAULT_CURRENCY)}{item.calculatedTotal.toLocaleString()}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {selectedEditorTab !== "costing" &&
              ((selectedEditorTab === "hotels" && hotels.length === 0) ||
              (selectedEditorTab === "flights" && flights.length === 0) ||
              (selectedEditorTab === "cabs" && cabs.length === 0) ||
              (selectedEditorTab === "buses" && buses.length === 0)) && (
                <div className="flex flex-col items-center justify-center py-12 px-4 rounded-2xl border border-dashed border-white/[0.08] bg-white/[0.01]">
                  <div className="p-3 rounded-full bg-primary/10 mb-3">
                    <Plus className="w-6 h-6 text-primary/70" />
                  </div>
                  <p className="text-slate-600 dark:text-gray-400 font-medium">No {selectedEditorTab} added yet</p>
                  <p className="text-gray-500 text-xs mt-1">
                    Click <span className="text-primary font-semibold">Add {selectedEditorTab === "flights" ? "Flight" : selectedEditorTab === "hotels" ? "Hotel" : selectedEditorTab === "cabs" ? "Cab" : "Bus"}</span> to get started.
                  </p>
                </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
