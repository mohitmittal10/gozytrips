"use client";

import React, { useState, useEffect } from 'react';
import type { ThemeProps } from './classic-theme';
import { DEFAULT_CURRENCY } from '@/types/pricing';
import { formatCurrency } from '@/lib/utils/currency';
import {
    getDayImage,
    formatTitleCase,
    formatDate,
    renderFormattedText,
    renderActivityText,
    cleanSummaryText,
    extractDestinationName,
} from '../utils';
import { groupHotelsByName, extractHotelImageUrls, getTotalHotelNights, sumStayNights } from '../shared-blocks';
import {
    StitchIcon,
    getValidDayNumbers,
    formatDaySpan,
    calculateDuration,
    parseAirportDisplay,
} from '../logistics-helpers';
import { AgencyLogoPlaque } from '../agency-brand';
import { calcPricingFromBaseCost, calcBaseCost, calcItemClientPrice, extractTripCost } from '@/services/financial';
import { resolveAgencyBankDetails } from '../bank-details';

const parseList = (text?: any): string[] => {
    if (!text) return [];
    if (Array.isArray(text)) {
        return text.map((s) => String(s).trim().replace(/^[-•◆✓✕]\s*/, '')).filter((s) => s.length > 0 && s !== '-');
    }
    if (typeof text !== 'string') return [String(text)];
    return text
        .split('\n')
        .map((s) => s.trim().replace(/^[-•◆✓✕]\s*/, ''))
        .filter((s) => s.length > 0 && s !== '-');
};

const getInitials = (name?: string): string => {
    const cleaned = (name || 'WL').trim();
    const parts = cleaned.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return cleaned.substring(0, 2).toUpperCase();
};

const JournalIcon = {
    Check: ({ color = '#2f6f68' }: { color?: string }) => (
        <StitchIcon name="check" size={14} color={color} />
    ),
    Minus: ({ color = '#c83e37' }: { color?: string }) => (
        <StitchIcon name="remove" size={14} color={color} />
    ),
    Mail: () => (
        <StitchIcon name="mail" size={12} color="#2f6f68" />
    ),
    Phone: () => (
        <StitchIcon name="phone" size={12} color="#2f6f68" />
    ),
    Globe: () => (
        <StitchIcon name="language" size={12} color="#2f6f68" />
    ),
};

export const JournalTheme = ({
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
    const days = Array.isArray(itinerary?.itinerary) ? itinerary.itinerary : [];
    const totalDays = days.length;
    const groupedHotels = groupHotelsByName(hotels);
    const totalHotelNights = getTotalHotelNights(groupedHotels);
    const totalNights = totalHotelNights > 0 ? totalHotelNights : Math.max(0, totalDays - 1);

    const currency = pricing?.currency || DEFAULT_CURRENCY;
    const adultPax = Number(pricing?.adultPax ?? 2);
    const childPax = Number(pricing?.childPax ?? 0);
    const infantPax = Number(pricing?.infantPax ?? 0);
    const totalPax = Math.max(1, adultPax + childPax + infantPax);

    const extractedCost = extractTripCost({
        client_price: (itinerary as any)?.client_price || pricing?.clientPrice || pricing?.finalTotal,
        budget: (itinerary as any)?.budget || pricing?.budget,
        itinerary_data: (itinerary as any)?.itinerary_data || itinerary,
    });

    const resolvedBase =
        baseCost ||
        calcBaseCost({
            itinerary: days as any,
            hotels,
            flights,
            cabs,
            buses,
            pricing,
        });

    const {
        costWithMarkup: calcCostWithMarkup,
        taxAmount: calcTaxAmount,
        finalTotal: calculatedFinalTotal,
    } = calcPricingFromBaseCost(resolvedBase, pricing);

    const displayFinalTotal = finalTotal || extractedCost || calculatedFinalTotal || 0;
    const taxRate = Number(pricing?.taxPercentage || pricing?.taxRate || 0);
    const taxAmount = calcTaxAmount || (taxRate > 0 ? (displayFinalTotal * taxRate) / (100 + taxRate) : 0);
    const costWithMarkup = calcCostWithMarkup || Math.max(0, displayFinalTotal - taxAmount);

    const agencyOverrides = (itinerary as any)?.agencyOverrides || (itinerary as any)?.agency || {};
    const consultantOverrides = (itinerary as any)?.consultant || {};
    const bookingOverrides = (itinerary as any)?.bookingDetails || {};

    const companyName =
        agencyOverrides.companyName ||
        agent.companyName ||
        agencySettings?.brand_name ||
        agencySettings?.company_name ||
        'WanderLabs Travel Studio';
    const consultantName =
        consultantOverrides.name ||
        agent.agentName ||
        agencySettings?.consultant_name ||
        agencySettings?.consultantName ||
        '';
    const consultantTitle =
        consultantOverrides.title ||
        agencySettings?.consultantTitle ||
        (agent as any)?.role ||
        (companyName ? `Travel Designer • ${companyName}` : '');
    const brandTagline =
        agencyOverrides.tagline ||
        agent.tagline ||
        agencySettings?.brand_tagline ||
        agencySettings?.tagline ||
        '';
    const agentEmail = agencyOverrides.email || agent.agentEmail || '';
    const agentPhone = agencyOverrides.phone || agent.agentPhone || '';
    const agentWebsite = agencyOverrides.website || agent.agentWebsite || '';
    const logoUrl =
        agencyOverrides.logoUrl ||
        agent.logoUrl ||
        agencySettings?.logo_url ||
        agencySettings?.logoUrl ||
        agencySettings?.logo ||
        '';

    const clientNameResolved =
        (itinerary as any)?.clientDetails?.name ||
        (itinerary as any)?.client_name ||
        (itinerary as any)?.clientName ||
        clientName ||
        (itinerary as any)?.guestNames ||
        bookingOverrides.guestNames ||
        '';
    const clientEmail =
        (itinerary as any)?.clientDetails?.email ||
        (itinerary as any)?.client_email ||
        (itinerary as any)?.clientEmail ||
        '';

    const issueDateRaw =
        (itinerary as any)?.issueDate ||
        bookingOverrides.issueDate ||
        ((itinerary as any)?.created_at
            ? new Date((itinerary as any).created_at).toLocaleDateString('en-US', {
                month: 'short',
                day: '2-digit',
                year: 'numeric',
            })
            : new Date().toLocaleDateString('en-US', {
                month: 'short',
                day: '2-digit',
                year: 'numeric',
            }));

    const bookingRef =
        (itinerary as any)?.referenceNo ||
        (itinerary as any)?.bookingRef ||
        bookingOverrides.reference ||
        '';

    const paxBreakdown = [
        adultPax > 0 ? `${adultPax} ${adultPax === 1 ? 'Adult' : 'Adults'}` : '',
        childPax > 0 ? `${childPax} ${childPax === 1 ? 'Child' : 'Children'}` : '',
        infantPax > 0 ? `${infantPax} ${infantPax === 1 ? 'Infant' : 'Infants'}` : '',
    ]
        .filter(Boolean)
        .join(' • ');

    const uniqueDestinations = (() => {
        const seen = new Set<string>();
        const list: string[] = [];
        const addDest = (raw?: string) => {
            const name = extractDestinationName(raw);
            if (!name) return;
            const key = name.toLowerCase();
            if (!seen.has(key)) {
                seen.add(key);
                list.push(name);
            }
        };

        days.forEach((d: any) => addDest(d.areaFocus || d.location));

        if (list.length === 0 && (itinerary as any)?.destinations) {
            const rawDests = Array.isArray((itinerary as any).destinations)
                ? (itinerary as any).destinations
                : String((itinerary as any).destinations).split(',');
            rawDests.forEach((d: any) => addDest(String(d || '')));
        }
        return list;
    })();
    const primaryDest = uniqueDestinations[0] || 'Journey';
    const stampYear = (() => {
        const m = String(days[0]?.date || issueDateRaw).match(/\b(20\d{2})\b/);
        return m ? m[1] : String(new Date().getFullYear());
    })();

    const totalActivities = days.reduce((sum: number, d: any) => {
        if (Array.isArray(d.timeline) && d.timeline.length > 0) return sum + d.timeline.length;
        return sum + parseList(d.activities).length;
    }, 0);

    const aboutTitle = aboutPlace?.title || (primaryDest !== 'Journey' ? `Discover ${primaryDest}` : 'Highlights');
    const aboutDesc = aboutPlace?.description || (itinerary as any)?.overview || '';
    const aboutHighlights: string[] = Array.isArray(aboutPlace?.highlights) ? aboutPlace.highlights : [];

    const inclusionsList = parseList((itinerary as any)?.inclusions || inclusions);
    const exclusionsList = parseList((itinerary as any)?.exclusions || exclusions);
    const paymentMethodsList = parseList((itinerary as any)?.paymentMethods || paymentMethods);
    const cancellationPolicyList = parseList((itinerary as any)?.cancellationPolicy || cancellationPolicy);
    const termsAndConditionsList = parseList((itinerary as any)?.termsAndConditions || termsAndConditions);

    const hasHotels = groupedHotels.length > 0;
    const hasTransit = flights.length > 0 || cabs.length > 0 || buses.length > 0;

    // Group days into pairs for the Polaroid Trail
    const dayPairs: { day: any; idx: number }[][] = [];
    for (let i = 0; i < days.length; i += 2) {
        const pair = [{ day: days[i], idx: i }];
        if (i + 1 < days.length) pair.push({ day: days[i + 1], idx: i + 1 });
        dayPairs.push(pair);
    }

    // Collect flight legs for the Boarding Pass card
    const flightCards: {
        tag: string;
        isReturn: boolean;
        flightCode: string;
        fromCode: string;
        toCode: string;
        timing: string;
        duration: string;
        carrierDetail: string;
        pnr: string;
    }[] = [];

    flights.forEach((f, idx) => {
        const fDays = getValidDayNumbers(f.dayIndex, f.dayIndices);
        const dayText = formatDaySpan(fDays) || `Day ${String(idx + 1).padStart(2, '0')}`;
        const isConnecting = f.flightType === 'connecting' || Boolean(f.connectingDepartureAirport || f.connectingArrivalAirport);
        const fromParsed = parseAirportDisplay(f.departureAirport);
        const toParsed = parseAirportDisplay(f.arrivalAirport);
        const dur1 = calculateDuration(f.departure, f.arrival);
        const isReturn = flights.length > 1 && idx === flights.length - 1 && !isConnecting;

        flightCards.push({
            tag: `${isReturn ? 'Return' : 'Outbound'} • ${dayText}`,
            isReturn,
            flightCode: [f.airline, f.flightNumber].filter(Boolean).join(' ') || 'Flight',
            fromCode: fromParsed.code || f.departureAirport || 'DEP',
            toCode: toParsed.code || f.arrivalAirport || 'ARR',
            timing: [f.departure, f.arrival].filter(Boolean).join(' – '),
            duration: dur1 ? `(${dur1.formatted})` : '',
            carrierDetail: [f.airline, f.terminal ? `Terminal ${f.terminal}` : ''].filter(Boolean).join(' • '),
            pnr: f.pnr || '',
        });

        if (isConnecting && (f.connectingDepartureAirport || f.connectingArrivalAirport)) {
            const cFrom = parseAirportDisplay(f.connectingDepartureAirport);
            const cTo = parseAirportDisplay(f.connectingArrivalAirport);
            const dur2 = calculateDuration(f.connectingDeparture, f.connectingArrival);
            flightCards.push({
                tag: `Connecting • ${dayText}`,
                isReturn: true,
                flightCode: [f.connectingAirline || f.airline, f.connectingFlightNumber].filter(Boolean).join(' ') || 'Conn.',
                fromCode: cFrom.code || f.connectingDepartureAirport || 'DEP',
                toCode: cTo.code || f.connectingArrivalAirport || 'ARR',
                timing: [f.connectingDeparture, f.connectingArrival].filter(Boolean).join(' – '),
                duration: dur2 ? `(${dur2.formatted})` : '',
                carrierDetail: [
                    f.connectingAirline || f.airline,
                    f.connectingTerminal ? `Terminal ${f.connectingTerminal}` : '',
                    f.layover ? `Layover: ${f.layover}` : '',
                ]
                    .filter(Boolean)
                    .join(' • '),
                pnr: f.connectingPnr || f.pnr || '',
            });
        }
    });

    const allPnrs = Array.from(
        new Set(
            [
                ...flights.map((f) => f.pnr),
                ...flights.map((f) => f.connectingPnr),
                ...cabs.map((c) => c.bookingRef),
                ...buses.map((b) => b.pnr),
            ]
                .filter(Boolean)
                .map((s) => String(s).trim())
        )
    );

    const milestones =
        Array.isArray(pricing?.milestones) && pricing.milestones.length > 0
            ? pricing.milestones
            : Array.isArray((itinerary as any)?.installments) && (itinerary as any).installments.length > 0
                ? (itinerary as any).installments
                : [];

    const policyColumns = [
        paymentMethodsList.length > 0 ? 'payment' : null,
        cancellationPolicyList.length > 0 ? 'cancel' : null,
        termsAndConditionsList.length > 0 ? 'terms' : null,
    ].filter(Boolean);

    const bankDetailsObj = resolveAgencyBankDetails({
        agencySettings,
        agent,
        itinerary,
        companyName,
    });

    const footerCards = [
        bankDetailsObj.hasBankFields ? 'bank' : null,
        bankDetailsObj.hasTaxFields ? 'gst' : null,
        bankDetailsObj.hasUpi ? 'upi' : null,
    ].filter(Boolean);

    const [lightbox, setLightbox] = useState<{ images: string[]; index: number; title: string } | null>(null);
    useEffect(() => {
        if (!lightbox) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setLightbox(null);
            if (e.key === 'ArrowRight') {
                setLightbox((prev) => (prev ? { ...prev, index: (prev.index + 1) % prev.images.length } : null));
            }
            if (e.key === 'ArrowLeft') {
                setLightbox((prev) =>
                    prev ? { ...prev, index: (prev.index - 1 + prev.images.length) % prev.images.length } : null
                );
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [lightbox]);

    return (
        <div className="journal-wrap">
            <style>{`
                @import url('https://fonts.googleapis.com/css2?family=Caveat:wght@500;600;700&family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap');

                .journal-wrap {
                    --kraft: #e6d5b4;
                    --kraft-dark: #cbb48a;
                    --ink: #2b241d;
                    --ink-soft: #5c4f42;
                    --stamp: #c83e37;
                    --washi: #f6d55c;
                    --teal: #2f6f68;
                    width: 100%;
                    max-width: 820px;
                    margin: 0 auto;
                    background-color: var(--kraft);
                    background-image:
                        radial-gradient(rgba(107, 79, 47, 0.24) 1.15px, transparent 1.15px),
                        radial-gradient(rgba(255, 255, 255, 0.25) 1px, transparent 1px);
                    background-size: 18px 18px;
                    background-position: 0 0, 9px 9px;
                    color: var(--ink);
                    font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif;
                    -webkit-font-smoothing: antialiased;
                    -webkit-print-color-adjust: exact !important;
                    print-color-adjust: exact !important;
                    padding: 36px 40px;
                    box-shadow: 0 24px 60px rgba(43, 36, 29, 0.22);
                    display: flex;
                    flex-direction: column;
                    gap: 30px;
                }
                .journal-wrap *, .journal-wrap *::before, .journal-wrap *::after {
                    box-sizing: border-box;
                }
                .journal-wrap .j-hand {
                    font-family: 'Caveat', cursive, Georgia, serif;
                }
                .journal-wrap .j-mono {
                    font-family: 'JetBrains Mono', monospace;
                    font-variant-numeric: tabular-nums;
                }

                /* ── HEADER & STAMP ── */
                .journal-wrap .j-header {
                    position: relative;
                    display: flex;
                    flex-direction: column;
                    gap: 18px;
                    border-bottom: 2px dashed #b69c72;
                    padding-bottom: 22px;
                }
                .journal-wrap .j-header-top {
                    display: flex;
                    align-items: flex-start;
                    justify-content: space-between;
                    gap: 16px;
                }
                .journal-wrap .j-monogram {
                    width: 24px;
                    height: 24px;
                    border-radius: 9999px;
                    background-color: var(--stamp);
                    color: #ffffff;
                    font-family: 'Caveat', cursive, serif;
                    font-weight: 700;
                    font-size: 14px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    flex-shrink: 0;
                }
                .journal-wrap .j-agency-pill {
                    font-family: 'JetBrains Mono', monospace;
                    font-size: 10px;
                    font-weight: 600;
                    letter-spacing: 0.18em;
                    text-transform: uppercase;
                    color: var(--ink-soft);
                    background-color: #f6ecd7;
                    padding: 3px 10px;
                    border-radius: 2px;
                    border: 1px solid var(--kraft-dark);
                }
                .journal-wrap .j-h1 {
                    font-family: 'Caveat', cursive, serif;
                    font-weight: 700;
                    font-size: 42px;
                    line-height: 1.03;
                    color: var(--ink);
                    margin: 0;
                    letter-spacing: -0.01em;
                }
                .journal-wrap .j-rubber-stamp {
                    border: 2.5px dashed var(--stamp);
                    color: var(--stamp);
                    box-shadow: inset 0 0 0 1px rgba(200, 62, 55, 0.25);
                    transform: rotate(-6deg);
                    padding: 9px 16px;
                    border-radius: 6px;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    text-align: center;
                    background: rgba(230, 213, 180, 0.65);
                    margin-top: 6px;
                    flex-shrink: 0;
                }
                .journal-wrap .j-meta-strip {
                    display: grid;
                    grid-template-columns: repeat(12, minmax(0, 1fr));
                    gap: 12px;
                    background: rgba(247, 239, 222, 0.85);
                    border: 1px solid var(--kraft-dark);
                    border-radius: 2px;
                    padding: 14px;
                    font-size: 12px;
                }

                /* ── ABOUT & BRIEF PLAN ── */
                .journal-wrap .j-about-card {
                    background: #fffdf8;
                    border: 1px solid #d5c3a1;
                    border-radius: 2px;
                    padding: 18px 20px;
                    box-shadow: 0 2px 8px rgba(56, 39, 20, 0.06);
                    display: flex;
                    flex-direction: column;
                    gap: 12px;
                }
                .journal-wrap .j-brief-grid {
                    display: grid;
                    grid-template-columns: repeat(3, minmax(0, 1fr));
                    gap: 10px;
                }
                .journal-wrap .j-brief-card {
                    background: #fdf9f0;
                    border: 1px solid var(--kraft-dark);
                    border-radius: 2px;
                    padding: 10px 12px;
                }

                /* ── POLAROID DAYS ── */
                .journal-wrap .j-polaroid-row {
                    display: grid;
                    grid-template-columns: repeat(12, minmax(0, 1fr));
                    align-items: center;
                    gap: 8px;
                }
                .journal-wrap .j-polaroid {
                    position: relative;
                    background: #ffffff;
                    padding: 10px 10px 15px 10px;
                    box-shadow: 0 8px 20px rgba(56, 39, 20, 0.16), 0 1px 3px rgba(56, 39, 20, 0.1);
                    border: 1px solid rgba(180, 160, 130, 0.3);
                }
                .journal-wrap .j-polaroid.tilt-left {
                    transform: rotate(-2.5deg);
                }
                .journal-wrap .j-polaroid.tilt-right {
                    transform: rotate(2.2deg);
                }
                .journal-wrap .j-washi {
                    position: absolute;
                    top: -11px;
                    left: 50%;
                    transform: translateX(-50%) rotate(-1deg);
                    width: 92px;
                    height: 19px;
                    background: rgba(247, 214, 92, 0.84);
                    box-shadow: 0 1px 3px rgba(60, 42, 20, 0.16);
                    border-left: 1px dashed rgba(180, 145, 35, 0.35);
                    border-right: 1px dashed rgba(180, 145, 35, 0.35);
                    z-index: 3;
                }
                .journal-wrap .j-washi.alt {
                    transform: translateX(-50%) rotate(2deg);
                }
                .journal-wrap .j-washi-teal {
                    position: absolute;
                    top: -10px;
                    width: 78px;
                    height: 16px;
                    background: rgba(130, 189, 178, 0.8);
                    box-shadow: 0 1px 3px rgba(30, 50, 48, 0.16);
                    z-index: 3;
                }
                .journal-wrap .j-photo-frame {
                    height: 144px;
                    overflow: hidden;
                    background: #f5f5f4;
                    position: relative;
                }
                .journal-wrap .j-photo-frame img {
                    width: 100%;
                    height: 100%;
                    object-fit: cover;
                    display: block;
                }
                .journal-wrap .j-date-badge {
                    position: absolute;
                    top: 8px;
                    left: 8px;
                    background: rgba(251, 243, 228, 0.95);
                    border: 1px solid var(--kraft-dark);
                    padding: 2px 6px;
                    font-family: 'JetBrains Mono', monospace;
                    font-size: 9px;
                    font-weight: 700;
                    color: var(--ink);
                    text-transform: uppercase;
                }

                /* ── TICKET STUB (BOARDING PASSES & TRANSIT) ── */
                .journal-wrap .j-ticket-stub {
                    background: #fdf9f0;
                    border: 1.5px solid var(--kraft-dark);
                    box-shadow: 0 6px 16px rgba(56, 39, 20, 0.1);
                    border-radius: 8px;
                    position: relative;
                    overflow: hidden;
                    display: grid;
                    grid-template-columns: repeat(12, minmax(0, 1fr));
                }
                .journal-wrap .j-ticket-notch-l {
                    position: absolute;
                    left: -10px;
                    top: 50%;
                    transform: translateY(-50%);
                    width: 20px;
                    height: 20px;
                    border-radius: 9999px;
                    background-color: var(--kraft);
                    border: 1px solid var(--kraft-dark);
                    z-index: 2;
                }
                .journal-wrap .j-ticket-notch-r {
                    position: absolute;
                    right: -10px;
                    top: 50%;
                    transform: translateY(-50%);
                    width: 20px;
                    height: 20px;
                    border-radius: 9999px;
                    background-color: var(--kraft);
                    border: 1px solid var(--kraft-dark);
                    z-index: 2;
                }

                /* ── POSTCARDS (HOTELS) ── */
                .journal-wrap .j-postcard-grid {
                    display: grid;
                    grid-template-columns: repeat(2, minmax(0, 1fr));
                    gap: 18px;
                }
                .journal-wrap .j-postcard-grid.is-single {
                    grid-template-columns: 1fr;
                }
                .journal-wrap .j-postcard {
                    background: #fffdf8;
                    border: 1px solid #d5c3a1;
                    box-shadow: 0 6px 16px rgba(56, 39, 20, 0.12);
                    padding: 14px;
                    position: relative;
                    display: flex;
                    flex-direction: column;
                    gap: 10px;
                }
                .journal-wrap .j-postcard.tilt-l { transform: rotate(-0.8deg); }
                .journal-wrap .j-postcard.tilt-r { transform: rotate(0.8deg); }

                /* ── INCLUSIONS / EXCLUSIONS ── */
                .journal-wrap .j-inc-box {
                    position: relative;
                    background: #fcf7ec;
                    border: 1px solid #d6c29b;
                    border-radius: 2px;
                    padding: 20px;
                    box-shadow: 0 6px 16px rgba(43, 33, 24, 0.08);
                }

                /* ── LINED NOTEBOOK (INVOICE & SCHEDULE) ── */
                .journal-wrap .j-notebook {
                    background-color: #fffdf9;
                    background-image: repeating-linear-gradient(
                        to bottom,
                        transparent 0px,
                        transparent 27px,
                        #d8e5f2 27px,
                        #d8e5f2 28px
                    );
                    box-shadow: 0 8px 22px rgba(56, 39, 20, 0.14);
                    border: 1px solid #d5c3a1;
                    border-radius: 2px;
                    position: relative;
                    padding: 22px 26px 22px 54px;
                    display: flex;
                    flex-direction: column;
                    gap: 18px;
                }
                .journal-wrap .j-notebook::before {
                    content: '';
                    position: absolute;
                    top: 0;
                    bottom: 0;
                    left: 40px;
                    width: 3px;
                    border-left: 1px solid #e59a98;
                    border-right: 1px solid #e59a98;
                    pointer-events: none;
                }
                .journal-wrap table.j-table {
                    width: 100%;
                    border-collapse: collapse;
                    text-align: left;
                    display: table !important;
                }
                .journal-wrap table.j-table thead { display: table-header-group !important; }
                .journal-wrap table.j-table tbody { display: table-row-group !important; }
                .journal-wrap table.j-table tr { display: table-row !important; }
                .journal-wrap table.j-table th,
                .journal-wrap table.j-table td { display: table-cell !important; }

                /* ── FOOTER ── */
                .journal-wrap .j-footer {
                    border-top: 2px dashed #b69c72;
                    padding-top: 16px;
                    display: flex;
                    flex-direction: column;
                    gap: 14px;
                    font-size: 11px;
                    color: var(--ink-soft);
                }

                /* ── LIGHTBOX ── */
                .journal-wrap .j-lightbox {
                    position: fixed;
                    inset: 0;
                    z-index: 9999;
                    background: rgba(43, 36, 29, 0.92);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    padding: 24px;
                }
                .journal-wrap .j-lightbox-inner {
                    max-width: 840px;
                    width: 100%;
                    background: #fffdf8;
                    border: 2px solid var(--kraft-dark);
                    border-radius: 4px;
                    overflow: hidden;
                }
                .journal-wrap .j-lightbox-img {
                    width: 100%;
                    max-height: 75vh;
                    object-fit: contain;
                    display: block;
                    background: #2b241d;
                }
                .journal-wrap .j-lightbox-bar {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    padding: 12px 16px;
                    color: var(--ink);
                    font-size: 13px;
                }
                .journal-wrap .j-lightbox-btn {
                    background: var(--kraft);
                    border: 1px solid var(--kraft-dark);
                    color: var(--ink);
                    border-radius: 2px;
                    padding: 6px 12px;
                    font-size: 11px;
                    font-weight: 700;
                    cursor: pointer;
                }
            `}</style>

            {/* ── HEADER & RED DASHED RUBBER STAMP ── */}
            <header data-pdf-section="cover" className="j-header">
                <div className="j-header-top">
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxWidth: '520px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                            {(logoUrl || companyName) && (
                                <AgencyLogoPlaque
                                    theme="journal"
                                    logoUrl={logoUrl}
                                    companyName={companyName}
                                    accentColor={agent.primaryColor}
                                    maxHeight={26}
                                    maxWidth={96}
                                    monogramSize={24}
                                    padding="4px 8px"
                                />
                            )}
                            <span data-field="agency.companyName" className="j-agency-pill">
                                {companyName}
                            </span>
                        </div>

                        <h1 data-field="itinerary.title" className="j-h1">
                            {formatTitleCase(title || (itinerary as any)?.tripTitle || (itinerary as any)?.title || 'Travel Itinerary')}
                        </h1>

                        {(brandTagline || (itinerary as any)?.subtitle) && (
                            <p data-field="agency.tagline" style={{ fontSize: '12px', color: 'var(--ink-soft)', lineHeight: 1.55, margin: 0, maxWidth: '480px' }}>
                                {brandTagline || (itinerary as any)?.subtitle}
                            </p>
                        )}
                    </div>

                    {/* Trip Summary Stamp */}
                    <div className="j-rubber-stamp">
                        <span className="j-mono" style={{ fontSize: '8.5px', fontWeight: 700, letterSpacing: '0.2em', textTransform: 'uppercase' }}>
                            TRIP SUMMARY
                        </span>
                        <span className="j-hand" style={{ fontWeight: 700, fontSize: '22px', lineHeight: 1, margin: '3px 0' }}>
                            {totalDays} {totalDays === 1 ? 'Day' : 'Days'} Trip
                        </span>
                        <span className="j-mono" style={{ fontSize: '8.5px', letterSpacing: '0.14em', textTransform: 'uppercase' }}>
                            {primaryDest.toUpperCase()} {stampYear} • {totalPax} PAX
                        </span>
                    </div>
                </div>

                {/* Destinations Pill Row */}
                {uniqueDestinations.length > 0 && (
                    <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                        <span className="j-mono" style={{ fontSize: '9px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.12em', color: 'var(--ink-soft)' }}>
                            Destinations:
                        </span>
                        {uniqueDestinations.slice(0, 4).map((dest, dIdx) => (
                            <span
                                key={dIdx}
                                style={{
                                    display: 'inline-block',
                                    padding: '2px 10px',
                                    borderRadius: '9999px',
                                    background: '#fffdf8',
                                    border: '1px solid var(--kraft-dark)',
                                    fontSize: '11px',
                                    fontWeight: 600,
                                    color: 'var(--ink)',
                                    lineHeight: 1.4,
                                    whiteSpace: 'nowrap',
                                }}
                            >
                                {dest}
                            </span>
                        ))}
                    </div>
                )}

                {/* Prepared For / Prepared By + Stat Strip */}
                <div className="j-meta-strip">
                    <div style={{ gridColumn: 'span 4 / span 4', borderRight: '1px dashed var(--kraft-dark)', paddingRight: '12px' }}>
                        <span className="j-mono" style={{ display: 'block', fontSize: '9px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--ink-soft)' }}>
                            Prepared For
                        </span>
                        <span className="j-hand" style={{ display: 'block', fontWeight: 700, fontSize: '20px', color: 'var(--ink)', lineHeight: 1.15 }}>
                            {clientNameResolved || 'Valued Traveler'}
                        </span>
                        {paxBreakdown && (
                            <span className="j-mono" style={{ display: 'block', fontSize: '10px', color: 'var(--ink-soft)' }}>
                                {paxBreakdown}
                            </span>
                        )}
                        {clientEmail && (
                            <span className="j-mono" style={{ display: 'block', fontSize: '9px', color: 'var(--ink-soft)' }}>
                                {clientEmail}
                            </span>
                        )}
                    </div>

                    <div style={{ gridColumn: 'span 4 / span 4', borderRight: '1px dashed var(--kraft-dark)', paddingRight: '12px' }}>
                        <span className="j-mono" style={{ display: 'block', fontSize: '9px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--ink-soft)' }}>
                            Prepared By
                        </span>
                        <span data-field="agency.agentName" className="j-hand" style={{ display: 'block', fontWeight: 700, fontSize: '20px', color: 'var(--ink)', lineHeight: 1.15 }}>
                            {consultantName || 'Travel Specialist'}
                        </span>
                        {agentPhone && (
                            <span className="j-mono" style={{ display: 'block', fontSize: '9px', color: 'var(--ink-soft)', marginTop: '2px' }}>
                                {agentPhone}
                            </span>
                        )}
                    </div>

                    <div className="j-mono" style={{ gridColumn: 'span 4 / span 4', display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '8px', fontSize: '10px' }}>
                        <div>
                            <span style={{ display: 'block', fontSize: '8px', textTransform: 'uppercase', color: 'var(--ink-soft)' }}>Duration</span>
                            <span style={{ fontWeight: 700, color: 'var(--ink)' }}>{totalDays}D / {totalNights}N</span>
                        </div>
                        <div>
                            <span style={{ display: 'block', fontSize: '8px', textTransform: 'uppercase', color: 'var(--ink-soft)' }}>Total Quote</span>
                            <span style={{ fontWeight: 700, color: 'var(--stamp)' }}>
                                {displayFinalTotal > 0 ? formatCurrency(displayFinalTotal, currency) : 'On Request'}
                            </span>
                        </div>
                        <div>
                            <span style={{ display: 'block', fontSize: '8px', textTransform: 'uppercase', color: 'var(--ink-soft)' }}>Travelers</span>
                            <span style={{ fontWeight: 700, color: 'var(--ink)' }}>{totalPax} {totalPax === 1 ? 'Pax' : 'Pax'}</span>
                        </div>
                        <div>
                            <span style={{ display: 'block', fontSize: '8px', textTransform: 'uppercase', color: 'var(--ink-soft)' }}>Activities</span>
                            <span style={{ fontWeight: 700, color: 'var(--teal)' }}>{totalActivities} Planned</span>
                        </div>
                    </div>
                </div>
            </header>

            {/* ── ABOUT DESTINATION + BRIEF PLAN ── */}
            <section style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div data-pdf-section="about" className="j-about-card">
                    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', borderBottom: '1px dashed var(--kraft-dark)', paddingBottom: '8px' }}>
                        <h2 data-field="aboutPlace.title" className="j-hand" style={{ fontWeight: 700, fontSize: '28px', color: 'var(--ink)', lineHeight: 1, margin: 0 }}>
                            {aboutTitle}
                        </h2>
                        <span className="j-mono" style={{ fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.12em', color: 'var(--teal)' }}>
                            Highlights
                        </span>
                    </div>

                    {aboutDesc && (
                        <p data-field="aboutPlace.description" style={{ fontSize: '12px', color: 'var(--ink-soft)', lineHeight: 1.6, margin: 0 }}>
                            {renderFormattedText(aboutDesc)}
                        </p>
                    )}

                    {aboutHighlights.length > 0 && (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '10px', fontSize: '11.5px', color: 'var(--ink)' }}>
                            {aboutHighlights.map((hl, idx) => (
                                <div key={idx} data-field={`aboutPlace.highlights[${idx}]`} style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', lineHeight: 1.5 }}>
                                    <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', height: '18px', flexShrink: 0 }}>
                                        <JournalIcon.Check />
                                    </span>
                                    <span style={{ flex: 1, minWidth: 0, lineHeight: 1.5 }}>{renderFormattedText(hl)}</span>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {days.length > 0 && (
                    <div data-pdf-section="daywise-index" className="j-brief-grid">
                        {days.map((day: any, idx: number) => {
                            const dayNum = String(idx + 1).padStart(2, '0');
                            const shortDate = day.date ? formatDate(day.date) : '';
                            const dayTitle = day.themeTitle || day.title || formatTitleCase(day.areaFocus || `Day ${idx + 1}`);
                            const rawSummary =
                                (daySummaries && daySummaries[idx]) ||
                                day.summary ||
                                day.timeline?.[0]?.details ||
                                '';

                            return (
                                <div key={idx} className="j-brief-card">
                                    <div className="j-mono" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9px', color: 'var(--stamp)', fontWeight: 700 }}>
                                        <span>DAY {dayNum}</span>
                                        {shortDate && <span>{shortDate}</span>}
                                    </div>
                                    <div className="j-hand" style={{ fontWeight: 700, fontSize: '18px', color: 'var(--ink)', lineHeight: 1.15, marginTop: '2px' }}>
                                        {dayTitle}
                                    </div>
                                    {rawSummary && (
                                        <p
                                            data-field={`daySummaries[${idx}]`}
                                            style={{ fontSize: '10px', color: 'var(--ink-soft)', lineHeight: 1.4, margin: '3px 0 0 0' }}
                                        >
                                            {renderFormattedText(cleanSummaryText(rawSummary))}
                                        </p>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}
            </section>

            {/* ── DAY-BY-DAY ITINERARY ── */}
            {days.length > 0 && (
                <section style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            <h2 className="j-hand" style={{ fontWeight: 700, fontSize: '30px', color: 'var(--ink)', margin: 0 }}>
                                Day-by-Day Itinerary
                            </h2>
                            <span className="j-mono" style={{ fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.12em', color: 'var(--ink-soft)' }}>
                                • {totalDays} {totalDays === 1 ? 'Day' : 'Days'} / {totalNights} {totalNights === 1 ? 'Night' : 'Nights'}
                            </span>
                        </div>
                    </div>

                    {dayPairs.map((pair, pairIdx) => {
                        const renderPolaroid = (item: { day: any; idx: number }, colClass: string, tiltClass: string, tapeAlt: boolean) => {
                            const { day, idx } = item;
                            const dayNum = String(idx + 1).padStart(2, '0');
                            const dateBadge = day.date ? formatDate(day.date) : `Day ${dayNum}`;
                            const dayLoc = formatTitleCase(day.areaFocus || day.location || day.title || `Day ${dayNum}`);
                            const dayImg = getDayImage(day);

                            const matchingHotel = hotels.find((h) => getValidDayNumbers(h.dayIndex, h.dayIndices).includes(idx));
                            const stayName = day.stay?.name || day.accommodation || matchingHotel?.name || '';
                            const mealsObj = day.meals || {};
                            const mealsArr: string[] = [];
                            if (typeof day.meals === 'string' && day.meals.trim()) {
                                mealsArr.push(day.meals.trim());
                            } else {
                                if (mealsObj.breakfast || day.mealPlan?.toLowerCase().includes('b')) mealsArr.push('B');
                                if (mealsObj.lunch || day.mealPlan?.toLowerCase().includes('l')) mealsArr.push('L');
                                if (mealsObj.dinner || day.mealPlan?.toLowerCase().includes('d')) mealsArr.push('D');
                            }
                            const mealsSummary = mealsArr.length > 0 ? `${mealsArr.join(' / ')} Included` : '';

                            const timelineSteps = Array.isArray(day.timeline) && day.timeline.length > 0 ? day.timeline : null;
                            const activities = timelineSteps
                                ? timelineSteps.map((step: any) => ({
                                    time: step.time || '',
                                    text: step.details || step.activityTitle || step.title || (typeof step === 'string' ? step : ''),
                                }))
                                : parseList(day.activities).map((actStr) => ({ time: '', text: actStr }));

                            const leadTime = showTimestamps !== false && activities[0]?.time ? activities[0].time : '';

                            return (
                                <article
                                    key={`j-day-${idx}`}
                                    data-pdf-section={`day-${idx}`}
                                    className={`j-polaroid ${tiltClass}`}
                                    style={{ gridColumn: colClass }}
                                >
                                    <div className={`j-washi ${tapeAlt ? 'alt' : ''}`} />
                                    {dayImg ? (
                                        <div className="j-photo-frame">
                                            <img src={dayImg} alt={dayLoc} crossOrigin="anonymous" />
                                            <span className="j-date-badge">{dateBadge}</span>
                                        </div>
                                    ) : (
                                        <div
                                            className="j-photo-frame"
                                            style={{
                                                background: '#f6ecd7',
                                                border: '1px dashed var(--kraft-dark)',
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                height: '84px',
                                            }}
                                        >
                                            <span className="j-hand" style={{ fontSize: '20px', color: 'var(--ink-soft)' }}>
                                                Day {dayNum} • {dayLoc}
                                            </span>
                                            <span className="j-date-badge">{dateBadge}</span>
                                        </div>
                                    )}

                                    <div style={{ paddingTop: '10px', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                                        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '8px' }}>
                                            <h3 data-field={`days[${idx}].location`} className="j-hand" style={{ fontWeight: 700, fontSize: '22px', lineHeight: 1.1, color: 'var(--ink)', margin: 0 }}>
                                                Day {dayNum} · {dayLoc}
                                            </h3>
                                            {leadTime && (
                                                <span className="j-mono" style={{ fontSize: '10px', color: 'var(--stamp)', fontWeight: 600, flexShrink: 0, whiteSpace: 'nowrap' }}>
                                                    {leadTime}
                                                </span>
                                            )}
                                        </div>

                                        {activities.length > 0 && (
                                            <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                                {activities.slice(0, 3).map((act: { time: string; text: string }, aIdx: number) => (
                                                    <p
                                                        key={aIdx}
                                                        data-field={`days[${idx}].activities[${aIdx}]`}
                                                        style={{ fontSize: '11px', color: 'var(--ink-soft)', lineHeight: 1.38, margin: 0 }}
                                                    >
                                                        {aIdx > 0 && showTimestamps !== false && act.time ? (
                                                            <strong className="j-mono" style={{ fontSize: '9.5px', color: 'var(--stamp)', marginRight: '4px' }}>
                                                                {act.time}
                                                            </strong>
                                                        ) : null}
                                                        {renderActivityText(act.text)}
                                                    </p>
                                                ))}
                                            </div>
                                        )}

                                        {(stayName || mealsSummary || activities.length > 0) && (
                                            <div
                                                className="j-mono"
                                                style={{
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'space-between',
                                                    paddingTop: '5px',
                                                    marginTop: '2px',
                                                    borderTop: '1px dashed #e2d2b5',
                                                    fontSize: '9px',
                                                    color: 'var(--ink-soft)',
                                                    gap: '6px',
                                                }}
                                            >
                                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                    {[stayName, mealsSummary].filter(Boolean).join(' • ') || `Day ${dayNum}`}
                                                </span>
                                                <span style={{ fontWeight: 600, color: 'var(--teal)', flexShrink: 0 }}>
                                                    {activities.length} {activities.length === 1 ? 'activity' : 'activities'}
                                                </span>
                                            </div>
                                        )}
                                    </div>
                                </article>
                            );
                        };

                        return (
                            <React.Fragment key={`pair-${pairIdx}`}>
                                {pairIdx > 0 && (
                                    <div style={{ display: 'flex', justifyContent: 'center', margin: '-6px 0' }}>
                                        <svg viewBox="0 0 260 36" width="240" height="34" fill="none" stroke="#5c4f42" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                            <path d="M220 4 C 180 26, 80 12, 42 28" strokeDasharray="4 3" />
                                            <path d="M40 19 L 40 30 L 51 28" />
                                        </svg>
                                    </div>
                                )}

                                {pair.length === 2 ? (
                                    <div className="j-polaroid-row">
                                        {renderPolaroid(pair[0], 'span 5 / span 5', 'tilt-left', false)}

                                        <div style={{ gridColumn: 'span 2 / span 2', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                                            <svg viewBox="0 0 90 40" width="76" height="36" fill="none" stroke="#5c4f42" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                                <path d={pairIdx % 2 === 0 ? 'M6 24 C 28 8, 56 8, 78 20' : 'M6 18 C 30 30, 56 28, 78 16'} strokeDasharray="4 3" />
                                                <path d={pairIdx % 2 === 0 ? 'M70 14 L 80 21 L 69 26' : 'M69 13 L 80 15 L 73 24'} />
                                            </svg>
                                        </div>

                                        {renderPolaroid(pair[1], 'span 5 / span 5', 'tilt-right', true)}
                                    </div>
                                ) : (
                                    <div className="j-polaroid-row">
                                        <div style={{ gridColumn: 'span 3 / span 3' }} />
                                        {renderPolaroid(pair[0], 'span 6 / span 6', 'tilt-left', false)}
                                        <div style={{ gridColumn: 'span 3 / span 3' }} />
                                    </div>
                                )}
                            </React.Fragment>
                        );
                    })}
                </section>
            )}

            {/* ── FLIGHTS & TRANSFERS ── */}
            {hasTransit && (
                <section data-pdf-section="logistics" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
                        <h2 className="j-hand" style={{ fontWeight: 700, fontSize: '30px', color: 'var(--ink)', margin: 0 }}>
                            Flights &amp; Transfers
                        </h2>
                        <span className="j-mono" style={{ fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.12em', color: 'var(--ink-soft)' }}>
                            {totalPax} {totalPax === 1 ? 'Traveler' : 'Travelers'}
                        </span>
                    </div>

                    <div className="j-ticket-stub">
                        <span className="j-ticket-notch-l" />
                        <span className="j-ticket-notch-r" />

                        {/* Main Flight & Ground Area */}
                        <div style={{ gridColumn: 'span 8 / span 8', padding: '18px 20px 18px 28px', display: 'flex', flexDirection: 'column', gap: '14px', borderRight: '2px dashed var(--kraft-dark)' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid #e5d7bd', paddingBottom: '8px' }}>
                                <span className="j-mono" style={{ fontSize: '10px', fontWeight: 700, letterSpacing: '0.18em', textTransform: 'uppercase', color: 'var(--teal)' }}>
                                    {flightCards.length > 0 ? `FLIGHT DETAILS • ${totalPax} PAX` : `TRANSFER DETAILS • ${totalPax} PAX`}
                                </span>
                                <span className="j-mono" style={{ fontSize: '10px', color: 'var(--ink-soft)' }}>
                                    {flightCards.length > 0 ? `${flightCards.length} ${flightCards.length === 1 ? 'LEG' : 'LEGS'}` : 'CONFIRMED'}
                                </span>
                            </div>

                            {flightCards.length > 0 && (
                                <div style={{ display: 'grid', gridTemplateColumns: flightCards.length === 1 ? '1fr' : 'repeat(2, minmax(0, 1fr))', gap: '12px' }}>
                                    {flightCards.map((fc, idx) => (
                                        <div key={idx} style={{ background: 'rgba(246, 238, 219, 0.7)', borderRadius: '4px', padding: '11px 12px', border: '1px solid #e2d2b5' }}>
                                            <div className="j-mono" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '10px' }}>
                                                <span style={{ fontWeight: 700, textTransform: 'uppercase', color: fc.isReturn ? 'var(--teal)' : 'var(--stamp)' }}>
                                                    {fc.tag}
                                                </span>
                                                <span style={{ fontWeight: 600, color: 'var(--ink)' }}>{fc.flightCode}</span>
                                            </div>
                                            <div className="j-mono" style={{ fontWeight: 700, fontSize: '17px', color: 'var(--ink)', marginTop: '4px' }}>
                                                {fc.fromCode} ➔ {fc.toCode}
                                            </div>
                                            {(fc.timing || fc.duration) && (
                                                <div className="j-mono" style={{ fontSize: '10.5px', color: 'var(--ink-soft)', marginTop: '2px' }}>
                                                    {[fc.timing, fc.duration].filter(Boolean).join(' ')}
                                                </div>
                                            )}
                                            {fc.carrierDetail && (
                                                <div style={{ fontSize: '10px', color: 'var(--ink-soft)', marginTop: '3px' }}>
                                                    {fc.carrierDetail}
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}

                            {(cabs.length > 0 || buses.length > 0) && (
                                <div
                                    style={{
                                        display: 'grid',
                                        gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
                                        gap: '10px',
                                        fontSize: '10.5px',
                                        color: 'var(--ink-soft)',
                                        paddingTop: '8px',
                                        borderTop: flightCards.length > 0 ? '1px solid #e5d7bd' : 'none',
                                    }}
                                >
                                    {cabs.map((c, idx) => {
                                        const cDays = getValidDayNumbers(c.dayIndex, c.dayIndices);
                                        const daySpan = formatDaySpan(cDays);
                                        return (
                                            <div key={`j-cab-${c.id || idx}`}>
                                                <strong style={{ color: 'var(--ink)' }}>Ground:</strong> {c.vehicleType || 'Private Cab'}
                                                {daySpan ? ` (${daySpan})` : ''}
                                                <br />
                                                <span className="j-mono" style={{ fontSize: '9.5px' }}>
                                                    {[c.route, c.driverName ? `Driver: ${c.driverName}` : '', c.pickupTime ? `Pickup ${c.pickupTime}` : '']
                                                        .filter(Boolean)
                                                        .join(' • ')}
                                                </span>
                                            </div>
                                        );
                                    })}
                                    {buses.map((b, idx) => {
                                        const bDays = getValidDayNumbers(b.dayIndex, b.dayIndices);
                                        const daySpan = formatDaySpan(bDays);
                                        return (
                                            <div key={`j-bus-${b.id || idx}`}>
                                                <strong style={{ color: 'var(--ink)' }}>Coach/Boat:</strong> {b.busType || 'Coach'}
                                                {daySpan ? ` (${daySpan})` : ''}
                                                <br />
                                                <span className="j-mono" style={{ fontSize: '9.5px' }}>
                                                    {[b.route, b.reportingTime ? `Report: ${b.reportingTime}` : '', b.departureTime ? `Dep: ${b.departureTime}` : '']
                                                        .filter(Boolean)
                                                        .join(' • ')}
                                                </span>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        {/* Summary Panel */}
                        <div style={{ gridColumn: 'span 4 / span 4', background: '#f7efde', padding: '18px 22px 18px 18px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '12px' }}>
                            <div>
                                <span className="j-mono" style={{ fontSize: '9px', fontWeight: 700, letterSpacing: '0.18em', textTransform: 'uppercase', color: 'var(--ink-soft)' }}>
                                    BOOKING SUMMARY
                                </span>
                                <h3 className="j-hand" style={{ fontWeight: 700, fontSize: '23px', color: 'var(--ink)', lineHeight: 1.15, margin: '4px 0 0 0' }}>
                                    {primaryDest} Trip
                                </h3>
                                {allPnrs.length > 0 && (
                                    <p className="j-mono" style={{ fontSize: '10.5px', color: 'var(--ink-soft)', margin: '4px 0 0 0', wordBreak: 'break-word' }}>
                                        REF: {allPnrs.slice(0, 3).join(' / ')}
                                    </p>
                                )}
                            </div>
                            <div className="j-mono" style={{ borderTop: '1px dashed var(--kraft-dark)', paddingTop: '10px', display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '10px', color: 'var(--ink)' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                    <span>PAX:</span>
                                    <span style={{ fontWeight: 600 }}>{String(totalPax).padStart(2, '0')} TRAVELERS</span>
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                    <span>STAYS:</span>
                                    <span style={{ fontWeight: 600 }}>{totalHotelNights} NIGHTS</span>
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                    <span>STATUS:</span>
                                    <span style={{ fontWeight: 600, color: 'var(--teal)' }}>CONFIRMED</span>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>
            )}

            {/* ── ACCOMMODATIONS ── */}
            {hasHotels && (
                <section data-pdf-section="accommodations" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
                        <h2 className="j-hand" style={{ fontWeight: 700, fontSize: '30px', color: 'var(--ink)', margin: 0 }}>
                            Accommodations
                        </h2>
                        <span className="j-mono" style={{ fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.12em', color: 'var(--ink-soft)' }}>
                            {groupedHotels.length} {groupedHotels.length === 1 ? 'Property' : 'Properties'} • {totalHotelNights}{' '}
                            {totalHotelNights === 1 ? 'Night' : 'Nights'}
                        </span>
                    </div>

                    <div className={`j-postcard-grid ${groupedHotels.length === 1 ? 'is-single' : ''}`}>
                        {groupedHotels.map((h, i) => {
                            const validImages = extractHotelImageUrls(h);
                            const mainImg = validImages[0] || '';
                            const stayDays = Array.from(
                                new Set((h.stays || []).map((s) => s.dayIndex).filter((d) => d >= 0))
                            ).sort((a, b) => a - b);
                            const stayNights = sumStayNights(h.stays, h.nights);
                            const dayLabel = formatDaySpan(stayDays) || `Stay ${i + 1}`;
                            const isTealStamp = i % 2 === 1;
                            const stampAccent = isTealStamp ? 'var(--teal)' : 'var(--stamp)';
                            const shortPlace = (h.address || primaryDest).split(',')[0].trim().toUpperCase().slice(0, 10);

                            return (
                                <article
                                    key={`j-h-${h.id || i}`}
                                    className={`j-postcard ${i % 2 === 0 ? 'tilt-l' : 'tilt-r'}`}
                                >
                                    <div
                                        className="j-washi-teal"
                                        style={
                                            i % 2 === 0
                                                ? { left: '24px', transform: 'rotate(-3deg)' }
                                                : { right: '24px', transform: 'rotate(3deg)' }
                                        }
                                    />

                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(12, minmax(0, 1fr))', gap: '12px' }}>
                                        <div style={{ gridColumn: 'span 7 / span 7', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                            {mainImg ? (
                                                isHtmlEditor ? (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setLightbox({
                                                                images: validImages,
                                                                index: 0,
                                                                title: h.name || 'Accommodation',
                                                            })
                                                        }
                                                        style={{ border: 'none', padding: 0, background: 'transparent', cursor: 'pointer', position: 'relative' }}
                                                    >
                                                        <img
                                                            src={mainImg}
                                                            alt={h.name || 'Hotel'}
                                                            crossOrigin="anonymous"
                                                            style={{ width: '100%', height: '112px', objectFit: 'cover', borderRadius: '2px', border: '1px solid #e2d2b5', display: 'block' }}
                                                        />
                                                        {validImages.length > 1 && (
                                                            <span
                                                                className="j-mono"
                                                                style={{
                                                                    position: 'absolute',
                                                                    bottom: '5px',
                                                                    right: '5px',
                                                                    background: 'rgba(43,36,29,0.8)',
                                                                    color: '#ffffff',
                                                                    fontSize: '8.5px',
                                                                    padding: '2px 5px',
                                                                    borderRadius: '2px',
                                                                }}
                                                            >
                                                                +{validImages.length - 1} photos
                                                            </span>
                                                        )}
                                                    </button>
                                                ) : (
                                                    <img
                                                        src={mainImg}
                                                        alt={h.name || 'Hotel'}
                                                        crossOrigin="anonymous"
                                                        style={{ width: '100%', height: '112px', objectFit: 'cover', borderRadius: '2px', border: '1px solid #e2d2b5', display: 'block' }}
                                                    />
                                                )
                                            ) : (
                                                <div
                                                    style={{
                                                        width: '100%',
                                                        height: '112px',
                                                        background: '#f6ecd7',
                                                        border: '1px dashed var(--kraft-dark)',
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        justifyContent: 'center',
                                                        color: 'var(--ink-soft)',
                                                    }}
                                                >
                                                    <StitchIcon name="hotel" size={24} color="#5c4f42" />
                                                </div>
                                            )}
                                            <span className="j-hand" style={{ fontSize: '15px', color: 'var(--ink-soft)', lineHeight: 1.1 }}>
                                                &ldquo;{stayNights} {stayNights === 1 ? 'night' : 'nights'} in {shortPlace.toLowerCase()}&rdquo;
                                            </span>
                                        </div>

                                        <div style={{ gridColumn: 'span 5 / span 5', borderLeft: '1px dashed var(--kraft-dark)', paddingLeft: '10px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '8px' }}>
                                            <div
                                                style={{
                                                    alignSelf: 'flex-end',
                                                    width: '48px',
                                                    height: '50px',
                                                    border: `2px dotted ${stampAccent}`,
                                                    background: isTealStamp ? '#eff7f5' : '#fbf3e4',
                                                    display: 'flex',
                                                    flexDirection: 'column',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    textAlign: 'center',
                                                    padding: '2px',
                                                }}
                                            >
                                                <span className="j-mono" style={{ fontSize: '6.5px', fontWeight: 700, color: stampAccent, lineHeight: 1.1 }}>
                                                    {shortPlace}
                                                </span>
                                                <span className="j-hand" style={{ fontSize: '13px', fontWeight: 700, color: stampAccent, lineHeight: 1 }}>
                                                    {stayNights}N
                                                </span>
                                                <span className="j-mono" style={{ fontSize: '6px', color: 'var(--ink-soft)' }}>STAY</span>
                                            </div>

                                            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                                                <div className="j-mono" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px', fontSize: '9px', fontWeight: 700 }}>
                                                    <span style={{ color: stampAccent, textTransform: 'uppercase' }}>{dayLabel}</span>
                                                    {typeof h.starRating === 'number' && h.starRating > 0 && (
                                                        <span style={{ color: 'var(--stamp)' }}>{h.starRating} ★</span>
                                                    )}
                                                </div>
                                                <h3 className="j-hand" style={{ fontWeight: 700, fontSize: '20px', color: 'var(--ink)', lineHeight: 1.1, margin: 0 }}>
                                                    {h.name || 'Hotel Stay'}
                                                </h3>
                                                {h.address && (
                                                    <span className="j-mono" style={{ fontSize: '8.5px', color: 'var(--ink-soft)' }}>{h.address}</span>
                                                )}
                                                {(h as any).roomType && (
                                                    <p style={{ fontSize: '10px', color: 'var(--ink-soft)', lineHeight: 1.3, margin: '2px 0 0 0' }}>
                                                        {(h as any).roomType}
                                                    </p>
                                                )}
                                                <span className="j-mono" style={{ fontSize: '9px', color: 'var(--ink)', paddingTop: '4px' }}>
                                                    IN {h.checkIn || '14:00'} • OUT {h.checkOut || '12:00'}
                                                </span>
                                                {h.bookingRef && (
                                                    <span className="j-mono" style={{ fontSize: '8.5px', color: 'var(--stamp)' }}>
                                                        REF: {h.bookingRef}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                </section>
            )}

            {/* ── INCLUSIONS & EXCLUSIONS ── */}
            {(inclusionsList.length > 0 || exclusionsList.length > 0) && (
                <section data-pdf-section="inclusions" className="j-inc-box">
                    <div className="j-washi" style={{ left: '40px', transform: 'rotate(-1deg)' }} />
                    <div className="j-washi" style={{ left: 'auto', right: '40px', transform: 'rotate(1deg)' }} />

                    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: '12px', borderBottom: '1px dashed var(--kraft-dark)', paddingBottom: '8px' }}>
                        <h2 className="j-hand" style={{ fontWeight: 700, fontSize: '30px', color: 'var(--ink)', margin: 0 }}>
                            Inclusions &amp; Exclusions
                        </h2>
                        <span className="j-mono" style={{ fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.12em', color: 'var(--ink-soft)' }}>
                            {totalPax} {totalPax === 1 ? 'Traveler' : 'Travelers'}
                        </span>
                    </div>

                    <div
                        style={{
                            display: 'grid',
                            gridTemplateColumns: inclusionsList.length > 0 && exclusionsList.length > 0 ? 'repeat(2, minmax(0, 1fr))' : '1fr',
                            gap: '22px',
                            fontSize: '11px',
                            color: 'var(--ink-soft)',
                        }}
                    >
                        {inclusionsList.length > 0 && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                <span className="j-mono" style={{ fontSize: '10px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.14em', color: 'var(--teal)' }}>
                                    Included in Package
                                </span>
                                <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                    {inclusionsList.map((inc, i) => (
                                        <li key={i} data-field={`inclusions[${i}]`} style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', lineHeight: 1.5 }}>
                                            <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', height: '16px', flexShrink: 0 }}>
                                                <JournalIcon.Check />
                                            </span>
                                            <span style={{ flex: 1, minWidth: 0 }}>{renderFormattedText(inc)}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}

                        {exclusionsList.length > 0 && (
                            <div
                                style={{
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: '6px',
                                    borderLeft: inclusionsList.length > 0 ? '1px dashed var(--kraft-dark)' : 'none',
                                    paddingLeft: inclusionsList.length > 0 ? '20px' : '0',
                                }}
                            >
                                <span className="j-mono" style={{ fontSize: '10px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.14em', color: 'var(--stamp)' }}>
                                    Not Included
                                </span>
                                <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                    {exclusionsList.map((exc, i) => (
                                        <li key={i} data-field={`exclusions[${i}]`} style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', lineHeight: 1.5 }}>
                                            <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', height: '16px', flexShrink: 0 }}>
                                                <JournalIcon.Minus />
                                            </span>
                                            <span style={{ flex: 1, minWidth: 0 }}>{renderFormattedText(exc)}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}
                    </div>
                </section>
            )}

            {/* ── PACKAGE INVOICE & PAYMENT SCHEDULE ── */}
            <section data-pdf-section="pricing" className="j-notebook">
                <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', borderBottom: '1px solid #b9cde0', paddingBottom: '8px', flexWrap: 'wrap', gap: '8px' }}>
                    <div>
                        <span className="j-mono" style={{ fontSize: '10px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.14em', color: 'var(--teal)' }}>
                            Pricing &amp; Payment{bookingRef ? ` • ${bookingRef}` : ''}
                        </span>
                        <h2 className="j-hand" style={{ fontWeight: 700, fontSize: '30px', color: 'var(--ink)', lineHeight: 1, margin: '2px 0 0 0' }}>
                            Package Invoice &amp; Payment Schedule
                        </h2>
                    </div>
                    <span className="j-mono" style={{ fontSize: '11px', fontWeight: 600, color: 'var(--ink-soft)' }}>
                        GROUP OF {totalPax} • {currency}
                    </span>
                </div>

                {/* Invoice Table */}
                <table className="j-table">
                    <thead>
                        <tr className="j-mono" style={{ borderBottom: '2px solid #b9cde0', fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--ink-soft)' }}>
                            <th style={{ padding: '6px 0' }}>Item Description</th>
                            <th style={{ padding: '6px 0', textAlign: 'right' }}>Per Person</th>
                            <th style={{ padding: '6px 0', textAlign: 'right' }}>Group ({totalPax} Pax)</th>
                        </tr>
                    </thead>
                    <tbody style={{ fontSize: '12px' }}>
                        {pricing?.manualOptions && pricing.manualOptions.length > 0 ? (
                            pricing.manualOptions.map((item: any, idx: number) => {
                                const { amount } = calcItemClientPrice(item, totalPax, pricing);
                                const perPax = totalPax > 0 ? amount / totalPax : amount;
                                return (
                                    <tr key={item.id || idx} style={{ borderBottom: '1px solid #d8e5f2' }}>
                                        <td style={{ padding: '6px 0', fontWeight: 500, color: 'var(--ink)' }}>{item.name}</td>
                                        <td className="j-mono" style={{ padding: '6px 0', textAlign: 'right' }}>
                                            {formatCurrency(perPax, currency)}
                                        </td>
                                        <td className="j-mono" style={{ padding: '6px 0', textAlign: 'right', fontWeight: 600 }}>
                                            {formatCurrency(amount, currency)}
                                        </td>
                                    </tr>
                                );
                            })
                        ) : (
                            <tr style={{ borderBottom: '1px solid #d8e5f2' }}>
                                <td style={{ padding: '6px 0', fontWeight: 500, color: 'var(--ink)' }}>
                                    {title || (itinerary as any)?.tripTitle || (itinerary as any)?.title || 'Curated Tour Package'} ({totalDays}D / {totalNights}N)
                                </td>
                                <td className="j-mono" style={{ padding: '6px 0', textAlign: 'right' }}>
                                    {formatCurrency(totalPax > 0 ? costWithMarkup / totalPax : costWithMarkup, currency)}
                                </td>
                                <td className="j-mono" style={{ padding: '6px 0', textAlign: 'right', fontWeight: 600 }}>
                                    {formatCurrency(costWithMarkup, currency)}
                                </td>
                            </tr>
                        )}

                        <tr style={{ background: 'rgba(244, 248, 252, 0.75)', borderBottom: '1px solid #d8e5f2' }}>
                            <td style={{ padding: '6px 0', fontWeight: 600, color: 'var(--ink)' }}>Subtotal (Excl. Taxes / GST)</td>
                            <td className="j-mono" style={{ padding: '6px 0', textAlign: 'right', fontWeight: 500 }}>
                                {formatCurrency(totalPax > 0 ? costWithMarkup / totalPax : costWithMarkup, currency)}
                            </td>
                            <td className="j-mono" style={{ padding: '6px 0', textAlign: 'right', fontWeight: 600 }}>
                                {formatCurrency(costWithMarkup, currency)}
                            </td>
                        </tr>

                        {(taxAmount > 0 || taxRate > 0) && (
                            <tr style={{ borderBottom: '1px solid #d8e5f2' }}>
                                <td style={{ padding: '6px 0', fontWeight: 600, color: 'var(--stamp)' }}>
                                    Taxes &amp; GST{taxRate > 0 ? ` (${taxRate}%)` : ''}
                                </td>
                                <td className="j-mono" style={{ padding: '6px 0', textAlign: 'right', color: 'var(--stamp)' }}>
                                    {formatCurrency(totalPax > 0 ? taxAmount / totalPax : taxAmount, currency)}
                                </td>
                                <td className="j-mono" style={{ padding: '6px 0', textAlign: 'right', fontWeight: 600, color: 'var(--stamp)' }}>
                                    {formatCurrency(taxAmount, currency)}
                                </td>
                            </tr>
                        )}

                        <tr style={{ borderTop: '2px solid var(--ink)', background: '#eef5f3' }}>
                            <td style={{ padding: '8px 4px', fontWeight: 700, color: 'var(--ink)' }}>
                                Total Package Investment (Incl. Taxes)
                            </td>
                            <td className="j-mono" style={{ padding: '8px 4px', textAlign: 'right', fontWeight: 700, color: 'var(--teal)' }}>
                                {formatCurrency(totalPax > 0 ? displayFinalTotal / totalPax : displayFinalTotal, currency)}
                            </td>
                            <td className="j-mono" style={{ padding: '8px 4px', textAlign: 'right', fontWeight: 700, fontSize: '14px', color: 'var(--teal)' }}>
                                {formatCurrency(displayFinalTotal, currency)}
                            </td>
                        </tr>
                    </tbody>
                </table>

                {/* Payment Milestones */}
                {milestones.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <h3 className="j-hand" style={{ fontWeight: 700, fontSize: '23px', color: 'var(--ink)', margin: 0 }}>
                                Payment Milestones
                            </h3>
                            <span className="j-mono" style={{ fontSize: '10px', color: 'var(--ink-soft)' }}>
                                {milestones.length} {milestones.length === 1 ? 'INSTALLMENT' : 'INSTALLMENTS'}
                            </span>
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(3, milestones.length)}, minmax(0, 1fr))`, gap: '10px' }}>
                            {milestones.map((m: any, idx: number) => {
                                const mAmount =
                                    typeof m.amount === 'number'
                                        ? m.amount
                                        : typeof m.percentage === 'number'
                                            ? (displayFinalTotal * m.percentage) / 100
                                            : 0;
                                const badgeText = m.status || (idx === 0 ? 'PAID' : idx === 1 ? 'DUE' : 'LATER');
                                const badgeUpper = String(badgeText).toUpperCase();
                                const isPaid = badgeUpper === 'PAID';
                                const isDue = badgeUpper === 'DUE' || badgeUpper === 'SCHEDULED';
                                const accent = isPaid ? 'var(--teal)' : isDue ? 'var(--stamp)' : 'var(--ink-soft)';

                                return (
                                    <div
                                        key={m.id || idx}
                                        style={{
                                            background: 'rgba(255,255,255,0.92)',
                                            border: '1px solid #b9cde0',
                                            borderRadius: '2px',
                                            padding: '10px',
                                            display: 'flex',
                                            flexDirection: 'column',
                                            gap: '3px',
                                        }}
                                    >
                                        <div className="j-mono" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '9.5px' }}>
                                            <span style={{ fontWeight: 700, color: accent }}>
                                                {idx + 1}. {(m.name || 'Installment').toUpperCase()}
                                                {typeof m.percentage === 'number' ? ` (${m.percentage}%)` : ''}
                                            </span>
                                            <span
                                                style={{
                                                    padding: '1px 6px',
                                                    borderRadius: '2px',
                                                    fontSize: '8.5px',
                                                    fontWeight: 700,
                                                    background: isPaid
                                                        ? 'rgba(47, 111, 104, 0.12)'
                                                        : isDue
                                                            ? 'rgba(200, 62, 55, 0.12)'
                                                            : 'rgba(92, 79, 66, 0.12)',
                                                    color: accent,
                                                }}
                                            >
                                                {badgeUpper}
                                            </span>
                                        </div>
                                        <span className="j-mono" style={{ fontWeight: 700, fontSize: '14px', color: 'var(--ink)' }}>
                                            {typeof mAmount === 'number' ? formatCurrency(mAmount, currency) : String(mAmount)}
                                        </span>
                                        <span style={{ fontSize: '10px', color: 'var(--ink-soft)' }}>
                                            {m.dueDate || m.date || 'Upon Confirmation'}
                                        </span>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}

                {/* Policies Row */}
                {policyColumns.length > 0 && (
                    <div
                        data-pdf-section="terms"
                        style={{
                            display: 'grid',
                            gridTemplateColumns: `repeat(${policyColumns.length}, minmax(0, 1fr))`,
                            gap: '14px',
                            paddingTop: '10px',
                            borderTop: '1px solid #b9cde0',
                            fontSize: '10px',
                            color: 'var(--ink-soft)',
                            lineHeight: 1.45,
                        }}
                    >
                        {paymentMethodsList.length > 0 && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                <span className="j-mono" style={{ fontSize: '9px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--teal)' }}>
                                    Payment Methods
                                </span>
                                {paymentMethodsList.map((pm, i) => (
                                    <p key={i} data-field={`conditions[${i}]`} style={{ margin: 0 }}>
                                        • {renderFormattedText(pm)}
                                    </p>
                                ))}
                            </div>
                        )}

                        {cancellationPolicyList.length > 0 && (
                            <div
                                style={{
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: '4px',
                                    borderLeft: paymentMethodsList.length > 0 ? '1px solid #d8e5f2' : 'none',
                                    paddingLeft: paymentMethodsList.length > 0 ? '12px' : '0',
                                }}
                            >
                                <span className="j-mono" style={{ fontSize: '9px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--stamp)' }}>
                                    Cancellation Policy
                                </span>
                                {cancellationPolicyList.map((cp, i) => (
                                    <p key={i} data-field={`cancellationPolicy[${i}]`} style={{ margin: 0 }}>
                                        • {renderFormattedText(cp)}
                                    </p>
                                ))}
                            </div>
                        )}

                        {termsAndConditionsList.length > 0 && (
                            <div
                                style={{
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: '4px',
                                    borderLeft: (paymentMethodsList.length > 0 || cancellationPolicyList.length > 0) ? '1px solid #d8e5f2' : 'none',
                                    paddingLeft: (paymentMethodsList.length > 0 || cancellationPolicyList.length > 0) ? '12px' : '0',
                                }}
                            >
                                <span className="j-mono" style={{ fontSize: '9px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--ink)' }}>
                                    Terms &amp; Conditions
                                </span>
                                {termsAndConditionsList.map((tc, i) => (
                                    <p key={i} data-field={`terms[${i}]`} style={{ margin: 0 }}>
                                        • {renderFormattedText(tc)}
                                    </p>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </section>

            {/* ── JOURNAL FOOTER ── */}
            <footer data-pdf-section="footer" className="j-footer">
                {footerCards.length > 0 && (
                    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${footerCards.length}, minmax(0, 1fr))`, gap: '12px' }}>
                        {footerCards.includes('bank') && (() => {
                            const bankRows: { label: string; value: string; mono?: boolean }[] = [
                                ...(bankDetailsObj.bankName ? [{ label: 'Bank', value: bankDetailsObj.bankName }] : []),
                                ...(bankDetailsObj.branch ? [{ label: 'Branch', value: bankDetailsObj.branch }] : []),
                                ...(bankDetailsObj.accountName ? [{ label: 'Account Name', value: bankDetailsObj.accountName }] : []),
                                ...(bankDetailsObj.accountNumber ? [{ label: 'Account No.', value: bankDetailsObj.accountNumber, mono: true }] : []),
                                ...(bankDetailsObj.ifscCode ? [{ label: 'IFSC', value: bankDetailsObj.ifscCode, mono: true }] : []),
                                ...(bankDetailsObj.swiftCode ? [{ label: 'SWIFT', value: bankDetailsObj.swiftCode, mono: true }] : []),
                                ...(bankDetailsObj.iban ? [{ label: 'IBAN', value: bankDetailsObj.iban, mono: true }] : []),
                                ...(bankDetailsObj.sortCode ? [{ label: 'Sort Code', value: bankDetailsObj.sortCode, mono: true }] : []),
                                ...bankDetailsObj.extraRows.map((r) => ({ label: r.k, value: r.v })),
                            ];
                            return (
                                <div style={{ background: '#fcf7ec', border: '1px solid #d6c29b', borderRadius: '2px', padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                    <span className="j-mono" style={{ fontSize: '9.5px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--teal)', paddingBottom: '5px', borderBottom: '1px solid #e2d2b5' }}>
                                        Bank Remittance
                                    </span>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                                        {bankRows.map((row, rIdx) => (
                                            <div
                                                key={rIdx}
                                                style={{
                                                    display: 'flex',
                                                    alignItems: 'baseline',
                                                    justifyContent: 'space-between',
                                                    gap: '10px',
                                                    paddingBottom: rIdx === bankRows.length - 1 ? 0 : '4px',
                                                    borderBottom: rIdx === bankRows.length - 1 ? 'none' : '1px dashed #e2d2b5',
                                                }}
                                            >
                                                <span className="j-mono" style={{ fontSize: '8.5px', textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--ink-soft)', flexShrink: 0 }}>
                                                    {row.label}
                                                </span>
                                                <span
                                                    className={row.mono ? 'j-mono' : undefined}
                                                    style={{
                                                        fontSize: row.mono ? '9.5px' : '10.5px',
                                                        fontWeight: row.label === 'Account No.' || row.label === 'Bank' ? 700 : 600,
                                                        color: 'var(--ink)',
                                                        textAlign: 'right',
                                                        wordBreak: 'break-word',
                                                    }}
                                                >
                                                    {row.value}
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            );
                        })()}

                        {footerCards.includes('gst') && (
                            <div style={{ background: '#fcf7ec', border: '1px solid #d6c29b', borderRadius: '2px', padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                <span className="j-mono" style={{ fontSize: '9.5px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--stamp)', paddingBottom: '5px', borderBottom: '1px solid #e2d2b5' }}>
                                    Tax &amp; GSTIN
                                </span>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                                    {bankDetailsObj.gstin && (
                                        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '10px', paddingBottom: bankDetailsObj.pan ? '4px' : 0, borderBottom: bankDetailsObj.pan ? '1px dashed #e2d2b5' : 'none' }}>
                                            <span className="j-mono" style={{ fontSize: '8.5px', textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--ink-soft)' }}>GSTIN</span>
                                            <span className="j-mono" style={{ fontWeight: 700, fontSize: '9.5px', color: 'var(--ink)', textAlign: 'right' }}>{bankDetailsObj.gstin}</span>
                                        </div>
                                    )}
                                    {bankDetailsObj.pan && (
                                        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '10px' }}>
                                            <span className="j-mono" style={{ fontSize: '8.5px', textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--ink-soft)' }}>PAN</span>
                                            <span className="j-mono" style={{ fontWeight: 600, fontSize: '9.5px', color: 'var(--ink)', textAlign: 'right' }}>{bankDetailsObj.pan}</span>
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}

                        {footerCards.includes('upi') && (
                            <div style={{ background: '#fcf7ec', border: '1px solid #d6c29b', borderRadius: '2px', padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                <span className="j-mono" style={{ fontSize: '9.5px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--ink)', paddingBottom: '5px', borderBottom: '1px solid #e2d2b5' }}>
                                    Instant UPI
                                </span>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                                    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '10px', paddingBottom: '4px', borderBottom: '1px dashed #e2d2b5' }}>
                                        <span className="j-mono" style={{ fontSize: '8.5px', textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--ink-soft)' }}>Merchant</span>
                                        <span style={{ fontWeight: 600, fontSize: '10.5px', color: 'var(--ink)', textAlign: 'right' }}>{companyName}</span>
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '10px' }}>
                                        <span className="j-mono" style={{ fontSize: '8.5px', textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--ink-soft)' }}>UPI ID</span>
                                        <span className="j-mono" style={{ fontWeight: 700, fontSize: '9.5px', color: 'var(--ink)', textAlign: 'right', wordBreak: 'break-all' }}>{bankDetailsObj.upiId}</span>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                )}

                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px', paddingTop: '4px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        {(logoUrl || companyName) && (
                            <AgencyLogoPlaque
                                theme="journal"
                                logoUrl={logoUrl}
                                companyName={companyName}
                                accentColor={agent.primaryColor}
                                maxHeight={26}
                                maxWidth={96}
                                monogramSize={24}
                                padding="4px 8px"
                            />
                        )}
                        <span data-field="agency.companyName" className="j-hand" style={{ fontWeight: 700, fontSize: '21px', color: 'var(--ink)' }}>
                            {companyName}
                        </span>
                        {consultantName && (
                            <>
                                <span>•</span>
                                <span>
                                    Agent: <strong data-field="agency.agentName" style={{ color: 'var(--ink)' }}>{consultantName}</strong>
                                </span>
                            </>
                        )}
                    </div>

                    <div className="j-mono" style={{ fontSize: '10px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '14px' }}>
                        {agentEmail && (
                            <span data-field="agency.email" style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                <JournalIcon.Mail />
                                {agentEmail}
                            </span>
                        )}
                        {agentPhone && (
                            <span data-field="agency.phone" style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                <JournalIcon.Phone />
                                {agentPhone}
                            </span>
                        )}
                        {agentWebsite && (
                            <span data-field="agency.website" style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                <JournalIcon.Globe />
                                {agentWebsite}
                            </span>
                        )}
                    </div>
                </div>

                <div className="j-mono" style={{ textAlign: 'center', fontSize: '9.5px', color: 'rgba(92, 79, 66, 0.8)', borderTop: '1px solid rgba(214, 194, 155, 0.7)', paddingTop: '8px' }}>
                    {companyName}
                </div>
            </footer>

            {isHtmlEditor && lightbox && lightbox.images.length > 0 && (
                <div
                    className="j-lightbox"
                    role="dialog"
                    aria-modal="true"
                    aria-label={lightbox.title}
                    onClick={() => setLightbox(null)}
                >
                    <div className="j-lightbox-inner" onClick={(e) => e.stopPropagation()}>
                        <img
                            src={lightbox.images[lightbox.index]}
                            alt={`${lightbox.title} photo ${lightbox.index + 1}`}
                            className="j-lightbox-img"
                            crossOrigin="anonymous"
                        />
                        <div className="j-lightbox-bar">
                            <span>
                                {lightbox.title} ({lightbox.index + 1} / {lightbox.images.length})
                            </span>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                {lightbox.images.length > 1 && (
                                    <>
                                        <button
                                            type="button"
                                            className="j-lightbox-btn"
                                            onClick={() =>
                                                setLightbox((prev) =>
                                                    prev ? { ...prev, index: (prev.index - 1 + prev.images.length) % prev.images.length } : null
                                                )
                                            }
                                        >
                                            Prev
                                        </button>
                                        <button
                                            type="button"
                                            className="j-lightbox-btn"
                                            onClick={() =>
                                                setLightbox((prev) =>
                                                    prev ? { ...prev, index: (prev.index + 1) % prev.images.length } : null
                                                )
                                            }
                                        >
                                            Next
                                        </button>
                                    </>
                                )}
                                <button
                                    type="button"
                                    className="j-lightbox-btn"
                                    onClick={() => setLightbox(null)}
                                    aria-label="Close photo viewer"
                                >
                                    <StitchIcon name="close" size={14} color="#2b241d" />
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};
