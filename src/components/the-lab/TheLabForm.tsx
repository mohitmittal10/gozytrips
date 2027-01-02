// Multi-step wizard UI wrapping the input form
import React from 'react';
import { UseFormReturn, useFieldArray } from "react-hook-form";
import { format, addDays } from "date-fns";
import {
  Calendar as CalendarIcon, Check, ArrowRight, ArrowLeft, Star, Eye, ChevronDown,
  MapPin, ClipboardList, Sliders, Hotel, CheckCircle2, AlertCircle, Edit3,
  Users, DollarSign, MessageSquare, Zap, Info
} from "@/components/icons";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { theLabSteps, REVIEW_STEP_INDEX } from "@/constants/the-lab";
import type { TheLabFormValues } from "@/types/the-lab";
import {
  getLabStepStatuses,
  parseEnquiryDate,
  type EnquiryPrefillContext,
} from "@/lib/the-lab/enquiry-prefill";
import { getCurrencySymbol } from "@/lib/utils/currency";

const LabelClass = "text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-500 mb-1.5 block";

function FieldLabel({
  label,
  info,
  className,
  labelClassName,
  asFormLabel = true,
  htmlFor,
}: {
  label: string;
  info: string;
  className?: string;
  labelClassName?: string;
  asFormLabel?: boolean;
  htmlFor?: string;
}) {
  const textClasses = cn(
    "text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-500 m-0 leading-none",
    labelClassName
  );
  return (
    <div className={cn("flex items-center gap-1.5 mb-1.5", className)}>
      {asFormLabel ? (
        <FormLabel htmlFor={htmlFor} className={textClasses}>
          {label}
        </FormLabel>
      ) : (
        <label htmlFor={htmlFor} className={textClasses}>
          {label}
        </label>
      )}
      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={`About ${label}`}
            onClick={(e) => {
              e.stopPropagation();
            }}
            className="inline-flex items-center justify-center rounded-full text-zinc-400 hover:text-primary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary transition-colors cursor-pointer shrink-0"
          >
            <Info className="w-3.5 h-3.5" />
          </button>
        </PopoverTrigger>
        <PopoverContent
          side="top"
          align="start"
          className="w-60 p-2.5 text-[11px] font-normal normal-case tracking-normal leading-relaxed text-slate-700 dark:text-zinc-200 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 shadow-lg rounded-xl"
        >
          {info}
        </PopoverContent>
      </Popover>
    </div>
  );
}

export function parseCalendarDate(d: Date | string | null | undefined): Date | null {
  if (!d) return null;
  if (d instanceof Date) return isNaN(d.getTime()) ? null : d;
  if (typeof d === "string") {
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) {
      const parsed = new Date(`${d}T00:00:00`);
      return isNaN(parsed.getTime()) ? null : parsed;
    }
    const parsed = new Date(d);
    return isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

export function calculateCalendarDays(start: Date | string | null | undefined, end: Date | string | null | undefined): number {
  const s = parseCalendarDate(start);
  const e = parseCalendarDate(end);
  if (!s || !e || e < s) return 0;
  const utcStart = Date.UTC(s.getFullYear(), s.getMonth(), s.getDate());
  const utcEnd = Date.UTC(e.getFullYear(), e.getMonth(), e.getDate());
  return Math.round((utcEnd - utcStart) / (1000 * 60 * 60 * 24)) + 1;
}

interface TheLabFormProps {
  form: UseFormReturn<TheLabFormValues>;
  currentStep: number;
  setCurrentStep: (step: number) => void;
  onNext: () => void;
  onSubmit: (values: TheLabFormValues) => void;
  isGenerating: boolean;
  sidebarMode?: boolean;
  isActive?: boolean;
  enquiryContext?: EnquiryPrefillContext | null;
}

const StepDestinations = React.memo(({ form, autoFocusOrigin = true }: { form: UseFormReturn<TheLabFormValues>; autoFocusOrigin?: boolean }) => (
  <div className="space-y-3 animate-in fade-in slide-in-from-bottom-2 duration-700">
    <FormField control={form.control} name="startingLocation" render={({ field }) => (
      <FormItem className="space-y-1">
        <FieldLabel label="From" info="The city or airport where your trip starts." />
        <FormControl>
          <Input placeholder="e.g., New Delhi, India" autoFocus={autoFocusOrigin} {...field} value={field.value || ''} className="h-9 text-[13px] border-slate-300 dark:border-white/10 focus:border-primary/50 bg-white dark:bg-white/5 text-slate-900 dark:text-white backdrop-blur rounded-lg" />
        </FormControl>
        <FormMessage className="text-[10px]" />
      </FormItem>
    )} />
    <FormField control={form.control} name="destinations" render={({ field }) => (
      <FormItem className="space-y-1">
        <FieldLabel label="Places" info="Main cities or spots you want to visit, separated by commas (e.g., Paris, Rome)." />
        <FormControl>
          <Input placeholder="e.g., Paris, Rome, Florence" {...field} value={field.value || ''} className="h-9 text-[13px] border-slate-300 dark:border-white/10 focus:border-primary/50 bg-white dark:bg-white/5 text-slate-900 dark:text-white backdrop-blur rounded-lg" />
        </FormControl>
        <FormMessage className="text-[10px]" />
      </FormItem>
    )} />
    <FormField control={form.control} name="endingLocation" render={({ field }) => (
      <FormItem className="space-y-1">
        <FieldLabel label="Return To" info="Where the trip ends. Leave blank if you're returning to the starting city." />
        <FormControl>
          <Input placeholder="Same as starting city (optional)" {...field} value={field.value || ''} className="h-9 text-[13px] border-slate-300 dark:border-white/10 focus:border-primary/50 bg-white dark:bg-white/5 text-slate-900 dark:text-white backdrop-blur rounded-lg" />
        </FormControl>
        <FormMessage className="text-[10px]" />
      </FormItem>
    )} />
  </div>
));
StepDestinations.displayName = 'StepDestinations';

const StepDaywisePlan = React.memo(({ form }: { form: UseFormReturn<TheLabFormValues> }) => {
  const startDate = form.watch("startDate");
  const endDate = form.watch("endDate");
  const daywiseDestinations = form.watch("daywiseDestinations") || "";

  const dayCount = React.useMemo(() => {
    return calculateCalendarDays(startDate, endDate);
  }, [startDate, endDate]);

  const parsedStartDate = React.useMemo(() => parseCalendarDate(startDate), [startDate]);

  const [localDays, setLocalDays] = React.useState<string[]>([]);
  const lastCombinedRef = React.useRef<string>("");

  // Sync inputs from standard format Day X: Content
  React.useEffect(() => {
    if (dayCount > 0) {
      if (daywiseDestinations === lastCombinedRef.current) {
        return;
      }
      const parsed = Array(dayCount).fill("");
      const chunks = daywiseDestinations.split(/(?=(?:^|\n)\s*Day\s*\d+\s*[:\-])/i);
      chunks.forEach((chunk) => {
        const match = chunk.match(/^\s*Day\s*(\d+)\s*[:\-]\s*([\s\S]*)$/i);
        if (match) {
          const dayNum = parseInt(match[1], 10);
          if (dayNum >= 1 && dayNum <= dayCount) {
            parsed[dayNum - 1] = match[2].trim().slice(0, 300);
          }
        }
      });
      setLocalDays(parsed);
      lastCombinedRef.current = daywiseDestinations;
    }
  }, [dayCount, daywiseDestinations]);

  const handleDayChange = (index: number, val: string) => {
    const truncated = val.slice(0, 300);
    const updated = [...localDays];
    updated[index] = truncated;
    setLocalDays(updated);

    const combined = updated
      .map((content, idx) => `Day ${idx + 1}: ${content.trim()}`)
      .filter((_, idx) => updated[idx].trim().length > 0)
      .join("\n");
    
    lastCombinedRef.current = combined;
    form.setValue("daywiseDestinations", combined, { shouldDirty: true, shouldValidate: true });
  };

  if (dayCount === 0) {
    return (
      <div className="text-center py-8 text-zinc-500 animate-in fade-in duration-500">
        <p className="text-sm font-medium">Please select a valid Start and End Date first to generate your day-wise form template.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-700">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-white/5">
        <div>
          <FieldLabel
            asFormLabel={false}
            label="Daily Plan"
            info="Optional notes for each day (up to 300 characters). Leave blank and AI will plan it automatically."
            className="mb-0"
          />
          <p className="text-[10px] text-zinc-500 mt-1">Optional focus or activities per day.</p>
        </div>
        <span className="text-[10px] bg-primary/10 border border-primary/20 text-primary px-2.5 py-0.5 rounded-full font-bold">{dayCount} Days</span>
      </div>

      <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
        {Array.from({ length: dayCount }).map((_, index) => {
          const dayDate = parsedStartDate ? addDays(parsedStartDate, index) : new Date();
          const formattedDate = format(dayDate, "eee, MMM dd");
          const currentLength = (localDays[index] || "").length;

          return (
            <div key={index} className="flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-4 p-2.5 bg-slate-50/80 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl hover:border-primary/30 transition-all duration-200">
              <div className="min-w-[80px] shrink-0 sm:pt-1">
                <span className="text-[10px] font-bold text-slate-600 dark:text-zinc-400 block">DAY {index + 1}</span>
                <span className="text-[9px] text-zinc-500 font-medium block mt-0.5">{formattedDate}</span>
              </div>
              <div className="flex-1 w-full min-w-0 relative">
                <Textarea
                  placeholder="e.g., Arrive, city walk, local dinner"
                  value={localDays[index] || ""}
                  maxLength={300}
                  rows={2}
                  onChange={(e) => handleDayChange(index, e.target.value)}
                  className="min-h-[56px] text-xs md:text-xs leading-relaxed border-slate-300 dark:border-white/5 focus:border-primary/50 bg-white dark:bg-white/5 backdrop-blur rounded-lg w-full resize-none pb-5 text-slate-900 dark:text-zinc-100 placeholder:text-[11px] placeholder:text-zinc-500"
                />
                <div className="absolute bottom-1.5 right-2 flex items-center pointer-events-none select-none">
                  <span className={cn(
                    "text-[10px] font-mono tabular-nums",
                    currentLength >= 300
                      ? "text-red-400 font-bold"
                      : currentLength >= 260
                        ? "text-amber-400 font-medium"
                        : "text-zinc-500"
                  )}>
                    {currentLength}/300
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
});
StepDaywisePlan.displayName = 'StepDaywisePlan';

function StarRating({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <div className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((s) => (
        <button
          key={s}
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onChange(s);
          }}
          className="p-0.5 transition-colors"
        >
          <Star
            className={cn(
              "w-3 h-3 transition-colors",
              s <= value ? "text-yellow-400 fill-yellow-400" : "text-zinc-600"
            )}
          />
        </button>
      ))}
    </div>
  );
}

const StepStayOptions = React.memo(({ form, isActive = true }: { form: UseFormReturn<TheLabFormValues>; isActive?: boolean }) => {
  const startDate = form.watch("startDate");
  const endDate = form.watch("endDate");

  const { fields, replace } = useFieldArray({
    control: form.control,
    name: "hotels",
  });

  const replaceRef = React.useRef(replace);
  replaceRef.current = replace;

  const dayCount = React.useMemo(() => {
    return calculateCalendarDays(startDate, endDate);
  }, [startDate, endDate]);

  const staySlotsCount = Math.max(0, dayCount - 1);

  React.useEffect(() => {
    if (!isActive) return;

    if (staySlotsCount <= 0) {
      if (fields.length > 0) {
        replaceRef.current([]);
      }
      return;
    }

    const currentHotels = (form.getValues("hotels") || []).filter(
      (h: any) => h && typeof h === "object"
    );

    // Reconcile when fields length doesn't match staySlotsCount OR form raw hotels length doesn't match staySlotsCount
    if (fields.length !== staySlotsCount || currentHotels.length !== staySlotsCount) {
      const reconciled = Array.from({ length: staySlotsCount }, (_, i) => {
        const existing = currentHotels[i];
        if (existing && existing.id) {
          return {
            ...existing,
            id: existing.id,
            dayIndex: i,
            name: existing.name || "",
            address: existing.address || "",
            starRating: existing.starRating || 3,
            nights: 1,
            checkIn: existing.checkIn || "2:00 PM",
            checkOut: existing.checkOut || "11:00 AM",
            bookingRef: existing.bookingRef || "",
          };
        }
        return {
          id: `h-wiz-${Date.now()}-${i}-${Math.random().toString(36).substr(2, 4)}`,
          dayIndex: i,
          name: "",
          address: "",
          starRating: 3,
          nights: 1,
          checkIn: "2:00 PM",
          checkOut: "11:00 AM",
          bookingRef: "",
        };
      });

      replaceRef.current(reconciled);
    }
  }, [staySlotsCount, fields.length, isActive, form]);

  const parsedStartDate = React.useMemo(() => parseCalendarDate(startDate), [startDate]);

  if (dayCount <= 1) {
    return (
      <div className="text-center py-8 text-zinc-500 animate-in fade-in duration-500">
        <p className="text-sm font-medium">Please select a valid Start and End Date (at least 2 days) first to configure stay options.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-700">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/5">
        <div>
          <FieldLabel
            asFormLabel={false}
            label="Stays"
            info="Optional hotel details for each night. Anything you enter here syncs with the Logistics tab."
            className="mb-0"
          />
          <p className="text-[10px] text-zinc-500 mt-1">Optional stays for each night.</p>
        </div>
        <span className="text-[10px] bg-primary/10 border border-primary/20 text-primary px-2.5 py-0.5 rounded-full font-bold">{staySlotsCount} Nights</span>
      </div>

      <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1">
        {fields.map((field, index) => {
          const dayDate = parsedStartDate ? addDays(parsedStartDate, index) : new Date();
          const formattedDate = format(dayDate, "eee, MMM dd");
          const hotelRating = form.watch(`hotels.${index}.starRating`) || 3;

          return (
            <div key={field.id} className="p-3 bg-slate-50/80 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl hover:border-primary/30 transition-all duration-200 space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-0">
                <span className="text-[10px] font-bold text-slate-600 dark:text-zinc-400">NIGHT {index + 1} ({formattedDate})</span>
                <div className="flex items-center gap-1">
                  <span className="text-[9px] text-zinc-500 mr-1">Stars:</span>
                  <StarRating 
                    value={hotelRating} 
                    onChange={(v) => form.setValue(`hotels.${index}.starRating`, v, { shouldDirty: true, shouldValidate: true })} 
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3">
                <div className="space-y-1">
                  <FieldLabel
                    asFormLabel={false}
                    label="Hotel Name"
                    info="Name of the hotel, resort, or homestay for this night."
                    labelClassName="text-[9px] tracking-wider"
                    className="mb-0.5"
                  />
                  <Input
                    placeholder="e.g., Marriott, Cozy Homestay"
                    {...form.register(`hotels.${index}.name` as const)}
                    className="h-8.5 text-xs border-slate-300 dark:border-white/5 bg-white dark:bg-white/5 text-slate-900 dark:text-white backdrop-blur rounded-lg"
                  />
                </div>
                <div className="space-y-1">
                  <FieldLabel
                    asFormLabel={false}
                    label="City"
                    info="The city or area where this stay is located."
                    labelClassName="text-[9px] tracking-wider"
                    className="mb-0.5"
                  />
                  <Input
                    placeholder="e.g., Delhi, Paris"
                    {...form.register(`hotels.${index}.address` as const)}
                    className="h-8.5 text-xs border-slate-300 dark:border-white/5 bg-white dark:bg-white/5 text-slate-900 dark:text-white backdrop-blur rounded-lg"
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
});
StepStayOptions.displayName = 'StepStayOptions';

import { GlassCalendar } from "@/components/ui/glass-calendar";

const StepDates = React.memo(({ form, sidebarMode }: { form: UseFormReturn<TheLabFormValues>, sidebarMode?: boolean }) => {
  const [startOpen, setStartOpen] = React.useState(false);
  const [endOpen, setEndOpen] = React.useState(false);

  const startDate = form.watch("startDate");

  const handleStartDateSelect = (date: Date) => {
    form.setValue("startDate", date, { shouldValidate: true, shouldDirty: true });
    setStartOpen(false);

    // Automatically set end date to the next date/month if not set or if current endDate <= new startDate
    const currentEndDate = form.getValues("endDate");
    if (!currentEndDate || new Date(currentEndDate).getTime() <= new Date(date).getTime()) {
      const nextDay = addDays(date, 1);
      form.setValue("endDate", nextDay, { shouldValidate: true, shouldDirty: true });
    }
  };

  const handleEndDateSelect = (date: Date) => {
    form.setValue("endDate", date, { shouldValidate: true, shouldDirty: true });
    setEndOpen(false);
  };

  const effectiveMinEndDate = React.useMemo(() => {
    const parsed = parseCalendarDate(startDate);
    if (parsed) {
      return addDays(parsed, 1);
    }
    return addDays(new Date(), 1);
  }, [startDate]);

  return (
    <div className={cn("grid gap-4 animate-in fade-in slide-in-from-bottom-2 duration-700", sidebarMode ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2")}>
      <FormField control={form.control} name="startDate" render={({ field }) => {
        const parsedVal = parseCalendarDate(field.value);
        return (
        <FormItem className="space-y-1">
          <FieldLabel label="Start" info="The first day of your trip." />
          <Popover open={startOpen} onOpenChange={setStartOpen}>
            <PopoverTrigger asChild>
              <FormControl>
                <Button type="button" variant="outline" className={cn("w-full justify-start text-left font-normal px-3 py-2 h-9 text-[13px] border-slate-300 dark:border-white/10 bg-white dark:bg-white/5 text-slate-900 dark:text-white backdrop-blur rounded-lg", !parsedVal && "text-muted-foreground/50")}>
                  <CalendarIcon className="mr-2 h-4 w-4 flex-shrink-0 text-foreground/40" />
                  {parsedVal ? <span className="font-medium">{format(parsedVal, "MMM dd, yyyy")}</span> : <span>Select date</span>}
                </Button>
              </FormControl>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0 border-none bg-transparent shadow-2xl rounded-3xl" align="start">
              <GlassCalendar
                selectedDate={parsedVal || undefined}
                onDateSelect={handleStartDateSelect}
                minDate={new Date()}
              />
            </PopoverContent>
          </Popover>
          <FormMessage className="text-[10px]" />
        </FormItem>
        );
      }} />
      <FormField control={form.control} name="endDate" render={({ field }) => {
        const parsedVal = parseCalendarDate(field.value);
        return (
        <FormItem className="space-y-1">
          <FieldLabel label="End" info="The last day of your trip. Must be after the start date." />
          <Popover open={endOpen} onOpenChange={setEndOpen}>
            <PopoverTrigger asChild>
              <FormControl>
                <Button type="button" variant="outline" className={cn("w-full justify-start text-left font-normal px-3 py-2 h-9 text-[13px] border-slate-300 dark:border-white/10 bg-white dark:bg-white/5 text-slate-900 dark:text-white backdrop-blur rounded-lg", !parsedVal && "text-muted-foreground/50")}>
                  <CalendarIcon className="mr-2 h-4 w-4 flex-shrink-0 text-foreground/40" />
                  {parsedVal ? <span className="font-medium">{format(parsedVal, "MMM dd, yyyy")}</span> : <span>Select date</span>}
                </Button>
              </FormControl>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0 border-none bg-transparent shadow-2xl rounded-3xl" align="start">
              <GlassCalendar
                selectedDate={parsedVal || undefined}
                onDateSelect={handleEndDateSelect}
                minDate={effectiveMinEndDate}
              />
            </PopoverContent>
          </Popover>
          <FormMessage className="text-[10px]" />
        </FormItem>
        );
      }} />
    </div>
  );
});
StepDates.displayName = 'StepDates';

const StepPreferences = React.memo(({ form, sidebarMode }: { form: UseFormReturn<TheLabFormValues>, sidebarMode?: boolean }) => {
  const leisureEnabled = form.watch("leisureTime");
  const startDate = form.watch("startDate");
  const endDate = form.watch("endDate");
  const dayCount = React.useMemo(() => calculateCalendarDays(startDate, endDate), [startDate, endDate]);
  const parsedStartDate = React.useMemo(() => parseCalendarDate(startDate), [startDate]);

  return (
    <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-700">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <FormField control={form.control} name="tripType" render={({ field }) => (
          <FormItem className="space-y-1">
            <FieldLabel label="Style" info="Sets the overall vibe and pace of activities in your itinerary." />
            <Select onValueChange={field.onChange} value={field.value || "relaxed"} defaultValue={field.value || "relaxed"}>
              <FormControl>
                <SelectTrigger className="h-9 text-[13px] border-slate-300 dark:border-white/10 bg-white dark:bg-white/5 backdrop-blur rounded-lg text-slate-900 dark:text-white">
                  <SelectValue placeholder="Select type" />
                </SelectTrigger>
              </FormControl>
              <SelectContent className="bg-white dark:bg-zinc-900 border-slate-200 dark:border-white/10 text-slate-900 dark:text-white">
                <SelectItem value="adventurous">Adventurous</SelectItem>
                <SelectItem value="scenic">Scenic</SelectItem>
                <SelectItem value="relaxed">Relaxed</SelectItem>
                <SelectItem value="cultural">Cultural</SelectItem>
                <SelectItem value="romantic">Romantic</SelectItem>
                <SelectItem value="family">Family</SelectItem>
                <SelectItem value="foodie">Foodie</SelectItem>
              </SelectContent>
            </Select>
            <FormMessage className="text-[10px]" />
          </FormItem>
        )} />
        <FormField control={form.control} name="mealPlan" render={({ field }) => (
          <FormItem className="space-y-1">
            <FieldLabel label="Meals" info="Which meals are included at your stay (CP = breakfast, MAP = breakfast & dinner, AP = all meals, EP = none)." />
            <Select onValueChange={field.onChange} value={field.value || "CP"} defaultValue={field.value || "CP"}>
              <FormControl>
                <SelectTrigger className="h-9 text-[13px] border-slate-300 dark:border-white/10 bg-white dark:bg-white/5 backdrop-blur rounded-lg text-slate-900 dark:text-white">
                  <SelectValue placeholder="Select Meal Plan" />
                </SelectTrigger>
              </FormControl>
              <SelectContent className="bg-white dark:bg-zinc-900 border-slate-200 dark:border-white/10 text-slate-900 dark:text-white">
                <SelectItem value="CP">Breakfast Included (CP)</SelectItem>
                <SelectItem value="MAP">Breakfast & Dinner (MAP)</SelectItem>
                <SelectItem value="AP">All Meals Included (AP)</SelectItem>
                <SelectItem value="EP">Room Only / No Meals (EP)</SelectItem>
              </SelectContent>
            </Select>
            <FormMessage className="text-[10px]" />
          </FormItem>
        )} />
        <FormField control={form.control} name="travelTimePreference" render={({ field }) => (
          <FormItem className="space-y-1">
            <FieldLabel label="Travel Time" info="Your preferred time of day for long journeys between cities." />
            <Select onValueChange={field.onChange} value={field.value || "no_preference"} defaultValue={field.value || "no_preference"}>
              <FormControl>
                <SelectTrigger className="h-9 text-[13px] border-slate-300 dark:border-white/10 bg-white dark:bg-white/5 backdrop-blur rounded-lg text-slate-900 dark:text-white">
                  <SelectValue placeholder="Preference" />
                </SelectTrigger>
              </FormControl>
              <SelectContent className="bg-white dark:bg-zinc-900 border-slate-200 dark:border-white/10 text-slate-900 dark:text-white">
                <SelectItem value="no_preference">No preference</SelectItem>
                <SelectItem value="avoid_night_travel">Avoid night</SelectItem>
                <SelectItem value="prefer_morning_travel">Morning</SelectItem>
                <SelectItem value="prefer_afternoon_travel">Afternoon</SelectItem>
                <SelectItem value="prefer_night_travel">Night</SelectItem>
              </SelectContent>
            </Select>
            <FormMessage className="text-[10px]" />
          </FormItem>
        )} />
      </div>

      <div className="space-y-1">
        <FieldLabel asFormLabel={false} label="Transport" info="Pick the ways you prefer to travel between destinations." />
        <FormField control={form.control} name="travelMethods" render={({ field }) => {
          const methods = ["Flight", "Train", "Bus", "Cab", "Ferry"];
          return (
            <div className="flex flex-wrap gap-2">
              {methods.map((method) => {
                const isSelected = field.value?.includes(method);
                return (
                  <button
                    key={method}
                    type="button"
                    onClick={() => {
                      const current = field.value || [];
                      const next = isSelected
                        ? current.filter((m) => m !== method)
                        : [...current, method];
                      field.onChange(next);
                    }}
                    className={cn(
                      "px-3 py-1.5 rounded-lg border text-[11px] font-medium transition-all duration-200 cursor-pointer",
                      isSelected 
                        ? "bg-primary/20 border-primary/50 text-primary" 
                        : "bg-slate-100/80 dark:bg-white/5 border-slate-300 dark:border-white/10 text-slate-700 dark:text-zinc-400 hover:bg-slate-200/80 dark:hover:bg-white/10"
                    )}
                  >
                    {method}
                  </button>
                );
              })}
            </div>
          );
        }} />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
        <FormField control={form.control} name="mustInclude" render={({ field }) => (
          <FormItem className="space-y-1">
            <FieldLabel label="Must-See" info="Specific places, activities, or food spots you definitely want included." />
            <FormControl>
              <Textarea placeholder="e.g., Eiffel Tower" {...field} value={field.value || ''} className="min-h-[80px] border-slate-300 dark:border-white/10 bg-white dark:bg-white/5 text-slate-900 dark:text-white backdrop-blur rounded-xl p-3 resize-none text-xs md:text-xs placeholder:text-[11px]" />
            </FormControl>
            <FormMessage className="text-[10px]" />
          </FormItem>
        )} />
        <FormField control={form.control} name="avoid" render={({ field }) => (
          <FormItem className="space-y-1">
            <FieldLabel label="Skip" info="Anything you'd like to leave out (e.g., long queues, steep hikes)." />
            <FormControl>
              <Textarea placeholder="e.g., Long queues" {...field} value={field.value || ''} className="min-h-[80px] border-slate-300 dark:border-white/10 bg-white dark:bg-white/5 text-slate-900 dark:text-white backdrop-blur rounded-xl p-3 resize-none text-xs md:text-xs placeholder:text-[11px]" />
            </FormControl>
            <FormMessage className="text-[10px]" />
          </FormItem>
        )} />
      </div>

      <div className="space-y-3 rounded-xl border border-slate-300 dark:border-white/10 bg-white dark:bg-white/5 backdrop-blur px-3.5 py-3">
        <FormField control={form.control} name="leisureTime" render={({ field }) => (
          <FormItem className="flex flex-row items-center justify-between space-y-0">
            <FieldLabel
              label="Free Time"
              info="Turn on to schedule relaxed, unscheduled time during the trip."
              className="mb-0"
              labelClassName="tracking-[0.1em]"
            />
            <FormControl>
              <Switch
                className="scale-75 origin-right"
                checked={!!field.value}
                onCheckedChange={(checked) => {
                  field.onChange(checked);
                  if (!checked) {
                    form.setValue("leisureDay", undefined, { shouldDirty: true, shouldValidate: true });
                  }
                }}
              />
            </FormControl>
          </FormItem>
        )} />

        {leisureEnabled && (
          <FormField control={form.control} name="leisureDay" render={({ field }) => (
            <FormItem className="pt-2.5 border-t border-slate-200/80 dark:border-white/10 space-y-1 animate-in fade-in slide-in-from-top-1 duration-200">
              <FieldLabel
                label="Which Day?"
                info="Pick a specific day for extra leisure time, or choose Any day to spread it out."
                labelClassName="text-[9px] tracking-[0.15em]"
              />
              {dayCount > 0 ? (
                <Select
                  onValueChange={(val) => field.onChange(val === "any" ? undefined : Number(val))}
                  value={field.value ? String(field.value) : "any"}
                >
                  <FormControl>
                    <SelectTrigger className="h-9 text-[12px] border-slate-300 dark:border-white/10 bg-white dark:bg-white/5 backdrop-blur rounded-lg text-slate-900 dark:text-white">
                      <SelectValue placeholder="Choose a day" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent className="bg-white dark:bg-zinc-900 border-slate-200 dark:border-white/10 text-slate-900 dark:text-white max-h-60">
                    <SelectItem value="any">Any day (spread across trip)</SelectItem>
                    {Array.from({ length: dayCount }).map((_, idx) => {
                      const d = parsedStartDate ? addDays(parsedStartDate, idx) : null;
                      const label = d ? `Day ${idx + 1} (${format(d, "eee, MMM dd")})` : `Day ${idx + 1}`;
                      return (
                        <SelectItem key={idx + 1} value={String(idx + 1)}>
                          {label}
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              ) : (
                <FormControl>
                  <Input
                    type="number"
                    min={1}
                    max={30}
                    placeholder="e.g., Day 2 (leave blank for any day)"
                    {...field}
                    value={field.value || ''}
                    onChange={(e) => {
                      const v = e.target.value;
                      field.onChange(v === "" ? undefined : Number(v));
                    }}
                    className="h-9 text-[12px] border-slate-300 dark:border-white/10 bg-white dark:bg-white/5 text-slate-900 dark:text-white backdrop-blur rounded-lg placeholder:text-[11px]"
                  />
                </FormControl>
              )}
              <FormMessage className="text-[10px]" />
            </FormItem>
          )} />
        )}
      </div>
    </div>
  );
});
StepPreferences.displayName = 'StepPreferences';
const MEAL_PLAN_LABELS: Record<string, string> = {
  CP: "Breakfast Included (CP)",
  MAP: "Breakfast & Dinner (MAP)",
  AP: "All Meals Included (AP)",
  EP: "Room Only / No Meals (EP)",
};

const STEP_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  destinations: MapPin,
  dates: CalendarIcon,
  daywise: ClipboardList,
  preferences: Sliders,
  stays: Hotel,
  review: CheckCircle2,
};

const TopSectionNavigation = ({
  currentStep,
  setCurrentStep,
  values,
  allowAllSteps,
}: {
  currentStep: number;
  setCurrentStep: (step: number) => void;
  values: Partial<TheLabFormValues>;
  allowAllSteps: boolean;
}) => {
  const statuses = React.useMemo(() => getLabStepStatuses(values), [values]);
  const hasDestinations = Boolean(values.destinations && values.destinations.trim().length > 0);

  return (
    <div className="space-y-3">
      <nav
        aria-label="Itinerary form sections"
        className="flex flex-wrap items-center justify-center gap-1 sm:gap-2 py-1"
      >
        {theLabSteps.map((step, index) => {
          const Icon = STEP_ICONS[step.key] || CheckCircle2;
          const isActive = index === currentStep;
          const stepStatus = statuses[step.key] || "optional";
          const isEnabled = allowAllSteps || index <= currentStep || hasDestinations;

          return (
            <button
              key={step.id}
              type="button"
              aria-label={step.label}
              title={step.label}
              aria-current={isActive ? "step" : undefined}
              data-step-key={step.key}
              disabled={!isEnabled}
              onClick={() => {
                if (isEnabled) setCurrentStep(index);
              }}
              className={cn(
                "group relative flex items-center px-2.5 sm:px-3 py-2 rounded-full border-0 text-xs sm:text-[13px] font-semibold transition-all duration-300 ease-out cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
                isActive
                  ? "bg-primary/10 dark:bg-primary/15 text-primary"
                  : stepStatus === "complete"
                    ? "text-emerald-600 dark:text-emerald-400 hover:bg-slate-200/50 dark:hover:bg-white/[0.06]"
                    : stepStatus === "incomplete" && allowAllSteps
                      ? "text-amber-600 dark:text-amber-400 hover:bg-slate-200/50 dark:hover:bg-white/[0.06]"
                      : "text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/50 dark:hover:bg-white/[0.06]"
              )}
            >
              <Icon
                className={cn(
                  "h-[18px] w-[18px] shrink-0 transition-transform duration-300 ease-out",
                  isActive ? "scale-105" : "group-hover:scale-110"
                )}
              />
              <span
                className={cn(
                  "grid transition-[grid-template-columns,opacity,margin] duration-300 ease-out",
                  isActive
                    ? "grid-cols-[1fr] opacity-100 ml-2"
                    : "grid-cols-[0fr] opacity-0 ml-0"
                )}
              >
                <span className="overflow-hidden whitespace-nowrap">
                  {step.label}
                </span>
              </span>
              {!isActive && stepStatus === "incomplete" && allowAllSteps && (
                <span
                  className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0"
                  title="Required fields incomplete"
                />
              )}
            </button>
          );
        })}
      </nav>
      <div className="overflow-hidden rounded-full bg-slate-200 dark:bg-white/5 h-[2px]">
        <div
          className="h-full bg-primary/70 transition-all duration-500 ease-out"
          style={{ width: `${((currentStep + 1) / theLabSteps.length) * 100}%` }}
        />
      </div>
    </div>
  );
};

const StepReviewConfirm = ({
  values,
  enquiryContext,
  onJumpToStep,
}: {
  values: Partial<TheLabFormValues>;
  enquiryContext?: EnquiryPrefillContext | null;
  onJumpToStep: (step: number) => void;
}) => {
  const statuses = React.useMemo(() => getLabStepStatuses(values), [values]);
  const startDate = parseEnquiryDate(values.startDate as any);
  const endDate = parseEnquiryDate(values.endDate as any);
  const dayCount = calculateCalendarDays(startDate, endDate);
  const nightsCount = Math.max(0, dayCount - 1);
  const configuredHotels = (values.hotels || []).filter(
    (h: any) => h && typeof h.name === "string" && h.name.trim().length > 0
  );
  const daywiseLines = (values.daywiseDestinations || "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  const missingSections: Array<{ label: string; stepIndex: number }> = [];
  if (statuses.destinations === "incomplete") {
    missingSections.push({ label: "Destinations", stepIndex: 0 });
  }
  if (statuses.dates === "incomplete") {
    missingSections.push({ label: "Dates", stepIndex: 1 });
  }

  const totalPax = enquiryContext
    ? enquiryContext.adultPax + enquiryContext.childPax + enquiryContext.infantPax
    : 0;
  const formattedBudget =
    enquiryContext?.budget && Number(enquiryContext.budget) > 0
      ? `${getCurrencySymbol(enquiryContext.currency as any)}${Number(enquiryContext.budget).toLocaleString("en-IN")}`
      : null;

  return (
    <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-500">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-white/10">
        <div>
          <span className={LabelClass}>Final Review</span>
          <p className="text-xs text-slate-600 dark:text-zinc-400">
            Verify each section below or jump back to any tab before confirming generation.
          </p>
        </div>
        <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-primary/10 text-primary border border-primary/20">
          {missingSections.length === 0 ? "Ready to Generate" : `${missingSections.length} Section Needs Input`}
        </span>
      </div>

      {missingSections.length > 0 && (
        <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-medium text-amber-800 dark:text-amber-300">
            <AlertCircle className="w-4 h-4 shrink-0 text-amber-500" />
            <span>
              Complete required details in{" "}
              <strong>{missingSections.map((s) => s.label).join(" & ")}</strong> before confirming.
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {missingSections.map((sec) => (
              <button
                key={sec.stepIndex}
                type="button"
                onClick={() => onJumpToStep(sec.stepIndex)}
                className="px-2.5 py-1 rounded-lg bg-amber-500 text-white text-[11px] font-bold hover:bg-amber-600 transition-colors cursor-pointer"
              >
                Fix {sec.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {enquiryContext && (
        <div className="p-4 rounded-2xl bg-purple-500/5 dark:bg-purple-500/10 border border-purple-500/20 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-purple-600 dark:text-purple-300 flex items-center gap-1.5">
              <ClipboardList className="w-3.5 h-3.5" /> Lead Enquiry Context
            </span>
            <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">
              {enquiryContext.clientName}
              {enquiryContext.clientEmail ? ` · ${enquiryContext.clientEmail}` : ""}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700 dark:text-zinc-300">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Users className="w-3.5 h-3.5 text-purple-500" />
              {totalPax} Pax ({enquiryContext.adultPax}A
              {enquiryContext.childPax > 0 ? ` · ${enquiryContext.childPax}C` : ""}
              {enquiryContext.infantPax > 0 ? ` · ${enquiryContext.infantPax}I` : ""})
            </span>
            {formattedBudget && (
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                <DollarSign className="w-3.5 h-3.5" />
                Budget: {formattedBudget}
              </span>
            )}
          </div>
          {enquiryContext.specialRequests && (
            <div className="pt-1.5 border-t border-purple-500/15 text-xs text-slate-700 dark:text-zinc-300 flex items-start gap-1.5">
              <MessageSquare className="w-3.5 h-3.5 text-purple-500 shrink-0 mt-0.5" />
              <span>
                <strong className="text-slate-900 dark:text-white">Client Note:</strong>{" "}
                {enquiryContext.specialRequests}
              </span>
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {/* Section 1: Destinations */}
        <div className="p-4 rounded-2xl bg-slate-50/90 dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.08] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-zinc-400 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-primary" /> 1. Destinations
            </span>
            <button
              type="button"
              onClick={() => onJumpToStep(0)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline cursor-pointer"
            >
              <Edit3 className="w-3 h-3" /> Edit
            </button>
          </div>
          <div className="space-y-1 text-xs">
            <p className="text-slate-600 dark:text-zinc-400">
              From:{" "}
              <strong className="text-slate-900 dark:text-white">
                {values.startingLocation?.trim() || "Missing"}
              </strong>
            </p>
            <p className="text-slate-600 dark:text-zinc-400">
              Visiting:{" "}
              <strong className="text-slate-900 dark:text-white">
                {values.destinations?.trim() || "Missing"}
              </strong>
            </p>
            <p className="text-slate-600 dark:text-zinc-400">
              Return:{" "}
              <strong className="text-slate-900 dark:text-white">
                {values.endingLocation?.trim() || values.startingLocation?.trim() || "Same as origin"}
              </strong>
            </p>
          </div>
        </div>

        {/* Section 2: Dates */}
        <div className="p-4 rounded-2xl bg-slate-50/90 dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.08] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-zinc-400 flex items-center gap-1.5">
              <CalendarIcon className="w-3.5 h-3.5 text-primary" /> 2. Dates
            </span>
            <button
              type="button"
              onClick={() => onJumpToStep(1)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline cursor-pointer"
            >
              <Edit3 className="w-3 h-3" /> Edit
            </button>
          </div>
          <div className="space-y-1 text-xs">
            {startDate && endDate && endDate > startDate ? (
              <>
                <p className="font-semibold text-slate-900 dark:text-white">
                  {format(startDate, "MMM dd, yyyy")} → {format(endDate, "MMM dd, yyyy")}
                </p>
                <p className="text-slate-600 dark:text-zinc-400">
                  Duration: <strong>{dayCount} Days / {nightsCount} Nights</strong>
                </p>
              </>
            ) : (
              <p className="text-amber-600 dark:text-amber-400 font-medium">
                Valid start and end dates required
              </p>
            )}
          </div>
        </div>

        {/* Section 3: Day-wise Plan */}
        <div className="p-4 rounded-2xl bg-slate-50/90 dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.08] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-zinc-400 flex items-center gap-1.5">
              <ClipboardList className="w-3.5 h-3.5 text-primary" /> 3. Day-wise Plan
            </span>
            <button
              type="button"
              onClick={() => onJumpToStep(2)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline cursor-pointer"
            >
              <Edit3 className="w-3 h-3" /> Edit
            </button>
          </div>
          {daywiseLines.length > 0 ? (
            <ul className="space-y-1 text-xs text-slate-700 dark:text-zinc-300 max-h-24 overflow-y-auto pr-1">
              {daywiseLines.map((line, i) => (
                <li key={i} className="truncate" title={line}>
                  {line}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              No manual day overrides — AI will structure each day automatically.
            </p>
          )}
        </div>

        {/* Section 5: Stay Options */}
        <div className="p-4 rounded-2xl bg-slate-50/90 dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.08] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-zinc-400 flex items-center gap-1.5">
              <Hotel className="w-3.5 h-3.5 text-primary" /> 5. Stay Options
            </span>
            <button
              type="button"
              onClick={() => onJumpToStep(4)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline cursor-pointer"
            >
              <Edit3 className="w-3 h-3" /> Edit
            </button>
          </div>
          {configuredHotels.length > 0 ? (
            <ul className="space-y-1 text-xs text-slate-700 dark:text-zinc-300 max-h-24 overflow-y-auto pr-1">
              {configuredHotels.map((h: any, idx: number) => (
                <li key={h.id || idx} className="truncate">
                  Night {(h.dayIndex ?? idx) + 1}: <strong>{h.name}</strong>
                  {h.address ? ` (${h.address})` : ""}
                  {h.starRating ? ` · ${h.starRating}★` : ""}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              No hotels added yet — you can add or update stays anytime in the Logistics tab.
            </p>
          )}
        </div>
      </div>

      {/* Section 4: Preferences (full width) */}
      <div className="p-4 rounded-2xl bg-slate-50/90 dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.08] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-zinc-400 flex items-center gap-1.5">
            <Sliders className="w-3.5 h-3.5 text-primary" /> 4. Preferences &amp; Guardrails
          </span>
          <button
            type="button"
            onClick={() => onJumpToStep(3)}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline cursor-pointer"
          >
            <Edit3 className="w-3 h-3" /> Edit
          </button>
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-white/[0.05] border border-slate-200 dark:border-white/10 text-slate-800 dark:text-zinc-200 capitalize">
            Style: <strong>{values.tripType || "relaxed"}</strong>
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-white/[0.05] border border-slate-200 dark:border-white/10 text-slate-800 dark:text-zinc-200">
            Meals: <strong>{MEAL_PLAN_LABELS[values.mealPlan || "CP"] || values.mealPlan || "CP"}</strong>
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-white/[0.05] border border-slate-200 dark:border-white/10 text-slate-800 dark:text-zinc-200 capitalize">
            Timing: <strong>{(values.travelTimePreference || "no_preference").replace(/_/g, " ")}</strong>
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-white/[0.05] border border-slate-200 dark:border-white/10 text-slate-800 dark:text-zinc-200">
            Leisure:{" "}
            <strong>
              {values.leisureTime
                ? values.leisureDay
                  ? `Day ${values.leisureDay}`
                  : "Yes"
                : "No"}
            </strong>
          </span>
          {values.travelMethods && values.travelMethods.length > 0 && (
            <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-white/[0.05] border border-slate-200 dark:border-white/10 text-slate-800 dark:text-zinc-200">
              Transport: <strong>{values.travelMethods.join(", ")}</strong>
            </span>
          )}
        </div>

        {(values.mustInclude || values.avoid) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-xs">
            {values.mustInclude && (
              <div className="p-2.5 rounded-xl bg-emerald-500/5 border border-emerald-500/20 text-slate-700 dark:text-zinc-300">
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 block mb-0.5">
                  Must Include
                </span>
                <p className="whitespace-pre-wrap break-words">{values.mustInclude}</p>
              </div>
            )}
            {values.avoid && (
              <div className="p-2.5 rounded-xl bg-rose-500/5 border border-rose-500/20 text-slate-700 dark:text-zinc-300">
                <span className="text-[10px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 block mb-0.5">
                  Things to Avoid
                </span>
                <p className="whitespace-pre-wrap break-words">{values.avoid}</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

const WizardInputSummary = ({ form, currentStep }: { form: UseFormReturn<TheLabFormValues>; currentStep: number }) => {
  const [isOpen, setIsOpen] = React.useState(false);
  const values = form.getValues();

  // Hidden on step 0 and on the dedicated Review & Confirm step
  if (currentStep === 0 || currentStep === REVIEW_STEP_INDEX) return null;

  const summaryItems = [];

  if (currentStep > 0 && values.startingLocation) {
    summaryItems.push({
      label: "Locations",
      value: `${values.startingLocation}${values.endingLocation ? ` → ${values.endingLocation}` : ""} (${values.destinations || "TBD"})`
    });
  }

  if (currentStep > 1 && values.startDate && values.endDate) {
    summaryItems.push({
      label: "Dates",
      value: `${format(new Date(values.startDate), "MMM dd")} - ${format(new Date(values.endDate), "MMM dd, yyyy")}`
    });
  }

  if (currentStep > 2 && values.daywiseDestinations) {
    summaryItems.push({
      label: "Custom Plan",
      value: values.daywiseDestinations
    });
  }

  if (currentStep > 3) {
    const prefList = [];
    if (values.tripType) prefList.push(`Style: ${values.tripType}`);
    if (values.mealPlan) {
      const mealLabels: Record<string, string> = {
        CP: "Breakfast Included (CP)",
        MAP: "Breakfast & Dinner (MAP)",
        AP: "All Meals Included (AP)",
        EP: "Room Only (EP)",
      };
      prefList.push(`Meals: ${mealLabels[values.mealPlan] || values.mealPlan}`);
    }
    if (values.travelTimePreference && values.travelTimePreference !== "no_preference") prefList.push(`Timing: ${values.travelTimePreference.replace(/_/g, ' ')}`);
    if (values.mustInclude) prefList.push(`Must Include: ${values.mustInclude}`);
    if (values.avoid) prefList.push(`Avoid: ${values.avoid}`);
    
    if (prefList.length > 0) {
      summaryItems.push({
        label: "Preferences",
        value: prefList.join(" | ")
      });
    }
  }

  if (summaryItems.length === 0) return null;

  return (
    <div className="border border-slate-200 dark:border-white/5 bg-slate-50/80 dark:bg-white/[0.02] backdrop-blur-md rounded-xl overflow-hidden transition-all duration-300">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200 transition-colors cursor-pointer"
      >
        <span className="flex items-center gap-1.5">
          <Eye className="w-3.5 h-3.5 text-primary shrink-0" />
          Review Form Progress
        </span>
        <ChevronDown 
          className="w-3.5 h-3.5 transition-transform duration-300"
          style={{ transform: isOpen ? 'rotate(180deg)' : 'none' }}
        />
      </button>
      
      {isOpen && (
        <div className="px-4 pb-3 pt-1 border-t border-slate-200 dark:border-white/5 space-y-2 animate-in fade-in slide-in-from-top-2 duration-300">
          {summaryItems.map((item, idx) => (
            <div key={idx} className="flex flex-col sm:flex-row sm:items-start text-[11px] gap-1 sm:gap-4 py-1 border-b border-slate-100 dark:border-white/[0.02] last:border-0">
              <span className="font-bold text-slate-500 dark:text-zinc-500 uppercase tracking-widest sm:w-24 shrink-0">{item.label}</span>
              <span className="text-slate-800 dark:text-zinc-300 break-words line-clamp-2" title={item.value}>{item.value}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};


const TheLabForm = React.memo(function TheLabForm({
  form, currentStep, setCurrentStep, onNext, onSubmit, isGenerating, sidebarMode, isActive = true, enquiryContext
}: TheLabFormProps) {
  const { toast } = useToast();
  const watchedValues = form.watch();
  const allowAllSteps = Boolean(enquiryContext) || Boolean(watchedValues?.destinations?.trim());
  const isReviewStep = currentStep === REVIEW_STEP_INDEX;

  const handleConfirmAndGenerate = async (e: React.MouseEvent) => {
    e.preventDefault();
    // Clean stale hotel entries from RHF's internal registry.
    // RHF's shouldUnregister:false default keeps registrations from
    // previously-rendered hotel inputs alive, causing getValues() to
    // reconstruct partial objects (with only name/address) at old indices.
    // Filter to only keep entries that have both id and dayIndex, capped at staySlotsCount.
    const rawHotels = form.getValues("hotels") || [];
    const cleanHotels = rawHotels.filter(
      (h: any) => h && typeof h.id === 'string' && h.id.length > 0 && typeof h.dayIndex === 'number'
    );
    const dayCount = calculateCalendarDays(form.getValues("startDate"), form.getValues("endDate"));
    const maxStaySlots = Math.max(0, dayCount - 1);
    const finalHotels = dayCount > 0 ? cleanHotels.slice(0, maxStaySlots) : cleanHotels;
    if (finalHotels.length !== rawHotels.length) {
      form.setValue("hotels", finalHotels, { shouldValidate: false });
    }
    // Validate ALL fields explicitly before submitting
    const isValid = await form.trigger();
    if (isValid) {
      onSubmit(form.getValues());
    } else {
      console.error("[TheLabForm] Validation failed. Errors:", JSON.stringify(form.formState.errors, null, 2));
      const errors = form.formState.errors;
      const errorKeys = Object.keys(errors);
      const extractMessage = (err: unknown): string | undefined => {
        if (!err || typeof err !== "object") return undefined;
        if (typeof (err as any).message === "string" && (err as any).message.trim()) {
          return (err as any).message;
        }
        if (Array.isArray(err)) {
          for (const item of err) {
            const msg = extractMessage(item);
            if (msg) return msg;
          }
        } else {
          for (const val of Object.values(err as Record<string, unknown>)) {
            const msg = extractMessage(val);
            if (msg) return msg;
          }
        }
        return undefined;
      };
      const errorMessage = extractMessage(errors) || "Please complete all required fields before generating.";

      toast({
        variant: "destructive",
        title: "Incomplete Trip Details",
        description: errorMessage,
      });

      // Automatically navigate user to the step that has the invalid field
      for (let sIdx = 0; sIdx < theLabSteps.length; sIdx++) {
        const stepFields = theLabSteps[sIdx].fields as readonly string[];
        if (stepFields.some(f => errorKeys.includes(f))) {
          setCurrentStep(sIdx);
          break;
        }
      }
    }
  };

  return (
    <Form {...form}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (currentStep < REVIEW_STEP_INDEX) {
            onNext();
          }
          // Last step: handled by the button's onClick directly
        }}
        className="space-y-4 sm:space-y-5"
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            // Prevent default Enter key behavior and call onNext if not on last step
            if (currentStep < REVIEW_STEP_INDEX) {
              const target = e.target as HTMLElement;
              // Don't interfere with textareas or buttons that might have their own behavior
              if (target.tagName !== "TEXTAREA" && target.getAttribute("role") !== "button" && target.tagName !== "BUTTON") {
                e.preventDefault();
                onNext();
              }
            }
          }
        }}
      >
        {!sidebarMode && (
          <TopSectionNavigation
            currentStep={currentStep}
            setCurrentStep={setCurrentStep}
            values={watchedValues}
            allowAllSteps={allowAllSteps}
          />
        )}

        <WizardInputSummary form={form} currentStep={currentStep} />

        {currentStep === 0 && <StepDestinations form={form} autoFocusOrigin={!enquiryContext} />}
        {currentStep === 1 && <StepDates form={form} sidebarMode={sidebarMode} />}
        {currentStep === 2 && <StepDaywisePlan form={form} />}
        {currentStep === 3 && <StepPreferences form={form} sidebarMode={sidebarMode} />}
        {currentStep === 4 && isActive && <StepStayOptions form={form} isActive={isActive} />}
        {isReviewStep && (
          <StepReviewConfirm
            values={watchedValues}
            enquiryContext={enquiryContext}
            onJumpToStep={setCurrentStep}
          />
        )}

        {/* Actions */}
        <div className="space-y-3 pt-2">
          {!isReviewStep ? (
            <Button key="btn-continue" type="button" onClick={(e) => { e.preventDefault(); onNext(); }} className="w-full h-9 sm:h-10 group transition-all duration-300 hover:shadow-lg bg-primary text-white rounded-lg cursor-pointer">
              <span className="flex items-center justify-center gap-2 text-[13px] font-bold">
                {currentStep === REVIEW_STEP_INDEX - 1
                  ? "Continue to Review & Confirm"
                  : `Next: ${theLabSteps[currentStep + 1]?.label || "Continue"}`}
                <ArrowRight className="h-4 w-4 group-hover:translate-x-0.5 duration-300" strokeWidth={2} />
              </span>
            </Button>
          ) : (
            <Button
              key="btn-generate"
              type="button"
              disabled={isGenerating}
              onClick={handleConfirmAndGenerate}
              className="w-full h-9 sm:h-10 hover:shadow-lg aurora-gradient text-white rounded-lg cursor-pointer shadow-md"
            >
              <span className="flex items-center justify-center gap-2 text-[13px] font-bold">
                <Zap className="h-4 w-4" />
                {isGenerating ? "Crafting Your Journey..." : "Confirm & Generate Itinerary"}
                {!isGenerating && <Check className="h-4 w-4 ml-1" strokeWidth={2} />}
              </span>
            </Button>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            {currentStep > 0 ? (
              <button
                type="button"
                onClick={() => setCurrentStep(currentStep - 1)}
                className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-slate-500 dark:text-zinc-500 hover:text-slate-900 dark:hover:text-zinc-300 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to {theLabSteps[currentStep - 1]?.label || "Previous"}
              </button>
            ) : (
              <span />
            )}

            {!isReviewStep && allowAllSteps && (
              <button
                type="button"
                onClick={() => setCurrentStep(REVIEW_STEP_INDEX)}
                className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-primary hover:underline cursor-pointer"
              >
                Skip to Review &amp; Confirm
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </form>
    </Form>
  );
});

export default TheLabForm;


