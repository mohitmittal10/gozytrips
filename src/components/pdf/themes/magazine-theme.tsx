"use client";

import React, { useState, useEffect } from 'react';
import type { ThemeProps } from './classic-theme';
import { DEFAULT_CURRENCY } from '@/types/pricing';
import { formatCurrency } from '@/lib/utils/currency';
import {
    getCoverImage,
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

const NUMBER_WORDS = [
    'Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
    'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen', 'Twenty',
];

const getInitials = (name?: string): string => {
    const cleaned = (name || 'WL').trim();
    const parts = cleaned.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
        return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return cleaned.substring(0, 2).toUpperCase();
};

const splitIntoEditorialColumns = (text: string): [string, string | null] => {
    const trimmed = text.trim();
    const paragraphs = trimmed.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
    if (paragraphs.length >= 2) {
        const mid = Math.ceil(paragraphs.length / 2);
        return [paragraphs.slice(0, mid).join('\n\n'), paragraphs.slice(mid).join('\n\n')];
    }
    if (trimmed.length > 220) {
        const sentences = trimmed.match(/[^.!?]+[.!?]+(?:\s|$)/g);
        if (sentences && sentences.length >= 2) {
            const mid = Math.ceil(sentences.length / 2);
            return [sentences.slice(0, mid).join(' ').trim(), sentences.slice(mid).join(' ').trim()];
        }
    }
    return [trimmed, null];
};

/** Outlined Fraunces numeral rendered via SVG so html2canvas renders crisp strokes identically to browser print. */
const OutlinedNumeral = ({ num }: { num: string }) => (
    <svg
        width="82"
        height="56"
        viewBox="0 0 82 56"
        aria-hidden="true"
        style={{ display: 'block', overflow: 'visible' }}
    >
        <text
            x="0"
            y="47"
            fontFamily="'Fraunces', Georgia, serif"
            fontWeight="800"
            fontSize="54"
            fill="none"
            stroke="#d4533b"
            strokeWidth="1.5"
            letterSpacing="-1"
        >
            {num}
        </text>
    </svg>
);

const MagIcon = {
    Check: () => <StitchIcon name="check" size={14} color="#2f5d50" />,
    Bed: () => <StitchIcon name="hotel" size={12} color="#d4533b" />,
    Utensils: () => <StitchIcon name="restaurant" size={12} color="#2f5d50" />,
    Plane: () => <StitchIcon name="flight" size={16} color="#2f5d50" />,
    Car: () => <StitchIcon name="directions_car" size={16} color="#1C1917" />,
    CheckCircle: () => <StitchIcon name="check_circle" size={16} color="#2f5d50" />,
    MinusCircle: () => <StitchIcon name="remove" size={16} color="#d4533b" />,
    Bank: () => <StitchIcon name="account_balance" size={16} color="#d4533b" />,
    ShieldCheck: () => <StitchIcon name="verified_user" size={16} color="#d4533b" />,
    Qr: () => <StitchIcon name="qr_code" size={16} color="#d4533b" />,
    Mail: () => <StitchIcon name="mail" size={15} color="#d4533b" />,
    Phone: () => <StitchIcon name="phone" size={15} color="#d4533b" />,
    Globe: () => <StitchIcon name="language" size={15} color="#d4533b" />,
};

export const MagazineTheme = ({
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
    const agentAddress =
        agencyOverrides.address ||
        agencySettings?.address ||
        agencySettings?.office_address ||
        (agent as any)?.address ||
        '';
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

    const paxShort = adultPax > 0 && childPax === 0 && infantPax === 0
        ? `${adultPax} ${adultPax === 1 ? 'ADULT' : 'ADULTS'}`
        : `${totalPax} ${totalPax === 1 ? 'TRAVELER' : 'TRAVELERS'}`;

    const coverImage = aboutPlace?.heroImageUrl || getCoverImage(itinerary) || '';

    // Corridor label (e.g. DEL ⇄ DPS)
    const f0Origin = flights.length > 0 ? parseAirportDisplay(flights[0]?.departureAirport).code : '';
    const f0Dest = flights.length > 0 ? parseAirportDisplay(flights[0]?.arrivalAirport).code : '';
    const lastDest =
        flights.length > 0
            ? parseAirportDisplay(
                flights[flights.length - 1]?.connectingArrivalAirport || flights[flights.length - 1]?.arrivalAirport
            ).code
            : '';
    const corridorLabel =
        flights.length > 1 && f0Origin && f0Dest && f0Origin === lastDest && f0Origin !== f0Dest
            ? `${f0Origin} ⇄ ${f0Dest}`
            : f0Origin && f0Dest && f0Origin !== f0Dest
                ? `${f0Origin} → ${f0Dest}`
                : '';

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
    const destinationsLabel = uniqueDestinations.slice(0, 4).join(' • ');

    // Count total scheduled activities
    const totalActivities = days.reduce((sum: number, d: any) => {
        if (Array.isArray(d.timeline) && d.timeline.length > 0) return sum + d.timeline.length;
        const parsedActs = parseList(d.activities);
        return sum + parsedActs.length;
    }, 0);

    // Date range for Brief Plan header
    const firstDate = days[0]?.date ? formatDate(days[0].date) : '';
    const lastDate = days.length > 1 && days[days.length - 1]?.date ? formatDate(days[days.length - 1].date) : '';
    const dateRangeLabel = firstDate && lastDate && firstDate !== lastDate ? `${firstDate} – ${lastDate}` : firstDate;

    // About Place resolution
    const aboutTitle = aboutPlace?.title || (destinationsLabel ? `Discover ${uniqueDestinations[0]}` : 'Highlights');
    const aboutDesc = aboutPlace?.description || (itinerary as any)?.overview || '';
    const [aboutCol1, aboutCol2] = splitIntoEditorialColumns(aboutDesc);
    const aboutHighlights: string[] = Array.isArray(aboutPlace?.highlights) ? aboutPlace.highlights : [];

    // Collect distinct photos for the Destination Essay diptych
    const essayPhotos: { url: string; caption: string }[] = [];
    const seenEssayUrls = new Set<string>();
    const addEssayPhoto = (url?: string, caption?: string) => {
        const clean = (url || '').trim();
        if (!clean || seenEssayUrls.has(clean)) return;
        seenEssayUrls.add(clean);
        essayPhotos.push({ url: clean, caption: caption || '' });
    };
    days.forEach((d: any) => {
        addEssayPhoto(getDayImage(d), formatTitleCase(d.areaFocus || d.location || ''));
    });
    if (essayPhotos.length < 2) {
        groupedHotels.forEach((h) => {
            const imgs = extractHotelImageUrls(h);
            if (imgs[0]) addEssayPhoto(imgs[0], h.name || '');
        });
    }
    const visibleEssayPhotos = essayPhotos.slice(0, 2);

    // Lists
    const inclusionsList = parseList((itinerary as any)?.inclusions || inclusions);
    const exclusionsList = parseList((itinerary as any)?.exclusions || exclusions);
    const paymentMethodsList = parseList((itinerary as any)?.paymentMethods || paymentMethods);
    const cancellationPolicyList = parseList((itinerary as any)?.cancellationPolicy || cancellationPolicy);
    const termsAndConditionsList = parseList((itinerary as any)?.termsAndConditions || termsAndConditions);

    const hasHotels = groupedHotels.length > 0;
    const hasTransit = flights.length > 0 || cabs.length > 0 || buses.length > 0;

    const directFlightsCount = flights.filter(
        (f) => f.flightType !== 'connecting' && !f.connectingDepartureAirport
    ).length;
    const connectingFlightsCount = flights.length - directFlightsCount;
    const flightCountLabel =
        flights.length === 0
            ? ''
            : connectingFlightsCount === 0
                ? `${flights.length} Direct ${flights.length === 1 ? 'Flight' : 'Flights'}`
                : directFlightsCount === 0
                    ? `${flights.length} Connecting ${flights.length === 1 ? 'Flight' : 'Flights'}`
                    : `${flights.length} ${flights.length === 1 ? 'Flight' : 'Flights'}`;

    const groundParts: string[] = [];
    if (cabs.length > 0) groundParts.push(`${cabs.length} ${cabs.length === 1 ? 'Cab' : 'Cabs'}`);
    if (buses.length > 0) groundParts.push(`${buses.length} ${buses.length === 1 ? 'Coach' : 'Coaches'}`);
    const groundSummaryLabel = groundParts.join(' • ');

    // Build unified chronological transit rows
    type TransitRow = {
        sortKey: number;
        modeLabel: string;
        isTerracottaMode: boolean;
        carrier: string;
        carrierSub: string;
        route: string;
        timing: string;
        ref: string;
    };
    const transitRows: TransitRow[] = [];

    flights.forEach((f, idx) => {
        const fDays = getValidDayNumbers(f.dayIndex, f.dayIndices);
        const daySort = fDays.length > 0 ? fDays[0] : idx;
        const dayText = formatDaySpan(fDays) || `Day ${String(daySort + 1).padStart(2, '0')}`;
        const fromParsed = parseAirportDisplay(f.departureAirport);
        const toParsed = parseAirportDisplay(f.arrivalAirport);
        const dur1 = calculateDuration(f.departure, f.arrival);
        const isConnecting = f.flightType === 'connecting' || Boolean(f.connectingDepartureAirport || f.connectingArrivalAirport);

        transitRows.push({
            sortKey: daySort * 10 + 1,
            modeLabel: `${dayText} • Flight`,
            isTerracottaMode: true,
            carrier: [f.airline, f.flightNumber].filter(Boolean).join(' ') || 'Flight',
            carrierSub: [
                isConnecting ? 'Leg 1' : 'Direct',
                f.terminal ? `Terminal ${f.terminal}` : '',
            ]
                .filter(Boolean)
                .join(' • '),
            route: `${fromParsed.code || f.departureAirport || 'DEP'} → ${toParsed.code || f.arrivalAirport || 'ARR'}${dur1 ? ` (${dur1.formatted})` : ''}`,
            timing: [f.departure, f.arrival].filter(Boolean).join(' – '),
            ref: f.pnr || '',
        });

        if (isConnecting && (f.connectingDepartureAirport || f.connectingArrivalAirport)) {
            const cFrom = parseAirportDisplay(f.connectingDepartureAirport);
            const cTo = parseAirportDisplay(f.connectingArrivalAirport);
            const dur2 = calculateDuration(f.connectingDeparture, f.connectingArrival);
            transitRows.push({
                sortKey: daySort * 10 + 2,
                modeLabel: `${dayText} • Conn.`,
                isTerracottaMode: true,
                carrier: [f.connectingAirline || f.airline, f.connectingFlightNumber].filter(Boolean).join(' ') || 'Connecting Flight',
                carrierSub: [
                    f.layover ? `Layover: ${f.layover}` : 'Leg 2',
                    f.connectingTerminal ? `Terminal ${f.connectingTerminal}` : '',
                ]
                    .filter(Boolean)
                    .join(' • '),
                route: `${cFrom.code || f.connectingDepartureAirport || ''} → ${cTo.code || f.connectingArrivalAirport || ''}${dur2 ? ` (${dur2.formatted})` : ''}`,
                timing: [f.connectingDeparture, f.connectingArrival].filter(Boolean).join(' – '),
                ref: f.connectingPnr || f.pnr || '',
            });
        }
    });

    cabs.forEach((c, idx) => {
        const cDays = getValidDayNumbers(c.dayIndex, c.dayIndices);
        const daySort = cDays.length > 0 ? cDays[0] : idx;
        const dayText = formatDaySpan(cDays) || `Day ${String(daySort + 1).padStart(2, '0')}`;
        transitRows.push({
            sortKey: daySort * 10 + 3,
            modeLabel: `${dayText} • Cab`,
            isTerracottaMode: false,
            carrier: c.vehicleType || 'Private Transfer',
            carrierSub: [c.driverName ? `Driver: ${c.driverName}` : '', c.driverContact || ''].filter(Boolean).join(' • '),
            route: c.route || 'Point-to-point transfer',
            timing: c.pickupTime ? `Pickup: ${c.pickupTime}` : '',
            ref: c.bookingRef || '',
        });
    });

    buses.forEach((b, idx) => {
        const bDays = getValidDayNumbers(b.dayIndex, b.dayIndices);
        const daySort = bDays.length > 0 ? bDays[0] : idx;
        const dayText = formatDaySpan(bDays) || `Day ${String(daySort + 1).padStart(2, '0')}`;
        const seatNumbers = (b as any).seatNumbers;
        transitRows.push({
            sortKey: daySort * 10 + 4,
            modeLabel: `${dayText} • Coach`,
            isTerracottaMode: false,
            carrier: b.busType || 'Coach / Shuttle',
            carrierSub: seatNumbers ? `Seats ${seatNumbers}` : 'Scheduled Transfer',
            route: b.route || 'Scheduled Route',
            timing: [
                b.departureTime ? b.departureTime : '',
                b.reportingTime ? `(Report: ${b.reportingTime})` : '',
            ]
                .filter(Boolean)
                .join(' '),
            ref: b.pnr || '',
        });
    });

    transitRows.sort((a, b) => a.sortKey - b.sortKey);

    // Milestones / Installments
    const milestones = Array.isArray(pricing?.milestones) && pricing.milestones.length > 0
        ? pricing.milestones
        : Array.isArray((itinerary as any)?.installments) && (itinerary as any).installments.length > 0
            ? (itinerary as any).installments
            : [];

    // Bank & Tax details
    const bankDetailsObj = resolveAgencyBankDetails({
        agencySettings,
        agent,
        itinerary,
        companyName,
    });

    const daysWord = totalDays <= 20 ? NUMBER_WORDS[totalDays] : String(totalDays);

    // Editorial pull-quote text
    const customQuote =
        (itinerary as any)?.pullQuote ||
        (itinerary as any)?.editorialQuote ||
        aboutPlace?.quote ||
        '';
    const pullQuoteText =
        customQuote ||
        (uniqueDestinations.length > 0
            ? `Every journey through ${uniqueDestinations.slice(0, 3).join(', ')} unfolds in unhurried chapters—designed so every arrival feels effortless, unscripted, and deeply memorable.`
            : 'Thoughtful travel is measured not in miles covered, but in the quiet mornings, vivid landscapes, and effortless transitions that stay with you long after the flight home.');

    // Lightbox for stay photos when interactive in HTML editor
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

    const policyColumns = [
        paymentMethodsList.length > 0 ? 'payment' : null,
        cancellationPolicyList.length > 0 ? 'cancel' : null,
        termsAndConditionsList.length > 0 ? 'terms' : null,
    ].filter(Boolean);

    const footerCards = [
        bankDetailsObj.hasBankFields ? 'bank' : null,
        bankDetailsObj.hasTaxFields ? 'gst' : null,
        bankDetailsObj.hasUpi ? 'upi' : null,
    ].filter(Boolean);

    return (
        <div className="mag-wrap">
            <style>{`
                @import url('https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,400;0,9..144,600;0,9..144,700;0,9..144,800;1,9..144,400;1,9..144,500&family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap');

                .mag-wrap {
                    --warm-paper: #FAF7F2;
                    --warm-tint: #F3EDE3;
                    --terracotta: #d4533b;
                    --jungle: #2f5d50;
                    --ink-primary: #1C1917;
                    --ink-body: #57534E;
                    --ink-muted: #78716C;
                    --hairline: #E5DFD3;
                    width: 100%;
                    max-width: 820px;
                    margin: 0 auto;
                    background-color: var(--warm-paper);
                    color: var(--ink-primary);
                    font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif;
                    -webkit-font-smoothing: antialiased;
                    box-shadow: 0 20px 50px rgba(28, 25, 23, 0.12);
                    overflow: hidden;
                }
                .mag-wrap *, .mag-wrap *::before, .mag-wrap *::after {
                    box-sizing: border-box;
                }
                .mag-wrap .mag-serif {
                    font-family: 'Fraunces', Georgia, serif;
                }
                .mag-wrap .mag-mono {
                    font-family: 'JetBrains Mono', monospace;
                    font-variant-numeric: tabular-nums;
                }
                .mag-wrap .mag-eyebrow {
                    font-family: 'Plus Jakarta Sans', sans-serif;
                    font-size: 10px;
                    font-weight: 700;
                    letter-spacing: 2.8px;
                    text-transform: uppercase;
                    line-height: 1.3;
                }

                /* ── COVER HERO ── */
                .mag-wrap .mag-cover {
                    width: 100%;
                    min-height: 920px;
                    position: relative;
                    overflow: hidden;
                    display: flex;
                    flex-direction: column;
                    justify-content: space-between;
                    background-color: #1C1917;
                }
                .mag-wrap .mag-cover-img {
                    position: absolute;
                    inset: 0;
                    width: 100%;
                    height: 100%;
                    object-fit: cover;
                    display: block;
                }
                .mag-wrap .mag-cover-scrim {
                    position: absolute;
                    inset: 0;
                    background: linear-gradient(
                        to top,
                        rgba(0, 0, 0, 0.90) 0%,
                        rgba(0, 0, 0, 0.36) 55%,
                        rgba(0, 0, 0, 0.65) 100%
                    );
                }
                .mag-wrap .mag-cover-header {
                    position: relative;
                    z-index: 2;
                    padding: 44px 52px 0 52px;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    color: #ffffff;
                }
                .mag-wrap .mag-masthead-brand {
                    display: flex;
                    align-items: center;
                    gap: 12px;
                }
                .mag-wrap .mag-monogram {
                    width: 32px;
                    height: 32px;
                    border-radius: 9999px;
                    background-color: rgba(212, 83, 59, 0.92);
                    border: 1px solid rgba(255, 255, 255, 0.32);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    font-family: 'Fraunces', Georgia, serif;
                    font-weight: 700;
                    font-size: 12px;
                    color: #ffffff;
                    flex-shrink: 0;
                }
                .mag-wrap .mag-logo-pill {
                    background: rgba(255, 255, 255, 0.92);
                    padding: 4px 10px;
                    border-radius: 4px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                }
                .mag-wrap .mag-cover-body {
                    position: relative;
                    z-index: 2;
                    padding: 36px 52px 46px 52px;
                    display: flex;
                    flex-direction: column;
                    gap: 18px;
                    color: #ffffff;
                }
                .mag-wrap .mag-cover-pill-row {
                    display: flex;
                    align-items: center;
                    gap: 12px;
                    flex-wrap: wrap;
                }
                .mag-wrap .mag-cover-pill {
                    padding: 5px 12px;
                    border-radius: 9999px;
                    background-color: var(--terracotta);
                    color: #ffffff;
                }
                .mag-wrap .mag-cover-corridor {
                    font-family: 'JetBrains Mono', monospace;
                    font-size: 12px;
                    color: rgba(255, 255, 255, 0.85);
                    letter-spacing: 0.06em;
                }
                .mag-wrap .mag-cover-title {
                    font-family: 'Fraunces', Georgia, serif;
                    font-weight: 800;
                    font-size: 48px;
                    line-height: 1.06;
                    letter-spacing: -0.02em;
                    color: #ffffff;
                    margin: 0;
                    max-width: 660px;
                }
                .mag-wrap .mag-cover-tagline {
                    font-size: 14px;
                    line-height: 1.6;
                    color: rgba(255, 255, 255, 0.85);
                    margin: 0;
                    max-width: 580px;
                }
                .mag-wrap .mag-cover-meta-grid {
                    padding-top: 16px;
                    border-top: 1px solid rgba(255, 255, 255, 0.25);
                    display: grid;
                    grid-template-columns: repeat(3, minmax(0, 1fr));
                    gap: 20px;
                }
                .mag-wrap .mag-cover-stat-strip {
                    padding-top: 14px;
                    border-top: 1px solid rgba(255, 255, 255, 0.20);
                    display: grid;
                    grid-template-columns: repeat(4, minmax(0, 1fr));
                    gap: 12px;
                }
                .mag-wrap .mag-stat-card {
                    background: rgba(0, 0, 0, 0.45);
                    border: 1px solid rgba(255, 255, 255, 0.16);
                    padding: 10px 14px;
                    border-radius: 2px;
                }

                /* ── SHARED SECTION SHELL ── */
                .mag-wrap .mag-section {
                    padding: 44px 52px;
                    background-color: var(--warm-paper);
                }
                .mag-wrap .mag-running-head {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    padding-bottom: 14px;
                    border-bottom: 1px solid var(--hairline);
                    margin-bottom: 24px;
                    gap: 12px;
                }
                .mag-wrap .mag-h2 {
                    font-family: 'Fraunces', Georgia, serif;
                    font-weight: 700;
                    font-size: 34px;
                    line-height: 1.15;
                    letter-spacing: -0.02em;
                    color: var(--ink-primary);
                    margin: 0;
                }

                /* ── ABOUT & BRIEF PLAN ── */
                .mag-wrap .mag-diptych {
                    display: grid;
                    grid-template-columns: repeat(2, minmax(0, 1fr));
                    gap: 18px;
                    margin-top: 18px;
                }
                .mag-wrap .mag-diptych.is-single {
                    grid-template-columns: 1fr;
                }
                .mag-wrap .mag-diptych-img {
                    width: 100%;
                    height: 176px;
                    object-fit: cover;
                    border-radius: 2px;
                    display: block;
                }
                .mag-wrap .mag-essay-cols {
                    display: grid;
                    grid-template-columns: repeat(2, minmax(0, 1fr));
                    gap: 24px;
                    font-size: 12.5px;
                    line-height: 1.65;
                    color: var(--ink-body);
                    margin-top: 18px;
                }
                .mag-wrap .mag-essay-cols.is-single {
                    grid-template-columns: 1fr;
                }
                .mag-wrap .mag-highlights-grid {
                    display: grid;
                    grid-template-columns: repeat(2, minmax(0, 1fr));
                    gap: 10px;
                    margin-top: 16px;
                }
                .mag-wrap .mag-highlight-card {
                    display: flex;
                    align-items: flex-start;
                    gap: 10px;
                    font-size: 12px;
                    line-height: 1.5;
                    color: var(--ink-primary);
                    background: rgba(243, 237, 227, 0.65);
                    border: 1px solid var(--hairline);
                    border-radius: 2px;
                    padding: 10px 12px;
                }
                .mag-wrap .mag-highlight-icon {
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    height: 18px;
                    flex-shrink: 0;
                }
                .mag-wrap .mag-brief-wrap {
                    margin-top: 28px;
                    padding-top: 24px;
                    border-top: 1px solid var(--hairline);
                }
                .mag-wrap .mag-brief-grid {
                    display: grid;
                    grid-template-columns: repeat(3, minmax(0, 1fr));
                    gap: 14px;
                    margin-top: 16px;
                }
                .mag-wrap .mag-brief-card {
                    background: rgba(243, 237, 227, 0.7);
                    border: 1px solid var(--hairline);
                    border-radius: 2px;
                    padding: 14px;
                    display: flex;
                    flex-direction: column;
                    gap: 6px;
                }

                /* ── DAY CHRONICLE ── */
                .mag-wrap .mag-day-list {
                    margin-top: 12px;
                }
                .mag-wrap .mag-day-row {
                    padding: 18px 0;
                    border-bottom: 1px solid var(--hairline);
                    display: grid;
                    grid-template-columns: repeat(12, minmax(0, 1fr));
                    gap: 20px;
                    align-items: start;
                }
                .mag-wrap .mag-day-row:last-child {
                    border-bottom: none;
                }
                .mag-wrap .mag-day-left {
                    grid-column: span 2 / span 2;
                    display: flex;
                    flex-direction: column;
                    gap: 6px;
                }
                .mag-wrap .mag-day-right {
                    grid-column: span 10 / span 10;
                    display: flex;
                    flex-direction: column;
                    gap: 10px;
                    min-width: 0;
                }
                .mag-wrap .mag-date-pill {
                    display: inline-block;
                    width: fit-content;
                    padding: 3px 8px;
                    border-radius: 2px;
                    background-color: var(--ink-primary);
                    color: #ffffff;
                    font-family: 'JetBrains Mono', monospace;
                    font-size: 9px;
                    letter-spacing: 0.06em;
                    text-transform: uppercase;
                }
                .mag-wrap .mag-day-title {
                    font-family: 'Fraunces', Georgia, serif;
                    font-weight: 700;
                    font-size: 20px;
                    line-height: 1.25;
                    color: var(--ink-primary);
                    margin: 0;
                }
                .mag-wrap .mag-chip-row {
                    display: flex;
                    flex-wrap: wrap;
                    align-items: center;
                    gap: 8px;
                }
                .mag-wrap .mag-chip {
                    display: inline-flex;
                    align-items: center;
                    gap: 6px;
                    padding: 3px 10px;
                    border-radius: 2px;
                    background-color: var(--warm-tint);
                    border: 1px solid var(--hairline);
                    color: var(--ink-primary);
                    font-size: 10.5px;
                    font-weight: 500;
                }
                .mag-wrap .mag-day-photos {
                    display: grid;
                    grid-template-columns: repeat(2, minmax(0, 1fr));
                    gap: 10px;
                    height: 112px;
                    border-radius: 2px;
                    overflow: hidden;
                }
                .mag-wrap .mag-day-photos.is-single {
                    grid-template-columns: 1fr;
                    height: 132px;
                }
                .mag-wrap .mag-day-photos img {
                    width: 100%;
                    height: 100%;
                    object-fit: cover;
                    display: block;
                }
                .mag-wrap .mag-act-list {
                    list-style: none;
                    margin: 0;
                    padding: 0;
                    display: flex;
                    flex-direction: column;
                    gap: 6px;
                }
                .mag-wrap .mag-act-item {
                    display: flex;
                    align-items: baseline;
                    gap: 12px;
                    font-size: 12px;
                    line-height: 1.55;
                    color: var(--ink-body);
                }
                .mag-wrap .mag-act-time {
                    font-family: 'JetBrains Mono', monospace;
                    font-size: 11px;
                    font-weight: 500;
                    color: var(--terracotta);
                    width: 78px;
                    flex-shrink: 0;
                }
                .mag-wrap .mag-day-foot {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    padding-top: 6px;
                    border-top: 1px solid rgba(229, 223, 211, 0.7);
                    font-family: 'JetBrains Mono', monospace;
                    font-size: 10px;
                    color: var(--ink-muted);
                    gap: 8px;
                }

                /* ── PULL QUOTE SPREAD ── */
                .mag-wrap .mag-quote-page {
                    background-color: var(--jungle);
                    color: #ffffff;
                    padding: 52px 64px;
                    min-height: 440px;
                    display: flex;
                    flex-direction: column;
                    justify-content: space-between;
                }
                .mag-wrap .mag-quote-head {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    padding-bottom: 14px;
                    border-bottom: 1px solid rgba(255, 255, 255, 0.22);
                }
                .mag-wrap .mag-quote-center {
                    margin: 40px auto;
                    max-width: 560px;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    text-align: center;
                    gap: 26px;
                }
                .mag-wrap .mag-terracotta-rule {
                    width: 48px;
                    height: 2px;
                    background-color: var(--terracotta);
                    display: block;
                }
                .mag-wrap .mag-blockquote {
                    font-family: 'Fraunces', Georgia, serif;
                    font-style: italic;
                    font-weight: 400;
                    font-size: 33px;
                    line-height: 1.32;
                    color: #ffffff;
                    margin: 0;
                }

                /* ── ACCOMMODATIONS ── */
                .mag-wrap .mag-logistics-strip {
                    display: grid;
                    grid-template-columns: repeat(3, minmax(0, 1fr));
                    gap: 12px;
                    background: rgba(243, 237, 227, 0.75);
                    border: 1px solid var(--hairline);
                    border-radius: 2px;
                    padding: 13px 16px;
                    font-size: 12px;
                    margin-top: 18px;
                }
                .mag-wrap .mag-stay-card {
                    padding: 22px 0;
                    border-bottom: 1px solid var(--hairline);
                    display: flex;
                    flex-direction: column;
                    gap: 16px;
                }
                .mag-wrap .mag-stay-card:last-child {
                    border-bottom: none;
                    padding-bottom: 0;
                }
                .mag-wrap .mag-bento {
                    display: grid;
                    gap: 8px;
                    border-radius: 2px;
                    overflow: hidden;
                    height: 240px;
                }
                .mag-wrap .mag-bento.is-3 {
                    grid-template-columns: repeat(12, minmax(0, 1fr));
                    grid-template-rows: repeat(2, minmax(0, 1fr));
                }
                .mag-wrap .mag-bento.is-2 {
                    grid-template-columns: repeat(12, minmax(0, 1fr));
                    grid-template-rows: 1fr;
                    height: 215px;
                }
                .mag-wrap .mag-bento.is-1 {
                    grid-template-columns: 1fr;
                    grid-template-rows: 1fr;
                    height: 215px;
                }
                .mag-wrap .mag-bento-cell {
                    width: 100%;
                    height: 100%;
                    overflow: hidden;
                    padding: 0;
                    border: none;
                    background: var(--warm-tint);
                }
                .mag-wrap .mag-bento-cell.is-btn {
                    cursor: pointer;
                }
                .mag-wrap .mag-bento-cell img {
                    width: 100%;
                    height: 100%;
                    object-fit: cover;
                    display: block;
                }
                .mag-wrap .mag-bento-main-3 {
                    grid-column: span 7 / span 7;
                    grid-row: span 2 / span 2;
                }
                .mag-wrap .mag-bento-sub-3 {
                    grid-column: span 5 / span 5;
                    grid-row: span 1 / span 1;
                }
                .mag-wrap .mag-bento-left-2 {
                    grid-column: span 8 / span 8;
                }
                .mag-wrap .mag-bento-right-2 {
                    grid-column: span 4 / span 4;
                }
                .mag-wrap .mag-stay-split {
                    display: grid;
                    grid-template-columns: repeat(12, minmax(0, 1fr));
                    gap: 22px;
                    align-items: start;
                }
                .mag-wrap .mag-stay-meta-box {
                    grid-column: span 5 / span 5;
                    background-color: var(--warm-tint);
                    border: 1px solid var(--hairline);
                    border-radius: 2px;
                    padding: 16px;
                    display: grid;
                    grid-template-columns: repeat(2, minmax(0, 1fr));
                    gap: 12px;
                }

                /* ── TABLES (TRANSIT, INVOICE, PAYMENT) ── */
                .mag-wrap .mag-table-card {
                    background-color: #ffffff;
                    border: 1px solid var(--hairline);
                    border-radius: 2px;
                    overflow: hidden;
                }
                .mag-wrap table.mag-table {
                    width: 100%;
                    border-collapse: collapse;
                    text-align: left;
                    display: table !important;
                }
                .mag-wrap table.mag-table thead { display: table-header-group !important; }
                .mag-wrap table.mag-table tbody { display: table-row-group !important; }
                .mag-wrap table.mag-table tr { display: table-row !important; }
                .mag-wrap table.mag-table th,
                .mag-wrap table.mag-table td { display: table-cell !important; }
                .mag-wrap table.mag-table thead tr {
                    background-color: var(--warm-tint);
                    border-bottom: 1px solid var(--hairline);
                }
                .mag-wrap table.mag-table th {
                    padding: 11px 16px;
                    color: var(--ink-primary);
                    vertical-align: middle;
                }
                .mag-wrap table.mag-table tbody tr {
                    border-bottom: 1px solid var(--hairline);
                }
                .mag-wrap table.mag-table tbody tr:last-child {
                    border-bottom: none;
                }
                .mag-wrap table.mag-table td {
                    padding: 12px 16px;
                    font-size: 12px;
                    vertical-align: middle;
                }

                /* ── INCLUSIONS & POLICIES ── */
                .mag-wrap .mag-inc-grid {
                    display: grid;
                    grid-template-columns: repeat(2, minmax(0, 1fr));
                    gap: 20px;
                    margin-top: 26px;
                }
                .mag-wrap .mag-inc-grid.is-single {
                    grid-template-columns: 1fr;
                }
                .mag-wrap .mag-card {
                    background-color: #ffffff;
                    border: 1px solid var(--hairline);
                    border-radius: 2px;
                    padding: 18px 20px;
                    display: flex;
                    flex-direction: column;
                    gap: 12px;
                }
                .mag-wrap .mag-policies-grid {
                    display: grid;
                    gap: 14px;
                    margin-top: 16px;
                }

                /* ── FOOTER ── */
                .mag-wrap .mag-footer {
                    background-color: var(--ink-primary);
                    color: #ffffff;
                    padding: 40px 52px;
                    border-top: 4px solid var(--terracotta);
                    display: flex;
                    flex-direction: column;
                    gap: 26px;
                }
                .mag-wrap .mag-footer-cards {
                    display: grid;
                    gap: 14px;
                    padding-bottom: 24px;
                    border-bottom: 1px solid rgba(255, 255, 255, 0.15);
                }
                .mag-wrap .mag-footer-card {
                    background: rgba(255, 255, 255, 0.05);
                    border: 1px solid rgba(255, 255, 255, 0.11);
                    border-radius: 2px;
                    padding: 15px;
                    display: flex;
                    flex-direction: column;
                    gap: 6px;
                }
                .mag-wrap .mag-footer-signoff {
                    display: grid;
                    grid-template-columns: repeat(12, minmax(0, 1fr));
                    gap: 24px;
                    align-items: start;
                }

                /* ── LIGHTBOX ── */
                .mag-wrap .mag-lightbox {
                    position: fixed;
                    inset: 0;
                    z-index: 9999;
                    background: rgba(28, 25, 23, 0.92);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    padding: 24px;
                }
                .mag-wrap .mag-lightbox-inner {
                    max-width: 860px;
                    width: 100%;
                    background: var(--warm-paper);
                    border: 1px solid var(--hairline);
                    border-radius: 4px;
                    overflow: hidden;
                }
                .mag-wrap .mag-lightbox-img {
                    width: 100%;
                    max-height: 75vh;
                    object-fit: contain;
                    display: block;
                    background: #1C1917;
                }
                .mag-wrap .mag-lightbox-bar {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    padding: 12px 16px;
                    font-size: 13px;
                    color: var(--ink-primary);
                }
                .mag-wrap .mag-lightbox-btn {
                    background: var(--warm-tint);
                    border: 1px solid var(--hairline);
                    color: var(--ink-primary);
                    border-radius: 2px;
                    padding: 6px 12px;
                    font-size: 11px;
                    font-weight: 700;
                    cursor: pointer;
                }
            `}</style>

            {/* ── COVER HERO ── */}
            <section data-pdf-section="cover" className="mag-cover">
                {coverImage ? (
                    <img
                        src={coverImage}
                        alt={title || 'Destination cover'}
                        className="mag-cover-img"
                        crossOrigin="anonymous"
                    />
                ) : null}
                <div className="mag-cover-scrim" />

                {/* Top Magazine Masthead */}
                <header className="mag-cover-header">
                    <div className="mag-masthead-brand">
                        {(logoUrl || companyName) && (
                            <AgencyLogoPlaque
                                theme="magazine"
                                logoUrl={logoUrl}
                                companyName={companyName}
                                accentColor={agent.primaryColor}
                                maxHeight={28}
                                maxWidth={104}
                                monogramSize={26}
                                padding="5px 10px"
                            />
                        )}
                        <span data-field="agency.companyName" className="mag-eyebrow" style={{ color: 'rgba(255,255,255,0.96)', textShadow: '0 1px 6px rgba(0,0,0,0.45)' }}>
                            {companyName}
                        </span>
                    </div>
                    {bookingRef ? (
                        <span className="mag-mono" style={{ fontSize: '11px', color: 'rgba(255,255,255,0.75)' }}>
                            {bookingRef}
                        </span>
                    ) : null}
                </header>

                {/* Bottom Headline + Prepared For/By + Stat Strip */}
                <div className="mag-cover-body">
                    <div className="mag-cover-pill-row">
                        <span className="mag-cover-pill mag-eyebrow">
                            {totalDays} {totalDays === 1 ? 'Day' : 'Days'} / {totalNights} {totalNights === 1 ? 'Night' : 'Nights'}
                        </span>
                        {(corridorLabel || paxShort) && (
                            <span className="mag-cover-corridor">
                                {[corridorLabel, paxShort].filter(Boolean).join(' • ')}
                            </span>
                        )}
                    </div>

                    <h1 data-field="itinerary.title" className="mag-cover-title">
                        {formatTitleCase(title || (itinerary as any)?.tripTitle || (itinerary as any)?.title || 'Travel Itinerary')}
                    </h1>

                    {(brandTagline || (itinerary as any)?.subtitle) && (
                        <p data-field="agency.tagline" className="mag-cover-tagline">
                            {brandTagline || (itinerary as any)?.subtitle}
                        </p>
                    )}

                    {/* Prepared For / Prepared By / Destinations */}
                    <div className="mag-cover-meta-grid">
                        <div>
                            <span className="mag-eyebrow" style={{ display: 'block', color: 'rgba(255,255,255,0.6)' }}>
                                Prepared For
                            </span>
                            <span
                                className="mag-serif"
                                style={{ display: 'block', fontWeight: 600, fontSize: '14px', color: '#ffffff', marginTop: '3px' }}
                            >
                                {clientNameResolved || 'Valued Traveler'}
                            </span>
                            {paxBreakdown && (
                                <span
                                    className="mag-mono"
                                    style={{ display: 'block', fontSize: '10px', color: 'rgba(255,255,255,0.75)', marginTop: '2px' }}
                                >
                                    {paxBreakdown}
                                </span>
                            )}
                            {clientEmail && (
                                <span
                                    className="mag-mono"
                                    style={{ display: 'block', fontSize: '10px', color: 'rgba(255,255,255,0.68)', marginTop: '1px' }}
                                >
                                    {clientEmail}
                                </span>
                            )}
                        </div>

                        <div>
                            <span className="mag-eyebrow" style={{ display: 'block', color: 'rgba(255,255,255,0.6)' }}>
                                Prepared By
                            </span>
                            <span
                                data-field="agency.agentName"
                                className="mag-serif"
                                style={{ display: 'block', fontWeight: 600, fontSize: '14px', color: '#ffffff', marginTop: '3px' }}
                            >
                                {consultantName || 'Travel Specialist'}
                            </span>
                            {agentPhone && (
                                <span
                                    className="mag-mono"
                                    style={{ display: 'block', fontSize: '10px', color: 'rgba(255,255,255,0.68)', marginTop: '3px' }}
                                >
                                    {agentPhone}
                                </span>
                            )}
                        </div>

                        <div>
                            <span className="mag-eyebrow" style={{ display: 'block', color: 'rgba(255,255,255,0.6)' }}>
                                Destinations
                            </span>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', marginTop: '6px' }}>
                                {(uniqueDestinations.length > 0 ? uniqueDestinations.slice(0, 4) : ['Custom Route']).map((dest, dIdx) => (
                                    <span
                                        key={dIdx}
                                        className="mag-serif"
                                        style={{
                                            display: 'inline-block',
                                            padding: '2px 9px',
                                            borderRadius: '9999px',
                                            backgroundColor: 'rgba(255, 255, 255, 0.12)',
                                            border: '1px solid rgba(255, 255, 255, 0.24)',
                                            fontSize: '11.5px',
                                            fontWeight: 600,
                                            lineHeight: 1.35,
                                            color: '#ffffff',
                                            whiteSpace: 'nowrap',
                                        }}
                                    >
                                        {dest}
                                    </span>
                                ))}
                            </div>
                            <span
                                className="mag-mono"
                                style={{ display: 'block', fontSize: '10px', color: 'rgba(255,255,255,0.75)', marginTop: '6px' }}
                            >
                                Issue Date: {issueDateRaw}
                            </span>
                        </div>
                    </div>

                    {/* 4-Card Summary Stat Strip */}
                    <div className="mag-cover-stat-strip">
                        <div className="mag-stat-card">
                            <span className="mag-eyebrow" style={{ display: 'block', color: 'rgba(255,255,255,0.6)' }}>
                                Duration
                            </span>
                            <span className="mag-mono" style={{ display: 'block', fontSize: '13.5px', fontWeight: 500, color: '#ffffff', marginTop: '3px' }}>
                                {totalDays} Days / {totalNights} Nights
                            </span>
                        </div>
                        <div className="mag-stat-card">
                            <span className="mag-eyebrow" style={{ display: 'block', color: 'rgba(255,255,255,0.6)' }}>
                                Total Quote
                            </span>
                            <span className="mag-mono" style={{ display: 'block', fontSize: '13.5px', fontWeight: 600, color: '#d4533b', marginTop: '3px' }}>
                                {displayFinalTotal > 0 ? formatCurrency(displayFinalTotal, currency) : 'On Request'}
                            </span>
                        </div>
                        <div className="mag-stat-card">
                            <span className="mag-eyebrow" style={{ display: 'block', color: 'rgba(255,255,255,0.6)' }}>
                                Travelers
                            </span>
                            <span className="mag-mono" style={{ display: 'block', fontSize: '13.5px', fontWeight: 500, color: '#ffffff', marginTop: '3px' }}>
                                {totalPax} {totalPax === 1 ? 'Traveler' : 'Travelers'}
                            </span>
                        </div>
                        <div className="mag-stat-card">
                            <span className="mag-eyebrow" style={{ display: 'block', color: 'rgba(255,255,255,0.6)' }}>
                                Activities
                            </span>
                            <span className="mag-mono" style={{ display: 'block', fontSize: '13.5px', fontWeight: 500, color: '#ffffff', marginTop: '3px' }}>
                                {totalActivities} Scheduled
                            </span>
                        </div>
                    </div>
                </div>
            </section>

            {/* ── 01 / HIGHLIGHTS & BRIEF PLAN ── */}
            <section className="mag-section">
                <div className="mag-running-head">
                    <span className="mag-eyebrow" style={{ color: 'var(--terracotta)' }}>01 / Highlights</span>
                    <span className="mag-eyebrow" style={{ color: 'var(--ink-muted)' }}>{companyName}</span>
                </div>

                {/* About Place */}
                <div data-pdf-section="about">
                    <h2 data-field="aboutPlace.title" className="mag-h2">
                        {aboutTitle}
                    </h2>

                    {visibleEssayPhotos.length > 0 && (
                        <div className={`mag-diptych ${visibleEssayPhotos.length === 1 ? 'is-single' : ''}`}>
                            {visibleEssayPhotos.map((p, idx) => (
                                <div key={idx} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                    <img
                                        src={p.url}
                                        alt={p.caption || aboutTitle}
                                        className="mag-diptych-img"
                                        crossOrigin="anonymous"
                                    />
                                    {p.caption && (
                                        <span className="mag-eyebrow" style={{ color: 'var(--ink-muted)' }}>
                                            {p.caption}
                                        </span>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}

                    {aboutDesc && (
                        <div
                            data-field="aboutPlace.description"
                            className={`mag-essay-cols ${!aboutCol2 ? 'is-single' : ''}`}
                        >
                            <div>{renderFormattedText(aboutCol1)}</div>
                            {aboutCol2 ? <div>{renderFormattedText(aboutCol2)}</div> : null}
                        </div>
                    )}

                    {aboutHighlights.length > 0 && (
                        <div className="mag-highlights-grid">
                            {aboutHighlights.map((hl, idx) => (
                                <div
                                    key={idx}
                                    data-field={`aboutPlace.highlights[${idx}]`}
                                    className="mag-highlight-card"
                                >
                                    <span className="mag-highlight-icon">
                                        <MagIcon.Check />
                                    </span>
                                    <span style={{ flex: 1, minWidth: 0, lineHeight: 1.5 }}>{renderFormattedText(hl)}</span>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Brief Plan at a Glance */}
                {days.length > 0 && (
                    <div data-pdf-section="daywise-index" className="mag-brief-wrap">
                        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '12px' }}>
                            <h3 className="mag-serif" style={{ fontWeight: 700, fontSize: '24px', margin: 0, color: 'var(--ink-primary)' }}>
                                Brief Plan at a Glance
                            </h3>
                            <span className="mag-eyebrow" style={{ color: 'var(--jungle)' }}>
                                {totalDays} {totalDays === 1 ? 'Day' : 'Days'}
                                {dateRangeLabel ? ` • ${dateRangeLabel}` : ''}
                            </span>
                        </div>

                        <div className="mag-brief-grid">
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
                                    <div key={idx} className="mag-brief-card">
                                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                                            <span className="mag-eyebrow" style={{ color: 'var(--terracotta)' }}>
                                                Day {dayNum}
                                            </span>
                                            {shortDate && (
                                                <span className="mag-mono" style={{ fontSize: '10px', color: 'var(--ink-muted)' }}>
                                                    {shortDate}
                                                </span>
                                            )}
                                        </div>
                                        <h4 className="mag-serif" style={{ fontWeight: 700, fontSize: '14px', lineHeight: 1.3, margin: 0, color: 'var(--ink-primary)' }}>
                                            {dayTitle}
                                        </h4>
                                        {rawSummary && (
                                            <p
                                                data-field={`daySummaries[${idx}]`}
                                                style={{ fontSize: '11px', lineHeight: 1.55, color: 'var(--ink-body)', margin: 0 }}
                                            >
                                                {renderFormattedText(cleanSummaryText(rawSummary))}
                                            </p>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}
            </section>

            {/* ── 02 / DAY-BY-DAY CHRONICLE ── */}
            {days.length > 0 && (
                <section className="mag-section" style={{ paddingTop: '24px' }}>
                    <div className="mag-running-head">
                        <span className="mag-eyebrow" style={{ color: 'var(--terracotta)' }}>02 / Day-by-Day Chronicle</span>
                        <span className="mag-eyebrow" style={{ color: 'var(--ink-muted)' }}>{companyName}</span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
                        <h2 className="mag-h2">{daysWord} Days of Wonder</h2>
                        <span className="mag-eyebrow" style={{ color: 'var(--jungle)' }}>
                            Days 01–{String(totalDays).padStart(2, '0')}
                            {destinationsLabel ? ` • ${uniqueDestinations.slice(0, 3).join(', ')}` : ''}
                        </span>
                    </div>

                    <div className="mag-day-list">
                        {days.map((day: any, idx: number) => {
                            const dayNum = String(idx + 1).padStart(2, '0');
                            const dateStr = day.date ? formatDate(day.date) : `Day ${dayNum}`;
                            const dayHeading = formatTitleCase(day.areaFocus || day.location || day.title || `Day ${idx + 1}`);

                            // Stay & Meals chips
                            const matchingHotels = hotels.filter((h) => {
                                const validDays = getValidDayNumbers(h.dayIndex, h.dayIndices);
                                return validDays.includes(idx);
                            });
                            const stayHotel = matchingHotels[0] || null;
                            const stayCity = day.stayCity || '';
                            const stayBaseName = day.stay?.name || day.accommodation || stayHotel?.name || '';
                            const stayLabel = stayCity
                                ? (stayBaseName ? `${stayCity} (${stayBaseName})` : stayCity)
                                : stayBaseName;

                            const mealsObj = day.meals || {};
                            const mealsList: string[] = [];
                            if (typeof day.meals === 'string' && day.meals.trim()) {
                                mealsList.push(day.meals.trim());
                            } else {
                                if (mealsObj.breakfast || day.mealPlan?.toLowerCase().includes('b')) mealsList.push('Breakfast');
                                if (mealsObj.lunch || day.mealPlan?.toLowerCase().includes('l')) mealsList.push('Lunch');
                                if (mealsObj.dinner || day.mealPlan?.toLowerCase().includes('d')) mealsList.push('Dinner');
                            }
                            const mealsLabel = mealsList.join(' & ');

                            // Collect up to 2 unique photos for this day
                            const dayPhotos: string[] = [];
                            const pushDayPhoto = (url?: string) => {
                                const clean = (url || '').trim();
                                if (clean && !dayPhotos.includes(clean)) dayPhotos.push(clean);
                            };
                            pushDayPhoto(getDayImage(day));
                            pushDayPhoto(day.secondaryImageUrl || day.extraImageUrl);
                            if (dayPhotos.length < 2 && stayHotel) {
                                const hImgs = extractHotelImageUrls(stayHotel);
                                hImgs.forEach((u) => {
                                    if (dayPhotos.length < 2) pushDayPhoto(u);
                                });
                            }

                            // Activities
                            const timelineSteps = Array.isArray(day.timeline) && day.timeline.length > 0 ? day.timeline : null;
                            const activities = timelineSteps
                                ? timelineSteps.map((step: any) => ({
                                    time: step.time || '',
                                    text: step.details || step.activityTitle || step.title || (typeof step === 'string' ? step : ''),
                                }))
                                : parseList(day.activities).map((actStr) => ({ time: '', text: actStr }));

                            // Day logistics summary
                            const dayFlights = flights.filter((f) => getValidDayNumbers(f.dayIndex, f.dayIndices).includes(idx));
                            const dayCabs = cabs.filter((c) => getValidDayNumbers(c.dayIndex, c.dayIndices).includes(idx));
                            const dayBuses = buses.filter((b) => getValidDayNumbers(b.dayIndex, b.dayIndices).includes(idx));
                            const dayLogisticsParts: string[] = [];
                            dayFlights.forEach((f) =>
                                dayLogisticsParts.push([f.airline, f.flightNumber].filter(Boolean).join(' ') || 'Flight')
                            );
                            dayCabs.forEach((c) => dayLogisticsParts.push(c.vehicleType || 'Private Cab'));
                            dayBuses.forEach((b) => dayLogisticsParts.push(b.busType || 'Coach'));

                            return (
                                <div key={idx} data-pdf-section={`day-${idx}`} className="mag-day-row">
                                    <div className="mag-day-left">
                                        <OutlinedNumeral num={dayNum} />
                                        <span className="mag-date-pill">{dateStr}</span>
                                    </div>

                                    <div className="mag-day-right">
                                        <h3 data-field={`days[${idx}].location`} className="mag-day-title">
                                            {dayHeading}
                                        </h3>

                                        {(stayLabel || mealsLabel) && (
                                            <div className="mag-chip-row">
                                                {stayLabel && (
                                                    <span className="mag-chip">
                                                        <MagIcon.Bed />
                                                        <span>Stay: {stayLabel}</span>
                                                    </span>
                                                )}
                                                {mealsLabel && (
                                                    <span className="mag-chip">
                                                        <MagIcon.Utensils />
                                                        <span>Meals: {mealsLabel}</span>
                                                    </span>
                                                )}
                                            </div>
                                        )}

                                        {dayPhotos.length > 0 && (
                                            <div className={`mag-day-photos ${dayPhotos.length === 1 ? 'is-single' : ''}`}>
                                                {dayPhotos.map((src, pIdx) => (
                                                    <img
                                                        key={pIdx}
                                                        src={src}
                                                        alt={`${dayHeading} view ${pIdx + 1}`}
                                                        crossOrigin="anonymous"
                                                    />
                                                ))}
                                            </div>
                                        )}

                                        {activities.length > 0 && (
                                            <ul className="mag-act-list">
                                                {activities.map((actItem: { time: string; text: string }, aIdx: number) => {
                                                    const showTime = showTimestamps !== false && Boolean(actItem.time);
                                                    return (
                                                        <li key={aIdx} className="mag-act-item">
                                                            {showTime ? (
                                                                <span className="mag-act-time">{actItem.time}</span>
                                                            ) : (
                                                                <span
                                                                    style={{
                                                                        color: 'var(--terracotta)',
                                                                        fontWeight: 700,
                                                                        width: '16px',
                                                                        flexShrink: 0,
                                                                    }}
                                                                >
                                                                    •
                                                                </span>
                                                            )}
                                                            <span data-field={`days[${idx}].activities[${aIdx}]`} style={{ flex: 1 }}>
                                                                {renderActivityText(actItem.text)}
                                                            </span>
                                                        </li>
                                                    );
                                                })}
                                            </ul>
                                        )}

                                        {dayLogisticsParts.length > 0 && (
                                            <div className="mag-day-foot">
                                                <span>Day {dayNum} Logistics: {dayLogisticsParts.join(' + ')}</span>
                                                <span>Included</span>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </section>
            )}

            {/* ── 03 / FIELD NOTES PULL-QUOTE PAGE ── */}
            <section className="mag-quote-page">
                <div className="mag-quote-head">
                    <span className="mag-eyebrow" style={{ color: 'rgba(255,255,255,0.82)' }}>03 / Field Notes</span>
                    <span className="mag-eyebrow" style={{ color: 'rgba(255,255,255,0.82)' }}>{companyName}</span>
                </div>

                <div className="mag-quote-center">
                    <span className="mag-terracotta-rule" />
                    <blockquote className="mag-blockquote">
                        &ldquo;{pullQuoteText}&rdquo;
                    </blockquote>
                    <span className="mag-terracotta-rule" />
                    <span className="mag-eyebrow" style={{ color: 'rgba(255,255,255,0.92)' }}>
                        {companyName}
                    </span>
                </div>
            </section>

            {/* ── 04 / ACCOMMODATIONS ── */}
            {hasHotels && (
                <section data-pdf-section="accommodations" className="mag-section">
                    <div className="mag-running-head">
                        <span className="mag-eyebrow" style={{ color: 'var(--terracotta)' }}>04 / Accommodations</span>
                        <span className="mag-eyebrow" style={{ color: 'var(--ink-muted)' }}>{companyName}</span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '12px' }}>
                        <h2 className="mag-h2">Stay</h2>
                        <span className="mag-eyebrow" style={{ color: 'var(--jungle)' }}>
                            {groupedHotels.length} {groupedHotels.length === 1 ? 'Property' : 'Properties'} • {totalHotelNights}{' '}
                            {totalHotelNights === 1 ? 'Night' : 'Nights'}
                        </span>
                    </div>

                    <div className="mag-logistics-strip">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <MagIcon.Bed />
                            <span>
                                <strong style={{ color: 'var(--ink-primary)' }}>
                                    {groupedHotels.length} {groupedHotels.length === 1 ? 'Stay' : 'Stays'}
                                </strong>{' '}
                                • {totalHotelNights} {totalHotelNights === 1 ? 'Night' : 'Nights'} Total
                            </span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <MagIcon.Plane />
                            <span>
                                <strong style={{ color: 'var(--ink-primary)' }}>
                                    {flightCountLabel || 'No Flights'}
                                </strong>
                                {corridorLabel ? ` (${corridorLabel})` : ''}
                            </span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <MagIcon.Car />
                            <span>
                                <strong style={{ color: 'var(--ink-primary)' }}>
                                    {groundSummaryLabel || 'Ground Transfers'}
                                </strong>
                            </span>
                        </div>
                    </div>

                    <div style={{ marginTop: '10px' }}>
                        {groupedHotels.map((h, i) => {
                            const validImages = extractHotelImageUrls(h);
                            const visibleImages = validImages.slice(0, 3);
                            const count = visibleImages.length;
                            const stayDays = Array.from(
                                new Set((h.stays || []).map((s) => s.dayIndex).filter((d) => d >= 0))
                            ).sort((a, b) => a - b);
                            const stayNights = sumStayNights(h.stays, h.nights);
                            const daySpan = formatDaySpan(stayDays);
                            const stayEyebrow = [
                                `Stay ${String(i + 1).padStart(2, '0')}`,
                                daySpan,
                                stayNights > 0 ? `${stayNights} ${stayNights === 1 ? 'Night' : 'Nights'}` : '',
                            ]
                                .filter(Boolean)
                                .join(' • ');

                            return (
                                <article key={`mag-h-${h.id || i}`} className="mag-stay-card">
                                    {count > 0 && (
                                        <div className={`mag-bento is-${count}`}>
                                            {visibleImages.map((src, imgIdx) => {
                                                const posClass =
                                                    count === 3
                                                        ? imgIdx === 0
                                                            ? 'mag-bento-main-3'
                                                            : 'mag-bento-sub-3'
                                                        : count === 2
                                                            ? imgIdx === 0
                                                                ? 'mag-bento-left-2'
                                                                : 'mag-bento-right-2'
                                                            : '';

                                                return isHtmlEditor ? (
                                                    <button
                                                        key={imgIdx}
                                                        type="button"
                                                        className={`mag-bento-cell is-btn ${posClass}`}
                                                        onClick={() =>
                                                            setLightbox({
                                                                images: validImages,
                                                                index: imgIdx,
                                                                title: h.name || 'Accommodation',
                                                            })
                                                        }
                                                        aria-label={`View ${h.name || 'hotel'} photo ${imgIdx + 1}`}
                                                    >
                                                        <img src={src} alt={`${h.name || 'Hotel'} ${imgIdx + 1}`} crossOrigin="anonymous" />
                                                    </button>
                                                ) : (
                                                    <div key={imgIdx} className={`mag-bento-cell ${posClass}`}>
                                                        <img src={src} alt={`${h.name || 'Hotel'} ${imgIdx + 1}`} crossOrigin="anonymous" />
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}

                                    <div className="mag-stay-split">
                                        <div style={{ gridColumn: 'span 7 / span 7', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                                <span className="mag-eyebrow" style={{ color: 'var(--terracotta)' }}>
                                                    {stayEyebrow}
                                                </span>
                                                {typeof h.starRating === 'number' && h.starRating > 0 && (
                                                    <span className="mag-mono" style={{ fontSize: '11px', color: 'var(--terracotta)' }}>
                                                        {'★'.repeat(Math.min(5, Math.round(h.starRating)))}
                                                    </span>
                                                )}
                                            </div>
                                            <h3 className="mag-serif" style={{ fontWeight: 700, fontSize: '23px', lineHeight: 1.2, margin: 0, color: 'var(--ink-primary)' }}>
                                                {h.name || 'Selected Accommodation'}
                                            </h3>
                                            {h.address && (
                                                <span style={{ fontSize: '11px', color: 'var(--ink-muted)' }}>{h.address}</span>
                                            )}
                                            {(h as any).roomType && (
                                                <p style={{ fontSize: '12px', color: 'var(--ink-body)', lineHeight: 1.55, margin: '4px 0 0 0' }}>
                                                    Room Category: <strong style={{ color: 'var(--ink-primary)' }}>{(h as any).roomType}</strong>
                                                </p>
                                            )}
                                        </div>

                                        <div className="mag-stay-meta-box">
                                            <div>
                                                <span className="mag-eyebrow" style={{ display: 'block', color: 'var(--ink-muted)' }}>
                                                    Check-in
                                                </span>
                                                <span className="mag-mono" style={{ fontSize: '13px', fontWeight: 500, color: 'var(--ink-primary)' }}>
                                                    {h.checkIn || '14:00'}
                                                </span>
                                            </div>
                                            <div>
                                                <span className="mag-eyebrow" style={{ display: 'block', color: 'var(--ink-muted)' }}>
                                                    Check-out
                                                </span>
                                                <span className="mag-mono" style={{ fontSize: '13px', fontWeight: 500, color: 'var(--ink-primary)' }}>
                                                    {h.checkOut || '12:00'}
                                                </span>
                                            </div>
                                            {h.bookingRef && (
                                                <div
                                                    style={{
                                                        gridColumn: 'span 2 / span 2',
                                                        paddingTop: '8px',
                                                        borderTop: '1px solid var(--hairline)',
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        justifyContent: 'space-between',
                                                    }}
                                                >
                                                    <span className="mag-eyebrow" style={{ color: 'var(--ink-muted)' }}>
                                                        Booking Ref
                                                    </span>
                                                    <span className="mag-mono" style={{ fontSize: '12px', fontWeight: 500, color: 'var(--terracotta)' }}>
                                                        {h.bookingRef}
                                                    </span>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                </section>
            )}

            {/* ── 05 / TRANSIT SCHEDULE + INCLUSIONS / EXCLUSIONS ── */}
            {(hasTransit || inclusionsList.length > 0 || exclusionsList.length > 0) && (
                <section data-pdf-section="logistics" className="mag-section">
                    <div className="mag-running-head">
                        <span className="mag-eyebrow" style={{ color: 'var(--terracotta)' }}>05 / Logistics &amp; Coverage</span>
                        <span className="mag-eyebrow" style={{ color: 'var(--ink-muted)' }}>{companyName}</span>
                    </div>

                    {hasTransit && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '12px' }}>
                                <h2 className="mag-h2" style={{ fontSize: '30px' }}>Transit Schedule</h2>
                                <span className="mag-eyebrow" style={{ color: 'var(--jungle)' }}>Air • Ground • Sea</span>
                            </div>

                            <div className="mag-table-card">
                                <table className="mag-table">
                                    <thead>
                                        <tr>
                                            <th className="mag-eyebrow">Day / Mode</th>
                                            <th className="mag-eyebrow">Carrier / Vehicle</th>
                                            <th className="mag-eyebrow">Route &amp; Timing</th>
                                            <th className="mag-eyebrow" style={{ textAlign: 'right' }}>Reference</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {transitRows.map((row, idx) => (
                                            <tr key={idx}>
                                                <td style={{ fontWeight: 600, color: row.isTerracottaMode ? 'var(--terracotta)' : 'var(--jungle)' }}>
                                                    {row.modeLabel}
                                                </td>
                                                <td>
                                                    <span style={{ display: 'block', fontWeight: 600, color: 'var(--ink-primary)' }}>
                                                        {row.carrier}
                                                    </span>
                                                    {row.carrierSub && (
                                                        <span style={{ display: 'block', fontSize: '11px', color: 'var(--ink-muted)' }}>
                                                            {row.carrierSub}
                                                        </span>
                                                    )}
                                                </td>
                                                <td>
                                                    <span className="mag-mono" style={{ display: 'block', color: 'var(--ink-primary)', fontWeight: 500 }}>
                                                        {row.route}
                                                    </span>
                                                    {row.timing && (
                                                        <span className="mag-mono" style={{ display: 'block', fontSize: '11px', color: 'var(--ink-muted)' }}>
                                                            {row.timing}
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="mag-mono" style={{ textAlign: 'right', fontWeight: 500, color: 'var(--ink-primary)' }}>
                                                    {row.ref || '—'}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {(inclusionsList.length > 0 || exclusionsList.length > 0) && (
                        <div
                            data-pdf-section="inclusions"
                            className={`mag-inc-grid ${inclusionsList.length === 0 || exclusionsList.length === 0 ? 'is-single' : ''}`}
                            style={!hasTransit ? { marginTop: 0 } : undefined}
                        >
                            {inclusionsList.length > 0 && (
                                <div className="mag-card">
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', paddingBottom: '10px', borderBottom: '1px solid var(--hairline)' }}>
                                        <MagIcon.CheckCircle />
                                        <h3 className="mag-serif" style={{ fontWeight: 700, fontSize: '18px', margin: 0, color: 'var(--ink-primary)' }}>
                                            Inclusions
                                        </h3>
                                    </div>
                                    <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '12px', color: 'var(--ink-body)', lineHeight: 1.55 }}>
                                        {inclusionsList.map((inc, i) => (
                                            <li key={i} data-field={`inclusions[${i}]`}>
                                                • {renderFormattedText(inc)}
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}

                            {exclusionsList.length > 0 && (
                                <div className="mag-card">
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', paddingBottom: '10px', borderBottom: '1px solid var(--hairline)' }}>
                                        <MagIcon.MinusCircle />
                                        <h3 className="mag-serif" style={{ fontWeight: 700, fontSize: '18px', margin: 0, color: 'var(--ink-primary)' }}>
                                            Exclusions
                                        </h3>
                                    </div>
                                    <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '12px', color: 'var(--ink-body)', lineHeight: 1.55 }}>
                                        {exclusionsList.map((exc, i) => (
                                            <li key={i} data-field={`exclusions[${i}]`}>
                                                • {renderFormattedText(exc)}
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                        </div>
                    )}
                </section>
            )}

            {/* ── 06 / FINANCIAL SUMMARY ── */}
            <section data-pdf-section="pricing" className="mag-section">
                <div className="mag-running-head">
                    <span className="mag-eyebrow" style={{ color: 'var(--terracotta)' }}>06 / Financial Summary</span>
                    <span className="mag-eyebrow" style={{ color: 'var(--ink-muted)' }}>{companyName}</span>
                </div>

                {/* Package Invoice */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
                        <h2 className="mag-h2" style={{ fontSize: '30px' }}>Package Invoice</h2>
                        <span className="mag-mono" style={{ fontSize: '12px', color: 'var(--ink-muted)' }}>
                            {[bookingRef, `GROUP OF ${totalPax}`].filter(Boolean).join(' • ')}
                        </span>
                    </div>

                    <div className="mag-table-card">
                        <table className="mag-table">
                            <thead>
                                <tr>
                                    <th className="mag-eyebrow">Description</th>
                                    <th className="mag-eyebrow" style={{ textAlign: 'right' }}>Per Person</th>
                                    <th className="mag-eyebrow" style={{ textAlign: 'right' }}>Total ({totalPax} Pax)</th>
                                </tr>
                            </thead>
                            <tbody>
                                {pricing?.manualOptions && pricing.manualOptions.length > 0 ? (
                                    pricing.manualOptions.map((item: any, idx: number) => {
                                        const { amount } = calcItemClientPrice(item, totalPax, pricing);
                                        const perPersonAmt = totalPax > 0 ? amount / totalPax : amount;
                                        return (
                                            <tr key={item.id || idx}>
                                                <td>
                                                    <span style={{ display: 'block', fontWeight: 600, color: 'var(--ink-primary)' }}>
                                                        {item.name}
                                                    </span>
                                                    {item.description && (
                                                        <span style={{ display: 'block', fontSize: '11px', color: 'var(--ink-muted)' }}>
                                                            {item.description}
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="mag-mono" style={{ textAlign: 'right', color: 'var(--ink-primary)' }}>
                                                    {formatCurrency(perPersonAmt, currency)}
                                                </td>
                                                <td className="mag-mono" style={{ textAlign: 'right', fontWeight: 500, color: 'var(--ink-primary)' }}>
                                                    {formatCurrency(amount, currency)}
                                                </td>
                                            </tr>
                                        );
                                    })
                                ) : (
                                    <tr>
                                        <td>
                                            <span style={{ display: 'block', fontWeight: 600, color: 'var(--ink-primary)' }}>
                                                {title || (itinerary as any)?.tripTitle || (itinerary as any)?.title || 'Curated Tour Package'}
                                            </span>
                                            <span style={{ display: 'block', fontSize: '11px', color: 'var(--ink-muted)' }}>
                                                {[
                                                    totalDays > 0 ? `${totalDays} Days / ${totalNights} Nights` : '',
                                                    paxBreakdown,
                                                ]
                                                    .filter(Boolean)
                                                    .join(' • ')}
                                            </span>
                                        </td>
                                        <td className="mag-mono" style={{ textAlign: 'right', color: 'var(--ink-primary)' }}>
                                            {formatCurrency(totalPax > 0 ? costWithMarkup / totalPax : costWithMarkup, currency)}
                                        </td>
                                        <td className="mag-mono" style={{ textAlign: 'right', fontWeight: 500, color: 'var(--ink-primary)' }}>
                                            {formatCurrency(costWithMarkup, currency)}
                                        </td>
                                    </tr>
                                )}

                                <tr style={{ backgroundColor: 'rgba(243, 237, 227, 0.6)' }}>
                                    <td style={{ fontWeight: 600, color: 'var(--ink-primary)' }}>Subtotal (Excl. Taxes / GST)</td>
                                    <td className="mag-mono" style={{ textAlign: 'right', fontWeight: 500, color: 'var(--ink-primary)' }}>
                                        {formatCurrency(totalPax > 0 ? costWithMarkup / totalPax : costWithMarkup, currency)}
                                    </td>
                                    <td className="mag-mono" style={{ textAlign: 'right', fontWeight: 600, color: 'var(--ink-primary)' }}>
                                        {formatCurrency(costWithMarkup, currency)}
                                    </td>
                                </tr>

                                {(taxAmount > 0 || taxRate > 0) && (
                                    <tr>
                                        <td>
                                            <span style={{ display: 'block', fontWeight: 600, color: 'var(--terracotta)' }}>
                                                Taxes &amp; GST{taxRate > 0 ? ` (${taxRate}%)` : ''}
                                            </span>
                                            <span style={{ display: 'block', fontSize: '11px', color: 'var(--ink-muted)' }}>
                                                Applicable taxes &amp; service levies
                                            </span>
                                        </td>
                                        <td className="mag-mono" style={{ textAlign: 'right', color: 'var(--terracotta)' }}>
                                            {formatCurrency(totalPax > 0 ? taxAmount / totalPax : taxAmount, currency)}
                                        </td>
                                        <td className="mag-mono" style={{ textAlign: 'right', fontWeight: 500, color: 'var(--terracotta)' }}>
                                            {formatCurrency(taxAmount, currency)}
                                        </td>
                                    </tr>
                                )}

                                <tr style={{ backgroundColor: 'var(--jungle)', color: '#ffffff' }}>
                                    <td className="mag-serif" style={{ fontWeight: 700, fontSize: '15px', padding: '14px 16px' }}>
                                        Total Package Investment (Incl. Taxes)
                                    </td>
                                    <td className="mag-mono" style={{ textAlign: 'right', fontWeight: 600, fontSize: '13px', padding: '14px 16px' }}>
                                        {formatCurrency(totalPax > 0 ? displayFinalTotal / totalPax : displayFinalTotal, currency)}
                                    </td>
                                    <td className="mag-mono" style={{ textAlign: 'right', fontWeight: 700, fontSize: '15px', padding: '14px 16px' }}>
                                        {formatCurrency(displayFinalTotal, currency)}
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* Payment Schedule */}
                {milestones.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginTop: '28px' }}>
                        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '12px' }}>
                            <h2 className="mag-h2" style={{ fontSize: '28px' }}>Payment Schedule</h2>
                            <span className="mag-eyebrow" style={{ color: 'var(--terracotta)' }}>
                                {milestones.length} Milestone {milestones.length === 1 ? 'Installment' : 'Installments'}
                            </span>
                        </div>

                        <div className="mag-table-card">
                            <table className="mag-table">
                                <thead>
                                    <tr>
                                        <th className="mag-eyebrow">Milestone</th>
                                        <th className="mag-eyebrow">Due Date</th>
                                        <th className="mag-eyebrow" style={{ textAlign: 'right' }}>Amount</th>
                                        <th className="mag-eyebrow" style={{ textAlign: 'right' }}>Share / Status</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {milestones.map((m: any, idx: number) => {
                                        const mAmount =
                                            typeof m.amount === 'number'
                                                ? m.amount
                                                : typeof m.percentage === 'number'
                                                    ? (displayFinalTotal * m.percentage) / 100
                                                    : 0;
                                        const statusText = m.status || (typeof m.percentage === 'number' ? `${m.percentage}%` : 'Scheduled');
                                        const isPaid = String(statusText).toLowerCase() === 'paid';
                                        const isScheduled = String(statusText).toLowerCase() === 'scheduled' || idx === 0;

                                        return (
                                            <tr key={m.id || idx}>
                                                <td>
                                                    <span style={{ display: 'block', fontWeight: 600, color: 'var(--ink-primary)' }}>
                                                        {idx + 1}. {m.name || m.note || `Installment ${idx + 1}`}
                                                        {typeof m.percentage === 'number' && m.name ? ` (${m.percentage}%)` : ''}
                                                    </span>
                                                    {m.description && (
                                                        <span style={{ display: 'block', fontSize: '11px', color: 'var(--ink-muted)' }}>
                                                            {m.description}
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="mag-mono" style={{ color: 'var(--ink-body)' }}>
                                                    {m.dueDate || m.date || 'Upon Confirmation'}
                                                </td>
                                                <td className="mag-mono" style={{ textAlign: 'right', fontWeight: 500, color: 'var(--ink-primary)' }}>
                                                    {typeof mAmount === 'number' ? formatCurrency(mAmount, currency) : String(mAmount)}
                                                </td>
                                                <td style={{ textAlign: 'right' }}>
                                                    <span
                                                        style={{
                                                            display: 'inline-block',
                                                            padding: '3px 10px',
                                                            borderRadius: '9999px',
                                                            fontSize: '10px',
                                                            fontWeight: 700,
                                                            letterSpacing: '0.06em',
                                                            textTransform: 'uppercase',
                                                            backgroundColor: isPaid
                                                                ? 'rgba(47, 93, 80, 0.12)'
                                                                : isScheduled
                                                                    ? 'rgba(212, 83, 59, 0.14)'
                                                                    : 'var(--warm-tint)',
                                                            color: isPaid
                                                                ? 'var(--jungle)'
                                                                : isScheduled
                                                                    ? 'var(--terracotta)'
                                                                    : 'var(--ink-muted)',
                                                        }}
                                                    >
                                                        {statusText}
                                                    </span>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {/* Policies 3-Column Grid */}
                {policyColumns.length > 0 && (
                    <div
                        data-pdf-section="terms"
                        className="mag-policies-grid"
                        style={{
                            gridTemplateColumns: `repeat(${policyColumns.length}, minmax(0, 1fr))`,
                            marginTop: '24px',
                        }}
                    >
                        {paymentMethodsList.length > 0 && (
                            <div className="mag-card" style={{ padding: '16px' }}>
                                <span className="mag-eyebrow" style={{ color: 'var(--jungle)' }}>Payment Methods</span>
                                <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '11px', color: 'var(--ink-body)', lineHeight: 1.45 }}>
                                    {paymentMethodsList.map((pm, i) => (
                                        <li key={i} data-field={`conditions[${i}]`}>
                                            • {renderFormattedText(pm)}
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}

                        {cancellationPolicyList.length > 0 && (
                            <div className="mag-card" style={{ padding: '16px' }}>
                                <span className="mag-eyebrow" style={{ color: 'var(--terracotta)' }}>Cancellation Policy</span>
                                <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '11px', color: 'var(--ink-body)', lineHeight: 1.45 }}>
                                    {cancellationPolicyList.map((cp, i) => (
                                        <li key={i} data-field={`cancellationPolicy[${i}]`}>
                                            • {renderFormattedText(cp)}
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}

                        {termsAndConditionsList.length > 0 && (
                            <div className="mag-card" style={{ padding: '16px' }}>
                                <span className="mag-eyebrow" style={{ color: 'var(--ink-primary)' }}>Terms &amp; Conditions</span>
                                <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '11px', color: 'var(--ink-body)', lineHeight: 1.45 }}>
                                    {termsAndConditionsList.map((tc, i) => (
                                        <li key={i} data-field={`terms[${i}]`}>
                                            • {renderFormattedText(tc)}
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}
                    </div>
                )}
            </section>

            {/* ── FOOTER ── */}
            <footer data-pdf-section="footer" className="mag-footer">
                {footerCards.length > 0 && (
                    <div
                        className="mag-footer-cards"
                        style={{ gridTemplateColumns: `repeat(${footerCards.length}, minmax(0, 1fr))` }}
                    >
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
                                <div className="mag-footer-card" style={{ gap: '10px' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--terracotta)', paddingBottom: '6px', borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
                                        <MagIcon.Bank />
                                        <span className="mag-eyebrow">Bank Remittance</span>
                                    </div>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                        {bankRows.map((row, rIdx) => (
                                            <div
                                                key={rIdx}
                                                style={{
                                                    display: 'flex',
                                                    alignItems: 'baseline',
                                                    justifyContent: 'space-between',
                                                    gap: '12px',
                                                    paddingBottom: rIdx === bankRows.length - 1 ? 0 : '5px',
                                                    borderBottom: rIdx === bankRows.length - 1 ? 'none' : '1px dashed rgba(255,255,255,0.08)',
                                                }}
                                            >
                                                <span style={{ fontSize: '9.5px', textTransform: 'uppercase', letterSpacing: '0.08em', color: 'rgba(255,255,255,0.55)', flexShrink: 0 }}>
                                                    {row.label}
                                                </span>
                                                <span
                                                    className={row.mono ? 'mag-mono' : undefined}
                                                    style={{
                                                        fontSize: row.mono ? '10.5px' : '11.5px',
                                                        fontWeight: row.label === 'Account No.' || row.label === 'Bank' ? 600 : 500,
                                                        color: '#ffffff',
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
                            <div className="mag-footer-card" style={{ gap: '10px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--terracotta)', paddingBottom: '6px', borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
                                    <MagIcon.ShieldCheck />
                                    <span className="mag-eyebrow">Tax &amp; GSTIN</span>
                                </div>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '12px', paddingBottom: '5px', borderBottom: '1px dashed rgba(255,255,255,0.08)' }}>
                                        <span style={{ fontSize: '9.5px', textTransform: 'uppercase', letterSpacing: '0.08em', color: 'rgba(255,255,255,0.55)' }}>Entity</span>
                                        <span style={{ fontSize: '11.5px', fontWeight: 600, color: '#ffffff', textAlign: 'right' }}>{companyName}</span>
                                    </div>
                                    {bankDetailsObj.gstin && (
                                        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '12px', paddingBottom: bankDetailsObj.pan ? '5px' : 0, borderBottom: bankDetailsObj.pan ? '1px dashed rgba(255,255,255,0.08)' : 'none' }}>
                                            <span style={{ fontSize: '9.5px', textTransform: 'uppercase', letterSpacing: '0.08em', color: 'rgba(255,255,255,0.55)' }}>GSTIN</span>
                                            <span className="mag-mono" style={{ fontSize: '10.5px', fontWeight: 600, color: '#ffffff', textAlign: 'right' }}>{bankDetailsObj.gstin}</span>
                                        </div>
                                    )}
                                    {bankDetailsObj.pan && (
                                        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '12px' }}>
                                            <span style={{ fontSize: '9.5px', textTransform: 'uppercase', letterSpacing: '0.08em', color: 'rgba(255,255,255,0.55)' }}>PAN</span>
                                            <span className="mag-mono" style={{ fontSize: '10.5px', fontWeight: 600, color: '#ffffff', textAlign: 'right' }}>{bankDetailsObj.pan}</span>
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}

                        {footerCards.includes('upi') && (
                            <div className="mag-footer-card" style={{ gap: '10px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--terracotta)', paddingBottom: '6px', borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
                                    <MagIcon.Qr />
                                    <span className="mag-eyebrow">Instant UPI</span>
                                </div>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '12px', paddingBottom: '5px', borderBottom: '1px dashed rgba(255,255,255,0.08)' }}>
                                        <span style={{ fontSize: '9.5px', textTransform: 'uppercase', letterSpacing: '0.08em', color: 'rgba(255,255,255,0.55)' }}>Merchant</span>
                                        <span style={{ fontSize: '11.5px', fontWeight: 600, color: '#ffffff', textAlign: 'right' }}>{companyName}</span>
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '12px' }}>
                                        <span style={{ fontSize: '9.5px', textTransform: 'uppercase', letterSpacing: '0.08em', color: 'rgba(255,255,255,0.55)' }}>UPI ID</span>
                                        <span className="mag-mono" style={{ fontSize: '10.5px', fontWeight: 600, color: '#ffffff', textAlign: 'right', wordBreak: 'break-all' }}>{bankDetailsObj.upiId}</span>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                )}

                <div className="mag-footer-signoff">
                    <div style={{ gridColumn: 'span 6 / span 6', display: 'flex', alignItems: 'center', gap: '14px' }}>
                        {(logoUrl || companyName) && (
                            <AgencyLogoPlaque
                                theme="magazine"
                                logoUrl={logoUrl}
                                companyName={companyName}
                                accentColor={agent.primaryColor}
                                maxHeight={34}
                                maxWidth={108}
                                monogramSize={32}
                                padding="6px 10px"
                            />
                        )}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0 }}>
                            <span className="mag-eyebrow" style={{ color: 'var(--terracotta)' }}>Curated By</span>
                            <h3 data-field="footer.brandName" className="mag-serif" style={{ fontWeight: 700, fontSize: '24px', margin: 0, color: '#ffffff' }}>
                                {companyName}
                            </h3>
                            {agentAddress && (
                                <span style={{ fontSize: '11px', color: 'rgba(255,255,255,0.65)' }}>{agentAddress}</span>
                            )}
                        </div>
                    </div>

                    <div style={{ gridColumn: 'span 6 / span 6', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        <span className="mag-eyebrow" style={{ color: 'rgba(255,255,255,0.55)' }}>Contact Information</span>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12px', color: 'rgba(255,255,255,0.85)' }}>
                            {agentEmail && (
                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                    <MagIcon.Mail />
                                    <span data-field="footer.email" className="mag-mono" style={{ fontSize: '11px' }}>
                                        {agentEmail}
                                    </span>
                                </div>
                            )}
                            {agentPhone && (
                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                    <MagIcon.Phone />
                                    <span data-field="footer.phone" className="mag-mono" style={{ fontSize: '11px' }}>
                                        {agentPhone}
                                    </span>
                                </div>
                            )}
                            {agentWebsite && (
                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                    <MagIcon.Globe />
                                    <span className="mag-mono" style={{ fontSize: '11px' }}>{agentWebsite}</span>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                <div
                    style={{
                        paddingTop: '14px',
                        borderTop: '1px solid rgba(255,255,255,0.15)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        fontSize: '11px',
                        color: 'rgba(255,255,255,0.55)',
                    }}
                >
                    <span className="mag-mono">Generated on {issueDateRaw}</span>
                    <span className="mag-mono">{companyName}</span>
                </div>
            </footer>

            {isHtmlEditor && lightbox && lightbox.images.length > 0 && (
                <div
                    className="mag-lightbox"
                    role="dialog"
                    aria-modal="true"
                    aria-label={lightbox.title}
                    onClick={() => setLightbox(null)}
                >
                    <div className="mag-lightbox-inner" onClick={(e) => e.stopPropagation()}>
                        <img
                            src={lightbox.images[lightbox.index]}
                            alt={`${lightbox.title} photo ${lightbox.index + 1}`}
                            className="mag-lightbox-img"
                            crossOrigin="anonymous"
                        />
                        <div className="mag-lightbox-bar">
                            <span>
                                {lightbox.title} ({lightbox.index + 1} / {lightbox.images.length})
                            </span>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                {lightbox.images.length > 1 && (
                                    <>
                                        <button
                                            type="button"
                                            className="mag-lightbox-btn"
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
                                            className="mag-lightbox-btn"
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
                                    className="mag-lightbox-btn"
                                    onClick={() => setLightbox(null)}
                                    aria-label="Close photo viewer"
                                >
                                    <StitchIcon name="close" size={14} color="#1C1917" />
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};
