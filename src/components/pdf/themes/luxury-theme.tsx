"use client";

import React, { useState, useEffect } from 'react';
import type { ThemeProps } from './classic-theme';
import { DEFAULT_CURRENCY } from '@/types/pricing';
import { getCurrencySymbol, formatCurrency } from '@/lib/utils/currency';
import { getAgentInfo, getCoverImage, getDayImage, formatDate, formatTitleCase, renderFormattedText, renderActivityText } from '../utils';
import { calcPricingFromBaseCost, calcBaseCost, extractTripCost } from '@/services/financial';
import { groupHotelsByName, extractHotelImageUrls, getTotalHotelNights, sumStayNights } from '../shared-blocks';
import {
    StitchIcon,
    getValidDayNumbers,
    formatDaySpan,
    splitRouteStops,
    calculateDuration,
    parseAirportDisplay,
} from '../logistics-helpers';
import { AgencyLogoPlaque } from '../agency-brand';
import { resolveAgencyBankDetails } from '../bank-details';

const parseList = (text?: any): string[] => {
    if (!text) return [];
    if (Array.isArray(text)) {
        return text.map(s => String(s).trim().replace(/^[-•◆✓✕]\s*/, '')).filter(s => s.length > 0 && s !== '-');
    }
    if (typeof text !== 'string') return [String(text)];
    return text.split('\n').map(s => s.trim().replace(/^[-•◆✓✕]\s*/, '')).filter(s => s.length > 0 && s !== '-');
};

const parseCancellationPoints = (text?: any): string[] => {
    if (!text) return [];
    if (Array.isArray(text)) {
        const cleanArr = text.map(s => String(s).trim().replace(/^[-•◆✓✕]\s*/, '')).filter(Boolean);
        if (cleanArr.length > 0) return cleanArr;
    }
    if (typeof text !== 'string') {
        return [String(text)];
    }
    const parts = text.split(/\s*[\n·;•]\s*/).map(s => s.trim().replace(/^[-•◆✓✕]\s*/, '')).filter(Boolean);
    if (parts.length > 0) return parts;
    return [text];
};

export const LuxuryTheme = ({
    itinerary,
    title,
    clientName,
    agencySettings,
    agent,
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
}: ThemeProps) => {
    const currency = pricing?.currency || DEFAULT_CURRENCY;
    const currencySymbol = getCurrencySymbol(currency);
    const adultPax = Number(pricing?.adultPax || 2);
    const childPax = Number(pricing?.childPax || 0);
    const infantPax = Number(pricing?.infantPax || 0);
    const totalPax = Math.max(1, adultPax + childPax + infantPax);

    // Extract financial data dynamically from client_price, budget, itinerary_data, hotels/flights, or dailyStats
    const extractedCost = extractTripCost({
        client_price: (itinerary as any)?.client_price || pricing?.clientPrice || pricing?.finalTotal,
        budget: (itinerary as any)?.budget || pricing?.budget,
        itinerary_data: (itinerary as any)?.itinerary_data || itinerary
    });

    const resolvedBase = baseCost || calcBaseCost({
        itinerary: (itinerary?.itinerary ? itinerary.itinerary : []) as any,
        hotels,
        flights,
        cabs,
        buses,
        pricing
    });

    const { baseCost: resolvedBaseCost, markupAmount, costWithMarkup: calcCostWithMarkup, taxAmount: calcTaxAmount, finalTotal: calculatedFinalTotal } = calcPricingFromBaseCost(resolvedBase, pricing);

    const displayFinalTotal = finalTotal || extractedCost || calculatedFinalTotal || 0;
    const taxRate = Number(pricing?.taxPercentage || pricing?.taxRate || 0);
    const taxAmount = calcTaxAmount || (taxRate > 0 ? (displayFinalTotal * taxRate) / (100 + taxRate) : 0);
    const costWithMarkup = calcCostWithMarkup || (displayFinalTotal - taxAmount);

    // Derived passenger string
    const travellerSummary = [
        adultPax > 0 ? `${adultPax} Adult${adultPax > 1 ? 's' : ''}` : null,
        childPax > 0 ? `${childPax} Child${childPax > 1 ? 'ren' : ''}` : null,
        infantPax > 0 ? `${infantPax} Infant${infantPax > 1 ? 's' : ''}` : null,
    ].filter(Boolean).join(', ');

    // Derived agency & consultant overrides
    const agencyOverrides = (itinerary as any)?.agencyOverrides || (itinerary as any)?.agency || {};
    const consultantOverrides = (itinerary as any)?.consultant || {};
    const bookingOverrides = (itinerary as any)?.bookingDetails || {};

    const companyName = agencyOverrides.companyName || agent.companyName || agencySettings?.brand_name || '';
    const brandTagline = agencyOverrides.tagline || agent.tagline || agencySettings?.brand_tagline || '';
    const agentEmail = agencyOverrides.email || agent.agentEmail || '';
    const agentPhone = agencyOverrides.phone || agent.agentPhone || '';
    const agentWebsite = agencyOverrides.website || agent.agentWebsite || '';
    const agentAddress = agencyOverrides.address || agencySettings?.address || (agent as any).address || '';
    const logoUrl = agencyOverrides.logoUrl || agent.logoUrl || agencySettings?.logo_url || agencySettings?.logoUrl || agencySettings?.logo || '';

    const consultantName = consultantOverrides.name || agent.agentName || agencySettings?.consultant_name || agencySettings?.consultantName || '';
    const consultantTitle = consultantOverrides.title || agencySettings?.consultantTitle || (agent as any).role || '';

    const clientNameResolved = (itinerary as any)?.clientDetails?.name
        || (itinerary as any)?.client_name
        || (itinerary as any)?.clientName
        || clientName
        || (itinerary as any)?.guestNames
        || bookingOverrides.guestNames
        || undefined;

    const clientEmail = (itinerary as any)?.clientDetails?.email
        || (itinerary as any)?.client_email
        || (itinerary as any)?.clientEmail
        || '';

    const clientPhone = (itinerary as any)?.clientDetails?.phone
        || (itinerary as any)?.client_phone
        || (itinerary as any)?.clientPhone
        || '';

    const travellerSummaryStr = (itinerary as any)?.travellerSummary || travellerSummary;

    const bookingRef = (itinerary as any)?.referenceNo
        || (itinerary as any)?.bookingRef
        || bookingOverrides.reference
        || '';

    const issueDate = (itinerary as any)?.issueDate
        || bookingOverrides.issueDate
        || ((itinerary as any)?.created_at ? new Date((itinerary as any).created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '');

    const departureDate = (itinerary as any)?.departureDate
        || (itinerary as any)?.tripMetadata?.startDate
        || bookingOverrides.departureDate
        || (Array.isArray(itinerary?.itinerary) && itinerary.itinerary[0]?.date ? itinerary.itinerary[0].date : null)
        || '';

    const returnDate = (itinerary as any)?.returnDate
        || (itinerary as any)?.tripMetadata?.endDate
        || bookingOverrides.returnDate
        || (Array.isArray(itinerary?.itinerary) && itinerary.itinerary.length > 0 && itinerary.itinerary[itinerary.itinerary.length - 1]?.date ? itinerary.itinerary[itinerary.itinerary.length - 1].date : null)
        || '';

    const inclusionsList = parseList((itinerary as any)?.inclusions || inclusions);
    const exclusionsList = parseList((itinerary as any)?.exclusions || exclusions);
    const termsAndConditionsList = parseList((itinerary as any)?.termsAndConditions || termsAndConditions);
    const paymentMethodsList = parseList((itinerary as any)?.paymentMethods || paymentMethods);
    const cancellationPoints = isHtmlEditor && !((itinerary as any)?.cancellationPolicy || cancellationPolicy)
        ? []
        : parseCancellationPoints((itinerary as any)?.cancellationPolicy || cancellationPolicy);

    // Days array
    const days = Array.isArray(itinerary?.itinerary) ? itinerary.itinerary : [];

    // Highlights logic
    const highlightsList = parseList(
        (itinerary as any)?.highlights || aboutPlace?.highlights || daySummaries || days.map(d => (d as any).themeTitle || (d as any).title).filter(Boolean)
    );

    // Hero & About details
    const coverImage = aboutPlace?.heroImageUrl || getCoverImage(itinerary) || 'https://images.unsplash.com/photo-1519681393784-d120267933ba?w=1600';
    const aboutText = (itinerary as any)?.aboutPlace?.aboutText || aboutPlace?.aboutText || (itinerary as any)?.summary || (itinerary as any)?.overview || (isHtmlEditor ? '' : 'Overview of key destinations, daily highlights, and travel arrangements for your trip.');

    // Installments derived from pricing config or milestones
    const installments = pricing?.installments && pricing.installments.length > 0
        ? pricing.installments
        : pricing?.milestones && pricing.milestones.length > 0
            ? pricing.milestones.map((m: any) => ({
                amount: formatCurrency((displayFinalTotal * (m.percentage || 0)) / 100, currency),
                dueDate: m.dueDate || m.date || m.label || 'Milestone',
                note: m.name ? `${m.name} (${m.percentage}%)` : `${m.percentage}% payment milestone`
            }))
            : isHtmlEditor
                ? []
                : [
                    {
                        amount: formatCurrency(displayFinalTotal * 0.3, currency),
                        dueDate: 'On Confirmation',
                        note: '30% deposit to secure booking'
                    },
                    {
                        amount: formatCurrency(displayFinalTotal * 0.7, currency),
                        dueDate: '14 Days Pre-Departure',
                        note: 'Balance payment 14 days pre-departure'
                    }
                ];

    // Bank details
    const bankDetailsObj = resolveAgencyBankDetails({
        agencySettings,
        agent,
        itinerary,
        companyName,
    });

    // Obsidian Logistics summary & lightbox state
    const groupedHotels = groupHotelsByName(hotels);
    const totalDays = days.length;
    const totalHotelNights = getTotalHotelNights(groupedHotels);
    const hasHotels = groupedHotels.length > 0;
    const transitCount = flights.length + cabs.length + buses.length;
    const hasTransit = transitCount > 0;

    const [lightbox, setLightbox] = useState<{ images: string[]; index: number; title: string } | null>(null);
    useEffect(() => {
        if (!lightbox) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setLightbox(null);
            if (e.key === 'ArrowRight') setLightbox((prev) => prev ? { ...prev, index: (prev.index + 1) % prev.images.length } : null);
            if (e.key === 'ArrowLeft') setLightbox((prev) => prev ? { ...prev, index: (prev.index - 1 + prev.images.length) % prev.images.length } : null);
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [lightbox]);

    return (
        <div className="luxury-wrap" style={{ width: "100%", backgroundColor: "#0a0a09" }}>
            <style>
                {`
                @import url('https://fonts.googleapis.com/css2?family=Abril+Fatface&family=Crimson+Pro:ital,wght@0,400;0,600;0,700;1,400;1,600&family=DM+Mono:wght@400;500&display=swap');

                .luxury-wrap {
                    --bg:            #0a0a09;
                    --bg-panel:      #14120f;
                    --cream:         #f5f0e8;
                    --cream-soft:    rgba(245,240,232,0.61);
                    --cream-softer:  rgba(245,240,232,0.56);
                    --cream-hair:    rgba(245,240,232,0.06);
                    --cream-hair-2:  rgba(245,240,232,0.03);
                    --cream-hair-3:  rgba(245,240,232,0.02);
                    --muted:         #7a756a;
                    --label:         #aeaaa3;
                    --gold:          #c9a84c;
                    --gold-hair:     rgba(201,168,76,0.13);
                    --green:         #4ade80;
                    --red:           #f87171;

                    --font-display:  'Abril Fatface', serif;
                    --font-serif:    'Crimson Pro', serif;
                    --font-mono:     'DM Mono', monospace;

                    background: var(--bg);
                    color: var(--cream);
                    font-family: var(--font-serif);
                    line-height: 1.5;
                    -webkit-font-smoothing: antialiased;
                }

                .luxury-wrap *, .luxury-wrap *::before, .luxury-wrap *::after {
                    box-sizing: border-box;
                    margin: 0;
                    padding: 0;
                }

                .luxury-wrap .doc {
                    max-width: 1056px;
                    margin: 0 auto;
                    background: var(--bg);
                }

                /* Section alternating themes */
                .luxury-wrap section.sec-bg-main {
                    background: var(--bg);
                    padding: 0 74px;
                }
                .luxury-wrap section.sec-bg-panel {
                    background: var(--bg-panel);
                    border-top: 1px solid var(--cream-hair-3);
                    border-bottom: 1px solid var(--cream-hair-3);
                    padding: 0 74px;
                }

                @media (max-width: 900px){
                    .luxury-wrap section.sec-bg-main,
                    .luxury-wrap section.sec-bg-panel { padding: 0 24px; }
                }

                .luxury-wrap .section-inner { padding: 62px 0; }

                .luxury-wrap .eyebrow {
                    font-family: var(--font-serif);
                    font-size: 13px;
                    letter-spacing: 3.3px;
                    text-transform: uppercase;
                    color: var(--gold);
                    font-weight: 700;
                }

                .luxury-wrap h1.display, .luxury-wrap h2.display, .luxury-wrap h3.display {
                    font-family: var(--font-display);
                    font-weight: 400;
                    color: var(--cream);
                    line-height: 1.1;
                }

                .luxury-wrap .rule {
                    width: 48px;
                    height: 1px;
                    background: var(--gold);
                    margin: 20px 0;
                    border: none;
                }

                .luxury-wrap .hairline {
                    border: none;
                    border-top: 1px solid var(--cream-hair-2);
                }

                .luxury-wrap a { color: inherit; text-decoration: none; }

                /* ---------- COVER (HERO WITH IMAGE) ---------- */
                .luxury-wrap .cover {
                    min-height: 580px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    text-align: center;
                    background-position: center;
                    background-size: cover;
                    background-repeat: no-repeat;
                    position: relative;
                    overflow: hidden;
                    background-color: #0a0a09;
                }
                .luxury-wrap .cover::after {
                    content: "";
                    position: absolute; inset: 0;
                    background-color: rgba(10,10,9,0.75);
                }
                .luxury-wrap .cover .cover-inner {
                    position: relative;
                    z-index: 2;
                    padding: 60px 24px;
                    max-width: 800px;
                }
                .luxury-wrap .cover .cover-inner h1 {
                    font-size: clamp(38px, 6vw, 64px);
                    color: var(--cream);
                }
                .luxury-wrap .cover .cover-inner p {
                    margin-top: 16px;
                    color: var(--cream-soft);
                    font-style: italic;
                    font-size: 20px;
                }

                /* ---------- AGENCY LOGO BADGE (TOP RIGHT CORNER) ---------- */
                .luxury-wrap .luxury-logo-badge {
                    position: absolute;
                    top: 28px;
                    right: 32px;
                    z-index: 10;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    background: rgba(10, 10, 9, 0.75);
                    backdrop-filter: blur(12px);
                    -webkit-backdrop-filter: blur(12px);
                    border: 1px solid rgba(201, 168, 76, 0.35);
                    border-radius: 8px;
                    padding: 10px 18px;
                    box-shadow: 0 4px 20px rgba(0, 0, 0, 0.4);
                }
                @media (max-width: 768px) {
                    .luxury-wrap .luxury-logo-badge {
                        top: 16px;
                        right: 16px;
                        padding: 8px 12px;
                    }
                }

                /* ---------- AGENCY / BOOKING DETAILS (STRICTLY SIDE BY SIDE) ---------- */
                .luxury-wrap .two-col {
                    display: flex;
                    flex-direction: row;
                    align-items: flex-start;
                    justify-content: space-between;
                    gap: 58px;
                    width: 100%;
                }
                .luxury-wrap .two-col > div {
                    flex: 1 1 0px;
                    min-width: 0;
                }
                @media (max-width: 768px) {
                    .luxury-wrap .two-col {
                        flex-direction: column;
                        gap: 36px;
                    }
                }

                .luxury-wrap .agency h2.display { font-size: 54px; margin-bottom: 0; }
                .luxury-wrap .agency .co-name { font-size: 17px; margin-top: 8px; }
                .luxury-wrap .agency .co-tagline { font-size: 14px; color: var(--gold); font-style: italic; margin-top: 4px; }

                .luxury-wrap .contact-list { margin-top: 24px; border-top: 1px solid transparent; }
                .luxury-wrap .contact-row {
                    display: flex;
                    align-items: center;
                    gap: 10px;
                    padding: 8px 0;
                    font-size: 14px;
                    line-height: 1.25;
                    color: var(--muted);
                }
                .luxury-wrap .contact-row .icon {
                    width: 14px;
                    height: 14px;
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    line-height: 1;
                    flex: none;
                    opacity: .85;
                }

                .luxury-wrap .consultant-block {
                    margin-top: 20px;
                    padding-top: 20px;
                    border-top: 1px solid var(--gold-hair);
                }
                .luxury-wrap .consultant-block .label {
                    font-family: var(--font-mono);
                    font-size: 10px;
                    letter-spacing: 2.6px;
                    text-transform: uppercase;
                    color: var(--gold);
                }
                .luxury-wrap .consultant-block .name {
                    font-family: var(--font-display);
                    font-size: 23px;
                    margin-top: 6px;
                }
                .luxury-wrap .consultant-block .title {
                    font-size: 13px;
                    font-style: italic;
                    color: var(--muted);
                    margin-top: 4px;
                }

                .luxury-wrap .booking-details .label {
                    font-family: var(--font-mono);
                    font-size: 10px;
                    letter-spacing: 2.6px;
                    text-transform: uppercase;
                    color: var(--gold);
                    font-weight: 700;
                }
                .luxury-wrap .booking-row {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    padding: 12px 0;
                    border-bottom: 1px solid var(--cream-hair-2);
                }
                .luxury-wrap .booking-row .k {
                    font-family: var(--font-mono);
                    font-size: 10px;
                    letter-spacing: 1.2px;
                    text-transform: uppercase;
                    color: var(--label);
                }
                .luxury-wrap .booking-row .v { font-size: 16px; }
                .luxury-wrap .booking-row .v.strong { font-weight: 700; }

                /* ---------- ABOUT THE PLACE & HIGHLIGHTS ---------- */
                .luxury-wrap .about-hero {
                    position: relative;
                    width: 100%;
                    height: 393px;
                    overflow: hidden;
                    background-position: center;
                    background-size: cover;
                    background-repeat: no-repeat;
                }
                .luxury-wrap .about-hero::after {
                    content: "";
                    position: absolute; inset: 0;
                    background: linear-gradient(to bottom, rgba(10,10,9,.3), rgba(10,10,9,.85));
                }
                .luxury-wrap .about-hero .about-copy {
                    position: relative;
                    z-index: 1;
                    max-width: 580px;
                    margin: 0 auto;
                    text-align: center;
                    padding-top: 110px;
                }
                .luxury-wrap .about-hero .rule { margin: 20px auto; }
                .luxury-wrap .about-hero h2.display { font-size: 42px; }
                .luxury-wrap .about-hero p.about-text, .luxury-wrap .about-hero .about-text {
                    margin-top: 20px;
                    font-style: italic;
                    color: var(--cream-soft);
                    font-size: 17px;
                }

                .luxury-wrap .highlights {
                    padding: 50px 74px;
                    max-width: 850px;
                    margin-left: 0;
                }
                @media (max-width: 900px) {
                    .luxury-wrap .highlights { padding: 40px 24px; }
                }
                .luxury-wrap .highlights .eyebrow { display:block; margin-bottom: 16px; }
                .luxury-wrap .highlight-item {
                    display: flex;
                    gap: 12px;
                    padding: 10px 0;
                }
                .luxury-wrap .highlight-item .bullet { color: var(--gold); font-size: 10px; margin-top: 6px; flex: none; }
                .luxury-wrap .highlight-item .text { font-size: 16px; color: var(--cream); }

                /* ---------- DAY BY DAY OVERVIEW GRID ---------- */
                .luxury-wrap .journey-heading { padding-top: 0; }
                .luxury-wrap .journey-heading h2.display { font-size: 40px; margin-top: 8px; }

                .luxury-wrap .day-grid {
                    display: grid;
                    grid-template-columns: repeat(4, 1fr);
                    gap: 0;
                    margin-top: 30px;
                    border-top: 1px solid var(--cream-hair-3);
                    border-left: 1px solid var(--cream-hair-3);
                }
                @media (max-width: 768px) {
                    .luxury-wrap .day-grid { grid-template-columns: repeat(2, 1fr); }
                }
                .luxury-wrap .day-grid .day-tile {
                    border-right: 1px solid var(--cream-hair-3);
                    border-bottom: 1px solid var(--cream-hair-3);
                    padding: 22px 20px;
                    background: var(--bg-panel);
                }
                .luxury-wrap .day-tile .num {
                    font-family: var(--font-display);
                    font-size: 32px;
                    color: var(--gold);
                }
                .luxury-wrap .day-tile .date {
                    font-family: var(--font-mono);
                    font-size: 11px;
                    letter-spacing: 1px;
                    text-transform: uppercase;
                    color: var(--label);
                    margin-top: 14px;
                }
                .luxury-wrap .day-tile .title { font-size: 16px; margin-top: 4px; }
                .luxury-wrap .day-tile .loc { font-size: 14px; color: var(--muted); margin-top: 2px; }

                /* ---------- ITINERARY DAY CARDS ---------- */
                .luxury-wrap .itinerary-days {
                    padding: 0 74px 60px;
                }
                @media (max-width: 900px) {
                    .luxury-wrap .itinerary-days {
                        padding: 0 24px 40px;
                    }
                }
                .luxury-wrap .itinerary-heading-wrap {
                    padding: 50px 0 32px;
                }
                .luxury-wrap .itinerary-heading-wrap h2.display {
                    font-size: 40px;
                    margin-top: 8px;
                }

                .luxury-wrap .day-card {
                    display: flex;
                    flex-direction: column;
                    background: var(--bg-panel);
                    border: 1px solid var(--cream-hair-2);
                    border-left: 3px solid var(--gold);
                    border-radius: 6px;
                    margin-bottom: 36px;
                    overflow: hidden;
                    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.35);
                    page-break-inside: avoid;
                    break-inside: avoid;
                }
                .luxury-wrap .day-card.alt-card {
                    background: #11100e;
                    border-left-color: rgba(201, 168, 76, 0.75);
                }

                /* Photo Header Banner with Fixed Cinematic Ratio */
                .luxury-wrap .day-card .day-photo-header {
                    position: relative;
                    width: 100%;
                    height: 250px;
                    min-height: 220px;
                    max-height: 280px;
                    background-color: #1c1a17;
                    overflow: hidden;
                }
                .luxury-wrap .day-card .day-photo-header .day-photo-img {
                    width: 100%;
                    height: 100%;
                    object-fit: cover;
                    object-position: center;
                    display: block;
                }
                .luxury-wrap .day-card .day-photo-header .day-photo-gradient {
                    position: absolute;
                    inset: 0;
                    background: linear-gradient(180deg, rgba(10,10,9,0.3) 0%, rgba(10,10,9,0.05) 40%, rgba(10,10,9,0.5) 80%, rgba(10,10,9,0.85) 100%);
                    pointer-events: none;
                }
                .luxury-wrap .day-card .day-photo-header .day-tag-badge {
                    position: absolute;
                    top: 18px;
                    left: 20px;
                    font-family: var(--font-mono);
                    font-size: 10.5px;
                    font-weight: 700;
                    letter-spacing: 2px;
                    text-transform: uppercase;
                    color: #f5f0e8;
                    background: rgba(10, 10, 9, 0.94);
                    backdrop-filter: blur(8px);
                    -webkit-backdrop-filter: blur(8px);
                    border: 1px solid rgba(201, 168, 76, 0.65);
                    border-radius: 999px;
                    padding: 6px 14px;
                    display: inline-flex;
                    align-items: center;
                    gap: 8px;
                    z-index: 2;
                    box-shadow: 0 4px 14px rgba(0, 0, 0, 0.55);
                }
                .luxury-wrap .day-card .day-photo-header .day-tag-badge .day-num,
                .luxury-wrap .day-card .day-no-photo-header .day-tag-badge-inline .day-num {
                    color: #e5c76b;
                    font-weight: 800;
                }
                .luxury-wrap .day-card .day-photo-header .day-tag-badge .day-date-sep,
                .luxury-wrap .day-card .day-no-photo-header .day-tag-badge-inline .day-date-sep {
                    color: var(--gold);
                    opacity: 0.85;
                }

                /* Fallback header when no photo */
                .luxury-wrap .day-card .day-no-photo-header {
                    padding: 24px 36px 0;
                }
                .luxury-wrap .day-card .day-no-photo-header .day-tag-badge-inline {
                    font-family: var(--font-mono);
                    font-size: 10.5px;
                    font-weight: 700;
                    letter-spacing: 2px;
                    text-transform: uppercase;
                    color: #f5f0e8;
                    background: rgba(10, 10, 9, 0.94);
                    border: 1px solid rgba(201, 168, 76, 0.65);
                    border-radius: 999px;
                    padding: 6px 14px;
                    display: inline-flex;
                    align-items: center;
                    gap: 8px;
                    margin-bottom: 12px;
                }

                /* Card Body Content */
                .luxury-wrap .day-card .day-card-body {
                    padding: 28px 36px 32px;
                    display: flex;
                    flex-direction: column;
                }
                @media (max-width: 600px) {
                    .luxury-wrap .day-card .day-card-body {
                        padding: 20px 20px 24px;
                    }
                    .luxury-wrap .day-card .day-photo-header {
                        height: 200px;
                    }
                }

                .luxury-wrap .day-card .day-card-header {
                    margin-bottom: 20px;
                }
                .luxury-wrap .day-card .loc-label {
                    font-family: var(--font-mono);
                    font-size: 11px;
                    letter-spacing: 2.6px;
                    text-transform: uppercase;
                    color: var(--gold);
                    font-weight: 500;
                }
                .luxury-wrap .day-card h3.display {
                    font-size: 28px;
                    margin-top: 6px;
                    line-height: 1.2;
                    color: var(--cream);
                }

                /* Logistics & Details Strip (Stay & Meals) */
                .luxury-wrap .day-card .day-meta-strip {
                    display: grid;
                    grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
                    gap: 16px;
                    padding: 16px 20px;
                    margin-bottom: 24px;
                    background: rgba(10, 10, 9, 0.65);
                    border: 1px solid var(--cream-hair-2);
                    border-left: 2px solid var(--gold);
                    border-radius: 4px;
                }
                .luxury-wrap .day-card .day-meta-strip .meta-item {
                    display: flex;
                    flex-direction: column;
                    gap: 4px;
                }
                .luxury-wrap .day-card .day-meta-strip .meta-label {
                    font-family: var(--font-mono);
                    font-size: 9px;
                    letter-spacing: 1.5px;
                    text-transform: uppercase;
                    color: var(--gold);
                    display: flex;
                    align-items: center;
                    gap: 6px;
                    font-weight: 500;
                }
                .luxury-wrap .day-card .day-meta-strip .meta-val {
                    font-size: 14px;
                    font-weight: 600;
                    color: var(--cream);
                    line-height: 1.35;
                }
                .luxury-wrap .day-card .day-meta-strip .meta-note {
                    font-size: 11px;
                    font-style: italic;
                    color: var(--muted);
                    line-height: 1.3;
                }
                .luxury-wrap .day-card .day-meta-strip .meal-pills {
                    display: flex;
                    flex-wrap: wrap;
                    gap: 8px;
                    margin-top: 2px;
                }
                .luxury-wrap .day-card .day-meta-strip .meal-pill {
                    font-size: 12px;
                    color: var(--cream);
                    background: rgba(245, 240, 232, 0.05);
                    border: 1px solid var(--cream-hair-2);
                    padding: 2px 8px;
                    border-radius: 3px;
                }
                .luxury-wrap .day-card .day-meta-strip .meal-pill strong {
                    color: var(--gold);
                    margin-right: 4px;
                    font-weight: 700;
                }

                /* Activity List */
                .luxury-wrap .activity-list {
                    display: flex;
                    flex-direction: column;
                    gap: 12px;
                }
                .luxury-wrap .activity-row {
                    display: flex;
                    align-items: flex-start;
                    gap: 12px;
                    font-size: 15.5px;
                    line-height: 1.6;
                    color: var(--cream-soft);
                    padding: 4px 0;
                }
                .luxury-wrap .activity-row .bullet {
                    color: var(--gold);
                    font-size: 10px;
                    line-height: 2.2;
                    flex-shrink: 0;
                }
                .luxury-wrap .activity-row .activity-time {
                    font-family: var(--font-mono);
                    font-size: 11px;
                    letter-spacing: 1px;
                    color: var(--gold);
                    background: rgba(201, 168, 76, 0.1);
                    border: 1px solid rgba(201, 168, 76, 0.2);
                    padding: 2px 6px;
                    border-radius: 2px;
                    flex-shrink: 0;
                    margin-top: 2px;
                    text-transform: uppercase;
                }
                .luxury-wrap .activity-row .activity-desc {
                    flex: 1;
                }

                /* ---------- LOGISTICS SUMMARY ---------- */
                .luxury-wrap .logistics-grid {
                    display: grid;
                    grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
                    gap: 20px;
                    margin-top: 24px;
                }
                .luxury-wrap .logistics-card {
                    padding: 20px;
                    border: 1px solid var(--cream-hair-2);
                    background: var(--bg);
                }
                .luxury-wrap .logistics-card .card-type {
                    font-family: var(--font-mono);
                    font-size: 9px;
                    letter-spacing: 2px;
                    text-transform: uppercase;
                    color: var(--gold);
                }
                .luxury-wrap .logistics-card .card-title {
                    font-size: 16px;
                    font-weight: 600;
                    margin-top: 4px;
                }
                .luxury-wrap .logistics-card .card-detail {
                    font-size: 13px;
                    color: var(--muted);
                    margin-top: 4px;
                }

                /* ---------- INCLUSIONS / EXCLUSIONS (STRICTLY SIDE BY SIDE) ---------- */
                .luxury-wrap .incl-heading h2.display { font-size: 40px; margin-top: 8px; }
                .luxury-wrap .incl-grid {
                    display: flex;
                    flex-direction: row;
                    gap: 48px;
                    margin-top: 30px;
                    width: 100%;
                }
                .luxury-wrap .incl-col {
                    flex: 1 1 0px;
                    min-width: 0;
                }
                @media (max-width: 768px) {
                    .luxury-wrap .incl-grid {
                        flex-direction: column;
                        gap: 32px;
                    }
                }
                .luxury-wrap .incl-col .col-title {
                    display: flex;
                    align-items: center;
                    gap: 10px;
                    font-size: 20px;
                    letter-spacing: 1.7px;
                    text-transform: uppercase;
                    padding-bottom: 12px;
                    border-bottom: 1px solid var(--cream-hair-2);
                }
                .luxury-wrap .incl-col.included .col-title { color: var(--green); }
                .luxury-wrap .incl-col.excluded .col-title { color: var(--red); }
                .luxury-wrap .incl-row {
                    display: flex;
                    gap: 12px;
                    padding: 10px 0;
                    border-bottom: 1px solid var(--cream-hair-3);
                    font-size: 15px;
                    color: var(--cream-softer);
                }
                .luxury-wrap .incl-col.included .incl-row .bullet { color: var(--green); }
                .luxury-wrap .incl-col.excluded .incl-row .bullet { color: var(--red); }
                .luxury-wrap .incl-row .bullet { font-size: 10px; margin-top: 6px; flex: none; }

                /* ---------- TERMS & CONDITIONS / PAYMENT METHODS / CANCELLATION (SIDE BY SIDE & POINTS) ---------- */
                .luxury-wrap .terms-heading h2.display { font-size: 40px; margin-top: 8px; }
                .luxury-wrap .terms-grid {
                    display: flex;
                    flex-direction: row;
                    gap: 40px;
                    margin-top: 30px;
                    width: 100%;
                }
                .luxury-wrap .terms-col {
                    flex: 1 1 0px;
                    min-width: 0;
                }
                @media (max-width: 768px) {
                    .luxury-wrap .terms-grid { flex-direction: column; gap: 32px; }
                }
                .luxury-wrap .terms-col .group-title {
                    font-family: var(--font-mono);
                    font-size: 12px;
                    letter-spacing: 2px;
                    text-transform: uppercase;
                    color: var(--label);
                    margin-bottom: 12px;
                }
                .luxury-wrap .term-line {
                    font-size: 15px;
                    padding: 8px 0 8px 15px;
                    position: relative;
                    color: var(--cream-softer);
                }
                .luxury-wrap .term-line::before {
                    content: "—";
                    position: absolute; left: 0; color: var(--gold);
                }

                .luxury-wrap .cancel-card {
                    padding: 24px;
                    border: 1px solid var(--cream-hair-2);
                    background: var(--bg);
                    height: 100%;
                }
                .luxury-wrap .cancel-card .title {
                    font-family: var(--font-mono);
                    font-size: 12px;
                    letter-spacing: 2px;
                    text-transform: uppercase;
                    color: var(--label);
                    margin-bottom: 16px;
                }
                .luxury-wrap .cancel-points {
                    display: flex;
                    flex-direction: column;
                    gap: 10px;
                }
                .luxury-wrap .cancel-point-row {
                    display: flex;
                    gap: 10px;
                    font-size: 14px;
                    color: var(--cream-softer);
                    line-height: 1.4;
                }
                .luxury-wrap .cancel-point-row .bullet {
                    color: var(--gold);
                    font-size: 10px;
                    margin-top: 4px;
                    flex: none;
                }

                /* ---------- COSTING & PAYMENT ---------- */
                .luxury-wrap .pay-heading h2.display { font-size: 40px; margin-top: 8px; }
                .luxury-wrap .pay-grid {
                    display: flex;
                    flex-direction: row;
                    gap: 48px;
                    margin-top: 30px;
                    width: 100%;
                }
                .luxury-wrap .pay-col { flex: 1 1 0px; min-width: 0; }
                @media (max-width: 768px) {
                    .luxury-wrap .pay-grid { flex-direction: column; gap: 32px; }
                }

                .luxury-wrap .cost-line {
                    display: flex; justify-content: space-between;
                    padding: 12px 0;
                    border-bottom: 1px solid var(--cream-hair-2);
                    font-size: 17px;
                }
                .luxury-wrap .cost-total {
                    text-align: center;
                    padding: 25px 0;
                }
                .luxury-wrap .cost-total .label { font-size: 13px; color: var(--muted); }
                .luxury-wrap .cost-total .amount { font-family: var(--font-display); font-size: 40px; margin-top: 8px; }
                .luxury-wrap .cost-total .per { font-size: 14px; color: var(--muted); margin-top: 4px; }

                .luxury-wrap .installments { display: flex; gap: 0; margin-top: 20px; flex-wrap: wrap; }
                .luxury-wrap .installment {
                    flex: 1;
                    min-width: 160px;
                    text-align: center;
                    padding: 17px;
                    border: 1px solid var(--cream-hair-2);
                    background: var(--bg-panel);
                }
                .luxury-wrap .installment .amt { font-size: 20px; font-weight: 600; }
                .luxury-wrap .installment .due { font-size: 14px; color: var(--label); margin-top: 8px; }
                .luxury-wrap .installment .note { font-size: 12px; color: var(--muted); margin-top: 6px; }

                /* ---------- TABULAR BANK DETAILS & PAYMENT ---------- */
                .luxury-wrap .bank-title {
                    font-family: var(--font-mono);
                    font-size: 12px;
                    letter-spacing: 2px;
                    text-transform: uppercase;
                    color: var(--label);
                    margin-bottom: 12px;
                }

                .luxury-wrap .luxury-bank-container {
                    border: 1px solid var(--gold-hair);
                    background: var(--bg-panel);
                    overflow: hidden;
                }

                .luxury-wrap .luxury-bank-header {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    padding: 12px 18px;
                    background: rgba(201, 168, 76, 0.06);
                    border-bottom: 1px solid var(--cream-hair-2);
                }

                .luxury-wrap .luxury-bank-header .bank-title-text {
                    font-family: var(--font-mono);
                    font-size: 11px;
                    letter-spacing: 2px;
                    text-transform: uppercase;
                    color: var(--gold);
                    font-weight: 600;
                }

                .luxury-wrap .luxury-bank-header .bank-badge {
                    font-family: var(--font-mono);
                    font-size: 9px;
                    letter-spacing: 1.5px;
                    text-transform: uppercase;
                    color: var(--label);
                    border: 1px solid var(--gold-hair);
                    padding: 2px 8px;
                }

                .luxury-wrap .luxury-bank-table {
                    width: 100%;
                    display: flex;
                    flex-direction: column;
                }

                .luxury-wrap .bank-table-row {
                    display: flex;
                    width: 100%;
                    border-bottom: 1px solid var(--cream-hair-2);
                }

                .luxury-wrap .bank-table-row:last-child {
                    border-bottom: none;
                }

                .luxury-wrap .bank-cell {
                    padding: 14px 18px;
                    display: flex;
                    flex-direction: column;
                    gap: 4px;
                    border-right: 1px solid var(--cream-hair-2);
                    box-sizing: border-box;
                }

                .luxury-wrap .bank-cell:last-child {
                    border-right: none;
                }

                .luxury-wrap .bank-cell.cell-half {
                    flex: 1 1 50%;
                    min-width: 0;
                }

                .luxury-wrap .bank-cell.cell-third {
                    flex: 1 1 33.333%;
                    min-width: 0;
                }

                .luxury-wrap .bank-cell.cell-full {
                    flex: 1 1 100%;
                    width: 100%;
                }

                .luxury-wrap .bank-cell .cell-label {
                    font-family: var(--font-mono);
                    font-size: 10px;
                    letter-spacing: 1.5px;
                    text-transform: uppercase;
                    color: var(--label);
                    font-weight: 500;
                }

                .luxury-wrap .bank-cell .cell-val {
                    font-family: var(--font-mono);
                    font-size: 14px;
                    color: var(--cream);
                    font-weight: 500;
                    word-break: break-all;
                }

                .luxury-wrap .bank-cell .cell-val.primary {
                    font-family: var(--font-serif);
                    font-size: 16px;
                    font-weight: 600;
                    color: var(--cream);
                    word-break: normal;
                }

                .luxury-wrap .bank-cell.highlight {
                    background: rgba(245, 240, 232, 0.02);
                }

                .luxury-wrap .bank-cell .cell-val.mono-accent {
                    font-family: var(--font-mono);
                    font-size: 15px;
                    font-weight: 600;
                    color: var(--cream);
                    letter-spacing: 0.8px;
                }

                .luxury-wrap .bank-cell .cell-val.upi-val {
                    font-family: var(--font-mono);
                    font-size: 14px;
                    font-weight: 600;
                    color: var(--gold);
                    letter-spacing: 0.5px;
                }

                @media (max-width: 600px) {
                    .luxury-wrap .bank-table-row {
                        flex-direction: column;
                    }
                    .luxury-wrap .bank-cell {
                        border-right: none;
                        border-bottom: 1px solid var(--cream-hair-2);
                        width: 100% !important;
                        flex: 1 1 100% !important;
                    }
                    .luxury-wrap .bank-cell:last-child {
                        border-bottom: none;
                    }
                }

                /* ---------- FOOTER (CENTER ALIGNED & DYNAMIC AGENT LOGO) ---------- */
                .luxury-wrap footer {
                    text-align: center;
                    padding: 80px 24px;
                    border-top: 1px solid var(--cream-hair-3);
                    background: var(--bg-panel);
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                }
                .luxury-wrap footer .badge-container {
                    margin-bottom: 20px;
                    display: flex;
                    justify-content: center;
                    align-items: center;
                }
                .luxury-wrap footer .badge {
                    width: 66px; height: 66px;
                    border-radius: 50%;
                    background: var(--gold);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    font-family: var(--font-display);
                    font-size: 24px;
                    color: var(--bg);
                    font-weight: 700;
                }
                .luxury-wrap footer .agent-logo-img {
                    max-height: 66px;
                    max-width: 220px;
                    object-fit: contain;
                    display: block;
                }
                .luxury-wrap footer .brand {
                    font-family: var(--font-display);
                    font-size: 36px;
                    margin-top: 4px;
                }
                .luxury-wrap footer .contact {
                    margin-top: 8px;
                    font-size: 14px;
                    color: var(--muted);
                }

                /* ---------- STITCH LUXURY OBSIDIAN PDF LOGISTICS ---------- */
                .luxury-wrap .obs-book {
                    border: 1px solid rgba(201, 168, 76, 0.25);
                    background: #0a0a09;
                    display: flex;
                    align-items: stretch;
                    margin-top: 28px;
                }
                .luxury-wrap .obs-spine {
                    width: 40px;
                    flex-shrink: 0;
                    background: #14120f;
                    border-right: 1px solid rgba(201, 168, 76, 0.2);
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: space-between;
                    padding: 20px 0;
                }
                .luxury-wrap .obs-spine-text {
                    writing-mode: vertical-rl;
                    transform: rotate(180deg);
                    white-space: nowrap;
                }
                .luxury-wrap .obs-folio {
                    flex: 1;
                    min-width: 0;
                    display: flex;
                    flex-direction: column;
                }
                .luxury-wrap .obs-dm-label {
                    font-family: var(--font-mono);
                    font-size: 9.5px;
                    letter-spacing: 2.2px;
                    text-transform: uppercase;
                    line-height: 1.4;
                }
                .luxury-wrap .obs-tabular {
                    font-variant-numeric: tabular-nums;
                }
                .luxury-wrap .obs-header-band {
                    background: #0a0a09;
                    padding: 22px 24px;
                    border-bottom: 1px solid rgba(201, 168, 76, 0.2);
                    display: grid;
                    grid-template-columns: repeat(12, minmax(0, 1fr));
                    gap: 18px;
                    align-items: center;
                }
                .luxury-wrap .obs-stamp-grid {
                    background: #14120f;
                    border: 1px solid rgba(201, 168, 76, 0.16);
                    border-radius: 2px;
                    display: grid;
                    grid-template-columns: repeat(2, minmax(0, 1fr));
                }
                .luxury-wrap .obs-stamp-cell {
                    padding: 10px 12px;
                    border-right: 1px solid rgba(201, 168, 76, 0.16);
                    border-bottom: 1px solid rgba(201, 168, 76, 0.16);
                    min-width: 0;
                }
                .luxury-wrap .obs-stamp-cell:nth-child(2n) {
                    border-right: none;
                }
                .luxury-wrap .obs-part-head {
                    display: flex;
                    align-items: baseline;
                    justify-content: space-between;
                    gap: 12px;
                    flex-wrap: wrap;
                }
                .luxury-wrap .obs-dispatch-band {
                    background: #14120f;
                    padding: 20px 24px;
                    border-bottom: 1px solid rgba(201, 168, 76, 0.2);
                    display: flex;
                    flex-direction: column;
                    gap: 14px;
                }
                .luxury-wrap .obs-ticket-grid {
                    display: grid;
                    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
                    gap: 12px;
                    align-items: stretch;
                }
                .luxury-wrap .obs-ticket {
                    background: #0a0a09;
                    border: 1px solid rgba(201, 168, 76, 0.16);
                    border-radius: 2px;
                    overflow: hidden;
                    display: flex;
                    flex-direction: column;
                    justify-content: space-between;
                    page-break-inside: avoid;
                }
                .luxury-wrap .obs-gold-strip {
                    background: rgba(201, 168, 76, 0.06);
                    border-bottom: 1px solid rgba(201, 168, 76, 0.15);
                    padding: 7px 12px;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 8px;
                }
                .luxury-wrap .obs-ticket-body {
                    padding: 12px;
                    display: flex;
                    flex-direction: column;
                    gap: 8px;
                }
                .luxury-wrap .obs-ticket-foot {
                    padding: 8px 12px;
                    border-top: 1px solid rgba(201, 168, 76, 0.18);
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 8px;
                    flex-wrap: wrap;
                }
                .luxury-wrap .obs-layover-bar {
                    display: inline-flex;
                    align-items: center;
                    gap: 5px;
                    padding: 3px 8px;
                    background: rgba(201, 168, 76, 0.08);
                    border: 1px solid rgba(201, 168, 76, 0.22);
                    border-radius: 2px;
                    color: var(--gold);
                    font-family: var(--font-mono);
                    font-size: 9.5px;
                    letter-spacing: 1px;
                }
                .luxury-wrap .obs-residences-band {
                    background: #0a0a09;
                    padding: 22px 24px;
                    display: flex;
                    flex-direction: column;
                    gap: 18px;
                }
                .luxury-wrap .obs-res-card {
                    background: #14120f;
                    border: 1px solid rgba(201, 168, 76, 0.16);
                    border-radius: 2px;
                    display: grid;
                    grid-template-columns: repeat(12, minmax(0, 1fr));
                    align-items: stretch;
                    overflow: hidden;
                    page-break-inside: avoid;
                }
                .luxury-wrap .obs-span-7 { grid-column: span 7 / span 7; min-width: 0; }
                .luxury-wrap .obs-span-5 { grid-column: span 5 / span 5; min-width: 0; }
                .luxury-wrap .obs-span-12 { grid-column: span 12 / span 12; min-width: 0; }
                .luxury-wrap .obs-res-media {
                    padding: 10px;
                    display: flex;
                    align-items: stretch;
                }
                .luxury-wrap .obs-bento-grid {
                    position: relative;
                    display: grid;
                    gap: 4px;
                    width: 100%;
                    height: 176px;
                    overflow: hidden;
                    border-radius: 2px;
                    background: #0a0a09;
                }
                .luxury-wrap .obs-bento-grid.bento-1 {
                    grid-template-columns: 1fr;
                    grid-template-rows: 1fr;
                }
                .luxury-wrap .obs-bento-grid.bento-2 {
                    grid-template-columns: repeat(3, minmax(0, 1fr));
                    grid-template-rows: 1fr;
                }
                .luxury-wrap .obs-bento-grid.bento-3 {
                    grid-template-columns: repeat(3, minmax(0, 1fr));
                    grid-template-rows: repeat(2, minmax(0, 1fr));
                }
                .luxury-wrap .obs-bento-cell {
                    position: relative;
                    width: 100%;
                    height: 100%;
                    overflow: hidden;
                    min-width: 0;
                    min-height: 0;
                }
                .luxury-wrap .obs-bento-cell.span-2-2 {
                    grid-column: span 2 / span 2;
                    grid-row: span 2 / span 2;
                }
                .luxury-wrap .obs-bento-cell.span-2-1 {
                    grid-column: span 2 / span 2;
                }
                .luxury-wrap .obs-bento-btn {
                    border: 0;
                    padding: 0;
                    background: transparent;
                    cursor: pointer;
                    display: block;
                }
                .luxury-wrap .obs-bento-cell img {
                    width: 100%;
                    height: 100%;
                    object-fit: cover;
                    display: block;
                }
                .luxury-wrap .obs-photo-overlay {
                    position: absolute;
                    bottom: 8px;
                    right: 8px;
                    padding: 2px 8px;
                    border-radius: 2px;
                    background: rgba(10, 10, 9, 0.78);
                    border: 1px solid rgba(201, 168, 76, 0.25);
                    color: var(--cream);
                    pointer-events: none;
                }
                .luxury-wrap .obs-monolith {
                    display: flex;
                    flex-direction: column;
                    justify-content: space-between;
                }
                .luxury-wrap .obs-monolith.border-left {
                    border-left: 1px solid rgba(201, 168, 76, 0.18);
                }
                .luxury-wrap .obs-monolith.border-right {
                    border-right: 1px solid rgba(201, 168, 76, 0.18);
                }
                .luxury-wrap .obs-res-meta-grid {
                    border-top: 1px solid rgba(201, 168, 76, 0.18);
                    display: grid;
                    grid-template-columns: repeat(auto-fit, minmax(72px, 1fr));
                }
                .luxury-wrap .obs-res-meta-cell {
                    padding: 8px 12px;
                    border-right: 1px solid rgba(201, 168, 76, 0.18);
                    min-width: 0;
                }
                .luxury-wrap .obs-res-meta-cell:last-child {
                    border-right: none;
                }
                .luxury-wrap .obs-lightbox {
                    position: fixed;
                    top: 0;
                    left: 0;
                    width: 100%;
                    height: 100%;
                    z-index: 9999;
                    background: rgba(10, 10, 9, 0.92);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    padding: 24px;
                }
                .luxury-wrap .obs-lightbox-inner {
                    max-width: 880px;
                    width: 100%;
                    background: #14120f;
                    border: 1px solid rgba(201, 168, 76, 0.35);
                    border-radius: 2px;
                    overflow: hidden;
                }
                .luxury-wrap .obs-lightbox-img {
                    width: 100%;
                    max-height: 75vh;
                    object-fit: contain;
                    display: block;
                    background: #0a0a09;
                }
                .luxury-wrap .obs-lightbox-bar {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 12px;
                    padding: 12px 16px;
                    color: var(--cream);
                    font-size: 13px;
                }
                .luxury-wrap .obs-lightbox-btn {
                    background: rgba(201, 168, 76, 0.14);
                    border: 1px solid rgba(201, 168, 76, 0.3);
                    color: var(--cream);
                    border-radius: 2px;
                    padding: 6px 12px;
                    font-family: var(--font-mono);
                    font-size: 10.5px;
                    letter-spacing: 1px;
                    text-transform: uppercase;
                    cursor: pointer;
                    display: inline-flex;
                    align-items: center;
                    gap: 4px;
                }

                @media (max-width: 639px) {
                    .luxury-wrap .obs-spine {
                        display: none;
                    }
                    .luxury-wrap .obs-span-7,
                    .luxury-wrap .obs-span-5 {
                        grid-column: span 12 / span 12;
                    }
                    .luxury-wrap .obs-monolith.border-left,
                    .luxury-wrap .obs-monolith.border-right {
                        border-left: none;
                        border-right: none;
                        border-top: 1px solid rgba(201, 168, 76, 0.18);
                    }
                }
                `}
            </style>

            <div className="doc">

                {/* COVER / HERO (WITH VISIBLE IMAGE) */}
                <section
                    className="cover sec-bg-main"
                    data-pdf-section="cover"
                    style={{ backgroundImage: `url('${coverImage}')` }}
                >
                    {/* Agency brand lockup — top right corner */}
                    {(logoUrl || companyName) ? (
                        <div style={{ position: "absolute", top: "28px", right: "32px", zIndex: 10 }}>
                            <AgencyLogoPlaque
                                theme="luxury"
                                logoUrl={logoUrl}
                                companyName={companyName}
                                accentColor="#c9a84c"
                                showName={Boolean(companyName)}
                                maxHeight={34}
                                maxWidth={112}
                                monogramSize={30}
                                padding="8px 16px"
                            />
                        </div>
                    ) : null}

                    <div className="cover-inner">
                        <h1 className="display" data-field="itinerary.title">
                            {formatTitleCase(title || (itinerary as any)?.tripTitle || (itinerary as any)?.title || (itinerary as any)?.destination || '')}
                        </h1>
                        {((itinerary as any)?.subtitle || clientNameResolved) && (
                            <p>
                                {(itinerary as any)?.subtitle || `Travel itinerary prepared for ${clientNameResolved}`}
                            </p>
                        )}
                    </div>
                </section>

                {/* AGENCY DETAILS + CLIENT DETAILS (SIDE BY SIDE & PANEL BG) */}
                <section className="sec-bg-panel" data-pdf-section="overview">
                    <div className="section-inner two-col">
                        <div className="agency">
                            <h2 className="display" data-field="agency.companyName">
                                {companyName}
                            </h2>
                            <hr className="rule" />
                            <p className="co-tagline" data-field="agency.tagline">
                                {brandTagline}
                            </p>

                            <div className="contact-list">
                                {agentEmail && (
                                    <div className="contact-row">
                                        <span className="icon"><StitchIcon name="mail" size={13} color="#c9a96e" style={{ display: "block" }} /></span>
                                        <span data-field="agency.email">{agentEmail}</span>
                                    </div>
                                )}
                                {agentPhone && (
                                    <div className="contact-row">
                                        <span className="icon"><StitchIcon name="phone" size={13} color="#c9a96e" style={{ display: "block" }} /></span>
                                        <span data-field="agency.phone">{agentPhone}</span>
                                    </div>
                                )}
                                {agentWebsite && (
                                    <div className="contact-row">
                                        <span className="icon"><StitchIcon name="language" size={13} color="#c9a96e" style={{ display: "block" }} /></span>
                                        <span data-field="agency.website">{agentWebsite}</span>
                                    </div>
                                )}
                                {agentAddress && (
                                    <div className="contact-row">
                                        <span className="icon"><StitchIcon name="location_on" size={13} color="#c9a96e" style={{ display: "block" }} /></span>
                                        <span data-field="agency.address">{agentAddress}</span>
                                    </div>
                                )}
                            </div>

                            {consultantName && (
                                <div className="consultant">
                                    <div className="name" data-field="consultant.name">{consultantName}</div>
                                    <div className="title" data-field="consultant.title">{consultantTitle}</div>
                                </div>
                            )}
                        </div>

                        <div className="client-details">
                            <div className="label">Trip &amp; Client Details</div>

                            {clientNameResolved && (
                                <div className="booking-row">
                                    <span className="k">Client Name</span>
                                    <span className="v" data-field="booking.guestNames">{clientNameResolved}</span>
                                </div>
                            )}
                            {clientEmail && (
                                <div className="booking-row">
                                    <span className="k">Email</span>
                                    <span className="v">{clientEmail}</span>
                                </div>
                            )}
                            {clientPhone && (
                                <div className="booking-row">
                                    <span className="k">Phone</span>
                                    <span className="v">{clientPhone}</span>
                                </div>
                            )}
                            {travellerSummaryStr && (
                                <div className="booking-row">
                                    <span className="k">Travellers</span>
                                    <span className="v">{travellerSummaryStr}</span>
                                </div>
                            )}
                            {days.length > 0 && (
                                <div className="booking-row">
                                    <span className="k">Duration</span>
                                    <span className="v">{days.length} {days.length === 1 ? 'Day' : 'Days'}{days.length > 1 ? ` / ${days.length - 1} ${days.length - 1 === 1 ? 'Night' : 'Nights'}` : ''}</span>
                                </div>
                            )}
                            <div className="booking-row">
                                <span className="k">Total Budget</span>
                                <span className="v" style={{ color: '#c9a84c' }}>
                                    {displayFinalTotal > 0 ? formatCurrency(displayFinalTotal, currency) : 'On Request'}
                                </span>
                            </div>
                            {departureDate && (
                                <div className="booking-row">
                                    <span className="k">Departure</span>
                                    <span className="v">{departureDate}</span>
                                </div>
                            )}
                            {returnDate && (
                                <div className="booking-row">
                                    <span className="k">Return</span>
                                    <span className="v">{returnDate}</span>
                                </div>
                            )}
                        </div>
                    </div>
                </section>

                {/* ABOUT THE PLACE + HIGHLIGHTS (MAIN DARK BG) */}
                {(aboutText || highlightsList.length > 0) && (
                    <section className="sec-bg-main" style={{ padding: 0 }} data-pdf-section="about">
                        {aboutText && (
                            <div
                                className="about-hero"
                                data-field="destination.heroImageUrl"
                                style={{ backgroundImage: `url('${coverImage}')` }}
                            >
                                <div className="about-copy">
                                    <hr className="rule" />
                                    <h2 className="display">About the place</h2>
                                    <div className="about-text" data-field="destination.aboutText">
                                        &ldquo;{renderFormattedText(aboutText)}&rdquo;
                                    </div>
                                    <hr className="rule" />
                                </div>
                            </div>
                        )}

                        {highlightsList.length > 0 && (
                            <div className="section-inner highlights">
                                <span className="eyebrow">Highlights</span>
                                {highlightsList.map((highlight, idx) => (
                                    <div className="highlight-item" key={idx}>
                                        <span className="bullet">◆</span>
                                        <span className="text" data-field={`highlights[${idx}].text`}>{renderFormattedText(highlight)}</span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>
                )}

                {/* DAY BY DAY -- OVERVIEW GRID (PANEL BG) */}
                {days.length > 0 && (
                    <section className="sec-bg-panel" data-pdf-section="journey">
                        <div className="section-inner journey-heading">
                            <span className="eyebrow">The Journey</span>
                            <h2 className="display">Day by Day</h2>

                            <div className="day-grid">
                                {days.map((day, idx) => {
                                    const dayNumStr = String(idx + 1).padStart(2, '0');
                                    const dayShortDate = day.date ? formatDate(day.date) : `Day ${idx + 1}`;
                                    const dayTitle = (day as any).themeTitle || (day as any).title || `Day ${idx + 1}`;
                                    const dayLoc = day.areaFocus || (day as any).location || '';

                                    return (
                                        <div className="day-tile" key={idx}>
                                            <div className="num">{dayNumStr}</div>
                                            <div className="date">{dayShortDate}</div>
                                            <div className="title">{dayTitle}</div>
                                            <div className="loc">{dayLoc}</div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </section>
                )}

                {/* THE PROGRAMME -- FULL DAY-BY-DAY CARDS (MAIN BG) */}
                {days.length > 0 && (
                    <section className="itinerary-days sec-bg-main" data-pdf-section="itinerary">
                        <div className="section-inner itinerary-heading-wrap">
                            <span className="eyebrow">The Programme</span>
                            <h2 className="display itinerary-heading">The Itinerary</h2>
                        </div>

                        {days.map((day, idx) => {
                            const isAlt = idx % 2 === 1;
                            const dayImg = getDayImage(day) || coverImage;
                            const dayNumStr = `DAY ${String(idx + 1).padStart(2, '0')}`;
                            const dayDateStr = day.date ? formatDate(day.date) : '';
                            const locStr = day.areaFocus || (day as any).location || `Destination`;
                            const titleStr = (day as any).title || (day as any).themeTitle || `Day ${idx + 1} Program`;

                            // Extract activities timeline
                            const timelineSteps = Array.isArray(day.timeline) && day.timeline.length > 0
                                ? day.timeline
                                : null;

                            const activities = timelineSteps
                                ? timelineSteps.map((step: any) => ({
                                    time: step.time || '',
                                    text: step.activityTitle || step.details || step.title || (typeof step === 'string' ? step : '')
                                }))
                                : parseList((day as any).activities).map((actStr: string) => ({
                                    time: '',
                                    text: actStr
                                }));

                            // Meals
                            const mealsObj = (day as any).meals || {};
                            const mealsStr = typeof (day as any).meals === 'string' ? (day as any).meals : '';
                            const bMeal = typeof mealsObj === 'object' ? (mealsObj.breakfast || ((day as any).mealPlan?.toLowerCase().includes('b') ? 'Included' : null)) : null;
                            const lMeal = typeof mealsObj === 'object' ? (mealsObj.lunch || ((day as any).mealPlan?.toLowerCase().includes('l') ? 'Included' : null)) : null;
                            const dMeal = typeof mealsObj === 'object' ? (mealsObj.dinner || ((day as any).mealPlan?.toLowerCase().includes('d') ? 'Included' : null)) : null;
                            const hasMeals = Boolean(mealsStr || bMeal || lMeal || dMeal);

                            // Stay info
                            const matchingHotel = hotels[idx] || hotels[0];
                            const stayCityStr = (day as any).stayCity || '';
                            const baseStayName = (day as any).stay?.name || (day as any).accommodation || matchingHotel?.name || '';
                            const stayName = stayCityStr ? (baseStayName ? `${stayCityStr} (${baseStayName})` : stayCityStr) : baseStayName;
                            const stayNote = (day as any).stay?.note || (day as any).accommodationNotes || (matchingHotel as any)?.roomType || matchingHotel?.address || '';
                            const hasStay = Boolean(stayName);

                            return (
                                <div
                                    className={`day-card ${isAlt ? 'alt-card' : ''}`}
                                    key={idx}
                                    data-pdf-section={`day-${idx}`}
                                >
                                    {dayImg ? (
                                        <div className="day-photo-header">
                                            <img
                                                src={dayImg}
                                                alt={titleStr}
                                                className="day-photo-img"
                                                crossOrigin="anonymous"
                                            />
                                            <div className="day-photo-gradient" />
                                            <div className="day-tag-badge">
                                                <span className="day-num">{dayNumStr}</span>
                                                {dayDateStr && <span className="day-date-sep">·</span>}
                                                {dayDateStr && <span className="day-date">{dayDateStr}</span>}
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="day-no-photo-header">
                                            <div className="day-tag-badge-inline">
                                                <span className="day-num">{dayNumStr}</span>
                                                {dayDateStr && <span className="day-date-sep">·</span>}
                                                {dayDateStr && <span className="day-date">{dayDateStr}</span>}
                                            </div>
                                        </div>
                                    )}

                                    <div className="day-card-body">
                                        <div className="day-card-header">
                                            <div className="loc-label" data-field={`days[${idx}].location`}>{locStr}</div>
                                            <h3 className="display" data-field={`days[${idx}].title`}>{titleStr}</h3>
                                        </div>

                                        {(hasStay || hasMeals) && (
                                            <div className="day-meta-strip">
                                                {hasStay && (
                                                    <div className="meta-item">
                                                        <div className="meta-label">
                                                            <StitchIcon name="hotel" size={13} color="var(--gold)" /> Accommodation
                                                        </div>
                                                        <div className="meta-val">{stayName}</div>
                                                        {stayNote && <div className="meta-note">{stayNote}</div>}
                                                    </div>
                                                )}
                                                {hasMeals && (
                                                    <div className="meta-item">
                                                        <div className="meta-label">
                                                            <StitchIcon name="restaurant" size={13} color="var(--gold)" /> Dining &amp; Meals
                                                        </div>
                                                        {mealsStr ? (
                                                            <div className="meta-val">{mealsStr}</div>
                                                        ) : (
                                                            <div className="meal-pills">
                                                                {bMeal && (
                                                                    <span className="meal-pill">
                                                                        <strong>B</strong> {bMeal}
                                                                    </span>
                                                                )}
                                                                {lMeal && (
                                                                    <span className="meal-pill">
                                                                        <strong>L</strong> {lMeal}
                                                                    </span>
                                                                )}
                                                                {dMeal && (
                                                                    <span className="meal-pill">
                                                                        <strong>D</strong> {dMeal}
                                                                    </span>
                                                                )}
                                                            </div>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        )}

                                        {activities.length > 0 && (
                                            <div className="activity-list">
                                                {activities.map((actItem, aIdx) => {
                                                    const showTime = showTimestamps !== false && Boolean(actItem.time);
                                                    return (
                                                    <div className="activity-row" key={aIdx}>
                                                        {showTime ? (
                                                            <span className="activity-time">{actItem.time}</span>
                                                        ) : (
                                                            <span className="bullet">◆</span>
                                                        )}
                                                        <div
                                                            className="activity-desc"
                                                            data-field={`days[${idx}].activities[${aIdx}]`}
                                                        >
                                                            {renderActivityText(actItem.text)}
                                                        </div>
                                                    </div>
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </section>
                )}

                {/* LOGISTICS SUMMARY — STITCH LUXURY OBSIDIAN PDF */}
                {(hasHotels || hasTransit) && (() => {
                    const f0Origin = flights.length > 0 ? parseAirportDisplay(flights[0]?.departureAirport).code : '';
                    const f0Dest = flights.length > 0 ? parseAirportDisplay(flights[0]?.arrivalAirport).code : '';
                    const lastDest = flights.length > 0
                        ? parseAirportDisplay(flights[flights.length - 1]?.connectingArrivalAirport || flights[flights.length - 1]?.arrivalAirport).code
                        : '';
                    const corridorLabel = flights.length > 1 && f0Origin && f0Dest && f0Origin === lastDest && f0Origin !== f0Dest
                        ? `${f0Origin} ⇄ ${f0Dest}`
                        : (f0Origin && f0Dest && f0Origin !== f0Dest ? `${f0Origin} → ${f0Dest}` : '');

                    const groundStamp = [
                        cabs.length > 0 ? `${String(cabs.length).padStart(2, '0')} ${cabs.length === 1 ? 'Cab' : 'Cabs'}` : '',
                        buses.length > 0 ? `${String(buses.length).padStart(2, '0')} ${buses.length === 1 ? 'Coach' : 'Coaches'}` : '',
                    ].filter(Boolean).join(' • ');

                    const spineParts = [
                        companyName,
                        title,
                        corridorLabel,
                        totalHotelNights > 0 ? `${String(totalHotelNights).padStart(2, '0')} Nights` : '',
                    ].filter(Boolean);

                    return (
                        <section className="sec-bg-panel" data-pdf-section="logistics">
                            <div className="section-inner">
                                <span className="eyebrow">Accommodations &amp; Flights</span>
                                <h2 className="display incl-heading">Logistics Overview</h2>

                                <div className="obs-book">
                                    {/* Architectural Book Spine */}
                                    {spineParts.length > 0 && (
                                        <div className="obs-spine">
                                            <StitchIcon name="flight" size={16} color="var(--gold)" />
                                            <span className="obs-spine-text obs-dm-label" style={{ color: "var(--gold)" }}>
                                                {spineParts.join(' • ')}
                                            </span>
                                            <span className="obs-dm-label" style={{ color: "var(--muted)" }}>01</span>
                                        </div>
                                    )}

                                    <div className="obs-folio">
                                        {/* Asymmetric Split Header + 2x2 Stamp Box */}
                                        <div className="obs-header-band">
                                            <div className="obs-span-7" style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                                                <span className="obs-dm-label" style={{ color: "var(--gold)" }}>
                                                    {[
                                                        totalDays > 0 ? `${totalDays} ${totalDays === 1 ? 'Day' : 'Days'}` : '',
                                                        totalHotelNights > 0 ? `${totalHotelNights} ${totalHotelNights === 1 ? 'Night' : 'Nights'}` : '',
                                                    ].filter(Boolean).join(' / ') || 'Travel Dossier'}
                                                </span>
                                                <h3 className="display" style={{ fontSize: "28px", lineHeight: 1.1, color: "var(--cream)" }}>
                                                    {title || 'Private Dossier'}
                                                </h3>
                                            </div>

                                            <div className="obs-span-5">
                                                <div className="obs-stamp-grid">
                                                    {hasHotels && (
                                                        <div className="obs-stamp-cell">
                                                            <span className="obs-dm-label" style={{ display: "block", color: "var(--muted)" }}>Stays</span>
                                                            <span style={{ fontSize: "15px", color: "var(--cream)" }}>
                                                                {String(groupedHotels.length).padStart(2, '0')} {groupedHotels.length === 1 ? 'Residence' : 'Residences'}
                                                            </span>
                                                        </div>
                                                    )}
                                                    {(corridorLabel || totalDays > 0) && (
                                                        <div className="obs-stamp-cell">
                                                            <span className="obs-dm-label" style={{ display: "block", color: "var(--muted)" }}>
                                                                {corridorLabel ? 'Corridor' : 'Duration'}
                                                            </span>
                                                            <span className="obs-dm-label" style={{ display: "block", color: "var(--gold)", marginTop: "4px" }}>
                                                                {corridorLabel || `${totalDays}D`}
                                                            </span>
                                                        </div>
                                                    )}
                                                    {flights.length > 0 && (
                                                        <div className="obs-stamp-cell" style={{ borderBottom: "none" }}>
                                                            <span className="obs-dm-label" style={{ display: "block", color: "var(--muted)" }}>Air</span>
                                                            <span style={{ fontSize: "15px", color: "var(--cream)" }}>
                                                                {String(flights.length).padStart(2, '0')} {flights.length === 1 ? 'Flight' : 'Flights'}
                                                            </span>
                                                        </div>
                                                    )}
                                                    {groundStamp && (
                                                        <div className="obs-stamp-cell" style={{ borderBottom: "none" }}>
                                                            <span className="obs-dm-label" style={{ display: "block", color: "var(--muted)" }}>Ground</span>
                                                            <span style={{ fontSize: "14px", color: "var(--cream)" }}>{groundStamp}</span>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        {/* PART I: AIR & GROUND DISPATCH TICKET RIBBON (#14120f) */}
                                        {hasTransit && (
                                            <div className="obs-dispatch-band" style={{ borderBottom: hasHotels ? '1px solid rgba(201, 168, 76, 0.2)' : 'none' }}>
                                                <div className="obs-part-head">
                                                    <div style={{ display: "flex", alignItems: "baseline", gap: "10px" }}>
                                                        <span className="obs-dm-label" style={{ color: "var(--gold)" }}>Part I</span>
                                                        <h4 className="display" style={{ fontSize: "20px", color: "var(--cream)" }}>Air &amp; Ground Dispatch</h4>
                                                    </div>
                                                    <span className="obs-dm-label" style={{ color: "var(--muted)" }}>
                                                        {transitCount} {transitCount === 1 ? 'Transfer' : 'Transfers'}
                                                    </span>
                                                </div>

                                                <div className="obs-ticket-grid">
                                                    {flights.map((f, idx) => {
                                                        const fDays = getValidDayNumbers(f.dayIndex, f.dayIndices);
                                                        const fDayLabel = formatDaySpan(fDays);
                                                        const isConnecting = f.flightType === 'connecting' || Boolean(f.connectingDepartureAirport || f.connectingArrivalAirport);
                                                        const leg1Dur = calculateDuration(f.departure, f.arrival);
                                                        const leg2Dur = isConnecting ? calculateDuration(f.connectingDeparture, f.connectingArrival) : null;
                                                        const fromParsed = parseAirportDisplay(f.departureAirport);
                                                        const toParsed = parseAirportDisplay(f.arrivalAirport);
                                                        const cFromParsed = parseAirportDisplay(f.connectingDepartureAirport);
                                                        const cToParsed = parseAirportDisplay(f.connectingArrivalAirport);
                                                        const isReturn = flights.length > 1 && idx === flights.length - 1 && totalDays > 1 && fDays.includes(totalDays - 1);
                                                        const leg1Carrier = [f.airline, f.flightNumber].filter(Boolean).join(' ');
                                                        const leg2Carrier = [f.connectingAirline, f.connectingFlightNumber].filter(Boolean).join(' ');
                                                        const leg1Detail = [
                                                            leg1Carrier,
                                                            leg1Dur ? leg1Dur.formatted : '',
                                                            isConnecting ? 'Leg 1' : (f.flightType === 'direct' ? 'Direct' : ''),
                                                            f.terminal,
                                                        ].filter(Boolean).join(' • ');
                                                        const leg2Detail = [
                                                            leg2Carrier,
                                                            leg2Dur ? leg2Dur.formatted : '',
                                                            f.connectingTerminal,
                                                        ].filter(Boolean).join(' • ');
                                                        const pnrFooter = [
                                                            f.pnr,
                                                            isConnecting && f.connectingPnr && f.connectingPnr !== f.pnr ? f.connectingPnr : '',
                                                        ].filter(Boolean).join(' / ');

                                                        return (
                                                            <article key={`obs-f-${f.id || idx}`} className="obs-ticket">
                                                                <div>
                                                                    <div className="obs-gold-strip">
                                                                        <span className="obs-dm-label" style={{ color: "var(--gold)" }}>
                                                                            Flight{fDayLabel ? ` • ${fDayLabel}` : ''}
                                                                        </span>
                                                                        <StitchIcon name={isReturn ? 'flight_land' : 'flight_takeoff'} size={13} color="var(--gold)" />
                                                                    </div>

                                                                    <div className="obs-ticket-body">
                                                                        {(fromParsed.code || toParsed.code) && (
                                                                            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: "8px" }}>
                                                                                <span className="display" style={{ fontSize: "20px", color: "var(--cream)" }}>{fromParsed.code}</span>
                                                                                <span className="obs-dm-label" style={{ color: "var(--muted)" }}>→</span>
                                                                                <span className="display" style={{ fontSize: "20px", color: "var(--cream)", textAlign: "right" }}>{toParsed.code}</span>
                                                                            </div>
                                                                        )}
                                                                        {(f.departure || f.arrival) && (
                                                                            <span className="obs-dm-label obs-tabular" style={{ color: "var(--label)" }}>
                                                                                {[f.departure, f.arrival].filter(Boolean).join(' – ')}
                                                                            </span>
                                                                        )}
                                                                        {leg1Detail && (
                                                                            <p style={{ fontSize: "12.5px", color: "var(--cream-soft)", lineHeight: 1.4 }}>{leg1Detail}</p>
                                                                        )}

                                                                        {f.layover && (
                                                                            <span className="obs-layover-bar">
                                                                                <StitchIcon name="schedule" size={11} color="var(--gold)" />
                                                                                <span>Layover: {f.layover}</span>
                                                                            </span>
                                                                        )}

                                                                        {isConnecting && (cFromParsed.code || cToParsed.code || f.connectingDeparture || f.connectingArrival || leg2Detail) && (
                                                                            <div style={{ paddingTop: "8px", borderTop: "1px dashed rgba(201, 168, 76, 0.2)", display: "flex", flexDirection: "column", gap: "4px" }}>
                                                                                {(cFromParsed.code || cToParsed.code) && (
                                                                                    <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: "8px" }}>
                                                                                        <span className="display" style={{ fontSize: "17px", color: "var(--cream)" }}>{cFromParsed.code}</span>
                                                                                        <span className="obs-dm-label" style={{ color: "var(--muted)" }}>→</span>
                                                                                        <span className="display" style={{ fontSize: "17px", color: "var(--cream)", textAlign: "right" }}>{cToParsed.code}</span>
                                                                                    </div>
                                                                                )}
                                                                                {(f.connectingDeparture || f.connectingArrival) && (
                                                                                    <span className="obs-dm-label obs-tabular" style={{ color: "var(--label)" }}>
                                                                                        {[f.connectingDeparture, f.connectingArrival].filter(Boolean).join(' – ')}
                                                                                    </span>
                                                                                )}
                                                                                {leg2Detail && (
                                                                                    <p style={{ fontSize: "12px", color: "var(--cream-soft)", lineHeight: 1.4 }}>{leg2Detail}</p>
                                                                                )}
                                                                            </div>
                                                                        )}
                                                                    </div>
                                                                </div>

                                                                {pnrFooter && (
                                                                    <div className="obs-ticket-foot">
                                                                        <span className="obs-dm-label" style={{ color: "var(--muted)" }}>PNR</span>
                                                                        <span className="obs-dm-label obs-tabular" style={{ color: "var(--gold)" }}>{pnrFooter}</span>
                                                                    </div>
                                                                )}
                                                            </article>
                                                        );
                                                    })}

                                                    {cabs.map((c, idx) => {
                                                        const cDays = getValidDayNumbers(c.dayIndex, c.dayIndices);
                                                        const cDayLabel = formatDaySpan(cDays);
                                                        const cabSub = [
                                                            c.pickupTime ? `Pickup ${c.pickupTime}` : '',
                                                            c.driverName,
                                                            c.driverContact,
                                                        ].filter(Boolean).join(' • ');

                                                        return (
                                                            <article key={`obs-c-${c.id || idx}`} className="obs-ticket">
                                                                <div>
                                                                    <div className="obs-gold-strip">
                                                                        <span className="obs-dm-label" style={{ color: "var(--gold)" }}>
                                                                            Cab{cDayLabel ? ` • ${cDayLabel}` : ''}
                                                                        </span>
                                                                        <StitchIcon name="directions_car" size={13} color="var(--gold)" />
                                                                    </div>

                                                                    <div className="obs-ticket-body">
                                                                        {c.vehicleType && (
                                                                            <span style={{ fontSize: "14.5px", fontWeight: 600, color: "var(--cream)", lineHeight: 1.35 }}>
                                                                                {c.vehicleType}
                                                                            </span>
                                                                        )}
                                                                        {c.route && (
                                                                            <p style={{ fontSize: "12.5px", color: "var(--cream-soft)", lineHeight: 1.4 }}>{c.route}</p>
                                                                        )}
                                                                        {cabSub && (
                                                                            <span className="obs-dm-label" style={{ color: "var(--label)" }}>{cabSub}</span>
                                                                        )}
                                                                    </div>
                                                                </div>

                                                                {c.bookingRef && (
                                                                    <div className="obs-ticket-foot">
                                                                        <span className="obs-dm-label" style={{ color: "var(--muted)" }}>Ref</span>
                                                                        <span className="obs-dm-label obs-tabular" style={{ color: "var(--gold)" }}>{c.bookingRef}</span>
                                                                    </div>
                                                                )}
                                                            </article>
                                                        );
                                                    })}

                                                    {buses.map((b, idx) => {
                                                        const bDays = getValidDayNumbers(b.dayIndex, b.dayIndices);
                                                        const bDayLabel = formatDaySpan(bDays);
                                                        const busSchedule = [
                                                            b.departureTime ? `Departs ${b.departureTime}` : '',
                                                            b.reportingTime ? `Report ${b.reportingTime}` : '',
                                                        ].filter(Boolean).join(' • ');

                                                        return (
                                                            <article key={`obs-b-${b.id || idx}`} className="obs-ticket">
                                                                <div>
                                                                    <div className="obs-gold-strip">
                                                                        <span className="obs-dm-label" style={{ color: "var(--gold)" }}>
                                                                            Coach{bDayLabel ? ` • ${bDayLabel}` : ''}
                                                                        </span>
                                                                        <StitchIcon name="directions_bus" size={13} color="var(--gold)" />
                                                                    </div>

                                                                    <div className="obs-ticket-body">
                                                                        {b.busType && (
                                                                            <span style={{ fontSize: "14.5px", fontWeight: 600, color: "var(--cream)", lineHeight: 1.35 }}>
                                                                                {b.busType}
                                                                            </span>
                                                                        )}
                                                                        {busSchedule && (
                                                                            <span className="obs-dm-label obs-tabular" style={{ color: "var(--label)" }}>{busSchedule}</span>
                                                                        )}
                                                                        {b.route && (
                                                                            <p style={{ fontSize: "12.5px", color: "var(--cream-soft)", lineHeight: 1.4 }}>{b.route}</p>
                                                                        )}
                                                                    </div>
                                                                </div>

                                                                {b.pnr && (
                                                                    <div className="obs-ticket-foot">
                                                                        <span className="obs-dm-label" style={{ color: "var(--muted)" }}>Ref</span>
                                                                        <span className="obs-dm-label obs-tabular" style={{ color: "var(--gold)" }}>{b.pnr}</span>
                                                                    </div>
                                                                )}
                                                            </article>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        )}

                                        {/* PART II: CHECKERBOARD ALTERNATING RESIDENCES GALLERY (#0a0a09) */}
                                        {hasHotels && (
                                            <div className="obs-residences-band">
                                                <div className="obs-part-head" style={{ borderBottom: "1px solid rgba(201, 168, 76, 0.2)", paddingBottom: "10px" }}>
                                                    <div style={{ display: "flex", alignItems: "baseline", gap: "10px" }}>
                                                        <span className="obs-dm-label" style={{ color: "var(--gold)" }}>
                                                            {hasTransit ? 'Part II' : 'Part I'}
                                                        </span>
                                                        <h4 className="display" style={{ fontSize: "20px", color: "var(--cream)" }}>The Residences</h4>
                                                    </div>
                                                    <span className="obs-dm-label" style={{ color: "var(--muted)" }}>
                                                        {groupedHotels.length} {groupedHotels.length === 1 ? 'Residence' : 'Residences'}
                                                    </span>
                                                </div>

                                                {groupedHotels.map((h, i) => {
                                                    const validImages = extractHotelImageUrls(h);
                                                    const visibleImages = validImages.slice(0, 3);
                                                    const photoCount = validImages.length;
                                                    const hasPhotos = visibleImages.length > 0;
                                                    const layoutClass = photoCount >= 3 ? 'bento-3' : photoCount === 2 ? 'bento-2' : 'bento-1';
                                                    const isFlipped = hasPhotos && i % 2 === 1;
                                                    const stayDays = Array.from(new Set((h.stays || []).map((s) => s.dayIndex).filter((d) => d >= 0))).sort((a, b) => a - b);
                                                    const stayNights = sumStayNights(h.stays, h.nights);
                                                    const dayLabel = formatDaySpan(stayDays);
                                                    const stayChip = [dayLabel, stayNights > 0 ? `${stayNights}N` : ''].filter(Boolean).join(' • ');
                                                    const hasFooterMeta = Boolean(h.checkIn || h.checkOut || h.bookingRef);

                                                    const mediaBlock = hasPhotos ? (
                                                        <div key="media" className="obs-span-7 obs-res-media">
                                                            <div className={`obs-bento-grid ${layoutClass}`}>
                                                                {visibleImages.map((src, imgIdx) => {
                                                                    const spanClass = photoCount >= 3
                                                                        ? (imgIdx === 0 ? 'obs-bento-cell span-2-2' : 'obs-bento-cell')
                                                                        : photoCount === 2
                                                                            ? (imgIdx === 0 ? 'obs-bento-cell span-2-1' : 'obs-bento-cell')
                                                                            : 'obs-bento-cell';

                                                                    return isHtmlEditor ? (
                                                                        <button
                                                                            key={imgIdx}
                                                                            type="button"
                                                                            className={`${spanClass} obs-bento-btn`}
                                                                            onClick={() => setLightbox({ images: validImages, index: imgIdx, title: h.name || '' })}
                                                                            aria-label={`View ${h.name || 'residence'} photo ${imgIdx + 1}`}
                                                                        >
                                                                            <img src={src} alt={`${h.name || 'Residence'} view ${imgIdx + 1}`} crossOrigin="anonymous" />
                                                                        </button>
                                                                    ) : (
                                                                        <div key={imgIdx} className={spanClass}>
                                                                            <img src={src} alt={`${h.name || 'Residence'} view ${imgIdx + 1}`} crossOrigin="anonymous" />
                                                                        </div>
                                                                    );
                                                                })}
                                                                <span className="obs-photo-overlay obs-dm-label">
                                                                    {photoCount} {photoCount === 1 ? 'Photo' : 'Photos'}
                                                                </span>
                                                            </div>
                                                        </div>
                                                    ) : null;

                                                    const monolithBorderClass = hasPhotos ? (isFlipped ? 'border-right' : 'border-left') : '';
                                                    const monolithBlock = (
                                                        <div key="monolith" className={`${hasPhotos ? 'obs-span-5' : 'obs-span-12'} obs-monolith ${monolithBorderClass}`}>
                                                            {(stayChip || h.address) && (
                                                                <div className="obs-gold-strip">
                                                                    {stayChip ? <span className="obs-dm-label" style={{ color: "var(--gold)" }}>{stayChip}</span> : <span />}
                                                                    {h.address && <span className="obs-dm-label" style={{ color: "var(--label)", textAlign: "right" }}>{h.address}</span>}
                                                                </div>
                                                            )}

                                                            <div style={{ padding: "14px 16px", display: "flex", flexDirection: "column", gap: "5px" }}>
                                                                <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                                                                    {!hasPhotos && <StitchIcon name="hotel" size={16} color="var(--gold)" />}
                                                                    {h.name && (
                                                                        <h5 className="display" style={{ fontSize: "20px", lineHeight: 1.25, color: "var(--cream)" }}>
                                                                            {h.name}
                                                                        </h5>
                                                                    )}
                                                                </div>
                                                                {typeof h.starRating === 'number' && h.starRating > 0 && (
                                                                    <span style={{ fontSize: "12px", color: "var(--gold)", letterSpacing: "1.5px" }} aria-label={`${h.starRating} stars`}>
                                                                        {'★'.repeat(Math.min(5, Math.round(h.starRating)))}
                                                                    </span>
                                                                )}
                                                                {(h as any).roomType && (
                                                                    <p style={{ fontSize: "13px", color: "var(--cream-soft)" }}>{(h as any).roomType}</p>
                                                                )}
                                                            </div>

                                                            {hasFooterMeta && (
                                                                <div className="obs-res-meta-grid">
                                                                    {h.checkIn && (
                                                                        <div className="obs-res-meta-cell">
                                                                            <span className="obs-dm-label" style={{ display: "block", color: "var(--muted)" }}>In</span>
                                                                            <span className="obs-dm-label obs-tabular" style={{ color: "var(--cream)" }}>{h.checkIn}</span>
                                                                        </div>
                                                                    )}
                                                                    {h.checkOut && (
                                                                        <div className="obs-res-meta-cell">
                                                                            <span className="obs-dm-label" style={{ display: "block", color: "var(--muted)" }}>Out</span>
                                                                            <span className="obs-dm-label obs-tabular" style={{ color: "var(--cream)" }}>{h.checkOut}</span>
                                                                        </div>
                                                                    )}
                                                                    {h.bookingRef && (
                                                                        <div className="obs-res-meta-cell" style={{ textAlign: "right" }}>
                                                                            <span className="obs-dm-label" style={{ display: "block", color: "var(--muted)" }}>Ref</span>
                                                                            <span className="obs-dm-label obs-tabular" style={{ color: "var(--gold)", wordBreak: "break-all" }}>{h.bookingRef}</span>
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            )}
                                                        </div>
                                                    );

                                                    return (
                                                        <article key={`obs-h-${h.id || i}`} className="obs-res-card">
                                                            {isFlipped ? (
                                                                <>
                                                                    {monolithBlock}
                                                                    {mediaBlock}
                                                                </>
                                                            ) : (
                                                                <>
                                                                    {mediaBlock}
                                                                    {monolithBlock}
                                                                </>
                                                            )}
                                                        </article>
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </section>
                    );
                })()}

                {/* INCLUSIONS & EXCLUSIONS (SIDE BY SIDE & MAIN BG) */}
                {(inclusionsList.length > 0 || exclusionsList.length > 0) && (
                    <section className="sec-bg-main" data-pdf-section="inclusions">
                        <div className="section-inner">
                            <span className="eyebrow">Package</span>
                            <h2 className="display incl-heading">Inclusions &amp; Exclusions</h2>

                            <div className="incl-grid">
                                {inclusionsList.length > 0 && (
                                    <div className="incl-col included">
                                        <div className="col-title">Included</div>
                                        {inclusionsList.map((inc, i) => (
                                            <div className="incl-row" key={i}>
                                                <span className="bullet">◆</span>
                                                <span data-field={`inclusions[${i}]`}>{renderFormattedText(inc)}</span>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                {exclusionsList.length > 0 && (
                                    <div className="incl-col excluded">
                                        <div className="col-title">Excluded</div>
                                        {exclusionsList.map((exc, i) => (
                                            <div className="incl-row" key={i}>
                                                <span className="bullet">◆</span>
                                                <span data-field={`exclusions[${i}]`}>{renderFormattedText(exc)}</span>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    </section>
                )}

                {/* TERMS & CONDITIONS / PAYMENT METHODS / CANCELLATION (SIDE BY SIDE & POINTS & PANEL BG) */}
                {(termsAndConditionsList.length > 0 || cancellationPoints.length > 0 || paymentMethodsList.length > 0) && (
                    <section className="sec-bg-panel" data-pdf-section="terms">
                        <div className="section-inner">
                            <span className="eyebrow">Practical</span>
                            <h2 className="display terms-heading">Terms &amp; Guidelines</h2>

                            <div className="terms-grid">
                                {termsAndConditionsList.length > 0 && (
                                    <div className="terms-col">
                                        <div className="group-title">Terms</div>
                                        {termsAndConditionsList.map((term, i) => (
                                            <div className="term-line" data-field={`terms[${i}]`} key={i}>{renderFormattedText(term)}</div>
                                        ))}
                                    </div>
                                )}

                                {paymentMethodsList.length > 0 && (
                                    <div className="terms-col">
                                        <div className="group-title">Payment Guidelines</div>
                                        {paymentMethodsList.map((pm, i) => (
                                            <div className="term-line" data-field={`conditions[${i}]`} key={i}>{renderFormattedText(pm)}</div>
                                        ))}
                                    </div>
                                )}

                                {cancellationPoints.length > 0 && (
                                    <div className="terms-col">
                                        <div className="cancel-card">
                                            <div className="title">Cancellation Policy</div>
                                            <div className="cancel-points">
                                                {cancellationPoints.map((point, i) => (
                                                    <div className="cancel-point-row" key={i}>
                                                        <span className="bullet">◆</span>
                                                        <span data-field={`cancellationPolicy[${i}]`}>{renderFormattedText(point)}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    </section>
                )}

                {/* COSTING & PAYMENT (MAIN BG) */}
                <section className="sec-bg-main" data-pdf-section="pricing">
                    <div className="section-inner">
                        <span className="eyebrow">Financial</span>
                        <h2 className="display pay-heading">Costing &amp; Payment</h2>

                        <div className="pay-grid" style={!bankDetailsObj.hasBankData ? { justifyContent: "center" } : undefined}>
                            <div className="pay-col" style={!bankDetailsObj.hasBankData ? { maxWidth: "600px", margin: "0 auto", width: "100%" } : undefined}>
                                <div className="cost-line">
                                    <span>
                                        {pricing?.packageCostLabel || `Package Cost (${totalPax} Pax)`}
                                    </span>
                                    <span>
                                        {pricing?.customPackageCost || pricing?.packageCost || formatCurrency(costWithMarkup, currency)}
                                    </span>
                                </div>
                                {(taxAmount > 0 || pricing?.customTaxesAmount || pricing?.taxesAmount || taxRate > 0) && (
                                    <div className="cost-line">
                                        <span>
                                            {pricing?.taxesLabel || `Taxes & Fees (${taxRate}%)`}
                                        </span>
                                        <span>
                                            {pricing?.customTaxesAmount || pricing?.taxesAmount || (taxAmount > 0 ? `+ ${formatCurrency(taxAmount, currency)}` : formatCurrency(taxAmount, currency))}
                                        </span>
                                    </div>
                                )}

                                <div className="cost-total">
                                    <div className="label">Total Investment</div>
                                    <div className="amount">
                                        {pricing?.customTotalAmount || pricing?.totalAmount || (typeof displayFinalTotal === 'number' ? formatCurrency(displayFinalTotal, currency) : String(displayFinalTotal))}
                                    </div>
                                    <div className="per">
                                        {pricing?.perPersonLabel || (totalPax > 1 ? `per person (${formatCurrency(displayFinalTotal / totalPax, currency)})` : 'total price')}
                                    </div>
                                </div>

                                {installments.length > 0 && (
                                    <div className="installments">
                                        {installments.map((inst: any, idx: number) => (
                                            <div className="installment" key={idx}>
                                                <div className="amt">
                                                    {typeof inst.amount === 'number' ? formatCurrency(inst.amount, currency) : inst.amount}
                                                </div>
                                                <div className="due">
                                                    {inst.dueDate || inst.date || 'Due'}
                                                </div>
                                                {inst.note && (
                                                    <div className="note">
                                                        {inst.note}
                                                    </div>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {bankDetailsObj.hasBankData && (
                                <div className="pay-col">
                                    <div className="bank-title">Bank &amp; Payment Details</div>

                                    <div className="luxury-bank-container">
                                        <div className="luxury-bank-header">
                                            <span className="bank-title-text">Official Remittance Details</span>
                                            <span className="bank-badge">Direct Transfer / UPI</span>
                                        </div>

                                        <div className="luxury-bank-table">
                                            {(bankDetailsObj.accountName || bankDetailsObj.bankName) && (
                                                <div className="bank-table-row">
                                                    {bankDetailsObj.accountName && (
                                                        <div className={`bank-cell ${bankDetailsObj.bankName ? 'cell-half' : 'cell-full'}`}>
                                                            <span className="cell-label">Account Name</span>
                                                            <span className="cell-val primary">{bankDetailsObj.accountName}</span>
                                                        </div>
                                                    )}
                                                    {bankDetailsObj.bankName && (
                                                        <div className={`bank-cell ${bankDetailsObj.accountName ? 'cell-half' : 'cell-full'}`}>
                                                            <span className="cell-label">Bank Name</span>
                                                            <span className="cell-val primary">{bankDetailsObj.bankName}</span>
                                                        </div>
                                                    )}
                                                </div>
                                            )}

                                            {(() => {
                                                const keyFields = [
                                                    bankDetailsObj.accountNumber && { label: "Bank A/C No.", val: bankDetailsObj.accountNumber, class: "mono-accent", cellClass: "highlight" },
                                                    bankDetailsObj.ifscCode && { label: "IFSC Code", val: bankDetailsObj.ifscCode, class: "mono-accent", cellClass: "highlight" },
                                                    bankDetailsObj.upiId && { label: "UPI ID", val: bankDetailsObj.upiId, class: "upi-val", cellClass: "highlight upi-highlight" },
                                                ].filter(Boolean);

                                                if (keyFields.length === 0) return null;
                                                const widthClass = keyFields.length === 1 ? 'cell-full' : keyFields.length === 2 ? 'cell-half' : 'cell-third';

                                                return (
                                                    <div className="bank-table-row key-fields-row">
                                                        {keyFields.map((f: any, idx: number) => (
                                                            <div key={idx} className={`bank-cell ${widthClass} ${f.cellClass}`}>
                                                                <span className="cell-label">{f.label}</span>
                                                                <span className={`cell-val ${f.class}`}>{f.val}</span>
                                                            </div>
                                                        ))}
                                                    </div>
                                                );
                                            })()}

                                            {(bankDetailsObj.iban || bankDetailsObj.swiftCode) && (
                                                <div className="bank-table-row">
                                                    {bankDetailsObj.iban && (
                                                        <div className={`bank-cell ${bankDetailsObj.swiftCode ? 'cell-half' : 'cell-full'}`}>
                                                            <span className="cell-label">IBAN</span>
                                                            <span className="cell-val mono-accent">{bankDetailsObj.iban}</span>
                                                        </div>
                                                    )}
                                                    {bankDetailsObj.swiftCode && (
                                                        <div className={`bank-cell ${bankDetailsObj.iban ? 'cell-half' : 'cell-full'}`}>
                                                            <span className="cell-label">SWIFT / BIC Code</span>
                                                            <span className="cell-val mono-accent">{bankDetailsObj.swiftCode}</span>
                                                        </div>
                                                    )}
                                                </div>
                                            )}

                                            {(bankDetailsObj.sortCode || bankDetailsObj.branch) && (
                                                <div className="bank-table-row">
                                                    {bankDetailsObj.sortCode && (
                                                        <div className={`bank-cell ${bankDetailsObj.branch ? 'cell-half' : 'cell-full'}`}>
                                                            <span className="cell-label">Sort Code</span>
                                                            <span className="cell-val mono-accent">{bankDetailsObj.sortCode}</span>
                                                        </div>
                                                    )}
                                                    {bankDetailsObj.branch && (
                                                        <div className={`bank-cell ${bankDetailsObj.sortCode ? 'cell-half' : 'cell-full'}`}>
                                                            <span className="cell-label">Branch</span>
                                                            <span className="cell-val primary">{bankDetailsObj.branch}</span>
                                                        </div>
                                                    )}
                                                </div>
                                            )}

                                            {(bankDetailsObj.gstin || bankDetailsObj.pan) && (
                                                <div className="bank-table-row">
                                                    {bankDetailsObj.gstin && (
                                                        <div className={`bank-cell ${bankDetailsObj.pan ? 'cell-half' : 'cell-full'}`}>
                                                            <span className="cell-label">GSTIN / Tax ID</span>
                                                            <span className="cell-val mono-accent">{bankDetailsObj.gstin}</span>
                                                        </div>
                                                    )}
                                                    {bankDetailsObj.pan && (
                                                        <div className={`bank-cell ${bankDetailsObj.gstin ? 'cell-half' : 'cell-full'}`}>
                                                            <span className="cell-label">PAN Number</span>
                                                            <span className="cell-val mono-accent">{bankDetailsObj.pan}</span>
                                                        </div>
                                                    )}
                                                </div>
                                            )}

                                            {bankDetailsObj.extraRows.map((extra, eIdx) => (
                                                <div className="bank-table-row" key={eIdx}>
                                                    <div className="bank-cell cell-full">
                                                        <span className="cell-label">{extra.k}</span>
                                                        <span className="cell-val mono-accent">{extra.v}</span>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </section>

                {/* FOOTER (CENTER ALIGNED & DYNAMIC LOGO) */}
                <footer>
                    {(logoUrl || companyName || agent.companyName || agencySettings?.brand_name) && (
                        <div className="badge-container">
                            <AgencyLogoPlaque
                                theme="luxury"
                                logoUrl={logoUrl}
                                companyName={companyName || agent.companyName || agencySettings?.brand_name}
                                accentColor="#c9a84c"
                                maxHeight={46}
                                maxWidth={150}
                                monogramSize={44}
                                padding="10px 18px"
                            />
                        </div>
                    )}
                    {(companyName || agent.companyName || agencySettings?.brand_name) && (
                        <div className="brand" data-field="footer.brandName">
                            {companyName || agent.companyName || agencySettings?.brand_name}
                        </div>
                    )}
                    {agent.agentEmail && (
                        <div className="contact" data-field="footer.email">{agent.agentEmail}</div>
                    )}
                    {agent.agentPhone && (
                        <div className="contact" data-field="footer.phone">{agent.agentPhone}</div>
                    )}
                </footer>

            </div>

            {isHtmlEditor && lightbox && lightbox.images.length > 0 && (
                <div
                    className="obs-lightbox"
                    role="dialog"
                    aria-modal="true"
                    aria-label={lightbox.title || 'Photo viewer'}
                    onClick={() => setLightbox(null)}
                >
                    <div className="obs-lightbox-inner" onClick={(e) => e.stopPropagation()}>
                        <img
                            src={lightbox.images[lightbox.index]}
                            alt={`${lightbox.title || 'Residence'} photo ${lightbox.index + 1}`}
                            className="obs-lightbox-img"
                            crossOrigin="anonymous"
                        />
                        <div className="obs-lightbox-bar">
                            <span>
                                {lightbox.title ? `${lightbox.title} • ` : ''}
                                {lightbox.index + 1} / {lightbox.images.length}
                            </span>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                {lightbox.images.length > 1 && (
                                    <>
                                        <button
                                            type="button"
                                            className="obs-lightbox-btn"
                                            onClick={() => setLightbox((prev) => prev ? { ...prev, index: (prev.index - 1 + prev.images.length) % prev.images.length } : null)}
                                        >
                                            Prev
                                        </button>
                                        <button
                                            type="button"
                                            className="obs-lightbox-btn"
                                            onClick={() => setLightbox((prev) => prev ? { ...prev, index: (prev.index + 1) % prev.images.length } : null)}
                                        >
                                            Next
                                        </button>
                                    </>
                                )}
                                <button
                                    type="button"
                                    className="obs-lightbox-btn"
                                    onClick={() => setLightbox(null)}
                                    aria-label="Close photo viewer"
                                >
                                    <StitchIcon name="close" size={14} color="#f5f0e8" />
                                    <span>Close</span>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};
