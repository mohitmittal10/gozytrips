import React from 'react';
import { AppIcon, type MaterialIconName } from '@/components/icons';

export type StitchIconName = MaterialIconName;

/** Inline SVG icon using Material vector geometry so html2canvas renders reliably without ligature fonts. */
export const StitchIcon = ({
    name,
    size = 15,
    color = 'currentColor',
    className,
    style,
}: {
    name: StitchIconName;
    size?: number;
    color?: string;
    className?: string;
    style?: React.CSSProperties;
}) => (
    <AppIcon
        name={name}
        size={size}
        color={color}
        className={className}
        style={{ display: 'inline-block', verticalAlign: 'middle', flexShrink: 0, ...style }}
    />
);

export const getValidDayNumbers = (dayIndex?: number, dayIndices?: number[]): number[] => {
    const raw = Array.isArray(dayIndices) && dayIndices.length > 0
        ? dayIndices
        : (typeof dayIndex === 'number' && dayIndex >= 0 ? [dayIndex] : []);
    return Array.from(new Set(raw.filter((d) => typeof d === 'number' && d >= 0))).sort((a, b) => a - b);
};

export const formatDaySpan = (daysZeroBased: number[]): string => {
    if (daysZeroBased.length === 0) return '';
    const oneBased = daysZeroBased.map((d) => d + 1);
    if (oneBased.length === 1) return `Day ${oneBased[0]}`;
    const isConsecutive = oneBased.every((d, idx) => idx === 0 || d === oneBased[idx - 1] + 1);
    if (isConsecutive) return `Day ${oneBased[0]}–${oneBased[oneBased.length - 1]}`;
    return `Days ${oneBased.join(', ')}`;
};

export const formatStayChipLabel = (stays: { dayIndex: number; nights: number }[], fallbackNights?: number): string => {
    const days = Array.from(new Set((stays || []).map((s) => s.dayIndex).filter((d) => d >= 0))).sort((a, b) => a - b);
    const totalNights = stays && stays.length > 0
        ? stays.reduce((sum, s) => sum + (typeof s.nights === 'number' ? s.nights : 1), 0)
        : (fallbackNights || 0);
    const dayLabel = formatDaySpan(days);
    const nightsLabel = totalNights > 0 ? `${totalNights} ${totalNights === 1 ? 'Night' : 'Nights'}` : '';
    if (dayLabel && nightsLabel) return `${dayLabel} • ${nightsLabel}`;
    return dayLabel || nightsLabel || '';
};

export const splitRouteStops = (route?: string, allowDashAndTo = false): string[] => {
    if (!route || typeof route !== 'string') return [];
    const pattern = allowDashAndTo
        ? /\s*(?:→|->|=>|—|\s+-\s+|\s+to\s+)\s*/i
        : /\s*(?:→|->|=>|—)\s*/;
    return route.split(pattern).map((s) => s.trim()).filter(Boolean);
};

export const parseTimeToMinutes = (timeStr?: string): { minutes: number; dayOffset: number } | null => {
    if (!timeStr || typeof timeStr !== 'string') return null;
    let dayOffset = 0;
    const offsetMatch = timeStr.match(/\(\s*\+(\d+)\s*d?(?:ays?)?\s*\)|\+(\d+)\s*d?(?:ays?)?\b/i);
    if (offsetMatch) {
        dayOffset = parseInt(offsetMatch[1] || offsetMatch[2] || '0', 10) || 0;
    }
    const match = timeStr.match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
    if (!match) return null;
    let hours = parseInt(match[1], 10);
    const mins = parseInt(match[2], 10);
    const meridiem = match[3]?.toUpperCase();
    if (isNaN(hours) || isNaN(mins) || mins < 0 || mins >= 60) return null;
    if (meridiem) {
        if (hours < 1 || hours > 12) return null;
        if (meridiem === 'PM' && hours !== 12) hours += 12;
        if (meridiem === 'AM' && hours === 12) hours = 0;
    } else if (hours < 0 || hours >= 24) {
        return null;
    }
    return { minutes: hours * 60 + mins, dayOffset };
};

export const formatDurationMinutes = (totalMins: number): string => {
    const h = Math.floor(totalMins / 60);
    const m = totalMins % 60;
    if (h > 0 && m > 0) return `${h}h ${m}m`;
    if (h > 0) return `${h}h`;
    return `${m}m`;
};

/** Computes duration between departure and arrival strings (supports 12h/24h and +N day offsets). */
export const calculateDuration = (startStr?: string, endStr?: string): { formatted: string; minutes: number } | null => {
    const start = parseTimeToMinutes(startStr);
    const end = parseTimeToMinutes(endStr);
    if (!start || !end) return null;
    let diff = (end.dayOffset - start.dayOffset) * 1440 + (end.minutes - start.minutes);
    if (diff < 0) diff += 1440;
    if (diff <= 0) return null;
    return { formatted: formatDurationMinutes(diff), minutes: diff };
};

export const hexToRgb = (hex: string, fallback = '168, 85, 247'): string => {
    const clean = (hex || '').replace('#', '').trim();
    const expanded = clean.length === 3
        ? clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2]
        : clean;
    if (expanded.length === 6) {
        const r = parseInt(expanded.substring(0, 2), 16);
        const g = parseInt(expanded.substring(2, 4), 16);
        const b = parseInt(expanded.substring(4, 6), 16);
        if (!isNaN(r) && !isNaN(g) && !isNaN(b)) {
            return `${r}, ${g}, ${b}`;
        }
    }
    return fallback;
};

export const parseAirportDisplay = (raw?: string): { code: string; city?: string } => {
    if (!raw || typeof raw !== 'string') return { code: '' };
    const trimmed = raw.trim();
    const parts = trimmed.split(/\s*[—–-]\s*/);
    if (parts.length >= 2 && parts[0].trim().length <= 5) {
        return { code: parts[0].trim(), city: parts.slice(1).join(' - ').trim() };
    }
    return { code: trimmed };
};
