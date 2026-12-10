"use client";

import React, { useEffect, useRef, useState } from 'react';

export type BrandSurfaceMode = 'light' | 'dark';

export interface SurfacePalette {
    background: string;
    bgHex: string;
    border: string;
    boxShadow: string;
    textColor: string;
    subtextColor: string;
    monogramBg: string;
    monogramColor: string;
    monogramBorder?: string;
}

export interface AgencyBrandThemeStyle {
    preferredSurface: BrandSurfaceMode;
    /** Default surface for logo plaque before pixel inspection or if CORS prevents reading pixels. */
    fallbackLogoSurface: BrandSurfaceMode;
    light: SurfacePalette;
    dark: SurfacePalette;
    borderRadius: string;
    plaqueRadius: string;
    fontFamily: string;
    nameFontWeight?: number;
    nameLetterSpacing?: string;
    nameTextTransform?: 'uppercase' | 'none';
}

function parseHexToRgb(hex?: string): [number, number, number] | null {
    if (!hex || typeof hex !== 'string') return null;
    const clean = hex.trim().replace('#', '');
    if (clean.length === 3) {
        const r = parseInt(clean[0] + clean[0], 16);
        const g = parseInt(clean[1] + clean[1], 16);
        const b = parseInt(clean[2] + clean[2], 16);
        if ([r, g, b].some(Number.isNaN)) return null;
        return [r, g, b];
    }
    if (clean.length === 6) {
        const r = parseInt(clean.substring(0, 2), 16);
        const g = parseInt(clean.substring(2, 4), 16);
        const b = parseInt(clean.substring(4, 6), 16);
        if ([r, g, b].some(Number.isNaN)) return null;
        return [r, g, b];
    }
    return null;
}

function relativeLuminance(r: number, g: number, b: number): number {
    const toLinear = (c: number) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function contrastRatio(lumA: number, lumB: number): number {
    const hi = Math.max(lumA, lumB);
    const lo = Math.min(lumA, lumB);
    return (hi + 0.05) / (lo + 0.05);
}

/** Returns '#0f172a' or '#ffffff' for legible text on top of a custom hex background color. */
export function getContrastTextColor(hexColor?: string, fallback = '#ffffff'): string {
    const rgb = parseHexToRgb(hexColor);
    if (!rgb) return fallback;
    const lum = relativeLuminance(rgb[0], rgb[1], rgb[2]);
    return lum > 0.42 ? '#0f172a' : '#ffffff';
}

export function getAgencyInitials(name?: string): string {
    const cleaned = (name || '').trim();
    if (!cleaned) return 'TA';
    const words = cleaned.split(/\s+/).filter(Boolean);
    if (words.length >= 2) {
        return `${words[0][0]}${words[1][0]}`.toUpperCase();
    }
    return cleaned.substring(0, 2).toUpperCase();
}

/**
 * Inspects a loaded logo image on a tiny offscreen canvas so light/white logos
 * automatically receive a dark theme plaque and dark logos receive a light plaque,
 * preventing logos from disappearing on matching or image backgrounds.
 */
function detectOptimalLogoSurface(
    img: HTMLImageElement,
    preferred: BrandSurfaceMode,
    lightHex: string,
    darkHex: string
): BrandSurfaceMode | null {
    if (!img || !img.complete || img.naturalWidth === 0 || img.naturalHeight === 0) {
        return null;
    }

    try {
        const size = 32;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return null;

        ctx.clearRect(0, 0, size, size);
        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);

        // Check corner pixels to determine whether the logo has an opaque background
        const corners = [
            0,
            (size - 1) * 4,
            (size - 1) * size * 4,
            ((size - 1) * size + (size - 1)) * 4,
        ];
        const opaqueCorners = corners.filter((idx) => data[idx + 3] > 230);
        if (opaqueCorners.length === 4) {
            let cornerLumSum = 0;
            opaqueCorners.forEach((idx) => {
                cornerLumSum += relativeLuminance(data[idx], data[idx + 1], data[idx + 2]);
            });
            const avgCornerLum = cornerLumSum / 4;
            if (avgCornerLum >= 0.5) return 'light';
            if (avgCornerLum <= 0.25) return 'dark';
        }

        // Analyze non-transparent foreground pixels
        let totalWeight = 0;
        let lumSum = 0;
        let lightPixels = 0;
        let darkPixels = 0;
        let rSum = 0;
        let gSum = 0;
        let bSum = 0;

        for (let i = 0; i < data.length; i += 4) {
            const alpha = data[i + 3];
            if (alpha < 40) continue;
            const w = alpha / 255;
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];
            const lum = relativeLuminance(r, g, b);

            totalWeight += w;
            lumSum += lum * w;
            rSum += r * w;
            gSum += g * w;
            bSum += b * w;

            if (lum > 0.55) lightPixels += w;
            else if (lum < 0.22) darkPixels += w;
        }

        if (totalWeight === 0) return null;

        const lightRatio = lightPixels / totalWeight;
        const darkRatio = darkPixels / totalWeight;

        if (lightRatio >= 0.62) return 'dark';
        if (darkRatio >= 0.62) return 'light';

        const avgLum = relativeLuminance(rSum / totalWeight, gSum / totalWeight, bSum / totalWeight);
        const lightBgRgb = parseHexToRgb(lightHex) || [255, 255, 255];
        const darkBgRgb = parseHexToRgb(darkHex) || [15, 23, 42];
        const lightBgLum = relativeLuminance(lightBgRgb[0], lightBgRgb[1], lightBgRgb[2]);
        const darkBgLum = relativeLuminance(darkBgRgb[0], darkBgRgb[1], darkBgRgb[2]);

        const cLight = contrastRatio(avgLum, lightBgLum);
        const cDark = contrastRatio(avgLum, darkBgLum);

        if (preferred === 'dark' && cDark >= 2.8) return 'dark';
        if (preferred === 'light' && cLight >= 2.8) return 'light';

        return cDark > cLight ? 'dark' : 'light';
    } catch {
        // CORS-tainted canvas: fall back gracefully
        return null;
    }
}

export function getAgencyBrandStyle(theme: string, accentColor?: string): AgencyBrandThemeStyle {
    const accent = accentColor && accentColor.trim() ? accentColor.trim() : undefined;

    switch (theme) {
        case 'dark': {
            const neon = accent || '#a855f7';
            return {
                preferredSurface: 'dark',
                fallbackLogoSurface: 'light',
                borderRadius: '10px',
                plaqueRadius: '8px',
                fontFamily: "'Outfit', 'Plus Jakarta Sans', sans-serif",
                nameFontWeight: 800,
                nameLetterSpacing: '0.6px',
                light: {
                    background: '#f8fafc',
                    bgHex: '#f8fafc',
                    border: `1.5px solid ${neon}`,
                    boxShadow: `0 0 0 1px rgba(15, 23, 42, 0.25), 0 8px 24px rgba(0, 0, 0, 0.45)`,
                    textColor: '#0f172a',
                    subtextColor: '#475569',
                    monogramBg: neon,
                    monogramColor: getContrastTextColor(neon, '#ffffff'),
                },
                dark: {
                    background: '#0f172a',
                    bgHex: '#0f172a',
                    border: `1.5px solid ${neon}`,
                    boxShadow: `0 0 0 1px rgba(255, 255, 255, 0.14), 0 8px 24px rgba(0, 0, 0, 0.55)`,
                    textColor: '#f8fafc',
                    subtextColor: '#94a3b8',
                    monogramBg: neon,
                    monogramColor: getContrastTextColor(neon, '#ffffff'),
                },
            };
        }
        case 'luxury': {
            const gold = '#c9a84c';
            return {
                preferredSurface: 'dark',
                fallbackLogoSurface: 'light',
                borderRadius: '6px',
                plaqueRadius: '4px',
                fontFamily: "'Crimson Pro', Georgia, serif",
                nameFontWeight: 700,
                nameLetterSpacing: '1.8px',
                nameTextTransform: 'uppercase',
                light: {
                    background: '#faf6ee',
                    bgHex: '#faf6ee',
                    border: `1px solid ${gold}`,
                    boxShadow: '0 0 0 1px rgba(10, 10, 9, 0.28), 0 8px 24px rgba(0, 0, 0, 0.45)',
                    textColor: '#14120f',
                    subtextColor: '#5c5447',
                    monogramBg: gold,
                    monogramColor: '#0a0a09',
                    monogramBorder: '1px solid rgba(10, 10, 9, 0.2)',
                },
                dark: {
                    background: '#14120f',
                    bgHex: '#14120f',
                    border: `1px solid rgba(201, 168, 76, 0.55)`,
                    boxShadow: '0 0 0 1px rgba(245, 240, 232, 0.14), 0 8px 24px rgba(0, 0, 0, 0.55)',
                    textColor: '#f5f0e8',
                    subtextColor: '#c9a84c',
                    monogramBg: gold,
                    monogramColor: '#0a0a09',
                },
            };
        }
        case 'desert':
            return {
                preferredSurface: 'light',
                fallbackLogoSurface: 'light',
                borderRadius: '12px',
                plaqueRadius: '10px',
                fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif",
                nameFontWeight: 700,
                nameLetterSpacing: '1.2px',
                nameTextTransform: 'uppercase',
                light: {
                    background: '#fdf8f0',
                    bgHex: '#fdf8f0',
                    border: '1px solid rgba(180, 139, 99, 0.55)',
                    boxShadow: '0 0 0 1px rgba(255, 255, 255, 0.72), 0 10px 28px rgba(42, 30, 22, 0.28)',
                    textColor: '#433429',
                    subtextColor: '#b48b63',
                    monogramBg: '#433429',
                    monogramColor: '#fdf8f0',
                },
                dark: {
                    background: '#2a1e16',
                    bgHex: '#2a1e16',
                    border: '1px solid rgba(251, 146, 60, 0.45)',
                    boxShadow: '0 0 0 1px rgba(253, 248, 240, 0.22), 0 10px 28px rgba(0, 0, 0, 0.45)',
                    textColor: '#fdf8f0',
                    subtextColor: '#fb923c',
                    monogramBg: '#b48b63',
                    monogramColor: '#ffffff',
                },
            };
        case 'editorial': {
            const gold = accent || '#b8860b';
            return {
                preferredSurface: 'light',
                fallbackLogoSurface: 'light',
                borderRadius: '6px',
                plaqueRadius: '4px',
                fontFamily: "'Plus Jakarta Sans', sans-serif",
                nameFontWeight: 700,
                nameLetterSpacing: '1.5px',
                nameTextTransform: 'uppercase',
                light: {
                    background: '#fdfcfa',
                    bgHex: '#fdfcfa',
                    border: `1px solid ${gold}`,
                    boxShadow: '0 0 0 1px rgba(255, 255, 255, 0.75), 0 8px 24px rgba(15, 23, 42, 0.24)',
                    textColor: '#0f172a',
                    subtextColor: '#64748b',
                    monogramBg: '#0f172a',
                    monogramColor: gold,
                    monogramBorder: `1px solid ${gold}`,
                },
                dark: {
                    background: '#0f172a',
                    bgHex: '#0f172a',
                    border: `1px solid ${gold}`,
                    boxShadow: '0 0 0 1px rgba(255, 255, 255, 0.2), 0 8px 24px rgba(0, 0, 0, 0.42)',
                    textColor: '#fdfcfa',
                    subtextColor: gold,
                    monogramBg: gold,
                    monogramColor: '#0f172a',
                },
            };
        }
        case 'corporate': {
            const brand = accent || '#0f172a';
            return {
                preferredSurface: 'light',
                fallbackLogoSurface: 'light',
                borderRadius: '8px',
                plaqueRadius: '6px',
                fontFamily: "'Montserrat', 'Helvetica Neue', sans-serif",
                nameFontWeight: 800,
                nameLetterSpacing: '1.2px',
                nameTextTransform: 'uppercase',
                light: {
                    background: '#ffffff',
                    bgHex: '#ffffff',
                    border: '1px solid rgba(15, 23, 42, 0.16)',
                    boxShadow: '0 0 0 1px rgba(255, 255, 255, 0.8), 0 4px 14px rgba(15, 23, 42, 0.14)',
                    textColor: '#0f172a',
                    subtextColor: '#64748b',
                    monogramBg: brand,
                    monogramColor: getContrastTextColor(brand, '#ffffff'),
                },
                dark: {
                    background: '#0f172a',
                    bgHex: '#0f172a',
                    border: '1px solid rgba(255, 255, 255, 0.24)',
                    boxShadow: '0 0 0 1px rgba(15, 23, 42, 0.4), 0 4px 14px rgba(0, 0, 0, 0.28)',
                    textColor: '#ffffff',
                    subtextColor: '#cbd5e1',
                    monogramBg: '#ffffff',
                    monogramColor: '#0f172a',
                },
            };
        }
        case 'minimalist': {
            const brand = accent || '#0f172a';
            return {
                preferredSurface: 'light',
                fallbackLogoSurface: 'light',
                borderRadius: '4px',
                plaqueRadius: '4px',
                fontFamily: "'Outfit', 'Plus Jakarta Sans', sans-serif",
                nameFontWeight: 800,
                nameLetterSpacing: '1.4px',
                nameTextTransform: 'uppercase',
                light: {
                    background: '#ffffff',
                    bgHex: '#ffffff',
                    border: '1px solid rgba(15, 23, 42, 0.18)',
                    boxShadow: '0 0 0 1px rgba(255, 255, 255, 0.85), 0 6px 20px rgba(15, 23, 42, 0.22)',
                    textColor: '#0f172a',
                    subtextColor: '#64748b',
                    monogramBg: brand,
                    monogramColor: getContrastTextColor(brand, '#ffffff'),
                },
                dark: {
                    background: '#0f172a',
                    bgHex: '#0f172a',
                    border: '1px solid rgba(255, 255, 255, 0.26)',
                    boxShadow: '0 0 0 1px rgba(0, 0, 0, 0.4), 0 6px 20px rgba(0, 0, 0, 0.36)',
                    textColor: '#ffffff',
                    subtextColor: '#94a3b8',
                    monogramBg: '#ffffff',
                    monogramColor: '#0f172a',
                },
            };
        }
        case 'tropical':
            return {
                preferredSurface: 'light',
                fallbackLogoSurface: 'light',
                borderRadius: '14px',
                plaqueRadius: '10px',
                fontFamily: "'Plus Jakarta Sans', sans-serif",
                nameFontWeight: 700,
                nameLetterSpacing: '0.6px',
                light: {
                    background: '#ffffff',
                    bgHex: '#ffffff',
                    border: '1.5px solid #c8dff3',
                    boxShadow: '0 0 0 1px rgba(255, 255, 255, 0.8), 0 8px 24px rgba(15, 40, 70, 0.22)',
                    textColor: '#294e75',
                    subtextColor: '#538ab8',
                    monogramBg: '#294e75',
                    monogramColor: '#ffffff',
                },
                dark: {
                    background: '#1e3c72',
                    bgHex: '#1e3c72',
                    border: '1.5px solid rgba(168, 198, 226, 0.55)',
                    boxShadow: '0 0 0 1px rgba(15, 23, 42, 0.3), 0 8px 24px rgba(15, 23, 42, 0.38)',
                    textColor: '#ffffff',
                    subtextColor: '#a8c6e2',
                    monogramBg: '#7caed6',
                    monogramColor: '#ffffff',
                },
            };
        case 'magazine':
            return {
                preferredSurface: 'light',
                fallbackLogoSurface: 'light',
                borderRadius: '4px',
                plaqueRadius: '4px',
                fontFamily: "'Plus Jakarta Sans', sans-serif",
                nameFontWeight: 700,
                nameLetterSpacing: '2px',
                nameTextTransform: 'uppercase',
                light: {
                    background: '#FAF7F2',
                    bgHex: '#FAF7F2',
                    border: '1px solid #d4c9b8',
                    boxShadow: '0 0 0 1px rgba(255, 255, 255, 0.72), 0 6px 20px rgba(28, 25, 23, 0.26)',
                    textColor: '#1C1917',
                    subtextColor: '#57534E',
                    monogramBg: '#d4533b',
                    monogramColor: '#ffffff',
                },
                dark: {
                    background: '#1C1917',
                    bgHex: '#1C1917',
                    border: '1px solid rgba(250, 247, 242, 0.28)',
                    boxShadow: '0 0 0 1px rgba(0, 0, 0, 0.35), 0 6px 20px rgba(0, 0, 0, 0.4)',
                    textColor: '#FAF7F2',
                    subtextColor: '#d4533b',
                    monogramBg: '#d4533b',
                    monogramColor: '#ffffff',
                },
            };
        case 'journal':
            return {
                preferredSurface: 'light',
                fallbackLogoSurface: 'light',
                borderRadius: '4px',
                plaqueRadius: '3px',
                fontFamily: "'JetBrains Mono', monospace",
                nameFontWeight: 600,
                nameLetterSpacing: '0.14em',
                nameTextTransform: 'uppercase',
                light: {
                    background: '#fffdf8',
                    bgHex: '#fffdf8',
                    border: '1px solid #cbb48a',
                    boxShadow: '0 2px 8px rgba(43, 36, 29, 0.14)',
                    textColor: '#2b241d',
                    subtextColor: '#5c4f42',
                    monogramBg: '#c83e37',
                    monogramColor: '#ffffff',
                },
                dark: {
                    background: '#2b241d',
                    bgHex: '#2b241d',
                    border: '1px solid #cbb48a',
                    boxShadow: '0 2px 8px rgba(43, 36, 29, 0.24)',
                    textColor: '#fffdf8',
                    subtextColor: '#e6d5b4',
                    monogramBg: '#c83e37',
                    monogramColor: '#ffffff',
                },
            };
        case 'classic':
        default: {
            const brand = accent || '#a855f7';
            return {
                preferredSurface: 'light',
                fallbackLogoSurface: 'light',
                borderRadius: '14px',
                plaqueRadius: '10px',
                fontFamily: "'Outfit', 'Plus Jakarta Sans', sans-serif",
                nameFontWeight: 800,
                nameLetterSpacing: '0.2px',
                light: {
                    background: '#ffffff',
                    bgHex: '#ffffff',
                    border: '1px solid rgba(15, 23, 42, 0.14)',
                    boxShadow: '0 0 0 1px rgba(255, 255, 255, 0.78), 0 8px 24px rgba(15, 23, 42, 0.22)',
                    textColor: '#0f172a',
                    subtextColor: '#64748b',
                    monogramBg: `linear-gradient(135deg, ${brand}, #ec4899)`,
                    monogramColor: '#ffffff',
                },
                dark: {
                    background: '#0f172a',
                    bgHex: '#0f172a',
                    border: `1.5px solid rgba(255, 255, 255, 0.22)`,
                    boxShadow: '0 0 0 1px rgba(0, 0, 0, 0.35), 0 8px 24px rgba(0, 0, 0, 0.42)',
                    textColor: '#f8fafc',
                    subtextColor: '#cbd5e1',
                    monogramBg: `linear-gradient(135deg, ${brand}, #ec4899)`,
                    monogramColor: '#ffffff',
                },
            };
        }
    }
}

export interface AgencyLogoPlaqueProps {
    theme: string;
    logoUrl?: string;
    companyName?: string;
    accentColor?: string;
    /** Force a specific plaque surface instead of adaptive/theme default. */
    surface?: BrandSurfaceMode;
    maxHeight?: number;
    maxWidth?: number;
    monogramSize?: number;
    padding?: string;
    borderRadius?: string;
    showName?: boolean;
    nameFontSize?: number;
    /** Optional data-field attribute applied solely to the text companyName span. */
    nameDataField?: string;
    style?: React.CSSProperties;
}

/**
 * Renders an agency logo (or monogram fallback) inside an opaque, dual-bordered,
 * theme-authentic plaque whose surface automatically adapts to the logo's luminance
 * so it remains sharp on any background (including photos and similarly-colored sections).
 */
export const AgencyLogoPlaque = ({
    theme,
    logoUrl,
    companyName,
    accentColor,
    surface,
    maxHeight = 34,
    maxWidth = 112,
    monogramSize = 30,
    padding = '6px 12px',
    borderRadius,
    showName = false,
    nameFontSize = 12,
    nameDataField,
    style,
}: AgencyLogoPlaqueProps) => {
    const cleanLogo = typeof logoUrl === 'string' ? logoUrl.trim() : '';
    const cleanName = typeof companyName === 'string' ? companyName.trim() : '';

    const themeStyle = getAgencyBrandStyle(theme, accentColor);
    const imgRef = useRef<HTMLImageElement | null>(null);
    const [detectedSurface, setDetectedSurface] = useState<BrandSurfaceMode | null>(null);

    useEffect(() => {
        setDetectedSurface(null);
    }, [cleanLogo]);

    useEffect(() => {
        if (!cleanLogo || surface) return;
        const el = imgRef.current;
        if (el && el.complete && el.naturalWidth > 0) {
            const detected = detectOptimalLogoSurface(
                el,
                themeStyle.preferredSurface,
                themeStyle.light.bgHex,
                themeStyle.dark.bgHex
            );
            if (detected) setDetectedSurface(detected);
        }
    }, [cleanLogo, surface, themeStyle.preferredSurface, themeStyle.light.bgHex, themeStyle.dark.bgHex]);

    if (!cleanLogo && !cleanName) return null;

    const activeMode: BrandSurfaceMode = surface
        ? surface
        : cleanLogo
            ? (detectedSurface || themeStyle.fallbackLogoSurface)
            : themeStyle.preferredSurface;

    const palette = activeMode === 'dark' ? themeStyle.dark : themeStyle.light;
    const radius = borderRadius || (showName ? themeStyle.borderRadius : themeStyle.plaqueRadius);

    const handleImgLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
        if (surface) return;
        const detected = detectOptimalLogoSurface(
            e.currentTarget,
            themeStyle.preferredSurface,
            themeStyle.light.bgHex,
            themeStyle.dark.bgHex
        );
        if (detected) setDetectedSurface(detected);
    };

    // If no logo uploaded, render a compact monogram plaque (and optional company name)
    if (!cleanLogo) {
        if (!showName) {
            return (
                <div
                    style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        background: palette.background,
                        border: palette.border,
                        boxShadow: palette.boxShadow,
                        borderRadius: radius,
                        padding: '5px',
                        flexShrink: 0,
                        ...style,
                    }}
                >
                    <div
                        style={{
                            width: `${monogramSize}px`,
                            height: `${monogramSize}px`,
                            borderRadius: theme === 'luxury' ? '50%' : themeStyle.plaqueRadius,
                            background: palette.monogramBg,
                            color: palette.monogramColor,
                            border: palette.monogramBorder,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontWeight: 800,
                            fontSize: `${Math.max(11, Math.round(monogramSize * 0.44))}px`,
                            fontFamily: themeStyle.fontFamily,
                            letterSpacing: '0.5px',
                            lineHeight: 1,
                        }}
                    >
                        {getAgencyInitials(cleanName)}
                    </div>
                </div>
            );
        }

        return (
            <div
                style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '10px',
                    background: palette.background,
                    border: palette.border,
                    boxShadow: palette.boxShadow,
                    borderRadius: radius,
                    padding,
                    flexShrink: 0,
                    maxWidth: '100%',
                    ...style,
                }}
            >
                <div
                    style={{
                        width: `${monogramSize}px`,
                        height: `${monogramSize}px`,
                        borderRadius: theme === 'luxury' ? '50%' : themeStyle.plaqueRadius,
                        background: palette.monogramBg,
                        color: palette.monogramColor,
                        border: palette.monogramBorder,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 800,
                        fontSize: `${Math.max(11, Math.round(monogramSize * 0.44))}px`,
                        fontFamily: themeStyle.fontFamily,
                        letterSpacing: '0.5px',
                        flexShrink: 0,
                        lineHeight: 1,
                    }}
                >
                    {getAgencyInitials(cleanName)}
                </div>
                <span
                    {...(nameDataField ? { 'data-field': nameDataField } : {})}
                    style={{
                        color: palette.textColor,
                        fontFamily: themeStyle.fontFamily,
                        fontWeight: themeStyle.nameFontWeight || 700,
                        fontSize: `${nameFontSize}px`,
                        letterSpacing: themeStyle.nameLetterSpacing || '0.4px',
                        textTransform: themeStyle.nameTextTransform || 'none',
                        lineHeight: 1.2,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        maxWidth: '220px',
                    }}
                >
                    {cleanName}
                </span>
            </div>
        );
    }

    return (
        <div
            style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: showName && cleanName ? '10px' : undefined,
                background: palette.background,
                border: palette.border,
                boxShadow: palette.boxShadow,
                borderRadius: radius,
                padding,
                flexShrink: 0,
                maxWidth: '100%',
                ...style,
            }}
        >
            <img
                ref={imgRef}
                src={cleanLogo}
                alt={cleanName || 'Agency Logo'}
                crossOrigin="anonymous"
                onLoad={handleImgLoad}
                style={{
                    maxHeight: `${maxHeight}px`,
                    maxWidth: `${maxWidth}px`,
                    width: 'auto',
                    height: 'auto',
                    objectFit: 'contain',
                    display: 'block',
                    borderRadius: '2px',
                    filter: 'none',
                }}
            />
            {showName && cleanName && (
                <>
                    <span
                        aria-hidden="true"
                        style={{
                            width: '1px',
                            height: `${Math.max(18, Math.round(maxHeight * 0.65))}px`,
                            background: palette.border.includes('#') || palette.border.includes('rgba')
                                ? 'rgba(148, 163, 184, 0.35)'
                                : 'currentColor',
                            flexShrink: 0,
                        }}
                    />
                    <span
                        {...(nameDataField ? { 'data-field': nameDataField } : {})}
                        style={{
                            color: palette.textColor,
                            fontFamily: themeStyle.fontFamily,
                            fontWeight: themeStyle.nameFontWeight || 700,
                            fontSize: `${nameFontSize}px`,
                            letterSpacing: themeStyle.nameLetterSpacing || '0.4px',
                            textTransform: themeStyle.nameTextTransform || 'none',
                            lineHeight: 1.2,
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            maxWidth: '210px',
                        }}
                    >
                        {cleanName}
                    </span>
                </>
            )}
        </div>
    );
};
