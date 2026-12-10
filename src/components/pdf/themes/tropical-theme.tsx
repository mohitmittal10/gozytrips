"use client";

import React, { useState, useEffect } from 'react';
import type { TravelItineraryOutput } from '@/ai/flows/generate-travel-itinerary';
import type { HotelInfo, FlightInfo, CabInfo, BusInfo } from '@/components/hotel-flight-editor';
import { DEFAULT_CURRENCY } from '@/types/pricing';
import { getCurrencySymbol, formatCurrency } from '@/lib/utils/currency';
import { getAgentInfo, getTotalBudget, getCoverImage, getDayImage, formatTitleCase, formatDistance, formatDate, renderFormattedText, renderActivityText, cleanSummaryText } from '../utils';
import { calcPricingFromBaseCost, calcItemClientPrice } from '@/services/financial';
import { groupHotelsByName, extractHotelImageUrls, getTotalHotelNights } from '../shared-blocks';
import {
    StitchIcon,
    getValidDayNumbers,
    formatDaySpan,
    formatStayChipLabel,
    splitRouteStops,
    formatDurationMinutes,
    calculateDuration,
    parseAirportDisplay,
} from '../logistics-helpers';
import { AgencyLogoPlaque } from '../agency-brand';
import { resolveAgencyBankDetails, PdfBankPaymentCards } from '../bank-details';

type FlightLegRouteBoxProps = {
    fromAirport?: string;
    toAirport?: string;
    departureTime?: string;
    arrivalTime?: string;
    duration?: string;
};

const FlightLegRouteBox = ({ fromAirport, toAirport, departureTime, arrivalTime, duration }: FlightLegRouteBoxProps) => {
    const fromParsed = parseAirportDisplay(fromAirport);
    const toParsed = parseAirportDisplay(toAirport);

    return (
        <div className="trop-route-box">
            <div className="trop-route-endpoint">
                <span className={`trop-iata ${fromParsed.code.length > 5 ? 'is-long' : ''}`}>{fromParsed.code}</span>
                {departureTime && <span className="trop-mono-val">{departureTime}</span>}
                {fromParsed.city && <span className="trop-footer-meta">{fromParsed.city}</span>}
            </div>

            <div className="trop-route-mid">
                {duration && <span className="trop-route-mid-label">{duration}</span>}
                <div className="trop-route-line">
                    <span className="trop-route-dot" />
                    <span className="trop-route-dash" />
                    <StitchIcon name="flight" size={18} color="#3F5F92" />
                    <span className="trop-route-dash" />
                    <span className="trop-route-dot" />
                </div>
            </div>

            <div className="trop-route-endpoint is-end">
                <span className={`trop-iata ${toParsed.code.length > 5 ? 'is-long' : ''}`}>{toParsed.code}</span>
                {arrivalTime && <span className="trop-mono-val">{arrivalTime}</span>}
                {toParsed.city && <span className="trop-footer-meta">{toParsed.city}</span>}
            </div>
        </div>
    );
};

type HotelPhotoBentoProps = {
    images: string[];
    hotelName: string;
    interactive: boolean;
    onOpenPhoto: (index: number) => void;
};

const HotelPhotoBento = ({ images, hotelName, interactive, onOpenPhoto }: HotelPhotoBentoProps) => {
    const count = images.length;
    if (count === 0) {
        return (
            <div className="trop-hotel-no-photo">
                <div className="trop-hotel-no-photo-icon">
                    <StitchIcon name="hotel" size={18} color="#004337" />
                </div>
                <div className="trop-hotel-no-photo-line" />
            </div>
        );
    }

    const layoutClass = count === 1 ? 'bento-1' : count === 2 ? 'bento-2' : 'bento-3';
    const visibleImages = images.slice(0, 3);

    return (
        <div className="trop-bento-pad">
            <div className={`trop-bento-grid ${layoutClass}`}>
                {visibleImages.map((src, idx) => {
                    const isPrimary = idx === 0;
                    const cellClass = count >= 3
                        ? (isPrimary ? 'trop-bento-cell trop-bento-main' : 'trop-bento-cell trop-bento-sub')
                        : count === 2
                            ? (isPrimary ? 'trop-bento-cell trop-bento-two-thirds' : 'trop-bento-cell trop-bento-one-third')
                            : 'trop-bento-cell trop-bento-full';

                    return interactive ? (
                        <button
                            key={idx}
                            type="button"
                            className={`${cellClass} trop-bento-btn`}
                            onClick={() => onOpenPhoto(idx)}
                            aria-label={`View ${hotelName} photo ${idx + 1}`}
                        >
                            <img src={src} alt={`${hotelName} view ${idx + 1}`} crossOrigin="anonymous" />
                        </button>
                    ) : (
                        <div key={idx} className={cellClass}>
                            <img src={src} alt={`${hotelName} view ${idx + 1}`} crossOrigin="anonymous" />
                        </div>
                    );
                })}
                <span className="trop-photo-count-pill">
                    <StitchIcon name={count === 1 ? 'photo' : 'photo_library'} size={14} />
                    <span>{count} {count === 1 ? 'photo' : 'photos'}</span>
                </span>
            </div>
        </div>
    );
};

export type TropicalThemeProps = {
    itinerary: TravelItineraryOutput;
    title: string;
    agent: ReturnType<typeof getAgentInfo>;
    clientName?: string;
    agencySettings?: any;
    hotels?: HotelInfo[];
    flights?: FlightInfo[];
    cabs?: CabInfo[];
    buses?: BusInfo[];
    pricing?: any;
    baseCost?: number;
    finalTotal?: number;
    showTimestamps?: boolean;
    inclusions?: string;
    exclusions?: string;
    termsAndConditions?: string;
    cancellationPolicy?: string;
    paymentMethods?: string;
    daySummaries?: string[];
    aboutPlace?: any;
    isHtmlEditor?: boolean;
};

export const TropicalTheme = ({
    itinerary,
    title,
    agent,
    clientName,
    agencySettings,
    hotels = [],
    flights = [],
    cabs = [],
    buses = [],
    pricing,
    baseCost = 0,
    finalTotal = 0,
    showTimestamps = true,
    inclusions,
    exclusions,
    termsAndConditions,
    cancellationPolicy,
    paymentMethods,
    daySummaries,
    aboutPlace,
    isHtmlEditor = false,
}: TropicalThemeProps) => {
    
    // Parse pax from pricing
    const adultPax = Number(pricing?.adultPax ?? 0);
    const childPax = Number(pricing?.childPax ?? 0);
    const infantPax = Number(pricing?.infantPax ?? 0);
    const totalPax = adultPax + childPax + infantPax;
    
    // Calculate total days
    const totalDays = Array.isArray(itinerary.itinerary) ? itinerary.itinerary.length : 0;
    const totalNights = Math.max(0, totalDays - 1);

    // Format inclusions/exclusions string or array into arrays
    const parseList = (text?: any): string[] => {
        if (!text) return [];
        if (Array.isArray(text)) {
            return text.map(s => String(s).trim().replace(/^[-•◆✓✕]\s*/, '')).filter(l => l.length > 0 && l !== '-');
        }
        if (typeof text !== 'string') return [String(text)];
        return text.split('\n').map(s => s.trim().replace(/^[-•◆✓✕]\s*/, '')).filter(l => l.length > 0 && l !== '-');
    };
    const inclusionsList = parseList(inclusions);
    const exclusionsList = parseList(exclusions);
    const paymentMethodsList = parseList(paymentMethods);
    const cancellationPolicyList = parseList(cancellationPolicy);
    const termsAndConditionsList = parseList(termsAndConditions);

    const resolvedBase = baseCost || 0;
    const { baseCost: resolvedBaseCost, markupAmount, costWithMarkup, taxAmount, finalTotal: calculatedFinalTotal } = calcPricingFromBaseCost(resolvedBase, pricing);
    const currency = pricing?.currency || DEFAULT_CURRENCY;

    const [logisticsFilter, setLogisticsFilter] = useState<'all' | 'stays' | 'logistics'>('all');
    const [lightbox, setLightbox] = useState<{ images: string[]; index: number; title: string } | null>(null);

    useEffect(() => {
        if (!lightbox) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setLightbox(null);
            if (e.key === 'ArrowRight') {
                setLightbox((prev) => prev ? { ...prev, index: (prev.index + 1) % prev.images.length } : null);
            }
            if (e.key === 'ArrowLeft') {
                setLightbox((prev) => prev ? { ...prev, index: (prev.index - 1 + prev.images.length) % prev.images.length } : null);
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [lightbox]);

    const groupedHotels = groupHotelsByName(hotels);
    const totalStayNights = getTotalHotelNights(groupedHotels);
    const transitCount = flights.length + cabs.length + buses.length;
    const totalLogisticsCount = groupedHotels.length + transitCount;
    const transitSummaryText = [
        flights.length > 0 ? `${flights.length} ${flights.length === 1 ? 'Flight' : 'Flights'}` : null,
        cabs.length > 0 ? `${cabs.length} ${cabs.length === 1 ? 'Cab' : 'Cabs'}` : null,
        buses.length > 0 ? `${buses.length} ${buses.length === 1 ? 'Bus' : 'Buses'}` : null,
    ].filter(Boolean).join(' • ');

    const effectiveFilter = isHtmlEditor ? logisticsFilter : 'all';
    const showStays = groupedHotels.length > 0 && (effectiveFilter === 'all' || effectiveFilter === 'stays');
    const showTransit = transitCount > 0 && (effectiveFilter === 'all' || effectiveFilter === 'logistics');

    return (
        <div style={{ width: "100%", backgroundColor: "var(--bg)" }}>
            <style>
                {`
                @import url('https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,500;0,600;0,700;1,400&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600;700&display=swap');

                .tropical-wrap *, .tropical-wrap *::before, .tropical-wrap *::after { box-sizing: border-box; margin: 0; padding: 0; }

                .tropical-wrap {
                    --blue: #7caed6;
                    --blue-dark: #538ab8;
                    --blue-deep: #446d91;
                    --blue-navy: #294e75;
                    --bg: #fcfbfa;
                    --white: #ffffff;
                    --stone-50: #fafaf9;
                    --stone-100: #f5f5f4;
                    --stone-200: #e7e5e4;
                    --stone-400: #a8a29e;
                    --stone-500: #78716c;
                    --stone-600: #57534e;
                    --stone-700: #44403c;
                    --stone-800: #292524;
                    --font-serif: 'Playfair Display', Georgia, serif;
                    --font-sans: 'Plus Jakarta Sans', var(--font-plus-jakarta-sans), system-ui, sans-serif;
                    --font-mono: 'JetBrains Mono', monospace;

                    background: var(--bg);
                    color: var(--stone-800);
                    font-family: var(--font-sans);
                    font-feature-settings: "cv02","cv03","cv04","cv11";
                    -webkit-font-smoothing: antialiased;
                }

                .tropical-wrap .hero {
                    position: relative;
                    height: 480px;
                    overflow: hidden;
                }
                .tropical-wrap .hero > img {
                    width: 100%; height: 100%;
                    object-fit: cover;
                    filter: brightness(0.85);
                }
                .tropical-wrap .hero-overlay {
                    position: absolute; inset: 0;
                    background: linear-gradient(180deg, rgba(15,23,42,0.45) 0%, rgba(15,23,42,0.18) 55%, rgba(15,23,42,0.35) 100%);
                }

                .tropical-wrap .header-card-wrap {
                    position: relative;
                    z-index: 10;
                    max-width: 800px;
                    margin: -260px auto 0;
                    padding: 0 24px;
                }
                .tropical-wrap .header-card {
                    background: rgba(255,255,255,0.96);
                    backdrop-filter: blur(12px);
                    border-radius: 24px;
                    padding: 40px 48px;
                    box-shadow: 0 20px 60px rgba(0,0,0,0.12);
                    border: 1px solid var(--stone-100);
                    text-align: center;
                }

                .tropical-wrap .stars { color: #f59e0b; font-size: 18px; letter-spacing: 2px; margin-bottom: 14px; }

                .tropical-wrap .header-card h1 {
                    font-family: var(--font-serif);
                    font-size: clamp(28px, 5vw, 46px);
                    font-weight: 500;
                    color: var(--stone-800);
                    letter-spacing: -0.5px;
                    margin-bottom: 14px;
                }
                .tropical-wrap .header-card p {
                    font-size: 14px;
                    color: var(--stone-600);
                    max-width: 560px;
                    margin: 0 auto 28px;
                    line-height: 1.7;
                    font-weight: 500;
                }

                .tropical-wrap .pills { display: flex; flex-wrap: wrap; gap: 10px; justify-content: center; }
                .tropical-wrap .pill {
                    display: inline-flex; align-items: center;
                    background: var(--blue);
                    color: white;
                    border-radius: 999px;
                    padding: 8px 20px;
                    font-size: 12px;
                    font-weight: 700;
                    font-family: var(--font-sans);
                }

                .tropical-wrap .meta-grid {
                    max-width: 800px;
                    margin: 36px auto 0;
                    padding: 0 24px;
                }
                .tropical-wrap .meta-box {
                    background: #f0f6fc;
                    border: 1px solid #c8dff3;
                    border-radius: 16px;
                    padding: 28px 32px;
                    display: grid;
                    grid-template-columns: 1fr 1fr;
                    gap: 0;
                }
                .tropical-wrap .meta-col {
                    padding: 0 20px;
                }
                .tropical-wrap .meta-col + .meta-col {
                    border-left: 1px solid var(--stone-200);
                    padding-left: 28px;
                }
                .tropical-wrap .meta-label {
                    font-family: var(--font-mono);
                    font-size: 10px;
                    font-weight: 700;
                    text-transform: uppercase;
                    letter-spacing: 0.12em;
                    color: var(--blue);
                    display: block;
                    margin-bottom: 6px;
                }
                .tropical-wrap .meta-col h3 {
                    font-family: var(--font-serif);
                    font-size: 18px;
                    color: var(--stone-800);
                    margin-bottom: 14px;
                }
                .tropical-wrap .meta-list { list-style: none; }
                .tropical-wrap .meta-list li {
                    display: flex; align-items: center; gap: 8px;
                    font-size: 12px;
                    color: var(--stone-600);
                    margin-bottom: 8px;
                    font-weight: 500;
                }
                .tropical-wrap .meta-list .icon {
                    width: 16px; height: 16px;
                    color: var(--blue);
                    flex-shrink: 0;
                }

                .tropical-wrap section {
                    padding: 64px 40px;
                    border-top: 1px solid var(--stone-100);
                    background: var(--bg);
                }

                .tropical-wrap .about-grid {
                    max-width: 820px;
                    margin: 0 auto;
                    display: grid;
                    grid-template-columns: 5fr 7fr;
                    gap: 48px;
                    align-items: center;
                }
                .tropical-wrap .about-img-wrap {
                    position: relative;
                }
                .tropical-wrap .about-img {
                    width: 100%;
                    aspect-ratio: 4/5;
                    object-fit: cover;
                    border-radius: 24px;
                    border: 4px solid white;
                    box-shadow: 0 12px 40px rgba(0,0,0,0.12);
                }
                .tropical-wrap .about-glow {
                    position: absolute;
                    bottom: -24px; left: -24px;
                    width: 120px; height: 120px;
                    background: rgba(124,174,214,0.15);
                    border-radius: 50%;
                    filter: blur(24px);
                    z-index: -1;
                }
                .tropical-wrap .capsule-badge {
                    display: inline-flex;
                    background: rgba(124,174,214,0.15);
                    color: var(--blue-dark);
                    border-radius: 999px;
                    padding: 4px 16px;
                    font-family: var(--font-mono);
                    font-size: 10px;
                    font-weight: 700;
                    text-transform: uppercase;
                    letter-spacing: 0.1em;
                    margin-bottom: 14px;
                }
                .tropical-wrap .about-content h2 {
                    font-family: var(--font-serif);
                    font-size: clamp(24px, 3.5vw, 36px);
                    font-weight: 600;
                    color: var(--stone-800);
                    margin-bottom: 20px;
                    line-height: 1.25;
                    letter-spacing: -0.3px;
                }
                .tropical-wrap .about-content p, .tropical-wrap .about-content .about-desc {
                    font-size: 13px;
                    color: var(--stone-600);
                    line-height: 1.75;
                    margin-bottom: 28px;
                    font-weight: 500;
                }
                .tropical-wrap .highlights { list-style: none; }
                .tropical-wrap .highlights li {
                    display: flex; align-items: flex-start; gap: 10px;
                    margin-bottom: 14px;
                    font-size: 12px;
                    color: var(--stone-700);
                    font-weight: 600;
                }
                .tropical-wrap .check-icon {
                    width: 20px; height: 20px;
                    background: rgba(124,174,214,0.2);
                    border-radius: 50%;
                    display: flex; align-items: center; justify-content: center;
                    flex-shrink: 0;
                    margin-top: 1px;
                }
                .tropical-wrap .check-icon svg { width: 10px; height: 10px; color: var(--blue-dark); stroke-width: 3; }

                .tropical-wrap .brief-box {
                    max-width: 820px;
                    margin: 0 auto;
                    background: var(--white);
                    border: 1px solid var(--stone-200);
                    border-radius: 24px;
                    padding: 48px;
                    box-shadow: 0 2px 16px rgba(0,0,0,0.04);
                }
                .tropical-wrap .brief-box h2 {
                    font-family: var(--font-serif);
                    font-size: 30px;
                    font-weight: 500;
                    margin-bottom: 40px;
                    letter-spacing: -0.3px;
                }
                .tropical-wrap .timeline { list-style: none; }
                .tropical-wrap .timeline li {
                    display: flex; align-items: center; gap: 16px;
                    padding: 12px 0;
                    border-radius: 8px;
                }
                .tropical-wrap .day-pill {
                    display: inline-flex; align-items: center; justify-content: center;
                    background: var(--blue);
                    color: white;
                    border-radius: 999px;
                    padding: 6px 16px;
                    font-family: var(--font-mono);
                    font-size: 10px;
                    font-weight: 700;
                    text-transform: uppercase;
                    letter-spacing: 0.08em;
                    white-space: nowrap;
                    flex-shrink: 0;
                }
                .tropical-wrap .timeline-info h4 {
                    font-family: var(--font-serif);
                    font-size: 17px;
                    font-weight: 500;
                    color: var(--stone-800);
                }
                .tropical-wrap .timeline-info p, .tropical-wrap .timeline-info .timeline-desc {
                    font-size: 11px;
                    color: var(--stone-400);
                    font-family: var(--font-sans);
                    margin-top: 2px;
                }

                .tropical-wrap .section-badge {
                    display: inline-flex;
                    background: var(--blue-dark);
                    color: white;
                    border-radius: 999px;
                    padding: 5px 16px;
                    font-family: var(--font-mono);
                    font-size: 10px;
                    font-weight: 700;
                    text-transform: uppercase;
                    letter-spacing: 0.1em;
                    margin-bottom: 12px;
                }
                .tropical-wrap .itinerary-heading {
                    font-family: var(--font-serif);
                    font-size: clamp(28px, 4vw, 44px);
                    font-weight: 500;
                    color: var(--stone-800);
                    letter-spacing: -0.5px;
                    text-align: center;
                    margin-bottom: 0;
                }
                .tropical-wrap .divider { width: 80px; height: 1px; background: var(--stone-200); margin: 20px auto 0; }

                .tropical-wrap .day-cards { max-width: 820px; margin: 64px auto 0; display: flex; flex-direction: column; gap: 80px; }

                .tropical-wrap .day-card {
                    display: grid;
                    grid-template-columns: 1fr 1fr;
                    gap: 48px;
                    align-items: center;
                }
                .tropical-wrap .day-card.reversed .day-img-col { order: -1; }

                .tropical-wrap .day-badge {
                    display: inline-flex;
                    align-items: center;
                    gap: 6px;
                    background: var(--blue-dark);
                    color: #ffffff;
                    border-radius: 999px;
                    padding: 5px 14px;
                    font-size: 11px;
                    font-weight: 700;
                    font-family: var(--font-sans);
                    text-transform: uppercase;
                    letter-spacing: 0.06em;
                    margin-bottom: 14px;
                    box-shadow: 0 2px 8px rgba(27, 45, 69, 0.18);
                }
                .tropical-wrap .day-card h3 {
                    font-family: var(--font-serif);
                    font-size: clamp(22px, 3vw, 30px);
                    font-weight: 600;
                    color: var(--stone-800);
                    margin-bottom: 24px;
                    letter-spacing: -0.3px;
                    line-height: 1.25;
                }
                .tropical-wrap .day-items { list-style: none; }
                .tropical-wrap .day-items li {
                    display: flex; gap: 10px;
                    margin-bottom: 14px;
                    font-size: 12px;
                    color: var(--stone-600);
                    line-height: 1.6;
                    font-weight: 500;
                }
                .tropical-wrap .day-items .num {
                    color: var(--stone-400);
                    font-family: var(--font-mono);
                    font-size: 12px;
                    flex-shrink: 0;
                    width: 65px;
                }
                .tropical-wrap .day-img {
                    width: 100%;
                    aspect-ratio: 1;
                    object-fit: cover;
                    border-radius: 80px 15px 80px 15px;
                    border: 4px solid white;
                    box-shadow: 0 8px 32px rgba(0,0,0,0.1);
                }

                .tropical-wrap .inc-exc-grid {
                    max-width: 820px;
                    margin: 0 auto;
                    display: grid;
                    grid-template-columns: 1fr 1fr;
                    gap: 28px;
                }
                .tropical-wrap .card {
                    background: var(--white);
                    border-radius: 24px;
                    padding: 32px;
                    box-shadow: 0 2px 12px rgba(0,0,0,0.04);
                }
                .tropical-wrap .card.sky { border: 1px solid #c8dff3; }
                .tropical-wrap .card.neutral { border: 1px solid var(--stone-200); }
                .tropical-wrap .card h3 {
                    font-family: var(--font-serif);
                    font-size: 16px;
                    font-weight: 700;
                    text-transform: uppercase;
                    letter-spacing: 0.08em;
                    text-align: center;
                    padding-bottom: 20px;
                    margin-bottom: 20px;
                    border-bottom: 1px solid var(--stone-200);
                    color: var(--stone-800);
                }
                .tropical-wrap .card-list { list-style: none; }
                .tropical-wrap .card-list li {
                    display: flex; gap: 10px;
                    margin-bottom: 14px;
                    font-size: 12px;
                    color: var(--stone-600);
                    line-height: 1.6;
                    font-weight: 500;
                }
                .tropical-wrap .card-list .n-blue { color: var(--blue-dark); font-family: var(--font-mono); font-size: 12px; font-weight: 700; flex-shrink: 0; width: 14px; }
                .tropical-wrap .card-list .n-grey { color: var(--stone-400); font-family: var(--font-mono); font-size: 12px; font-weight: 700; flex-shrink: 0; width: 14px; }

                /* ── ACCOMMODATIONS & TRANSIT LOGISTICS (Stitch Redesign) ── */
                .tropical-wrap .trop-logistics-section {
                    background: #FBF9F6;
                    padding: 56px 40px;
                    border-top: 1px solid var(--stone-100);
                }
                .tropical-wrap .trop-logistics-inner {
                    max-width: 820px;
                    margin: 0 auto;
                    display: flex;
                    flex-direction: column;
                    gap: 36px;
                }
                .tropical-wrap .trop-filter-bar {
                    display: flex;
                    flex-wrap: wrap;
                    align-items: center;
                    justify-content: space-between;
                    gap: 14px;
                    padding-bottom: 18px;
                    border-bottom: 1px solid #BFC9C4;
                }
                .tropical-wrap .trop-filter-chips {
                    display: flex;
                    flex-wrap: wrap;
                    align-items: center;
                    gap: 8px;
                }
                .tropical-wrap .trop-filter-chip {
                    display: inline-flex;
                    align-items: center;
                    gap: 6px;
                    padding: 7px 16px;
                    border-radius: 9999px;
                    font-family: var(--font-sans);
                    font-size: 12px;
                    font-weight: 700;
                    cursor: pointer;
                    border: 1px solid #BFC9C4;
                    background: #FFFFFF;
                    color: #3F4945;
                    transition: background-color 150ms ease-out, color 150ms ease-out, border-color 150ms ease-out;
                }
                .tropical-wrap .trop-filter-chip:hover {
                    background: #F5F3F0;
                }
                .tropical-wrap .trop-filter-chip.is-active {
                    background: #004337;
                    color: #FFFFFF;
                    border-color: #004337;
                }
                .tropical-wrap .trop-subsec {
                    display: flex;
                    flex-direction: column;
                    gap: 20px;
                }
                .tropical-wrap .trop-subsec-head {
                    display: flex;
                    flex-wrap: wrap;
                    align-items: center;
                    justify-content: space-between;
                    gap: 10px;
                }
                .tropical-wrap .trop-subsec-title-row {
                    display: flex;
                    flex-wrap: wrap;
                    align-items: center;
                    gap: 10px;
                }
                .tropical-wrap .trop-subsec-title {
                    font-family: var(--font-serif);
                    font-size: clamp(24px, 3vw, 30px);
                    font-weight: 600;
                    letter-spacing: -0.3px;
                    line-height: 1.25;
                    color: var(--stone-800);
                }
                .tropical-wrap .trop-count-pill {
                    display: inline-flex;
                    align-items: center;
                    padding: 4px 12px;
                    border-radius: 9999px;
                    background: #EFEEEB;
                    color: #3F4945;
                    font-family: var(--font-mono);
                    font-size: 10px;
                    font-weight: 700;
                    text-transform: uppercase;
                    letter-spacing: 0.08em;
                }

                /* Stays Bento Cards Grid */
                .tropical-wrap .trop-stays-grid {
                    display: grid;
                    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
                    gap: 20px;
                    align-items: stretch;
                }
                .tropical-wrap .trop-stay-card {
                    height: 100%;
                    display: flex;
                    flex-direction: column;
                    justify-content: space-between;
                    background: #FFFFFF;
                    border: 1px solid #BFC9C4;
                    border-radius: 16px;
                    overflow: hidden;
                    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
                    transition: box-shadow 150ms ease-out;
                }
                .tropical-wrap .trop-stay-card:hover {
                    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.08);
                }
                .tropical-wrap .trop-bento-pad {
                    padding: 8px 8px 0 8px;
                }
                .tropical-wrap .trop-bento-grid {
                    position: relative;
                    display: grid;
                    gap: 6px;
                    height: 210px;
                    border-radius: 12px;
                    overflow: hidden;
                }
                .tropical-wrap .trop-bento-grid.bento-3 {
                    grid-template-columns: repeat(3, minmax(0, 1fr));
                    grid-template-rows: repeat(2, minmax(0, 1fr));
                }
                .tropical-wrap .trop-bento-grid.bento-2 {
                    grid-template-columns: repeat(3, minmax(0, 1fr));
                    grid-template-rows: 1fr;
                }
                .tropical-wrap .trop-bento-grid.bento-1 {
                    grid-template-columns: 1fr;
                    grid-template-rows: 1fr;
                }
                .tropical-wrap .trop-bento-cell {
                    position: relative;
                    overflow: hidden;
                    width: 100%;
                    height: 100%;
                    min-width: 0;
                    min-height: 0;
                    background: #EFEEEB;
                }
                .tropical-wrap .trop-bento-main {
                    grid-column: span 2;
                    grid-row: span 2;
                }
                .tropical-wrap .trop-bento-sub {
                    grid-column: span 1;
                    grid-row: span 1;
                }
                .tropical-wrap .trop-bento-two-thirds {
                    grid-column: span 2;
                }
                .tropical-wrap .trop-bento-one-third {
                    grid-column: span 1;
                }
                .tropical-wrap .trop-bento-full {
                    grid-column: span 1;
                }
                .tropical-wrap .trop-bento-btn {
                    border: none;
                    padding: 0;
                    cursor: pointer;
                    display: block;
                    appearance: none;
                }
                .tropical-wrap .trop-bento-cell img {
                    position: absolute;
                    top: 0;
                    left: 0;
                    width: 100%;
                    height: 100%;
                    object-fit: cover;
                    display: block;
                    transition: transform 220ms cubic-bezier(0.2, 0, 0, 1);
                }
                .tropical-wrap .trop-bento-btn:hover img {
                    transform: scale(1.05);
                }
                .tropical-wrap .trop-photo-count-pill {
                    pointer-events: none;
                    position: absolute;
                    bottom: 8px;
                    right: 8px;
                    display: inline-flex;
                    align-items: center;
                    gap: 5px;
                    padding: 4px 10px;
                    border-radius: 9999px;
                    background: rgba(48, 49, 47, 0.86);
                    color: #F2F0ED;
                    font-family: var(--font-sans);
                    font-size: 11px;
                    font-weight: 500;
                }
                .tropical-wrap .trop-hotel-no-photo {
                    padding: 18px 20px 0 20px;
                    display: flex;
                    align-items: center;
                    gap: 10px;
                }
                .tropical-wrap .trop-hotel-no-photo-icon {
                    width: 36px;
                    height: 36px;
                    border-radius: 10px;
                    background: #E9F3EE;
                    border: 1px solid #C5DFD3;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    flex-shrink: 0;
                }
                .tropical-wrap .trop-hotel-no-photo-line {
                    flex: 1;
                    height: 2px;
                    background: linear-gradient(to right, #8FD4C1, transparent);
                }
                .tropical-wrap .trop-stay-body {
                    padding: 18px 20px;
                    display: flex;
                    flex-direction: column;
                    gap: 14px;
                }
                .tropical-wrap .trop-stay-meta-top {
                    display: flex;
                    flex-wrap: wrap;
                    align-items: center;
                    justify-content: space-between;
                    gap: 8px;
                }
                .tropical-wrap .trop-chip-stay {
                    display: inline-flex;
                    align-items: center;
                    gap: 6px;
                    padding: 4px 11px;
                    border-radius: 9999px;
                    background: #E9F3EE;
                    color: #004337;
                    font-family: var(--font-sans);
                    font-size: 11px;
                    font-weight: 700;
                    letter-spacing: 0.04em;
                }
                .tropical-wrap .trop-stay-address {
                    font-family: var(--font-sans);
                    font-size: 12px;
                    color: #3F4945;
                    font-weight: 500;
                }
                .tropical-wrap .trop-stay-title {
                    font-family: var(--font-serif);
                    font-size: 19px;
                    font-weight: 600;
                    line-height: 25px;
                    letter-spacing: -0.2px;
                    color: var(--stone-800);
                }
                .tropical-wrap .trop-stay-stars {
                    color: #d97706;
                    font-size: 12px;
                    letter-spacing: 1px;
                    margin-top: 2px;
                }
                .tropical-wrap .trop-checkin-strip {
                    display: grid;
                    grid-template-columns: repeat(2, minmax(0, 1fr));
                    gap: 8px;
                    padding: 16px;
                    border-radius: 8px;
                    background: #F5F3F0;
                }
                .tropical-wrap .trop-strip-label {
                    display: block;
                    font-family: var(--font-mono);
                    font-size: 10px;
                    font-weight: 700;
                    text-transform: uppercase;
                    letter-spacing: 0.1em;
                    color: #3F4945;
                    margin-bottom: 3px;
                }
                .tropical-wrap .trop-mono-val {
                    font-family: var(--font-mono);
                    font-size: 12px;
                    font-weight: 700;
                    color: var(--stone-800);
                    font-variant-numeric: tabular-nums;
                }
                .tropical-wrap .trop-stay-footer {
                    padding: 16px 20px;
                    border-top: 1px solid #BFC9C4;
                    background: rgba(245, 243, 240, 0.5);
                    color: #1B1C1A;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 8px;
                }
                .tropical-wrap .trop-ref-group {
                    display: flex;
                    align-items: center;
                    gap: 5px;
                    min-width: 0;
                }
                .tropical-wrap .trop-ref-label {
                    font-family: var(--font-mono);
                    font-size: 10px;
                    font-weight: 700;
                    text-transform: uppercase;
                    letter-spacing: 0.08em;
                    color: #3F4945;
                }
                .tropical-wrap .trop-confirmed-badge {
                    display: inline-flex;
                    align-items: center;
                    gap: 4px;
                    font-family: var(--font-sans);
                    font-size: 11px;
                    font-weight: 700;
                    letter-spacing: 0.03em;
                    color: #004337;
                    flex-shrink: 0;
                }

                /* Transit & Logistics Photo-Free Cards */
                .tropical-wrap .trop-transit-grid {
                    display: grid;
                    grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
                    gap: 20px;
                    align-items: stretch;
                }
                .tropical-wrap .trop-transit-card {
                    height: 100%;
                    display: flex;
                    flex-direction: column;
                    justify-content: space-between;
                    gap: 24px;
                    padding: 24px;
                    background: #FFFFFF;
                    border: 1px solid #BFC9C4;
                    border-radius: 16px;
                    transition: border-color 150ms ease-out;
                }
                .tropical-wrap .trop-transit-card.tone-secondary:hover {
                    border-color: #3F5F92;
                }
                .tropical-wrap .trop-transit-card.tone-tertiary:hover {
                    border-color: #682501;
                }
                .tropical-wrap .trop-transit-top {
                    display: flex;
                    flex-direction: column;
                    gap: 14px;
                }
                .tropical-wrap .trop-transit-head {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 8px;
                }
                .tropical-wrap .trop-chip-secondary {
                    display: inline-flex;
                    align-items: center;
                    gap: 6px;
                    padding: 4px 12px;
                    border-radius: 9999px;
                    background: #ECF0FF;
                    color: #3F5F92;
                    font-family: var(--font-sans);
                    font-size: 11px;
                    font-weight: 700;
                    letter-spacing: 0.04em;
                }
                .tropical-wrap .trop-chip-tertiary {
                    display: inline-flex;
                    align-items: center;
                    gap: 6px;
                    padding: 4px 12px;
                    border-radius: 9999px;
                    background: #FFEDE7;
                    color: #682501;
                    font-family: var(--font-sans);
                    font-size: 11px;
                    font-weight: 700;
                    letter-spacing: 0.04em;
                }
                .tropical-wrap .trop-type-pill {
                    padding: 3px 10px;
                    border-radius: 9999px;
                    background: #F5F3F0;
                    color: #3F4945;
                    font-family: var(--font-mono);
                    font-size: 10px;
                    font-weight: 700;
                    text-transform: uppercase;
                    letter-spacing: 0.06em;
                }
                .tropical-wrap .trop-transit-title {
                    font-family: var(--font-serif);
                    font-size: 19px;
                    font-weight: 600;
                    line-height: 25px;
                    letter-spacing: -0.2px;
                    color: var(--stone-800);
                }
                .tropical-wrap .trop-route-box {
                    display: grid;
                    grid-template-columns: minmax(0, 1fr) minmax(70px, auto) minmax(0, 1fr);
                    align-items: center;
                    gap: 8px;
                    padding: 16px;
                    border-radius: 12px;
                    background: #F5F3F0;
                }
                .tropical-wrap .trop-route-endpoint {
                    display: flex;
                    flex-direction: column;
                    gap: 2px;
                    min-width: 0;
                }
                .tropical-wrap .trop-route-endpoint.is-end {
                    align-items: flex-end;
                    text-align: right;
                }
                .tropical-wrap .trop-iata {
                    font-family: var(--font-serif);
                    font-size: 24px;
                    font-weight: 600;
                    line-height: 30px;
                    color: #1B1C1A;
                    word-break: break-word;
                }
                .tropical-wrap .trop-iata.is-long {
                    font-size: 16px;
                    line-height: 22px;
                }
                .tropical-wrap .trop-city-title {
                    font-family: var(--font-sans);
                    font-size: 14px;
                    font-weight: 600;
                    line-height: 20px;
                    color: #1B1C1A;
                    word-break: break-word;
                }
                .tropical-wrap .trop-route-mid {
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    gap: 4px;
                    min-width: 68px;
                }
                .tropical-wrap .trop-route-mid-label {
                    font-family: var(--font-mono);
                    font-size: 10px;
                    font-weight: 700;
                    text-transform: uppercase;
                    letter-spacing: 0.06em;
                    color: #3F4945;
                    text-align: center;
                    font-variant-numeric: tabular-nums;
                }
                .tropical-wrap .trop-route-line {
                    width: 100%;
                    display: flex;
                    align-items: center;
                    gap: 4px;
                }
                .tropical-wrap .trop-route-dot {
                    width: 7px;
                    height: 7px;
                    border-radius: 9999px;
                    background: #3F5F92;
                    flex-shrink: 0;
                }
                .tropical-wrap .trop-route-dash {
                    flex: 1;
                    border-top: 1px dashed #BFC9C4;
                }
                .tropical-wrap .trop-layover-pill {
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    gap: 6px;
                    padding: 6px 12px;
                    border-radius: 9999px;
                    background: #FEF3C7;
                    border: 1px solid #FDE68A;
                    color: #92400E;
                    font-family: var(--font-mono);
                    font-size: 10px;
                    font-weight: 700;
                    text-transform: uppercase;
                    letter-spacing: 0.05em;
                    text-align: center;
                    flex-wrap: wrap;
                }
                .tropical-wrap .trop-connecting-leg {
                    display: flex;
                    flex-direction: column;
                    gap: 8px;
                }
                .tropical-wrap .trop-connecting-head {
                    display: flex;
                    flex-wrap: wrap;
                    align-items: center;
                    justify-content: space-between;
                    gap: 6px;
                    padding: 0 4px;
                    font-family: var(--font-sans);
                    font-size: 12px;
                    font-weight: 600;
                    color: #3F5F92;
                }
                .tropical-wrap .trop-cab-route-box {
                    padding: 16px;
                    border-radius: 12px;
                    background: #F5F3F0;
                    display: flex;
                    flex-direction: column;
                    gap: 8px;
                }
                .tropical-wrap .trop-cab-stops {
                    display: flex;
                    flex-wrap: wrap;
                    align-items: center;
                    gap: 8px;
                }
                .tropical-wrap .trop-cab-stop {
                    font-family: var(--font-sans);
                    font-size: 14px;
                    font-weight: 600;
                    color: #1B1C1A;
                }
                .tropical-wrap .trop-cab-arrow {
                    color: #682501;
                    display: inline-flex;
                    align-items: center;
                }
                .tropical-wrap .trop-transit-footer {
                    padding: 16px 0 0 0;
                    margin-top: 0;
                    background: transparent;
                    color: #1B1C1A;
                    border-top: 1px dashed #BFC9C4;
                    display: flex;
                    flex-wrap: wrap;
                    align-items: center;
                    justify-content: space-between;
                    gap: 8px;
                }
                .tropical-wrap .trop-footer-meta {
                    font-family: var(--font-sans);
                    font-size: 12px;
                    color: #3F4945;
                    font-weight: 500;
                }

                /* Interactive Lightbox */
                .tropical-wrap .trop-lightbox-backdrop {
                    position: fixed;
                    inset: 0;
                    z-index: 99999;
                    background: rgba(48, 49, 47, 0.86);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    padding: 24px;
                }
                .tropical-wrap .trop-lightbox-dialog {
                    position: relative;
                    max-width: 780px;
                    width: 100%;
                    background: #FFFFFF;
                    border-radius: 16px;
                    overflow: hidden;
                    box-shadow: 0 24px 60px rgba(0, 0, 0, 0.35);
                }
                .tropical-wrap .trop-lightbox-header {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 12px;
                    padding: 14px 20px;
                    border-bottom: 1px solid #BFC9C4;
                }
                .tropical-wrap .trop-lightbox-title {
                    font-family: var(--font-sans);
                    font-size: 15px;
                    font-weight: 600;
                    color: #1B1C1A;
                }
                .tropical-wrap .trop-lightbox-close {
                    width: 34px;
                    height: 34px;
                    border-radius: 9999px;
                    border: none;
                    background: #F5F3F0;
                    color: #1B1C1A;
                    cursor: pointer;
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                }
                .tropical-wrap .trop-lightbox-close:hover {
                    background: #EFEEEB;
                }
                .tropical-wrap .trop-lightbox-body {
                    position: relative;
                    padding: 16px;
                    background: #F5F3F0;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                }
                .tropical-wrap .trop-lightbox-body img {
                    max-width: 100%;
                    max-height: 70vh;
                    object-fit: contain;
                    border-radius: 10px;
                    display: block;
                }
                .tropical-wrap .trop-lightbox-nav {
                    position: absolute;
                    top: 50%;
                    transform: translateY(-50%);
                    width: 38px;
                    height: 38px;
                    border-radius: 9999px;
                    border: 1px solid #BFC9C4;
                    background: rgba(255, 255, 255, 0.92);
                    color: #1B1C1A;
                    cursor: pointer;
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                }
                .tropical-wrap .trop-lightbox-nav.prev { left: 24px; }
                .tropical-wrap .trop-lightbox-nav.next { right: 24px; }

                @media (max-width: 639px) {
                    .tropical-wrap .trop-logistics-section { padding: 40px 20px; }
                    .tropical-wrap .trop-stays-grid { grid-template-columns: 1fr; }
                    .tropical-wrap .trop-transit-grid { grid-template-columns: 1fr; }
                }

                .tropical-wrap .invoice-section { background: var(--bg); }
                .tropical-wrap .invoice-wrap { max-width: 820px; margin: 0 auto; }
                .tropical-wrap .invoice-wrap h2 {
                    font-family: var(--font-serif);
                    font-size: clamp(20px, 3vw, 28px);
                    font-weight: 700;
                    text-transform: uppercase;
                    letter-spacing: 0.05em;
                    color: var(--stone-800);
                    margin-bottom: 4px;
                }
                .tropical-wrap .invoice-wrap > p {
                    font-size: 12px;
                    color: var(--stone-400);
                    margin-bottom: 20px;
                }

                .tropical-wrap .table-wrap {
                    overflow-x: auto;
                    border-radius: 12px;
                    border: 1px solid var(--stone-200);
                    background: var(--white);
                    box-shadow: 0 2px 8px rgba(0,0,0,0.04);
                    margin-bottom: 20px;
                }
                .tropical-wrap table { width: 100%; border-collapse: collapse; table-layout: fixed; display: table; }
                .tropical-wrap thead { background: var(--bg); border-bottom: 1px solid var(--stone-200); display: table-header-group; }
                .tropical-wrap tbody { display: table-row-group; }
                .tropical-wrap tr { display: table-row; }
                .tropical-wrap th {
                    padding: 14px 20px;
                    font-family: var(--font-mono);
                    font-size: 10px;
                    font-weight: 700;
                    text-transform: uppercase;
                    letter-spacing: 0.1em;
                    color: var(--stone-800);
                    text-align: left;
                    display: table-cell;
                }
                .tropical-wrap th:last-child { text-align: right; }
                .tropical-wrap th:nth-child(2), .tropical-wrap th:nth-child(3) { text-align: center; }
                .tropical-wrap td {
                    padding: 16px 20px;
                    font-size: 12px;
                    color: var(--stone-600);
                    font-weight: 500;
                    border-bottom: 1px solid var(--stone-100);
                    vertical-align: middle;
                    display: table-cell;
                }
                .tropical-wrap tbody tr:last-child td { border-bottom: none; }
                .tropical-wrap td:first-child { font-weight: 700; color: var(--stone-800); }
                .tropical-wrap td:nth-child(2), .tropical-wrap td:nth-child(3) { text-align: center; font-family: var(--font-mono); color: var(--stone-500); }
                .tropical-wrap td:last-child { text-align: right; font-family: var(--font-mono); font-weight: 700; color: var(--stone-800); }

                .tropical-wrap .invoice-table th:nth-child(1) { width: 55%; }
                .tropical-wrap .invoice-table th:nth-child(2) { width: 10%; }
                .tropical-wrap .invoice-table th:nth-child(3) { width: 15%; }
                .tropical-wrap .invoice-table th:nth-child(4) { width: 20%; }

                .tropical-wrap .payment-table th:nth-child(1) { width: 40%; }
                .tropical-wrap .payment-table th:nth-child(2) { width: 20%; }
                .tropical-wrap .payment-table th:nth-child(3) { width: 20%; }
                .tropical-wrap .payment-table th:nth-child(4) { width: 20%; }

                .tropical-wrap .totals {
                    display: flex; flex-direction: column; align-items: flex-end;
                    gap: 10px;
                    padding-right: 4px;
                    margin-top: 20px;
                }
                .tropical-wrap .total-row {
                    display: flex; justify-content: space-between;
                    width: 240px;
                    font-size: 12px;
                    color: var(--stone-600);
                    font-weight: 500;
                }
                .tropical-wrap .total-row span:last-child { font-family: var(--font-mono); font-weight: 700; }
                .tropical-wrap .total-divider { width: 240px; height: 1px; background: var(--stone-200); margin: 4px 0; }
                .tropical-wrap .total-grand {
                    display: flex; justify-content: space-between;
                    width: 240px;
                    font-size: 14px;
                    font-weight: 700;
                    color: var(--stone-800);
                }
                .tropical-wrap .total-grand span:last-child { font-family: var(--font-mono); }

                .tropical-wrap .payment-section { border-top: 1px solid var(--stone-200); padding-top: 40px; margin-top: 40px; }
                .tropical-wrap .payment-section h2 {
                    display: flex; align-items: center; gap: 8px;
                    font-family: var(--font-serif);
                    font-size: 20px;
                    font-weight: 700;
                    text-transform: uppercase;
                    letter-spacing: 0.05em;
                    color: var(--stone-800);
                    margin-bottom: 24px;
                }
                .tropical-wrap .payment-section h2 svg { color: var(--blue-dark); width: 20px; height: 20px; }

                .tropical-wrap .policy-grid {
                    display: grid;
                    grid-template-columns: 1fr 1fr;
                    gap: 0;
                    margin-top: 32px;
                    border-top: 1px solid var(--stone-200);
                    padding-top: 24px;
                }
                .tropical-wrap .policy-col { padding: 0 20px; }
                .tropical-wrap .policy-col + .policy-col { border-left: 1px solid var(--stone-200); padding-left: 28px; }
                .tropical-wrap .policy-label {
                    font-family: var(--font-mono);
                    font-size: 10px;
                    font-weight: 700;
                    text-transform: uppercase;
                    letter-spacing: 0.1em;
                    color: var(--blue-dark);
                    margin-bottom: 12px;
                    display: block;
                }
                .tropical-wrap .policy-list { list-style: disc; padding-left: 16px; }
                .tropical-wrap .policy-list li {
                    font-size: 11px;
                    color: var(--stone-500);
                    font-weight: 500;
                    margin-bottom: 6px;
                    line-height: 1.5;
                }

                .tropical-wrap .section-logo-badge {
                    position: absolute;
                    top: 18px;
                    right: 24px;
                    z-index: 10;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    background: rgba(255,255,255,0.88);
                    border: 1px solid var(--stone-100);
                    border-radius: 10px;
                    padding: 7px 12px;
                    box-shadow: 0 2px 10px rgba(0,0,0,0.06);
                    pointer-events: none;
                }

                .tropical-wrap > footer {
                    position: relative;
                    background: linear-gradient(135deg, #4f80b5, #1e3c72);
                    color: white;
                    padding: 64px 40px;
                    margin-top: -1px; /* Remove any gap */
                }
                .tropical-wrap .footer-wave {
                    position: absolute;
                    top: -1px;
                    left: 0;
                    width: 100%;
                    height: 50px;
                    overflow: hidden;
                    line-height: 0;
                    z-index: 10;
                }
                .tropical-wrap .footer-wave svg {
                    display: block;
                    width: calc(100% + 1.3px);
                    height: 100%;
                }
                .tropical-wrap .footer-wave .shape-fill {
                    fill: var(--bg);
                }
                .tropical-wrap > footer h2 {
                    font-family: var(--font-serif);
                    font-size: 26px;
                    font-weight: 500;
                    text-align: center;
                    color: rgba(255,255,255,0.95);
                    margin-bottom: 40px;
                    letter-spacing: -0.3px;
                }
                .tropical-wrap .footer-grid {
                    max-width: 820px;
                    margin: 0 auto;
                    display: grid;
                    grid-template-columns: repeat(3, 1fr);
                    gap: 20px;
                }
                .tropical-wrap .footer-card {
                    background: rgba(255,255,255,0.1);
                    backdrop-filter: blur(8px);
                    border: 1px solid rgba(255,255,255,0.15);
                    border-radius: 16px;
                    padding: 24px 20px;
                    text-align: center;
                }
                .tropical-wrap .footer-card svg { width: 24px; height: 24px; color: rgba(255,255,255,0.6); margin: 0 auto 12px; display: block; }
                .tropical-wrap .footer-card h4 {
                    font-family: var(--font-sans);
                    font-size: 11px;
                    font-weight: 800;
                    text-transform: uppercase;
                    letter-spacing: 0.12em;
                    color: #a8c6e2;
                    margin-bottom: 12px;
                }
                .tropical-wrap .footer-card p, .tropical-wrap .footer-card span {
                    font-family: var(--font-mono);
                    font-size: 11px;
                    color: rgba(255,255,255,0.8);
                    line-height: 1.7;
                }
                .tropical-wrap .footer-card .bank-name {
                    font-family: var(--font-sans);
                    font-weight: 700;
                    color: white;
                    font-size: 13px;
                    display: block;
                    margin-bottom: 6px;
                }
                .tropical-wrap .footer-tag {
                    display: inline-block;
                    background: rgba(0,0,0,0.1);
                    border: 1px solid rgba(255,255,255,0.05);
                    border-radius: 8px;
                    padding: 6px 14px;
                    font-family: var(--font-mono);
                    font-size: 12px;
                    font-weight: 700;
                    letter-spacing: 0.05em;
                    color: rgba(255,255,255,0.9);
                    margin-top: 8px;
                }
                `}
            </style>

            <div className="tropical-wrap">
                {/* ── HEADER ── */}
                <div className="hero" data-pdf-section="cover" style={{ position: "relative", background: "#0f172a", minHeight: "260px" }}>
                    {getCoverImage(itinerary) ? (
                        <img src={getCoverImage(itinerary)} alt="Resort Banner" crossOrigin="anonymous" />
                    ) : null}
                    <div className="hero-overlay"></div>
                    {/* Agency brand lockup — top right of hero */}
                    {(agent.logoUrl || agent.companyName) && (
                        <div style={{ position: "absolute", top: "24px", right: "28px", zIndex: 20 }}>
                            <AgencyLogoPlaque
                                theme="tropical"
                                logoUrl={agent.logoUrl}
                                companyName={agent.companyName}
                                accentColor={agent.primaryColor}
                                showName={Boolean(agent.companyName)}
                                maxHeight={32}
                                maxWidth={100}
                                monogramSize={28}
                                padding="7px 14px"
                            />
                        </div>
                    )}
                </div>

                <div style={{ background: "var(--bg)", paddingBottom: "48px" }}>
                    <div className="header-card-wrap">
                        <div className="header-card">
                            {Number((itinerary as any)?.starRating) > 0 && (
                                <div className="stars">{'★'.repeat(Math.min(5, Math.round(Number((itinerary as any).starRating))))}</div>
                            )}
                            <h1 data-field="itinerary.title">{title}</h1>
                            {agent.tagline && <p data-field="agency.tagline">{agent.tagline}</p>}
                            {(() => {
                                const coverBudget = calculatedFinalTotal || finalTotal || getTotalBudget(itinerary);
                                return (totalDays > 0 || coverBudget > 0) ? (
                                    <div className="pills">
                                        {totalDays > 0 && (
                                            <span className="pill">{totalDays} {totalDays === 1 ? 'Day' : 'Days'} • {totalNights} {totalNights === 1 ? 'Night' : 'Nights'}</span>
                                        )}
                                        <span className="pill">
                                            Total Budget: {coverBudget > 0 ? formatCurrency(coverBudget, currency) : 'On Request'}
                                        </span>
                                    </div>
                                ) : null;
                            })()}
                        </div>
                    </div>

                    <div className="meta-grid">
                        <div className="meta-box">
                            <div className="meta-col">
                                <span className="meta-label">Agency Details</span>
                                {agent.companyName && <h3 data-field="agency.companyName">{agent.companyName}</h3>}
                                <ul className="meta-list">
                                    {agent.agentEmail && (
                                        <li>
                                            <StitchIcon name="mail" size={16} color="var(--blue)" className="icon" />
                                            <span data-field="agency.email">{agent.agentEmail}</span>
                                        </li>
                                    )}
                                    {agent.agentPhone && (
                                        <li>
                                            <StitchIcon name="phone" size={16} color="var(--blue)" className="icon" />
                                            <span data-field="agency.phone">{agent.agentPhone}</span>
                                        </li>
                                    )}
                                    {agent.agentWebsite && (
                                        <li>
                                            <StitchIcon name="language" size={16} color="var(--blue)" className="icon" />
                                            {agent.agentWebsite}
                                        </li>
                                    )}
                                </ul>
                            </div>
                            <div className="meta-col">
                                <span className="meta-label">Client Information</span>
                                <h3>Client Details</h3>
                                <ul className="meta-list">
                                    {clientName && (
                                        <li>
                                            <StitchIcon name="person" size={16} color="var(--blue)" className="icon" />
                                            Client Name: <strong>{clientName}</strong>
                                        </li>
                                    )}
                                    {adultPax > 0 && (
                                        <li>
                                            <StitchIcon name="group" size={16} color="var(--blue)" className="icon" />
                                            Adults: <strong>{adultPax}</strong>
                                        </li>
                                    )}
                                    {childPax > 0 && (
                                        <li>
                                            <StitchIcon name="group" size={16} color="var(--blue)" className="icon" />
                                            Children: <strong>{childPax}</strong>
                                        </li>
                                    )}
                                    {infantPax > 0 && (
                                        <li>
                                            <StitchIcon name="group" size={16} color="var(--blue)" className="icon" />
                                            Infants: <strong>{infantPax}</strong>
                                        </li>
                                    )}
                                </ul>
                            </div>
                        </div>
                    </div>
                </div>

                {/* ── ABOUT THE DESTINATION ── */}
                {(aboutPlace?.title || aboutPlace?.description || (Array.isArray(aboutPlace?.highlights) && aboutPlace.highlights.length > 0)) && (
                    <section data-pdf-section="about">
                        <div className="about-grid">
                            {Array.isArray(itinerary.itinerary) && itinerary.itinerary.length > 0 && getDayImage(itinerary.itinerary[0]) ? (
                                <div className="about-img-wrap">
                                    <img className="about-img" src={getDayImage(itinerary.itinerary[0])} alt="Destination" crossOrigin="anonymous" />
                                    <div className="about-glow"></div>
                                </div>
                            ) : null}
                            <div className="about-content">
                                <span className="capsule-badge">About The Destination</span>
                                {aboutPlace?.title && <h2>{aboutPlace.title}</h2>}
                                {aboutPlace?.description && <div className="about-desc">{renderFormattedText(aboutPlace.description)}</div>}
                                {Array.isArray(aboutPlace?.highlights) && aboutPlace.highlights.length > 0 && (
                                    <ul className="highlights">
                                        {aboutPlace.highlights.map((highlight: string, idx: number) => (
                                            <li key={idx}>
                                                <div className="check-icon">
                                                    <StitchIcon name="check" size={12} color="var(--blue-dark)" />
                                                </div>
                                                {renderFormattedText(highlight)}
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </div>
                        </div>
                    </section>
                )}

                {/* ── BRIEF PLAN ── */}
                <section data-pdf-section="brief-plan">
                    <div className="brief-box">
                        <h2>Brief Plan</h2>
                        <ul className="timeline">
                            {Array.isArray(itinerary.itinerary) && itinerary.itinerary.map((day, i) => {
                                const rawSummary = daySummaries && daySummaries[i] ? daySummaries[i] : ((day as any)?.summary || day.timeline?.[0]?.details || '');
                                return (
                                    <li key={i}>
                                        <span className="day-pill">Day {i + 1}</span>
                                        <div className="timeline-info">
                                            <h4>{formatTitleCase(day.areaFocus)}</h4>
                                            {rawSummary && (
                                                <div className="timeline-desc" data-field={`daySummaries[${i}]`}>{renderFormattedText(cleanSummaryText(rawSummary))}</div>
                                            )}
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>
                    </div>
                </section>

                {/* ── DETAILED ITINERARY ── */}
                <section style={{ background: "#fbfaf8" }}>
                    <div style={{ textAlign: "center", marginBottom: 0 }}>
                        <span className="section-badge">OVERVIEW</span>
                        <h2 className="itinerary-heading">
                            {(() => {
                                const daysCount = Array.isArray(itinerary.itinerary) ? itinerary.itinerary.length : 0;
                                const words = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen", "Twenty"];
                                const daysStr = daysCount <= 20 ? words[daysCount] : daysCount.toString();
                                return `${daysStr} Days of Wonder`;
                            })()}
                        </h2>
                        <div className="divider"></div>
                    </div>

                    <div className="day-cards">
                        {Array.isArray(itinerary.itinerary) && itinerary.itinerary.map((day, index) => {
                            const dayImg = getDayImage(day);
                            return (
                            <div key={index} className={`day-card ${index % 2 !== 0 && dayImg ? 'reversed' : ''}`} data-pdf-section={`day-${index}`}>
                                <div>
                                    <span className="day-badge">Day {index + 1}{formatDate(day.date) ? ` • ${formatDate(day.date)}` : ''}</span>
                                    <h3 data-field={`days[${index}].location`}>{formatTitleCase(day.areaFocus)}</h3>
                                    <ul className="day-items">
                                        {Array.isArray(day.timeline) && day.timeline.map((step, si) => {
                                            const showTime = showTimestamps !== false && Boolean(step.time);
                                            return (
                                            <li key={si}>
                                                {showTime ? (
                                                    <span className="num">{step.time}</span>
                                                ) : (
                                                    <span className="num" style={{width: '20px'}}>•</span>
                                                )}
                                                <div data-field={`days[${index}].activities[${si}]`} style={{ flex: 1 }}>{renderActivityText(step.details)}</div>
                                            </li>
                                            );
                                        })}
                                    </ul>
                                </div>
                                {dayImg ? (
                                    <div className="day-img-col">
                                        <img className="day-img" src={dayImg} alt={`Day ${index + 1}`} crossOrigin="anonymous" />
                                    </div>
                                ) : null}
                            </div>
                        );
                    })}
                    </div>
                </section>

                {/* ── INCLUSIONS / EXCLUSIONS ── */}
                {(inclusionsList.length > 0 || exclusionsList.length > 0) && (
                    <section data-pdf-section="inclusions">
                        <div className="inc-exc-grid">
                            {inclusionsList.length > 0 && (
                                <div className="card sky">
                                    <h3>Inclusions</h3>
                                    <ul className="card-list">
                                        {inclusionsList.map((inc, i) => (
                                            <li key={i}><span className="n-blue">{i + 1}.</span><span data-field={`inclusions[${i}]`}>{renderFormattedText(inc)}</span></li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                            {exclusionsList.length > 0 && (
                                <div className="card neutral">
                                    <h3>Exclusions</h3>
                                    <ul className="card-list">
                                        {exclusionsList.map((exc, i) => (
                                            <li key={i}><span className="n-grey">{i + 1}.</span><span data-field={`exclusions[${i}]`}>{renderFormattedText(exc)}</span></li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                        </div>
                    </section>
                )}

                {/* ── TRAVEL & ACCOMMODATIONS (Accommodations + Transit & Logistics) ── */}
                {totalLogisticsCount > 0 && (
                    <section className="trop-logistics-section" data-pdf-section="accommodations">
                        <div className="trop-logistics-inner">
                            {isHtmlEditor && groupedHotels.length > 0 && transitCount > 0 && (
                                <div className="trop-filter-bar">
                                    <div className="trop-filter-chips" role="group" aria-label="Filter accommodations and logistics">
                                        <button
                                            type="button"
                                            className={`trop-filter-chip ${logisticsFilter === 'all' ? 'is-active' : ''}`}
                                            aria-pressed={logisticsFilter === 'all'}
                                            onClick={() => setLogisticsFilter('all')}
                                        >
                                            All ({totalLogisticsCount})
                                        </button>
                                        <button
                                            type="button"
                                            className={`trop-filter-chip ${logisticsFilter === 'stays' ? 'is-active' : ''}`}
                                            aria-pressed={logisticsFilter === 'stays'}
                                            onClick={() => setLogisticsFilter('stays')}
                                        >
                                            Stays ({groupedHotels.length})
                                        </button>
                                        <button
                                            type="button"
                                            className={`trop-filter-chip ${logisticsFilter === 'logistics' ? 'is-active' : ''}`}
                                            aria-pressed={logisticsFilter === 'logistics'}
                                            onClick={() => setLogisticsFilter('logistics')}
                                        >
                                            Logistics ({transitCount})
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* SECTION 1: ACCOMMODATIONS (Adaptive 1-to-3 Photo Bento Cards) */}
                            {showStays && (
                                <div className="trop-subsec">
                                    <div className="trop-subsec-head">
                                        <div className="trop-subsec-title-row">
                                            <h2 className="trop-subsec-title">Accommodations</h2>
                                            <span className="trop-count-pill">
                                                {groupedHotels.length} {groupedHotels.length === 1 ? 'Stay' : 'Stays'}
                                                {totalStayNights > 0 ? ` • ${totalStayNights} ${totalStayNights === 1 ? 'Night' : 'Nights'}` : ''}
                                            </span>
                                        </div>
                                    </div>

                                    <div className="trop-stays-grid">
                                        {groupedHotels.map((hotel, i) => {
                                            const validImages = extractHotelImageUrls(hotel);
                                            const stayChipText = formatStayChipLabel(hotel.stays, hotel.nights);
                                            const starsCount = hotel.starRating && hotel.starRating > 0 ? Math.min(5, Math.round(hotel.starRating)) : 0;
                                            const hasCheckTimes = Boolean(hotel.checkIn || hotel.checkOut);
                                            const hasFooter = Boolean(hotel.bookingRef || starsCount > 0);

                                            return (
                                                <article key={hotel.id || `hotel-${i}`} className="trop-stay-card">
                                                    <div>
                                                        <HotelPhotoBento
                                                            images={validImages}
                                                            hotelName={hotel.name}
                                                            interactive={isHtmlEditor}
                                                            onOpenPhoto={(idx) =>
                                                                setLightbox({
                                                                    images: validImages,
                                                                    index: idx,
                                                                    title: hotel.name,
                                                                })
                                                            }
                                                        />

                                                        <div className="trop-stay-body">
                                                            <div>
                                                                {(stayChipText || hotel.address) && (
                                                                    <div className="trop-stay-meta-top">
                                                                        {stayChipText && (
                                                                            <span className="trop-chip-stay">
                                                                                <StitchIcon name="hotel" size={15} color="#004337" />
                                                                                <span>{stayChipText}</span>
                                                                            </span>
                                                                        )}
                                                                        {hotel.address && (
                                                                            <span className="trop-stay-address">{hotel.address}</span>
                                                                        )}
                                                                    </div>
                                                                )}
                                                                {hotel.name && (
                                                                    <h3 className="trop-stay-title" style={{ marginTop: (stayChipText || hotel.address) ? '8px' : '0' }}>
                                                                        {hotel.name}
                                                                    </h3>
                                                                )}
                                                                {starsCount > 0 && (
                                                                    <div className="trop-stay-stars" aria-label={`${starsCount} star hotel`}>
                                                                        {'★'.repeat(starsCount)}
                                                                    </div>
                                                                )}
                                                            </div>

                                                            {hasCheckTimes && (
                                                                <div className="trop-checkin-strip">
                                                                    {hotel.checkIn && (
                                                                        <div>
                                                                            <span className="trop-strip-label">Check-in</span>
                                                                            <span className="trop-mono-val">{hotel.checkIn}</span>
                                                                        </div>
                                                                    )}
                                                                    {hotel.checkOut && (
                                                                        <div>
                                                                            <span className="trop-strip-label">Check-out</span>
                                                                            <span className="trop-mono-val">{hotel.checkOut}</span>
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>

                                                    {hasFooter && (
                                                        <div className="trop-stay-footer">
                                                            {hotel.bookingRef ? (
                                                                <>
                                                                    <div className="trop-ref-group">
                                                                        <span className="trop-ref-label">Ref:</span>
                                                                        <span className="trop-mono-val">{hotel.bookingRef}</span>
                                                                    </div>
                                                                    {(hotel as any).status && (
                                                                        <span className="trop-confirmed-badge">
                                                                            <StitchIcon name="check_circle" size={16} color="#004337" />
                                                                            <span>{(hotel as any).status}</span>
                                                                        </span>
                                                                    )}
                                                                </>
                                                            ) : (
                                                                <div className="trop-ref-group">
                                                                    <span className="trop-ref-label">{starsCount}-Star Stay</span>
                                                                </div>
                                                            )}
                                                        </div>
                                                    )}
                                                </article>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}

                            {/* SECTION 2: TRANSIT & LOGISTICS (Photo-Free Flights, Cabs & Buses) */}
                            {showTransit && (
                                <div className="trop-subsec">
                                    <div className="trop-subsec-head">
                                        <div className="trop-subsec-title-row">
                                            <h2 className="trop-subsec-title">Transit &amp; Logistics</h2>
                                            {transitSummaryText && (
                                                <span className="trop-count-pill">{transitSummaryText}</span>
                                            )}
                                        </div>
                                    </div>

                                    <div className="trop-transit-grid">
                                        {flights.map((flight, i) => {
                                            const daySpan = formatDaySpan(getValidDayNumbers(flight.dayIndex, flight.dayIndices));
                                            const titleText = [flight.airline, flight.flightNumber].filter(Boolean).join(' ');
                                            const isConnecting = flight.flightType === 'connecting';
                                            const hasConnectingLeg = isConnecting && Boolean(flight.connectingDepartureAirport || flight.connectingArrivalAirport);
                                            const leg1Duration = calculateDuration(flight.departure, flight.arrival);
                                            const leg2Duration = hasConnectingLeg
                                                ? calculateDuration(flight.connectingDeparture, flight.connectingArrival)
                                                : null;
                                            const computedLayover = hasConnectingLeg
                                                ? calculateDuration(flight.arrival, flight.connectingDeparture)
                                                : null;
                                            const arrivalAirportParsed = parseAirportDisplay(flight.arrivalAirport);
                                            const layoverText = flight.layover?.trim() || (
                                                computedLayover
                                                    ? `${computedLayover.formatted}${arrivalAirportParsed.code ? ` at ${arrivalAirportParsed.code}` : ''}`
                                                    : ''
                                            );
                                            const totalMins = hasConnectingLeg && leg1Duration && leg2Duration
                                                ? leg1Duration.minutes + leg2Duration.minutes + (computedLayover ? computedLayover.minutes : 0)
                                                : null;
                                            const connectingTitle = [flight.connectingAirline, flight.connectingFlightNumber].filter(Boolean).join(' ');
                                            const pnrCombined = [flight.pnr, flight.connectingPnr].filter(Boolean).join(' / ');
                                            const hasFooter = Boolean(pnrCombined || flight.terminal);

                                            return (
                                                <article key={flight.id || `flight-${i}`} className="trop-transit-card tone-secondary">
                                                    <div className="trop-transit-top">
                                                        <div className="trop-transit-head">
                                                            <span className="trop-chip-secondary">
                                                                <StitchIcon
                                                                    name={flights.length > 1 && i === flights.length - 1 ? 'flight_land' : 'flight_takeoff'}
                                                                    size={15}
                                                                    color="#3F5F92"
                                                                />
                                                                <span>Flight{daySpan ? ` • ${daySpan}` : ''}</span>
                                                            </span>
                                                            {flight.flightType && (
                                                                <span className="trop-type-pill">
                                                                    {isConnecting
                                                                        ? (totalMins ? `Connecting • ${formatDurationMinutes(totalMins)}` : 'Connecting')
                                                                        : 'Direct'}
                                                                </span>
                                                            )}
                                                        </div>

                                                        {titleText && <h3 className="trop-transit-title">{titleText}</h3>}

                                                        <FlightLegRouteBox
                                                            fromAirport={flight.departureAirport}
                                                            toAirport={flight.arrivalAirport}
                                                            departureTime={flight.departure}
                                                            arrivalTime={flight.arrival}
                                                            duration={leg1Duration?.formatted}
                                                        />

                                                        {layoverText && (
                                                            <div className="trop-layover-pill">
                                                                <StitchIcon name="schedule" size={13} color="#92400E" />
                                                                <span>Layover: {layoverText}</span>
                                                            </div>
                                                        )}

                                                        {hasConnectingLeg && (
                                                            <div className="trop-connecting-leg">
                                                                {(connectingTitle || flight.connectingTerminal) && (
                                                                    <div className="trop-connecting-head">
                                                                        <span>{connectingTitle}</span>
                                                                        {flight.connectingTerminal && <span>Terminal {flight.connectingTerminal}</span>}
                                                                    </div>
                                                                )}
                                                                <FlightLegRouteBox
                                                                    fromAirport={flight.connectingDepartureAirport}
                                                                    toAirport={flight.connectingArrivalAirport}
                                                                    departureTime={flight.connectingDeparture}
                                                                    arrivalTime={flight.connectingArrival}
                                                                    duration={leg2Duration?.formatted}
                                                                />
                                                            </div>
                                                        )}
                                                    </div>

                                                    {hasFooter && (
                                                        <div className="trop-transit-footer">
                                                            {pnrCombined ? (
                                                                <div className="trop-ref-group">
                                                                    <span className="trop-ref-label">PNR:</span>
                                                                    <span className="trop-mono-val">{pnrCombined}</span>
                                                                </div>
                                                            ) : <span />}
                                                            {flight.terminal && (
                                                                <span className="trop-footer-meta">Terminal {flight.terminal}</span>
                                                            )}
                                                        </div>
                                                    )}
                                                </article>
                                            );
                                        })}

                                        {cabs.map((cab, i) => {
                                            const daySpan = formatDaySpan(getValidDayNumbers(cab.dayIndex, cab.dayIndices));
                                            const stops = splitRouteStops(cab.route, false);
                                            const hasFooter = Boolean(cab.bookingRef || cab.driverName || cab.driverContact);

                                            return (
                                                <article key={cab.id || `cab-${i}`} className="trop-transit-card tone-tertiary">
                                                    <div className="trop-transit-top">
                                                        <div className="trop-transit-head">
                                                            <span className="trop-chip-tertiary">
                                                                <StitchIcon name="directions_car" size={15} color="#682501" />
                                                                <span>Cab / Transfer{daySpan ? ` • ${daySpan}` : ''}</span>
                                                            </span>
                                                            {cab.pickupTime && (
                                                                <span className="trop-type-pill">Pickup {cab.pickupTime}</span>
                                                            )}
                                                        </div>

                                                        {cab.vehicleType && <h3 className="trop-transit-title">{cab.vehicleType}</h3>}

                                                        {cab.route && (
                                                            <div className="trop-cab-route-box">
                                                                <span className="trop-strip-label">Covered Route</span>
                                                                {stops.length >= 2 ? (
                                                                    <div className="trop-cab-stops">
                                                                        {stops.map((stop, sIdx) => (
                                                                            <React.Fragment key={sIdx}>
                                                                                <span className="trop-cab-stop">{stop}</span>
                                                                                {sIdx < stops.length - 1 && (
                                                                                    <span className="trop-cab-arrow">
                                                                                        <StitchIcon name="arrow_forward" size={16} color="#682501" />
                                                                                    </span>
                                                                                )}
                                                                            </React.Fragment>
                                                                        ))}
                                                                    </div>
                                                                ) : (
                                                                    <span className="trop-cab-stop">{cab.route}</span>
                                                                )}
                                                            </div>
                                                        )}
                                                    </div>

                                                    {hasFooter && (
                                                        <div className="trop-transit-footer">
                                                            {cab.bookingRef ? (
                                                                <div className="trop-ref-group">
                                                                    <span className="trop-ref-label">Ref:</span>
                                                                    <span className="trop-mono-val">{cab.bookingRef}</span>
                                                                </div>
                                                            ) : cab.driverName ? (
                                                                <div className="trop-ref-group">
                                                                    <span className="trop-ref-label">Driver:</span>
                                                                    <span className="trop-footer-meta" style={{ color: '#1B1C1A', fontWeight: 600 }}>{cab.driverName}</span>
                                                                </div>
                                                            ) : <span />}

                                                            {((cab.bookingRef && cab.driverName) || cab.driverContact) && (
                                                                <span className="trop-footer-meta">
                                                                    {[cab.bookingRef && cab.driverName ? cab.driverName : null, cab.driverContact].filter(Boolean).join(' • ')}
                                                                </span>
                                                            )}
                                                        </div>
                                                    )}
                                                </article>
                                            );
                                        })}

                                        {buses.map((bus, i) => {
                                            const daySpan = formatDaySpan(getValidDayNumbers(bus.dayIndex, bus.dayIndices));
                                            const stops = splitRouteStops(bus.route, true);
                                            const isTwoStop = stops.length === 2;
                                            const hasFooter = Boolean(bus.reportingTime || bus.pnr);

                                            return (
                                                <article key={bus.id || `bus-${i}`} className="trop-transit-card tone-secondary">
                                                    <div className="trop-transit-top">
                                                        <div className="trop-transit-head">
                                                            <span className="trop-chip-secondary">
                                                                <StitchIcon name="directions_bus" size={15} color="#3F5F92" />
                                                                <span>Bus / Coach{daySpan ? ` • ${daySpan}` : ''}</span>
                                                            </span>
                                                            {bus.departureTime && (
                                                                <span className="trop-type-pill">Dep. {bus.departureTime}</span>
                                                            )}
                                                        </div>

                                                        {bus.busType && <h3 className="trop-transit-title">{bus.busType}</h3>}

                                                        {(bus.route || bus.departureTime) && (
                                                            isTwoStop ? (
                                                                <div className="trop-route-box">
                                                                    <div className="trop-route-endpoint">
                                                                        <span className="trop-city-title">{stops[0]}</span>
                                                                        {bus.departureTime && <span className="trop-mono-val">{bus.departureTime}</span>}
                                                                    </div>

                                                                    <div className="trop-route-mid">
                                                                        <div className="trop-route-line">
                                                                            <span className="trop-route-dot" />
                                                                            <span className="trop-route-dash" />
                                                                            <StitchIcon name="directions_bus" size={18} color="#3F5F92" />
                                                                            <span className="trop-route-dash" />
                                                                            <span className="trop-route-dot" />
                                                                        </div>
                                                                    </div>

                                                                    <div className="trop-route-endpoint is-end">
                                                                        <span className="trop-city-title">{stops[1]}</span>
                                                                        {bus.reportingTime && <span className="trop-footer-meta">Rpt {bus.reportingTime}</span>}
                                                                    </div>
                                                                </div>
                                                            ) : (
                                                                <div className="trop-cab-route-box">
                                                                    <span className="trop-strip-label">Coach Route</span>
                                                                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                                                                        {bus.route && <span className="trop-cab-stop">{bus.route}</span>}
                                                                        {bus.departureTime && <span className="trop-mono-val">{bus.departureTime}</span>}
                                                                    </div>
                                                                </div>
                                                            )
                                                        )}
                                                    </div>

                                                    {hasFooter && (
                                                        <div className="trop-transit-footer">
                                                            {bus.reportingTime ? (
                                                                <div className="trop-ref-group">
                                                                    <span className="trop-ref-label">Reporting:</span>
                                                                    <span className="trop-mono-val">{bus.reportingTime}</span>
                                                                </div>
                                                            ) : <span />}
                                                            {bus.pnr && (
                                                                <div className="trop-ref-group">
                                                                    <span className="trop-ref-label">PNR:</span>
                                                                    <span className="trop-mono-val">{bus.pnr}</span>
                                                                </div>
                                                            )}
                                                        </div>
                                                    )}
                                                </article>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}
                        </div>
                    </section>
                )}

                {/* ── INVOICE & PAYMENT ── */}
                <section className="invoice-section" data-pdf-section="pricing">
                        <div className="invoice-wrap">
                            <h2>Package Invoice</h2>
                            <p>Complete package breakdown</p>

                            <div className="table-wrap">
                                <table className="invoice-table">
                                    <colgroup>
                                        <col style={{ width: '55%' }} />
                                        <col style={{ width: '10%' }} />
                                        <col style={{ width: '15%' }} />
                                        <col style={{ width: '20%' }} />
                                    </colgroup>
                                    <thead>
                                        <tr>
                                            <th>Description</th>
                                            <th>Qty</th>
                                            <th>Rate</th>
                                            <th>Amount</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {pricing?.manualOptions && pricing.manualOptions.length > 0 ? (
                                            pricing.manualOptions.map((item: any, idx: number) => {
                                                const { qty, rate, amount } = calcItemClientPrice(item, totalPax, pricing);
                                                return (
                                                    <tr key={item.id || idx}>
                                                        <td>{item.name} {item.type === 'per-person' ? `(Per Person)` : ''}</td>
                                                        <td>{qty}</td>
                                                        <td>{formatCurrency(rate, currency)}</td>
                                                        <td>{formatCurrency(amount, currency)}</td>
                                                    </tr>
                                                );
                                            })
                                        ) : (
                                            <tr>
                                                <td>{title || (itinerary as any)?.tripTitle || (itinerary as any)?.title || ''}{adultPax > 0 ? ` (for ${adultPax} ${adultPax === 1 ? 'Adult' : 'Adults'}${childPax ? `, ${childPax} ${childPax === 1 ? 'Child' : 'Children'}` : ''})` : ''}</td>
                                                <td>1</td>
                                                <td>{formatCurrency(costWithMarkup, currency)}</td>
                                                <td>{formatCurrency(costWithMarkup, currency)}</td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>

                            <div className="totals">
                                <div className="total-row">
                                    <span>Subtotal:</span>
                                    <span>{formatCurrency(costWithMarkup, currency)}</span>
                                </div>
                                <div className="total-row">
                                    <span>Taxes & Fees{pricing?.taxPercentage ? ` (${pricing.taxPercentage}%)` : ''}:</span>
                                    <span>{taxAmount > 0 ? `+ ${formatCurrency(taxAmount, currency)}` : formatCurrency(taxAmount, currency)}</span>
                                </div>
                                <div className="total-divider"></div>
                                <div className="total-grand">
                                    <span>Grand Total:</span>
                                    <span>{formatCurrency(calculatedFinalTotal, currency)}</span>
                                </div>
                            </div>

                            {/* Payment Schedule */}
                            {pricing?.milestones && pricing.milestones.length > 0 && (
                                <div className="payment-section">
                                    <h2>
                                        <StitchIcon name="credit_card" size={20} color="var(--blue-dark)" />
                                        Payment Schedule
                                    </h2>
                                    <div className="table-wrap">
                                        <table className="payment-table">
                                            <colgroup>
                                                <col style={{ width: '40%' }} />
                                                <col style={{ width: '20%' }} />
                                                <col style={{ width: '20%' }} />
                                                <col style={{ width: '20%' }} />
                                            </colgroup>
                                            <thead>
                                                <tr>
                                                    <th>Installment</th>
                                                    <th>Due Date</th>
                                                    <th>Percentage</th>
                                                    <th>Amount</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {pricing.milestones.map((m: any, i: number) => {
                                                    const pct = typeof m.percentage === 'number' ? m.percentage : Number(m.percentage || 0);
                                                    const amount = typeof m.amount === 'number' ? m.amount : (calculatedFinalTotal * pct) / 100;
                                                    return (
                                                        <tr key={m.id || i}>
                                                            <td>{m.name || m.label || m.note || `Installment ${i + 1}`}</td>
                                                            <td style={{ textAlign: "center", fontFamily: "var(--font-sans)", fontWeight: 600, color: "var(--stone-500)" }}>{m.dueDate || m.date || 'Upon Confirmation'}</td>
                                                            <td style={{ textAlign: "center", fontFamily: "var(--font-mono)", fontWeight: 700, color: "var(--stone-500)" }}>{pct ? `${pct}%` : '—'}</td>
                                                            <td>{formatCurrency(amount, currency)}</td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            )}

                            {(paymentMethodsList.length > 0 || cancellationPolicyList.length > 0) && (
                                <div className="policy-grid">
                                    {paymentMethodsList.length > 0 && (
                                        <div className="policy-col">
                                            <span className="policy-label">Payment Methods</span>
                                            <ul className="policy-list">
                                                {paymentMethodsList.map((pol, i) => (
                                                    <li data-field={`conditions[${i}]`} key={i}>{renderFormattedText(pol)}</li>
                                                ))}
                                            </ul>
                                        </div>
                                    )}
                                    {cancellationPolicyList.length > 0 && (
                                        <div className="policy-col">
                                            <span className="policy-label">Cancellation Policy</span>
                                            <ul className="policy-list">
                                                {cancellationPolicyList.map((pol, i) => (
                                                    <li data-field={`cancellationPolicy[${i}]`} key={i}>{renderFormattedText(pol)}</li>
                                                ))}
                                            </ul>
                                        </div>
                                    )}
                                </div>
                            )}
                            {termsAndConditionsList.length > 0 && (
                                <div style={{ marginTop: "32px", borderTop: "1px solid rgba(0,0,0,0.06)", paddingTop: "24px" }}>
                                    <span className="policy-label" style={{ display: "block", marginBottom: "12px" }}>Terms & Conditions</span>
                                    <ul className="policy-list">
                                        {termsAndConditionsList.map((pol, i) => (
                                            <li data-field={`terms[${i}]`} key={i}>{renderFormattedText(pol)}</li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                        </div>
                    </section>

                {/* ── FOOTER ── */}
                <footer data-pdf-section="footer">
                    <div className="footer-wave">
                        <svg data-name="Layer 1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 120" preserveAspectRatio="none">
                            <path d="M0,0 L1200,0 L1200,80 C800,0 400,120 0,80 Z" className="shape-fill"></path>
                        </svg>
                    </div>
                    {(() => {
                        const bankDetailsObj = resolveAgencyBankDetails({
                            agencySettings,
                            agent,
                            itinerary,
                            companyName: agent.companyName,
                        });
                        if (!bankDetailsObj.hasBankData) return null;
                        return (
                            <div style={{ maxWidth: "900px", margin: "0 auto 32px auto" }}>
                                <PdfBankPaymentCards
                                    details={bankDetailsObj}
                                    config={{
                                        sectionTitle: "Agency Account Details",
                                        sectionTitleStyle: {
                                            textAlign: "center",
                                            margin: "0 0 28px 0",
                                            color: "#ffffff",
                                        },
                                        cardStyle: {
                                            background: "rgba(255,255,255,0.1)",
                                            backdropFilter: "blur(8px)",
                                            border: "1px solid rgba(255,255,255,0.16)",
                                            borderRadius: "16px",
                                            padding: "20px",
                                        },
                                        eyebrowColor: "#a8c6e2",
                                        labelColor: "rgba(255,255,255,0.68)",
                                        valueColor: "#ffffff",
                                        dividerColor: "rgba(255,255,255,0.16)",
                                        showIcons: true,
                                        companyName: agent.companyName,
                                    }}
                                />
                            </div>
                        );
                    })()}
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "32px", paddingTop: "24px", borderTop: "1px solid rgba(255,255,255,0.12)", flexWrap: "wrap", gap: "20px", textAlign: "left" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
                            {(agent.logoUrl || agent.companyName) && (
                                <AgencyLogoPlaque
                                    theme="tropical"
                                    logoUrl={agent.logoUrl}
                                    companyName={agent.companyName}
                                    accentColor={agent.primaryColor}
                                    maxHeight={34}
                                    maxWidth={108}
                                    monogramSize={32}
                                    padding="6px 12px"
                                />
                            )}
                            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
                                <span style={{ fontSize: "18px", fontWeight: 800, letterSpacing: "1px", color: "#a8c6e2", fontFamily: "var(--font-sans)", textTransform: "uppercase" }}>{agent.companyName}</span>
                                {agent.agentName && <p style={{ margin: "2px 0 0 0", fontSize: "11px", color: "rgba(255,255,255,0.6)", fontFamily: "var(--font-sans)" }}>Curated by {agent.agentName}</p>}
                            </div>
                        </div>
                        
                        <div style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "11px", color: "rgba(255,255,255,0.8)", textAlign: "right", fontFamily: "var(--font-mono)" }}>
                            {agent.agentPhone && <p style={{ margin: 0 }}>Tel: <strong>{agent.agentPhone}</strong></p>}
                            {agent.agentEmail && <p style={{ margin: 0 }}>Email: <strong>{agent.agentEmail}</strong></p>}
                            {agent.agentWebsite && <p style={{ margin: 0 }}>Web: <strong style={{ color: "#a8c6e2" }}>{agent.agentWebsite}</strong></p>}
                        </div>
                    </div>
                    
                    <div style={{ textAlign: "center", marginTop: "24px", fontSize: "10px", color: "rgba(255,255,255,0.4)", fontFamily: "var(--font-sans)" }}>
                        Generated on {new Date().toLocaleDateString()} • Designed in The Lab
                    </div>
                </footer>

                {isHtmlEditor && lightbox && lightbox.images.length > 0 && (
                    <div
                        className="trop-lightbox-backdrop"
                        role="dialog"
                        aria-modal="true"
                        aria-label={lightbox.title}
                        onClick={() => setLightbox(null)}
                    >
                        <div className="trop-lightbox-dialog" onClick={(e) => e.stopPropagation()}>
                            <div className="trop-lightbox-header">
                                <p className="trop-lightbox-title">
                                    {lightbox.title}
                                    {lightbox.images.length > 1 ? ` (${lightbox.index + 1} / ${lightbox.images.length})` : ''}
                                </p>
                                <button
                                    type="button"
                                    className="trop-lightbox-close"
                                    aria-label="Close photo preview"
                                    onClick={() => setLightbox(null)}
                                >
                                    <StitchIcon name="close" size={18} color="#1B1C1A" />
                                </button>
                            </div>
                            <div className="trop-lightbox-body">
                                <img
                                    src={lightbox.images[lightbox.index]}
                                    alt={`${lightbox.title} view ${lightbox.index + 1}`}
                                    crossOrigin="anonymous"
                                />
                                {lightbox.images.length > 1 && (
                                    <>
                                        <button
                                            type="button"
                                            className="trop-lightbox-nav prev"
                                            aria-label="Previous photo"
                                            onClick={() =>
                                                setLightbox((prev) =>
                                                    prev ? { ...prev, index: (prev.index - 1 + prev.images.length) % prev.images.length } : null
                                                )
                                            }
                                        >
                                            <StitchIcon name="chevron_left" size={18} color="currentColor" />
                                        </button>
                                        <button
                                            type="button"
                                            className="trop-lightbox-nav next"
                                            aria-label="Next photo"
                                            onClick={() =>
                                                setLightbox((prev) =>
                                                    prev ? { ...prev, index: (prev.index + 1) % prev.images.length } : null
                                                )
                                            }
                                        >
                                            <StitchIcon name="chevron_right" size={18} color="currentColor" />
                                        </button>
                                    </>
                                )}
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};
