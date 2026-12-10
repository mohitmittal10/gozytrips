"use client";

import * as React from "react";
import { format } from "date-fns";
import { Calendar as CalendarIcon, X } from "@/components/icons";
import { GlassCalendar } from "@/components/ui/glass-calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/**
 * Parse a YYYY-MM-DD (or ISO) string or Date into a local midnight Date without UTC shift.
 */
export function parseCalendarDateString(value?: string | Date | null): Date | undefined {
    if (!value) return undefined;
    if (value instanceof Date) {
        return Number.isNaN(value.getTime())
            ? undefined
            : new Date(value.getFullYear(), value.getMonth(), value.getDate());
    }
    const trimmed = String(value).trim();
    if (!trimmed) return undefined;
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
    if (match) {
        const year = Number(match[1]);
        const month = Number(match[2]);
        const day = Number(match[3]);
        const parsed = new Date(year, month - 1, day);
        if (
            parsed.getFullYear() === year &&
            parsed.getMonth() === month - 1 &&
            parsed.getDate() === day
        ) {
            return parsed;
        }
        return undefined;
    }
    const fallback = new Date(trimmed);
    if (Number.isNaN(fallback.getTime())) return undefined;
    return new Date(fallback.getFullYear(), fallback.getMonth(), fallback.getDate());
}

/**
 * Format a Date into a local YYYY-MM-DD string without UTC timezone drift.
 */
export function formatCalendarDateString(date?: Date | null): string {
    if (!date || Number.isNaN(date.getTime())) return "";
    return format(date, "yyyy-MM-dd");
}

export interface GlassDatePickerProps {
    value?: Date | string | null;
    onChange?: (value: string) => void;
    onDateChange?: (date: Date | undefined) => void;
    minDate?: Date | string | null;
    maxDate?: Date | string | null;
    placeholder?: string;
    displayFormat?: string;
    clearable?: boolean;
    disabled?: boolean;
    tabIndex?: number;
    id?: string;
    name?: string;
    align?: "start" | "center" | "end";
    className?: string;
    showIcon?: boolean;
    iconClassName?: string;
    "aria-label"?: string;
    title?: string;
}

/**
 * Standard glassmorphic date picker backed by GlassCalendar and Radix Popover.
 * Automatically portals into any enclosing dialog so pointer events remain interactive.
 */
export const GlassDatePicker = React.forwardRef<HTMLButtonElement, GlassDatePickerProps>(
    (
        {
            value,
            onChange,
            onDateChange,
            minDate,
            maxDate,
            placeholder = "Select date",
            displayFormat = "MMM dd, yyyy",
            clearable = false,
            disabled = false,
            tabIndex,
            id,
            name,
            align = "start",
            className,
            showIcon = true,
            iconClassName,
            "aria-label": ariaLabel,
            title,
        },
        forwardedRef
    ) => {
        const [open, setOpen] = React.useState(false);
        const [portalContainer, setPortalContainer] = React.useState<HTMLElement | null>(null);
        const internalRef = React.useRef<HTMLButtonElement | null>(null);

        const assignRef = React.useCallback(
            (node: HTMLButtonElement | null) => {
                internalRef.current = node;
                if (typeof forwardedRef === "function") {
                    forwardedRef(node);
                } else if (forwardedRef) {
                    forwardedRef.current = node;
                }
            },
            [forwardedRef]
        );

        const selectedDate = React.useMemo(() => parseCalendarDateString(value), [value]);
        const resolvedMinDate = React.useMemo(() => parseCalendarDateString(minDate), [minDate]);
        const resolvedMaxDate = React.useMemo(() => parseCalendarDateString(maxDate), [maxDate]);

        const handleOpenChange = React.useCallback(
            (nextOpen: boolean) => {
                if (disabled && nextOpen) return;
                if (nextOpen && typeof document !== "undefined") {
                    const dialogEl = internalRef.current?.closest('[data-radix-dialog="true"]') as HTMLElement | null;
                    setPortalContainer(dialogEl);
                }
                setOpen(nextOpen);
            },
            [disabled]
        );

        const handleSelect = React.useCallback(
            (date: Date) => {
                const localDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
                onChange?.(formatCalendarDateString(localDate));
                onDateChange?.(localDate);
                setOpen(false);
            },
            [onChange, onDateChange]
        );

        const handleClear = React.useCallback(() => {
            onChange?.("");
            onDateChange?.(undefined);
            setOpen(false);
        }, [onChange, onDateChange]);

        return (
            <Popover open={open} onOpenChange={handleOpenChange}>
                <PopoverTrigger asChild>
                    <button
                        ref={assignRef}
                        id={id}
                        name={name}
                        type="button"
                        disabled={disabled}
                        tabIndex={tabIndex}
                        aria-label={ariaLabel}
                        title={title}
                        className={cn(
                            "inline-flex items-center justify-start gap-2 text-left font-normal transition-colors",
                            "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary/50",
                            "disabled:cursor-not-allowed disabled:opacity-50",
                            className
                        )}
                    >
                        {showIcon && (
                            <CalendarIcon
                                className={cn("h-4 w-4 shrink-0 opacity-60", iconClassName)}
                            />
                        )}
                        <span className={cn("truncate", selectedDate ? "font-medium" : "opacity-55")}>
                            {selectedDate ? format(selectedDate, displayFormat) : placeholder}
                        </span>
                    </button>
                </PopoverTrigger>
                <PopoverContent
                    container={portalContainer ?? undefined}
                    align={align}
                    sideOffset={6}
                    className="z-[120] w-auto p-0 border-none bg-transparent shadow-2xl rounded-3xl"
                >
                    <div className="flex flex-col">
                        <GlassCalendar
                            selectedDate={selectedDate}
                            onDateSelect={handleSelect}
                            minDate={resolvedMinDate}
                            maxDate={resolvedMaxDate}
                        />
                        {clearable && selectedDate && (
                            <button
                                type="button"
                                onClick={handleClear}
                                className="mt-1.5 self-center inline-flex items-center gap-1 rounded-full bg-zinc-950/95 px-3 py-1 text-[11px] font-medium text-white/75 shadow-lg backdrop-blur-xl transition-colors hover:bg-zinc-900 hover:text-white"
                            >
                                <X className="h-3.5 w-3.5" />
                                Clear date
                            </button>
                        )}
                    </div>
                </PopoverContent>
            </Popover>
        );
    }
);

GlassDatePicker.displayName = "GlassDatePicker";
export default GlassDatePicker;
