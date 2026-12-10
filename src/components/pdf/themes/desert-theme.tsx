"use client";

import React, { useState, useEffect } from 'react';
import type { ThemeProps } from './classic-theme';
import { DEFAULT_CURRENCY } from '@/types/pricing';
import { formatCurrency } from '@/lib/utils/currency';
import { getTotalBudget, getCoverImage, getDayImage, formatTitleCase, formatDate, resolveAboutPlace, renderFormattedText, renderActivityText } from '../utils';
import { PdfDaywiseIndex } from '../pages';
import { groupHotelsByName, extractHotelImageUrls, getTotalHotelNights, type GroupedHotel } from '../shared-blocks';
import { calcPricingFromBaseCost, calcItemClientPrice } from '@/services/financial';
import {
    StitchIcon,
    getValidDayNumbers,
    formatDaySpan,
    formatStayChipLabel,
    calculateDuration,
    parseAirportDisplay,
} from '../logistics-helpers';
import { AgencyLogoPlaque } from '../agency-brand';
import { resolveAgencyBankDetails, PdfBankPaymentCards } from '../bank-details';

const parseList = (text?: any): string[] => {
    if (!text) return [];
    if (Array.isArray(text)) {
        return text.map(s => String(s).trim().replace(/^[-•◆✓✕]\s*/, '')).filter(s => s.length > 0 && s !== '-');
    }
    if (typeof text !== 'string') return [String(text)];
    return text.split('\n').map(s => s.trim().replace(/^[-•◆✓✕]\s*/, '')).filter(s => s.length > 0 && s !== '-');
};

const PAGE_STYLE: React.CSSProperties = {
    display: "flex",
    flexDirection: "column",
    justifyContent: "flex-start",
    pageBreakAfter: "always",
    breakAfter: "page",
    margin: 0,
    padding: 0,
};

const getPrimaryDestination = (itinerary: ThemeProps["itinerary"]) =>
    itinerary.itinerary?.[0]?.areaFocus?.split(',')[0]?.trim() || "Destination";

const getHeroDescription = (itinerary: ThemeProps["itinerary"]) =>
    itinerary.itinerary?.[0]?.timeline?.[0]?.details || "A curated luxury journey designed around your destination.";

const getNightsLabel = (days: number) => `${Math.max(days - 1, 0)} Night${Math.max(days - 1, 0) === 1 ? "" : "s"}`;

const getAgencyDetails = (agent: ThemeProps["agent"]) => {
    const details = [
        agent.agentName,
        agent.agentPhone,
        agent.agentEmail,
        agent.agentWebsite,
    ].filter(Boolean);

    return details;
};

const getAgencyNarrative = (agent: ThemeProps["agent"]) =>
    agent.agentBio || "Available to curate, confirm, and coordinate every element of your journey.";

export const DesertFooter = ({ agent, agencySettings, clientName, itinerary }: { agent: ThemeProps["agent"], agencySettings?: any, clientName?: string, itinerary?: ThemeProps["itinerary"] }) => {
    const bankDetailsObj = resolveAgencyBankDetails({
        agencySettings,
        agent,
        itinerary,
        companyName: agent.companyName,
    });
    return (
    <section
        data-pdf-section="footer"
        style={{
            ...PAGE_STYLE,
            justifyContent: "flex-end",
            background: "#fdfcfb",
            padding: "64px 64px 72px 64px",
            pageBreakAfter: "auto",
            breakAfter: "auto",
        }}
    >
        <div style={{ width: "100%", display: "flex", justifyContent: "center" }}>
            <div style={{
                width: "100%",
                maxWidth: "920px",
                background: "linear-gradient(135deg, #433429 0%, #2a1e16 100%)",
                borderRadius: "28px",
                padding: "56px 48px",
                textAlign: "center",
                boxShadow: "0 24px 60px -12px rgba(67,52,41,0.28)",
                color: "#ffffff",
                position: "relative",
                overflow: "hidden"
            }}>
                {(agent.logoUrl || agent.companyName) && (
                    <div style={{ display: "flex", justifyContent: "center", marginBottom: "20px" }}>
                        <AgencyLogoPlaque
                            theme="desert"
                            logoUrl={agent.logoUrl}
                            companyName={agent.companyName}
                            accentColor={agent.primaryColor}
                            maxHeight={42}
                            maxWidth={140}
                            monogramSize={36}
                            padding="8px 14px"
                        />
                    </div>
                )}
                <h2 style={{ margin: "0 0 12px 0", fontSize: "32px", color: "#ffffff", fontWeight: 500, letterSpacing: "-0.5px" }}>
                     {agent.companyName}
                </h2>
                <p style={{ margin: "0 auto 32px auto", maxWidth: "560px", fontSize: "15px", lineHeight: "1.8", color: "rgba(254, 215, 170, 0.8)", fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}>
                    {getAgencyNarrative(agent)}
                </p>

                {/* Contact pills */}
                <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "16px", marginBottom: "36px", fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}>
                    {agent.agentPhone && (
                        <div style={{ background: "rgba(255,255,255,0.07)", border: "1px solid rgba(255,255,255,0.14)", borderRadius: "999px", padding: "10px 22px", fontSize: "14px", fontWeight: 600, color: "#ffffff", display: "flex", alignItems: "center", gap: "8px" }}>
                            <StitchIcon name="phone" size={14} color="#ffffff" /> <span>{agent.agentPhone}</span>
                        </div>
                    )}
                    {agent.agentEmail && (
                        <div style={{ background: "rgba(255,255,255,0.07)", border: "1px solid rgba(255,255,255,0.14)", borderRadius: "999px", padding: "10px 22px", fontSize: "14px", fontWeight: 600, color: "#ffffff", display: "flex", alignItems: "center", gap: "8px" }}>
                            <StitchIcon name="mail" size={14} color="#ffffff" /> <span>{agent.agentEmail}</span>
                        </div>
                    )}
                    {agent.agentWebsite && (
                        <div style={{ background: "rgba(255,255,255,0.07)", border: "1px solid rgba(255,255,255,0.14)", borderRadius: "999px", padding: "10px 22px", fontSize: "14px", fontWeight: 600, color: "#ffffff", display: "flex", alignItems: "center", gap: "8px" }}>
                            <StitchIcon name="language" size={14} color="#ffffff" /> <span>{agent.agentWebsite}</span>
                        </div>
                    )}
                </div>

                <div style={{ fontSize: "12px", color: "rgba(254, 215, 170, 0.6)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "1.5px", fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}>
                    Curated by {agent.agentName}
                </div>
                
                {bankDetailsObj.hasBankData && (
                    <div style={{ marginTop: "36px", paddingTop: "36px", borderTop: "1px solid rgba(255,255,255,0.12)", fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}>
                        <PdfBankPaymentCards
                            details={bankDetailsObj}
                            config={{
                                cardStyle: {
                                    background: "rgba(0,0,0,0.22)",
                                    borderRadius: "16px",
                                    padding: "18px 20px",
                                    border: "1px solid rgba(255,255,255,0.1)",
                                },
                                eyebrowColor: "#fb923c",
                                labelColor: "rgba(254, 215, 170, 0.7)",
                                valueColor: "#ffffff",
                                dividerColor: "rgba(255,255,255,0.12)",
                                showIcons: true,
                                companyName: agent.companyName,
                            }}
                        />
                    </div>
                )}
                
                <div style={{ textAlign: "center", marginTop: "36px", paddingTop: "20px", borderTop: "1px solid rgba(255,255,255,0.1)", fontSize: "11px", color: "rgba(254, 215, 170, 0.4)", fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}>
                    Prepared {clientName ? `for ${clientName}` : ""} • {agent.companyName ? `Designed by ${agent.companyName}` : "Designed in The Lab"}
                </div>
            </div>
        </div>
    </section>
    );
};

export const DesertTheme = ({
    itinerary, title, clientName, agencySettings, agent, hotels = [], flights = [], cabs = [], buses = [], pricing, baseCost = 0, finalTotal = 0, showTimestamps = true, inclusions, exclusions, termsAndConditions, cancellationPolicy, paymentMethods, daySummaries, aboutPlace, isHtmlEditor = false
}: ThemeProps) => {
    const days = itinerary.itinerary?.length || 0;
    const nights = getNightsLabel(days);
    const currency = (itinerary as any).pricing?.currency || DEFAULT_CURRENCY;
    const totalBudget = formatCurrency(finalTotal || getTotalBudget(itinerary), currency);
    const destination = getPrimaryDestination(itinerary);
    const heroDescription = getHeroDescription(itinerary);
    const agencyDetails = getAgencyDetails(agent);
    const resolvedAbout = resolveAboutPlace(aboutPlace, itinerary);
    
    const adultPax = Number(pricing?.adultPax || 2);
    const childPax = Number(pricing?.childPax || 0);
    const infantPax = Number(pricing?.infantPax || 0);
    const totalPax = adultPax + childPax + infantPax;
    const resolvedBase = baseCost || 0;
    const { baseCost: resolvedBaseCost, markupAmount, costWithMarkup, taxAmount, finalTotal: calculatedFinalTotal } = calcPricingFromBaseCost(resolvedBase, pricing);
    
    const inclusionsList = parseList(inclusions);
    const exclusionsList = parseList(exclusions);
    const paymentMethodsList = parseList(paymentMethods);
    const cancellationPolicyList = parseList(cancellationPolicy);
    const termsAndConditionsList = parseList(termsAndConditions);

    const groupedHotels = groupHotelsByName(hotels);
    const totalDays = Array.isArray(itinerary.itinerary) ? itinerary.itinerary.length : 0;
    const totalHotelNights = getTotalHotelNights(groupedHotels);
    const hasHotels = groupedHotels.length > 0;
    const hasTransit = flights.length > 0 || cabs.length > 0 || buses.length > 0;

    const directFlightsCount = flights.filter((f) => f.flightType !== 'connecting' && !f.connectingDepartureAirport).length;
    const connectingFlightsCount = flights.length - directFlightsCount;
    const flightSummaryText = flights.length === 0
        ? ''
        : connectingFlightsCount === 0
            ? `${flights.length} Direct ${flights.length === 1 ? 'Flight' : 'Flights'}`
            : directFlightsCount === 0
                ? `${flights.length} Connecting ${flights.length === 1 ? 'Flight' : 'Flights'}`
                : `${flights.length} Flights (${directFlightsCount} Direct • ${connectingFlightsCount} Connecting)`;

    const groundSummaryParts: string[] = [];
    if (cabs.length > 0) groundSummaryParts.push(`${cabs.length} ${cabs.length === 1 ? 'Cab' : 'Cabs'}`);
    if (buses.length > 0) groundSummaryParts.push(`${buses.length} ${buses.length === 1 ? 'Coach' : 'Coaches'}`);
    const groundSummaryText = groundSummaryParts.join(' • ');

    const f0Origin = flights.length > 0 ? parseAirportDisplay(flights[0]?.departureAirport).code : '';
    const f0Dest = flights.length > 0 ? parseAirportDisplay(flights[0]?.arrivalAirport).code : '';
    const lastDest = flights.length > 0
        ? parseAirportDisplay(flights[flights.length - 1]?.connectingArrivalAirport || flights[flights.length - 1]?.arrivalAirport).code
        : '';
    const corridorLabel = flights.length > 1 && f0Origin && f0Dest && f0Origin === lastDest && f0Origin !== f0Dest
        ? `${f0Origin} ⇄ ${f0Dest}`
        : (f0Origin && f0Dest && f0Origin !== f0Dest ? `${f0Origin} → ${f0Dest}` : '');

    const kpiCount = (hasHotels ? 1 : 0) + (flights.length > 0 ? 1 : 0) + (groundSummaryText ? 1 : 0);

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
        <div className="desert-wrap" style={{ fontFamily: "'Noto Serif', 'Georgia', serif", backgroundColor: "#fdfcfb", color: "#131314", width: "100%", margin: 0, padding: 0 }}>
            <style>
                {`
                .desert-wrap, .desert-wrap section { margin: 0; padding: 0; }
                .desert-wrap section[data-pdf-section="cover"] { margin-top: 0; padding-top: 0; }
                .desert-wrap *, .desert-wrap *::before, .desert-wrap *::after { box-sizing: border-box; }

                .desert-wrap .table-wrap {
                    overflow-x: auto;
                    border-radius: 16px;
                    border: 1px solid #f3e8d8;
                    background: #fdfcfb;
                    margin-bottom: 60px;
                }
                .desert-wrap table { width: 100%; border-collapse: collapse; table-layout: fixed; display: table !important; }
                .desert-wrap thead { background: #fcfaf7; border-bottom: 1px solid #f3e8d8; display: table-header-group !important; }
                .desert-wrap tbody { display: table-row-group !important; }
                .desert-wrap tr { display: table-row !important; }
                .desert-wrap th {
                    padding: 24px 32px;
                    font-size: 12px;
                    color: #9ca3af;
                    text-transform: uppercase;
                    letter-spacing: 2px;
                    font-weight: 700;
                    border-bottom: 1px solid #f3e8d8;
                    text-align: left;
                    display: table-cell !important;
                }
                .desert-wrap th:last-child { text-align: right; }
                .desert-wrap th:nth-child(2), .desert-wrap th:nth-child(3) { text-align: center; }
                .desert-wrap td {
                    padding: 24px 32px;
                    font-size: 15px;
                    color: #374151;
                    font-weight: 500;
                    border-bottom: 1px solid #f3e8d8;
                    vertical-align: middle;
                    display: table-cell !important;
                }
                .desert-wrap tbody tr:last-child td { border-bottom: none; }
                .desert-wrap td:first-child { font-weight: 700; color: #1f2937; text-align: left; }
                .desert-wrap td:nth-child(2), .desert-wrap td:nth-child(3) { text-align: center; color: #6b7280; }
                .desert-wrap td:last-child { text-align: right; font-family: var(--font-mono); font-weight: 700; color: #111827; }

                .desert-wrap .invoice-table th:nth-child(1) { width: 55%; }
                .desert-wrap .invoice-table th:nth-child(2) { width: 10%; }
                .desert-wrap .invoice-table th:nth-child(3) { width: 15%; }
                .desert-wrap .invoice-table th:nth-child(4) { width: 20%; }

                .desert-wrap .payment-table th:nth-child(1) { width: 40%; }
                .desert-wrap .payment-table th:nth-child(2) { width: 20%; }
                .desert-wrap .payment-table th:nth-child(3) { width: 20%; }
                .desert-wrap .payment-table th:nth-child(4) { width: 20%; }

                /* Stitch Desert Sandstone PDF Logistics Styling */
                .desert-wrap .desert-label {
                    font-family: 'Plus Jakarta Sans', 'Inter', sans-serif;
                    font-size: 10px;
                    font-weight: 600;
                    letter-spacing: 2.5px;
                    text-transform: uppercase;
                }
                .desert-wrap .desert-mono {
                    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, var(--font-mono), monospace;
                    font-variant-numeric: tabular-nums;
                }
                .desert-wrap .desert-card {
                    background: #ffffff;
                    border: 1px solid #f3e8d8;
                    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.03);
                    border-radius: 16px;
                }
                .desert-wrap .desert-feature {
                    background: #ffffff;
                    border: 1px solid #f3e8d8;
                    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.03);
                    border-radius: 22px;
                }
                .desert-wrap .desert-hero-arch {
                    background: #433429;
                    color: #fdf8f0;
                    border-radius: 22px;
                    padding: 28px;
                    display: flex;
                    flex-direction: column;
                    gap: 20px;
                    box-shadow: 0 10px 30px rgba(67, 52, 41, 0.12);
                    page-break-inside: avoid;
                    break-inside: avoid;
                }
                .desert-wrap .desert-hero-kpi-grid {
                    padding-top: 16px;
                    border-top: 1px solid rgba(180, 139, 99, 0.3);
                    display: grid;
                    gap: 12px;
                }
                .desert-wrap .desert-hero-kpi-card {
                    border-radius: 12px;
                    background: rgba(255, 255, 255, 0.05);
                    padding: 10px 16px;
                    display: flex;
                    align-items: center;
                    gap: 10px;
                    min-width: 0;
                }
                .desert-wrap .desert-stays-band {
                    background: #fcfaf7;
                    border: 1px solid #f3e8d8;
                    border-radius: 22px;
                    padding: 24px;
                    display: flex;
                    flex-direction: column;
                    gap: 20px;
                }
                .desert-wrap .desert-secondary-grid {
                    display: grid;
                    grid-template-columns: repeat(2, minmax(0, 1fr));
                    gap: 16px;
                    align-items: stretch;
                }
                .desert-wrap .desert-bento-grid {
                    position: relative;
                    display: grid;
                    overflow: hidden;
                    background: #f3e8d8;
                }
                .desert-wrap .desert-bento-grid.is-featured {
                    height: 208px;
                    border-radius: 14px;
                    gap: 8px;
                }
                .desert-wrap .desert-bento-grid.is-secondary {
                    height: 160px;
                    border-radius: 12px;
                    gap: 6px;
                }
                .desert-wrap .desert-bento-grid.bento-1 {
                    grid-template-columns: 1fr;
                    grid-template-rows: 1fr;
                }
                .desert-wrap .desert-bento-grid.bento-2 {
                    grid-template-columns: repeat(3, minmax(0, 1fr));
                    grid-template-rows: 1fr;
                }
                .desert-wrap .desert-bento-grid.bento-3 {
                    grid-template-columns: repeat(12, minmax(0, 1fr));
                    grid-template-rows: repeat(2, minmax(0, 1fr));
                }
                .desert-wrap .desert-bento-cell {
                    position: relative;
                    overflow: hidden;
                    width: 100%;
                    height: 100%;
                    min-width: 0;
                    min-height: 0;
                }
                .desert-wrap .desert-bento-cell.span-7-2 {
                    grid-column: span 7 / span 7;
                    grid-row: span 2 / span 2;
                }
                .desert-wrap .desert-bento-cell.span-5-1 {
                    grid-column: span 5 / span 5;
                    grid-row: span 1 / span 1;
                }
                .desert-wrap .desert-bento-cell.span-2-1 {
                    grid-column: span 2 / span 2;
                }
                .desert-wrap .desert-bento-btn {
                    border: 0;
                    padding: 0;
                    background: transparent;
                    cursor: pointer;
                    display: block;
                }
                .desert-wrap .desert-bento-cell img {
                    width: 100%;
                    height: 100%;
                    object-fit: cover;
                    display: block;
                }
                .desert-wrap .desert-stay-chip {
                    padding: 4px 12px;
                    border-radius: 9999px;
                    background: #fff7ed;
                    border: 1px solid #ffedd5;
                    color: #c2410c;
                    line-height: 1.4;
                }
                .desert-wrap .desert-photo-pill {
                    position: absolute;
                    bottom: 10px;
                    right: 10px;
                    padding: 4px 10px;
                    border-radius: 9999px;
                    background: rgba(67, 52, 41, 0.85);
                    color: #ffffff;
                    line-height: 1.4;
                    pointer-events: none;
                }
                .desert-wrap .desert-transit-grid {
                    display: grid;
                    grid-template-columns: repeat(2, minmax(0, 1fr));
                    gap: 16px;
                    align-items: stretch;
                }
                .desert-wrap .desert-transit-grid.is-single {
                    grid-template-columns: 1fr;
                }
                .desert-wrap .desert-transit-item-span-2 {
                    grid-column: span 2 / span 2;
                }
                .desert-wrap .desert-flight-route-box {
                    background: #fcfaf7;
                    border: 1px solid #f3e8d8;
                    border-radius: 12px;
                    padding: 12px;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 8px;
                }
                .desert-wrap .desert-flight-footer {
                    background: #fff7ed;
                    border-top: 1px dashed #efe5d8;
                    padding: 10px 16px;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 12px;
                }
                .desert-wrap .desert-ground-card {
                    background: #fdf8f0;
                    border: 1px solid #f5e6d3;
                    border-radius: 16px;
                    padding: 16px;
                    display: flex;
                    flex-direction: column;
                    justify-content: space-between;
                    gap: 10px;
                    page-break-inside: avoid;
                    break-inside: avoid;
                }
                .desert-wrap .desert-lightbox {
                    position: fixed;
                    inset: 0;
                    z-index: 9999;
                    background: rgba(42, 30, 22, 0.92);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    padding: 24px;
                }
                .desert-wrap .desert-lightbox-inner {
                    position: relative;
                    max-width: 960px;
                    width: 100%;
                    display: flex;
                    flex-direction: column;
                    gap: 12px;
                    align-items: center;
                }
                .desert-wrap .desert-lightbox-img {
                    max-width: 100%;
                    max-height: 78vh;
                    object-fit: contain;
                    border-radius: 14px;
                    box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45);
                }
                .desert-wrap .desert-lightbox-bar {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    width: 100%;
                    color: #fdf8f0;
                    font-family: 'Plus Jakarta Sans', 'Inter', sans-serif;
                    font-size: 13px;
                }
                .desert-wrap .desert-lightbox-btn {
                    background: rgba(255, 255, 255, 0.12);
                    border: 1px solid rgba(255, 255, 255, 0.22);
                    color: #ffffff;
                    border-radius: 8px;
                    padding: 6px 12px;
                    cursor: pointer;
                    font-size: 12px;
                    font-weight: 600;
                    display: inline-flex;
                    align-items: center;
                    gap: 4px;
                }
                `}
            </style>
            <section data-pdf-section="cover" style={{ ...PAGE_STYLE, background: "#fdfcfb", margin: 0, padding: 0, marginTop: 0, paddingTop: 0 }}>
                <div style={{ position: "relative", height: "620px", overflow: "hidden", margin: 0, padding: 0, marginTop: 0, paddingTop: 0 }}>
                    {getCoverImage(itinerary) ? (
                        <img src={getCoverImage(itinerary)} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", display: "block" }} crossOrigin="anonymous" />
                    ) : null}
                    <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, rgba(42,30,22,0.55) 0%, rgba(0,0,0,0.22) 45%, rgba(28,18,12,0.72) 100%)" }} />
                    {/* Agency brand stamp — top right */}
                    {(agent.logoUrl || agent.companyName) && (
                        <div style={{ position: "absolute", top: "32px", right: "64px", zIndex: 10 }}>
                            <AgencyLogoPlaque
                                theme="desert"
                                logoUrl={agent.logoUrl}
                                companyName={agent.companyName}
                                accentColor={agent.primaryColor}
                                showName={Boolean(agent.companyName)}
                                maxHeight={38}
                                maxWidth={128}
                                monogramSize={30}
                                padding="8px 14px"
                            />
                        </div>
                    )}
                    <div style={{ position: "absolute", left: "64px", right: "64px", bottom: "72px", color: "#ffffff" }}>
                        <h1 data-field="itinerary.title" style={{ margin: "0 0 24px 0", fontSize: "64px", lineHeight: "0.98", fontWeight: 500, letterSpacing: "-0.8px" }}>
                            {title}
                        </h1>
                        <p style={{ margin: 0, maxWidth: "760px", fontSize: "21px", lineHeight: "1.7", color: "rgba(255,255,255,0.92)", fontWeight: 400 }}>
                            {heroDescription}
                        </p>
                    </div>
                </div>

                <div data-pdf-section="quick-stats" style={{ background: "#ffffff", borderBottom: "1px solid #f3f4f6", padding: "42px 64px" }}>
                    <div style={{ display: "flex", gap: "20px" }}>
                        {[
                            clientName ? { label: "Guest / Client", value: clientName, icon: <StitchIcon name="person" size={18} color="#ea580c" /> } : null,
                            { label: "Duration", value: `${days} Days / ${nights}`, icon: <StitchIcon name="calendar_today" size={18} color="#ea580c" /> },
                            { label: "Total Budget", value: totalBudget, icon: <span style={{ fontSize: "16px", fontWeight: 700 }}>₹</span> },
                            { label: "Location", value: destination, icon: <StitchIcon name="location_on" size={18} color="#ea580c" /> },
                        ].filter(Boolean).map((item: any, index) => (
                            <div key={index} style={{ flex: 1, display: "flex", alignItems: "center", gap: "14px" }}>
                                <div style={{ width: "44px", height: "44px", borderRadius: "999px", background: "#fff7ed", border: "1px solid #ffedd5", display: "flex", alignItems: "center", justifyContent: "center", color: "#ea580c", fontSize: "16px", fontWeight: 700, flexShrink: 0 }}>
                                    {item.icon}
                                </div>
                                <div style={{ minWidth: 0 }}>
                                    <p style={{ margin: "0 0 3px 0", fontSize: "10px", textTransform: "uppercase", letterSpacing: "1.5px", color: "#9ca3af", fontWeight: 700, fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}>
                                        {item.label}
                                    </p>
                                    <p style={{ margin: 0, fontSize: "15px", color: "#1f2937", fontWeight: 700, fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                        {item.value}
                                    </p>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            <section data-pdf-section="agency-details" style={{ ...PAGE_STYLE, background: "#ffffff", padding: "88px 64px 72px 64px" }}>
                <div style={{ maxWidth: "960px" }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "24px", flexWrap: "wrap", marginBottom: "28px" }}>
                        <div>
                            <p style={{ margin: "0 0 12px 0", fontSize: "11px", textTransform: "uppercase", letterSpacing: "3px", color: "#fb923c", fontWeight: 700, fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}>
                                Your Travel Agency
                            </p>
                            <h2 data-field="agency.companyName" style={{ margin: 0, fontSize: "52px", lineHeight: "1.08", color: "#111827", fontWeight: 500 }}>
                                {agent.companyName}
                            </h2>
                        </div>
                        {agent.logoUrl && (
                            <AgencyLogoPlaque
                                theme="desert"
                                logoUrl={agent.logoUrl}
                                companyName={agent.companyName}
                                accentColor={agent.primaryColor}
                                maxHeight={50}
                                maxWidth={160}
                                padding="10px 16px"
                            />
                        )}
                    </div>
                    <p style={{ margin: "0 0 28px 0", fontSize: "17px", lineHeight: "1.9", color: "#6b7280", fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}>
                        {getAgencyNarrative(agent)}
                    </p>

                    <div style={{ display: "grid", gridTemplateColumns: clientName ? "1fr 1fr" : "1fr", gap: "24px" }}>
                        <div style={{ background: "#fcfaf7", border: "1px solid #f3e8d8", borderRadius: "22px", padding: "32px 34px" }}>
                            <p style={{ margin: "0 0 18px 0", fontSize: "12px", textTransform: "uppercase", letterSpacing: "3px", color: "#b48b63", fontWeight: 700, fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}>
                                Agency Details
                            </p>
                            <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                                <div style={{ paddingBottom: "10px", borderBottom: "1px solid #efe5d8" }}>
                                    <p style={{ margin: "0 0 4px 0", fontSize: "11px", textTransform: "uppercase", letterSpacing: "2px", color: "#9ca3af", fontWeight: 700, fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}>Consultant</p>
                                    <p data-field="consultant.name" style={{ margin: 0, fontSize: "15px", fontWeight: 600, color: "#433429", fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}>{agent.agentName}</p>
                                </div>
                                {agent.agentPhone && (
                                    <div style={{ paddingBottom: "10px", borderBottom: "1px solid #efe5d8" }}>
                                        <p style={{ margin: "0 0 4px 0", fontSize: "11px", textTransform: "uppercase", letterSpacing: "2px", color: "#9ca3af", fontWeight: 700, fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}>Phone</p>
                                        <p data-field="agency.phone" style={{ margin: 0, fontSize: "15px", fontWeight: 600, color: "#433429", fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}>{agent.agentPhone}</p>
                                    </div>
                                )}
                                {agent.agentEmail && (
                                    <div style={{ paddingBottom: "10px", borderBottom: "1px solid #efe5d8" }}>
                                        <p style={{ margin: "0 0 4px 0", fontSize: "11px", textTransform: "uppercase", letterSpacing: "2px", color: "#9ca3af", fontWeight: 700, fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}>Email</p>
                                        <p data-field="agency.email" style={{ margin: 0, fontSize: "15px", fontWeight: 600, color: "#433429", fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}>{agent.agentEmail}</p>
                                    </div>
                                )}
                                {agent.agentWebsite && (
                                    <div>
                                        <p style={{ margin: "0 0 4px 0", fontSize: "11px", textTransform: "uppercase", letterSpacing: "2px", color: "#9ca3af", fontWeight: 700, fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}>Website</p>
                                        <p style={{ margin: 0, fontSize: "15px", fontWeight: 600, color: "#433429", fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}>{agent.agentWebsite}</p>
                                    </div>
                                )}
                            </div>
                        </div>

                        {clientName && (
                            <div style={{ background: "#fcfaf7", border: "1px solid #f3e8d8", borderRadius: "22px", padding: "32px 34px" }}>
                                <p style={{ margin: "0 0 18px 0", fontSize: "12px", textTransform: "uppercase", letterSpacing: "3px", color: "#b48b63", fontWeight: 700, fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}>
                                    Client Details
                                </p>
                                <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                                    <div style={{ paddingBottom: "10px", borderBottom: "1px solid #efe5d8" }}>
                                        <p style={{ margin: "0 0 4px 0", fontSize: "11px", textTransform: "uppercase", letterSpacing: "2px", color: "#9ca3af", fontWeight: 700, fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}>Client Name</p>
                                        <p data-field="booking.guestNames" style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "#433429", fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}>{clientName}</p>
                                    </div>
                                    <div style={{ paddingBottom: "10px", borderBottom: "1px solid #efe5d8" }}>
                                        <p style={{ margin: "0 0 4px 0", fontSize: "11px", textTransform: "uppercase", letterSpacing: "2px", color: "#9ca3af", fontWeight: 700, fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}>Adults</p>
                                        <p style={{ margin: 0, fontSize: "15px", fontWeight: 600, color: "#433429", fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}>{adultPax} {adultPax === 1 ? 'Adult' : 'Adults'}</p>
                                    </div>
                                    <div style={{ paddingBottom: infantPax > 0 ? "10px" : "0", borderBottom: infantPax > 0 ? "1px solid #efe5d8" : "none" }}>
                                        <p style={{ margin: "0 0 4px 0", fontSize: "11px", textTransform: "uppercase", letterSpacing: "2px", color: "#9ca3af", fontWeight: 700, fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}>Children</p>
                                        <p style={{ margin: 0, fontSize: "15px", fontWeight: 600, color: "#433429", fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}>{childPax} {childPax === 1 ? 'Child' : 'Children'}</p>
                                    </div>
                                    {infantPax > 0 && (
                                        <div>
                                            <p style={{ margin: "0 0 4px 0", fontSize: "11px", textTransform: "uppercase", letterSpacing: "2px", color: "#9ca3af", fontWeight: 700, fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}>Infants</p>
                                            <p style={{ margin: 0, fontSize: "15px", fontWeight: 600, color: "#433429", fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}>{infantPax} {infantPax === 1 ? 'Infant' : 'Infants'}</p>
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </section>

            {/* About The Destination */}
            {resolvedAbout && (
                <section data-pdf-section="about" style={{ padding: "88px 64px", background: "#fcfaf7" }}>
                    <div style={{ display: "flex", gap: "50px", alignItems: "flex-start", maxWidth: "1000px", margin: "0 auto" }}>
                        {(resolvedAbout.heroImageUrl || (Array.isArray(itinerary.itinerary) && itinerary.itinerary.length > 0 && getDayImage(itinerary.itinerary[0]))) ? (
                            <div style={{ flex: "0 0 350px", position: "relative" }}>
                                <div style={{ position: "absolute", top: "-15px", left: "-15px", width: "100%", height: "100%", border: "2px solid #e6d5c3", borderRadius: "16px" }} />
                                <img data-field="aboutPlace.heroImageUrl" src={resolvedAbout.heroImageUrl || getDayImage(itinerary.itinerary[0])} alt="Destination" style={{ position: "relative", width: "100%", height: "450px", objectFit: "cover", borderRadius: "16px", display: "block", zIndex: 1, boxShadow: "0 20px 40px rgba(0,0,0,0.08)" }} crossOrigin="anonymous" />
                            </div>
                        ) : null}
                        <div style={{ flex: 1, paddingTop: "20px" }}>
                            <p style={{ margin: "0 0 16px 0", fontSize: "12px", textTransform: "uppercase", letterSpacing: "4px", color: "#b48b63", fontWeight: 700, fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}>About The Destination</p>
                            <h2 data-field="aboutPlace.title" style={{ margin: "0 0 24px 0", fontSize: "40px", color: "#111827", fontWeight: 500, lineHeight: "1.1" }}>{resolvedAbout.title}</h2>
                            <div data-field="aboutPlace.description" style={{ margin: "0 0 32px 0", color: "#4b5563", fontSize: "16px", lineHeight: "1.9", fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}>{renderFormattedText(resolvedAbout.description)}</div>
                            
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "24px" }}>
                                {(resolvedAbout.highlights || []).map((hl: string, i: number) => (
                                    <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: "16px" }}>
                                        <div style={{ flexShrink: 0, width: "32px", height: "32px", borderRadius: "50%", background: "#f3e8d8", display: "flex", alignItems: "center", justifyContent: "center", color: "#b48b63", fontSize: "12px", marginTop: "4px" }}><StitchIcon name="auto_awesome" size={15} color="#b48b63" /></div>
                                        <span data-field={`aboutPlace.highlights[${i}]`} style={{ fontSize: "15px", color: "#1f2937", fontWeight: 500, lineHeight: "1.6", fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}>{renderFormattedText(hl)}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </section>
            )}

            <section style={{ ...PAGE_STYLE, background: "#433429" }}>
                <PdfDaywiseIndex itinerary={itinerary} accentColor={agent.primaryColor} theme="desert" daySummaries={daySummaries} />
            </section>

            <section data-pdf-section="journey" style={{ padding: "88px 64px", background: "#fafafa" }}>
                <div style={{ textAlign: "center", marginBottom: "72px", pageBreakInside: "avoid", breakInside: "avoid" }}>
                    <p style={{ margin: "0 0 16px 0", fontSize: "11px", textTransform: "uppercase", letterSpacing: "4px", color: "#9ca3af", fontWeight: 700, fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}>
                        Your Journey
                    </p>
                    <h2 style={{ margin: 0, fontSize: "44px", color: "#111827", fontWeight: 500 }}>
                        Curated Experiences
                    </h2>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: "48px" }}>
                    {Array.isArray(itinerary.itinerary) && itinerary.itinerary.map((day, index) => {
                        const dayImg = getDayImage(day);
                        return (
                        <article key={index} data-pdf-section={`day-${index}`} style={{ display: "flex", gap: "40px", alignItems: "center", pageBreakInside: "avoid", breakInside: "avoid", flexDirection: index % 2 === 0 ? "row" : "row-reverse" }}>
                            {dayImg ? (
                                <div style={{ flex: "0 0 32%", overflow: "hidden", borderRadius: "8px" }}>
                                    <img src={dayImg} alt={formatTitleCase(day.areaFocus)} style={{ width: "100%", height: "256px", objectFit: "cover", display: "block" }} crossOrigin="anonymous" />
                                </div>
                            ) : null}
                            <div style={{ flex: 1 }}>
                                <div style={{ display: "inline-flex", alignItems: "center", gap: "8px", background: "#433429", color: "#ffffff", padding: "4px 14px", borderRadius: "999px", fontSize: "11.5px", fontWeight: 700, letterSpacing: "0.05em", textTransform: "uppercase", fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif", marginBottom: "10px", boxShadow: "0 2px 8px rgba(67,52,41,0.18)" }}>
                                    <span>Day {index + 1}</span>
                                    <span style={{ opacity: 0.65 }}>•</span>
                                    <span style={{ color: "#fed7aa" }}>{formatDate(day.date) || "Full Day"}</span>
                                </div>
                                <h3 data-field={`days[${index}].location`} style={{ margin: "0 0 10px 0", fontSize: "30px", color: "#1f2937", fontWeight: 500 }}>
                                    {formatTitleCase(day.areaFocus)}
                                </h3>
                                {((day as any).stayCity || (day as any).meals) && (
                                    <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", margin: "0 0 14px 0", fontSize: "12px", fontWeight: 600, color: "#c2410c" }}>
                                        {(day as any).stayCity && <span style={{ background: "rgba(194, 65, 12, 0.08)", padding: "2px 8px", borderRadius: "4px", display: "inline-flex", alignItems: "center", gap: "5px" }}><StitchIcon name="hotel" size={13} color="currentColor" /> Stay: {(day as any).stayCity}</span>}
                                        {(day as any).meals && <span style={{ background: "rgba(194, 65, 12, 0.08)", padding: "2px 8px", borderRadius: "4px", display: "inline-flex", alignItems: "center", gap: "5px" }}><StitchIcon name="restaurant" size={13} color="currentColor" /> Meals: {(day as any).meals}</span>}
                                    </div>
                                )}
                                <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: "10px", fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}>
                                    {day.timeline?.map((step, si) => {
                                        const showTime = showTimestamps !== false && Boolean(step.time);
                                        return (
                                        <li key={si} style={{ display: "flex", alignItems: "flex-start", gap: "10px" }}>
                                            {!showTime && (
                                                <span style={{ flexShrink: 0, marginTop: "7px", width: "6px", height: "6px", borderRadius: "50%", background: "#fb923c", display: "inline-block" }} />
                                            )}
                                            <div style={{ flex: 1, fontSize: "14px", lineHeight: "1.7", color: "#6b7280", display: showTime ? "flex" : "block", alignItems: showTime ? "flex-start" : undefined, gap: showTime ? "12px" : undefined }}>
                                                {showTime && (
                                                    <span style={{ fontWeight: 700, color: "#fb923c", fontSize: "12px", textTransform: "uppercase", letterSpacing: "0.05em", flexShrink: 0, minWidth: "74px", lineHeight: "1.9" }}>{step.time}</span>
                                                )}
                                                <div data-field={`days[${index}].activities[${si}]`} style={{ flex: 1 }}>{renderActivityText(step.details)}</div>
                                            </div>
                                        </li>
                                        );
                                    }) || <li style={{ fontSize: "14px", color: "#6b7280" }}>{formatDate(day.date)}</li>}
                                </ul>
                            </div>
                        </article>
                    ); })}
                </div>
            </section>

            {/* Travel & Logistics (Stitch Desert Sandstone PDF Design) */}
            {(hasHotels || hasTransit) && (() => {
                const useFeaturedLead = groupedHotels.length % 2 === 1;
                const featuredHotel = useFeaturedLead ? groupedHotels[0] : null;
                const gridHotels = useFeaturedLead ? groupedHotels.slice(1) : groupedHotels;

                const renderBentoGallery = (h: GroupedHotel, isFeatured: boolean) => {
                    const validImages = extractHotelImageUrls(h);
                    const visibleImages = validImages.slice(0, 3);
                    const photoCount = validImages.length;
                    if (photoCount === 0) return null;

                    const layoutClass = photoCount >= 3 ? 'bento-3' : photoCount === 2 ? 'bento-2' : 'bento-1';
                    const stayChip = formatStayChipLabel(h.stays, h.nights);

                    return (
                        <div className={`desert-bento-grid ${isFeatured ? 'is-featured' : 'is-secondary'} ${layoutClass}`}>
                            {visibleImages.map((src, imgIdx) => {
                                const spanClass = photoCount >= 3
                                    ? (imgIdx === 0 ? 'desert-bento-cell span-7-2' : 'desert-bento-cell span-5-1')
                                    : photoCount === 2
                                        ? (imgIdx === 0 ? 'desert-bento-cell span-2-1' : 'desert-bento-cell')
                                        : 'desert-bento-cell';

                                return isHtmlEditor ? (
                                    <button
                                        key={imgIdx}
                                        type="button"
                                        className={`${spanClass} desert-bento-btn`}
                                        onClick={() => setLightbox({ images: validImages, index: imgIdx, title: h.name || '' })}
                                        aria-label={`View ${h.name || 'stay'} photo ${imgIdx + 1}`}
                                    >
                                        <img src={src} alt={`${h.name || 'Stay'} view ${imgIdx + 1}`} crossOrigin="anonymous" />
                                    </button>
                                ) : (
                                    <div key={imgIdx} className={spanClass}>
                                        <img src={src} alt={`${h.name || 'Stay'} view ${imgIdx + 1}`} crossOrigin="anonymous" />
                                    </div>
                                );
                            })}
                            {stayChip && (
                                <span
                                    className="desert-label desert-stay-chip"
                                    style={{
                                        position: "absolute",
                                        top: isFeatured ? "12px" : "10px",
                                        left: isFeatured ? "12px" : "10px",
                                        padding: isFeatured ? "4px 12px" : "3px 10px",
                                        pointerEvents: "none",
                                    }}
                                >
                                    {stayChip}
                                </span>
                            )}
                            <span
                                className="desert-label desert-photo-pill"
                                style={{
                                    bottom: isFeatured ? "12px" : "10px",
                                    right: isFeatured ? "12px" : "10px",
                                    padding: isFeatured ? "4px 12px" : "3px 10px",
                                }}
                            >
                                {photoCount} {photoCount === 1 ? 'Photo' : 'Photos'}
                            </span>
                        </div>
                    );
                };

                const renderDesertHotelCard = (h: GroupedHotel, idx: number, isFeatured: boolean) => {
                    const validImages = extractHotelImageUrls(h);
                    const hasPhotos = validImages.length > 0;
                    const stayChip = formatStayChipLabel(h.stays, h.nights);
                    const starsCount = typeof h.starRating === 'number' && h.starRating > 0
                        ? Math.min(5, Math.round(h.starRating))
                        : 0;

                    const metaEntries = [
                        h.checkIn ? { label: isFeatured ? 'Check-in' : 'In', value: h.checkIn, isRef: false } : null,
                        h.checkOut ? { label: isFeatured ? 'Check-out' : 'Out', value: h.checkOut, isRef: false } : null,
                        h.bookingRef ? { label: 'Ref', value: h.bookingRef, isRef: true } : null,
                    ].filter(Boolean) as Array<{ label: string; value: string; isRef: boolean }>;

                    return (
                        <article
                            key={`hotel-${h.id || idx}`}
                            className={isFeatured ? 'desert-feature' : 'desert-card'}
                            style={{
                                padding: isFeatured ? '16px' : '14px',
                                display: 'flex',
                                flexDirection: 'column',
                                justifyContent: 'space-between',
                                gap: isFeatured ? '16px' : '14px',
                                pageBreakInside: 'avoid',
                                breakInside: 'avoid',
                            }}
                        >
                            <div style={{ display: 'flex', flexDirection: 'column', gap: isFeatured ? '16px' : '12px' }}>
                                {hasPhotos ? renderBentoGallery(h, isFeatured) : (stayChip ? (
                                    <div>
                                        <span className="desert-label desert-stay-chip" style={{ display: 'inline-block' }}>
                                            {stayChip}
                                        </span>
                                    </div>
                                ) : null)}

                                <div
                                    style={{
                                        display: 'flex',
                                        flexDirection: isFeatured ? 'row' : 'column',
                                        alignItems: isFeatured ? 'center' : 'stretch',
                                        justifyContent: 'space-between',
                                        flexWrap: isFeatured ? 'wrap' : 'nowrap',
                                        gap: '14px',
                                        padding: '0 4px',
                                    }}
                                >
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                                        {!hasPhotos && (
                                            <div style={{ width: '38px', height: '38px', background: '#fdf8f0', border: '1px solid #f5e6d3', borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                                <StitchIcon name="hotel" size={18} color="#b48b63" />
                                            </div>
                                        )}
                                        <div style={{ minWidth: 0 }}>
                                            {h.address && (
                                                <span className="desert-label" style={{ display: 'block', color: '#b48b63' }}>
                                                    {h.address}
                                                </span>
                                            )}
                                            <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', flexWrap: 'wrap', marginTop: h.address ? '2px' : '0' }}>
                                                {h.name && (
                                                    <h4 style={{ margin: 0, fontFamily: "'Noto Serif', 'Georgia', serif", fontWeight: 700, fontSize: isFeatured ? '20px' : '17px', lineHeight: 1.3, color: '#111827' }}>
                                                        {h.name}
                                                    </h4>
                                                )}
                                                {starsCount > 0 && (
                                                    <span style={{ fontSize: '12px', color: '#ea580c', letterSpacing: '1px', flexShrink: 0 }} aria-label={`${starsCount} stars`}>
                                                        {'★'.repeat(starsCount)}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    {isFeatured && metaEntries.length > 0 && (
                                        <div style={{ background: '#fdf8f0', border: '1px solid #f5e6d3', borderRadius: '16px', padding: '10px 16px', display: 'flex', alignItems: 'center', gap: '18px', flexWrap: 'wrap' }}>
                                            {metaEntries.map((entry, mIdx) => (
                                                <div
                                                    key={entry.label}
                                                    style={{
                                                        paddingLeft: mIdx > 0 ? '18px' : '0',
                                                        borderLeft: mIdx > 0 ? '1px dashed #efe5d8' : 'none',
                                                    }}
                                                >
                                                    <span className="desert-label" style={{ display: 'block', color: '#6b7280' }}>{entry.label}</span>
                                                    <span className="desert-mono" style={{ display: 'block', fontWeight: 600, fontSize: '12px', color: entry.isRef ? '#c2410c' : '#433429', marginTop: '2px' }}>
                                                        {entry.value}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>

                            {!isFeatured && metaEntries.length > 0 && (
                                <div
                                    style={{
                                        background: '#fdf8f0',
                                        border: '1px solid #f5e6d3',
                                        borderRadius: '12px',
                                        padding: '12px',
                                        display: 'grid',
                                        gridTemplateColumns: `repeat(${metaEntries.length}, minmax(0, 1fr))`,
                                        gap: '8px',
                                    }}
                                >
                                    {metaEntries.map((entry, mIdx) => (
                                        <div
                                            key={entry.label}
                                            style={{
                                                paddingLeft: mIdx > 0 ? '8px' : '0',
                                                borderLeft: mIdx > 0 ? '1px dashed #efe5d8' : 'none',
                                                textAlign: entry.isRef && metaEntries.length > 1 ? 'right' : 'left',
                                                minWidth: 0,
                                            }}
                                        >
                                            <span className="desert-label" style={{ display: 'block', color: '#6b7280' }}>{entry.label}</span>
                                            <span className="desert-mono" style={{ display: 'block', fontWeight: 600, fontSize: '12px', color: entry.isRef ? '#c2410c' : '#433429', marginTop: '2px', wordBreak: 'break-word' }}>
                                                {entry.value}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </article>
                    );
                };

                const renderFlightLegRoute = (
                    fromAirport?: string,
                    toAirport?: string,
                    depTime?: string,
                    arrTime?: string,
                    durationLabel?: string
                ) => {
                    const fromParsed = parseAirportDisplay(fromAirport);
                    const toParsed = parseAirportDisplay(toAirport);
                    if (!fromParsed.code && !toParsed.code && !depTime && !arrTime) return null;

                    return (
                        <div className="desert-flight-route-box">
                            <div style={{ minWidth: 0 }}>
                                {fromParsed.code && (
                                    <span style={{ display: 'block', fontFamily: "'Noto Serif', 'Georgia', serif", fontWeight: 700, fontSize: fromParsed.code.length > 5 ? '15px' : '20px', color: '#433429', lineHeight: 1.15 }}>
                                        {fromParsed.code}
                                    </span>
                                )}
                                {depTime && (
                                    <span className="desert-mono" style={{ display: 'block', fontSize: '11px', color: '#6b7280', marginTop: '2px' }}>
                                        {depTime}
                                    </span>
                                )}
                                {fromParsed.city && (
                                    <span style={{ display: 'block', fontSize: '10px', color: '#9ca3af', marginTop: '1px', fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}>
                                        {fromParsed.city}
                                    </span>
                                )}
                            </div>

                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px', flexShrink: 0 }}>
                                {durationLabel && (
                                    <span className="desert-mono" style={{ fontSize: '10px', color: '#b48b63', fontWeight: 600 }}>
                                        {durationLabel}
                                    </span>
                                )}
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#ea580c' }}>
                                    <span style={{ width: '28px', borderTop: '1px dashed #b48b63', display: 'inline-block' }} />
                                    <StitchIcon name="flight" size={16} color="#ea580c" />
                                    <span style={{ width: '28px', borderTop: '1px dashed #b48b63', display: 'inline-block' }} />
                                </div>
                            </div>

                            <div style={{ textAlign: 'right', minWidth: 0 }}>
                                {toParsed.code && (
                                    <span style={{ display: 'block', fontFamily: "'Noto Serif', 'Georgia', serif", fontWeight: 700, fontSize: toParsed.code.length > 5 ? '15px' : '20px', color: '#433429', lineHeight: 1.15 }}>
                                        {toParsed.code}
                                    </span>
                                )}
                                {arrTime && (
                                    <span className="desert-mono" style={{ display: 'block', fontSize: '11px', color: '#6b7280', marginTop: '2px' }}>
                                        {arrTime}
                                    </span>
                                )}
                                {toParsed.city && (
                                    <span style={{ display: 'block', fontSize: '10px', color: '#9ca3af', marginTop: '1px', fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}>
                                        {toParsed.city}
                                    </span>
                                )}
                            </div>
                        </div>
                    );
                };

                const groundEntries = [
                    ...cabs.map((c, idx) => {
                        const cDays = getValidDayNumbers(c.dayIndex, c.dayIndices);
                        const cDayLabel = formatDaySpan(cDays);
                        return {
                            key: `cab-${c.id || idx}`,
                            icon: 'directions_car' as const,
                            badgeText: `Cab${cDayLabel ? ` • ${cDayLabel}` : ''}`,
                            refText: c.bookingRef,
                            title: c.vehicleType,
                            details: [
                                c.route,
                                c.pickupTime ? `Pickup ${c.pickupTime}` : '',
                                c.driverName,
                                c.driverContact,
                            ].filter(Boolean).join(' • '),
                        };
                    }),
                    ...buses.map((b, idx) => {
                        const bDays = getValidDayNumbers(b.dayIndex, b.dayIndices);
                        const bDayLabel = formatDaySpan(bDays);
                        return {
                            key: `bus-${b.id || idx}`,
                            icon: 'directions_bus' as const,
                            badgeText: `Coach${bDayLabel ? ` • ${bDayLabel}` : ''}`,
                            refText: b.pnr,
                            title: b.busType,
                            details: [
                                b.route,
                                b.departureTime ? `Departs ${b.departureTime}` : '',
                                b.reportingTime ? `Report ${b.reportingTime}` : '',
                            ].filter(Boolean).join(' • '),
                        };
                    }),
                ];

                return (
                    <section data-pdf-section="accommodations" style={{ padding: "88px 64px", background: "#fdfcfb" }}>
                        <div style={{ maxWidth: "1000px", margin: "0 auto", display: "flex", flexDirection: "column", gap: "28px" }}>

                            {/* WARM ESPRESSO HERO ARCH (#433429, 22px radius) */}
                            <header className="desert-hero-arch">
                                <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: "16px", flexWrap: "wrap" }}>
                                    <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                                        <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: "36px", height: "36px", borderRadius: "9999px", background: "rgba(251, 146, 60, 0.2)", color: "#fb923c", flexShrink: 0 }}>
                                            <StitchIcon name="explore" size={18} color="#fb923c" />
                                        </span>
                                        <div>
                                            <span className="desert-label" style={{ display: "block", color: "#b48b63" }}>
                                                Logistics
                                            </span>
                                            <h2 style={{ margin: "4px 0 0 0", fontFamily: "'Noto Serif', 'Georgia', serif", fontWeight: 700, fontSize: "30px", lineHeight: 1.15, color: "#ffffff", letterSpacing: "-0.02em" }}>
                                                Travel &amp; Accommodations
                                            </h2>
                                        </div>
                                    </div>
                                    {corridorLabel && (
                                        <span className="desert-mono" style={{ fontSize: "12px", color: "#fb923c", flexShrink: 0 }}>
                                            {corridorLabel}
                                        </span>
                                    )}
                                </div>

                                {kpiCount > 0 && (
                                    <div className="desert-hero-kpi-grid" style={{ gridTemplateColumns: `repeat(${kpiCount}, minmax(0, 1fr))` }}>
                                        {hasHotels && (
                                            <div className="desert-hero-kpi-card">
                                                <StitchIcon name="hotel" size={18} color="#fb923c" />
                                                <div style={{ minWidth: 0 }}>
                                                    <span className="desert-label" style={{ display: "block", color: "#b48b63" }}>Residences</span>
                                                    <span style={{ display: "block", fontFamily: "'Noto Serif', 'Georgia', serif", fontWeight: 600, fontSize: "14px", color: "#ffffff", marginTop: "2px" }}>
                                                        {groupedHotels.length} {groupedHotels.length === 1 ? 'Stay' : 'Stays'}
                                                        {totalHotelNights > 0 ? ` • ${totalHotelNights} ${totalHotelNights === 1 ? 'Night' : 'Nights'}` : ''}
                                                    </span>
                                                </div>
                                            </div>
                                        )}
                                        {flights.length > 0 && (
                                            <div className="desert-hero-kpi-card">
                                                <StitchIcon name="flight_takeoff" size={18} color="#fb923c" />
                                                <div style={{ minWidth: 0 }}>
                                                    <span className="desert-label" style={{ display: "block", color: "#b48b63" }}>Air Route</span>
                                                    <span style={{ display: "block", fontFamily: "'Noto Serif', 'Georgia', serif", fontWeight: 600, fontSize: "14px", color: "#ffffff", marginTop: "2px" }}>
                                                        {flightSummaryText}
                                                    </span>
                                                </div>
                                            </div>
                                        )}
                                        {groundSummaryText && (
                                            <div className="desert-hero-kpi-card">
                                                <StitchIcon name={cabs.length > 0 ? 'directions_car' : 'directions_bus'} size={18} color="#fb923c" />
                                                <div style={{ minWidth: 0 }}>
                                                    <span className="desert-label" style={{ display: "block", color: "#b48b63" }}>Transfers</span>
                                                    <span style={{ display: "block", fontFamily: "'Noto Serif', 'Georgia', serif", fontWeight: 600, fontSize: "14px", color: "#ffffff", marginTop: "2px" }}>
                                                        {groundSummaryText}
                                                    </span>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </header>

                            {/* STAYS BENTO MOSAIC (#fcfaf7 secondary section band) */}
                            {hasHotels && (
                                <div className="desert-stays-band">
                                    <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: "12px", flexWrap: "wrap" }}>
                                        <h3 style={{ margin: 0, fontFamily: "'Noto Serif', 'Georgia', serif", fontWeight: 700, fontSize: "24px", color: "#433429" }}>
                                            Sanctuaries &amp; Stays
                                        </h3>
                                        <span className="desert-label" style={{ color: "#b48b63" }}>
                                            {groupedHotels.length} {groupedHotels.length === 1 ? 'Property' : 'Properties'}
                                            {totalHotelNights > 0 ? ` • ${totalHotelNights} ${totalHotelNights === 1 ? 'Night' : 'Nights'}` : ''}
                                        </span>
                                    </div>

                                    {featuredHotel && renderDesertHotelCard(featuredHotel, 0, true)}

                                    {gridHotels.length > 0 && (
                                        <div className="desert-secondary-grid">
                                            {gridHotels.map((h, i) => renderDesertHotelCard(h, useFeaturedLead ? i + 1 : i, false))}
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* TRANSIT TICKET STUBS & GROUND TRANSFER STRIPS */}
                            {hasTransit && (
                                <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                                    <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", padding: "0 4px", gap: "12px", flexWrap: "wrap" }}>
                                        <h3 style={{ margin: 0, fontFamily: "'Noto Serif', 'Georgia', serif", fontWeight: 700, fontSize: "24px", color: "#433429" }}>
                                            Air &amp; Ground Journeys
                                        </h3>
                                        <span className="desert-label" style={{ color: "#b48b63" }}>
                                            {[
                                                flights.length > 0 ? (flights.length === 1 ? 'Flight' : 'Flights') : '',
                                                cabs.length > 0 ? (cabs.length === 1 ? 'Cab' : 'Cabs') : '',
                                                buses.length > 0 ? (buses.length === 1 ? 'Coach' : 'Coaches') : '',
                                            ].filter(Boolean).join(' • ')}
                                        </span>
                                    </div>

                                    {/* TOP ROW: PERFORATED FLIGHT TICKET STUBS */}
                                    {flights.length > 0 && (
                                        <div className={`desert-transit-grid${flights.length === 1 ? ' is-single' : ''}`}>
                                            {flights.map((f, idx) => {
                                                const fDays = getValidDayNumbers(f.dayIndex, f.dayIndices);
                                                const fDayLabel = formatDaySpan(fDays);
                                                const isConnecting = f.flightType === 'connecting' || Boolean(f.connectingDepartureAirport || f.connectingArrivalAirport);
                                                const leg1Dur = calculateDuration(f.departure, f.arrival);
                                                const leg2Dur = isConnecting ? calculateDuration(f.connectingDeparture, f.connectingArrival) : null;
                                                const isReturnFlight = flights.length > 1 && idx === flights.length - 1 && totalDays > 1 && fDays.includes(totalDays - 1);
                                                const leg1Title = [f.airline, f.flightNumber].filter(Boolean).join(' ');
                                                const leg2Title = [f.connectingAirline, f.connectingFlightNumber].filter(Boolean).join(' ');
                                                const statusBadge = [
                                                    isConnecting ? 'Connecting' : (f.flightType === 'direct' ? 'Direct' : ''),
                                                    leg1Dur?.formatted,
                                                ].filter(Boolean).join(' • ');
                                                const terminalFooter = [f.terminal, isConnecting ? f.connectingTerminal : ''].filter(Boolean).join(' • ');
                                                const pnrFooter = [
                                                    f.pnr,
                                                    isConnecting && f.connectingPnr && f.connectingPnr !== f.pnr ? f.connectingPnr : '',
                                                ].filter(Boolean).join(' / ');
                                                const isLastOdd = flights.length > 1 && flights.length % 2 === 1 && idx === flights.length - 1;

                                                return (
                                                    <article
                                                        key={`flight-${f.id || idx}`}
                                                        className={`desert-card${isLastOdd ? ' desert-transit-item-span-2' : ''}`}
                                                        style={{ overflow: "hidden", display: "flex", flexDirection: "column", justifyContent: "space-between", pageBreakInside: "avoid", breakInside: "avoid" }}
                                                    >
                                                        <div style={{ padding: "16px", display: "flex", flexDirection: "column", gap: "12px" }}>
                                                            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", flexWrap: "wrap" }}>
                                                                <span className="desert-label desert-stay-chip" style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "4px 10px" }}>
                                                                    <StitchIcon name={isReturnFlight ? 'flight_land' : 'flight_takeoff'} size={13} color="#c2410c" />
                                                                    <span>Flight{fDayLabel ? ` • ${fDayLabel}` : ''}</span>
                                                                </span>
                                                                {statusBadge && (
                                                                    <span className="desert-label" style={{ color: "#b48b63" }}>
                                                                        {statusBadge}
                                                                    </span>
                                                                )}
                                                            </div>

                                                            {leg1Title && (
                                                                <h4 style={{ margin: 0, fontFamily: "'Noto Serif', 'Georgia', serif", fontWeight: 600, fontSize: "16px", color: "#111827" }}>
                                                                    {leg1Title}
                                                                </h4>
                                                            )}

                                                            {renderFlightLegRoute(f.departureAirport, f.arrivalAirport, f.departure, f.arrival)}

                                                            {f.layover && (
                                                                <div style={{ display: "inline-flex", alignItems: "center", gap: "6px", background: "#fff7ed", border: "1px solid #ffedd5", borderRadius: "8px", padding: "6px 10px", fontSize: "11px", fontWeight: 600, color: "#c2410c", fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif", alignSelf: "flex-start" }}>
                                                                    <StitchIcon name="schedule" size={12} color="#c2410c" />
                                                                    <span>Layover: {f.layover}</span>
                                                                </div>
                                                            )}

                                                            {isConnecting && (leg2Title || f.connectingDepartureAirport || f.connectingArrivalAirport || f.connectingDeparture || f.connectingArrival) && (
                                                                <div style={{ display: "flex", flexDirection: "column", gap: "8px", paddingTop: "8px", borderTop: "1px dashed #efe5d8" }}>
                                                                    {leg2Title && (
                                                                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
                                                                            <span style={{ fontFamily: "'Noto Serif', 'Georgia', serif", fontWeight: 600, fontSize: "14px", color: "#111827" }}>
                                                                                {leg2Title}
                                                                            </span>
                                                                            {leg2Dur && (
                                                                                <span className="desert-label" style={{ color: "#b48b63" }}>
                                                                                    Leg 2 • {leg2Dur.formatted}
                                                                                </span>
                                                                            )}
                                                                        </div>
                                                                    )}
                                                                    {renderFlightLegRoute(f.connectingDepartureAirport, f.connectingArrivalAirport, f.connectingDeparture, f.connectingArrival)}
                                                                </div>
                                                            )}
                                                        </div>

                                                        {(terminalFooter || pnrFooter) && (
                                                            <div className="desert-flight-footer">
                                                                {terminalFooter ? (
                                                                    <span className="desert-label" style={{ color: "#6b7280" }}>{terminalFooter}</span>
                                                                ) : <span />}
                                                                {pnrFooter && (
                                                                    <span className="desert-mono" style={{ fontWeight: 600, fontSize: "12px", color: "#c2410c" }}>
                                                                        {pnrFooter}
                                                                    </span>
                                                                )}
                                                            </div>
                                                        )}
                                                    </article>
                                                );
                                            })}
                                        </div>
                                    )}

                                    {/* BOTTOM ROW: WARM CREAM GROUND TRANSFER STRIPS */}
                                    {groundEntries.length > 0 && (
                                        <div className={`desert-transit-grid${groundEntries.length === 1 ? ' is-single' : ''}`}>
                                            {groundEntries.map((item, idx) => {
                                                const isLastOdd = groundEntries.length > 1 && groundEntries.length % 2 === 1 && idx === groundEntries.length - 1;
                                                return (
                                                    <article
                                                        key={item.key}
                                                        className={`desert-ground-card${isLastOdd ? ' desert-transit-item-span-2' : ''}`}
                                                    >
                                                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
                                                            <span className="desert-label" style={{ color: "#c2410c", display: "inline-flex", alignItems: "center", gap: "6px" }}>
                                                                <StitchIcon name={item.icon} size={14} color="#c2410c" />
                                                                <span>{item.badgeText}</span>
                                                            </span>
                                                            {item.refText && (
                                                                <span className="desert-mono" style={{ fontWeight: 600, fontSize: "12px", color: "#433429" }}>
                                                                    {item.refText}
                                                                </span>
                                                            )}
                                                        </div>

                                                        {item.title && (
                                                            <h4 style={{ margin: 0, fontFamily: "'Noto Serif', 'Georgia', serif", fontWeight: 700, fontSize: "16px", color: "#111827" }}>
                                                                {item.title}
                                                            </h4>
                                                        )}

                                                        {item.details && (
                                                            <p style={{ margin: 0, fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif", fontSize: "12px", color: "#374151", lineHeight: 1.5 }}>
                                                                {item.details}
                                                            </p>
                                                        )}
                                                    </article>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    </section>
                );
            })()}

            {/* Inclusions & Exclusions */}
            {(inclusionsList.length > 0 || exclusionsList.length > 0) && (
                <section data-pdf-section="inclusions" style={{ padding: "88px 64px", background: "#fcfaf7" }}>
                    <div style={{ display: "flex", gap: "60px", maxWidth: "1000px", margin: "0 auto" }}>
                        {inclusionsList.length > 0 && (
                            <div style={{ flex: 1 }}>
                                <p style={{ margin: "0 0 12px 0", fontSize: "11px", textTransform: "uppercase", letterSpacing: "3px", color: "#fb923c", fontWeight: 700, fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}>What's Included</p>
                                <h3 style={{ margin: "0 0 32px 0", fontSize: "32px", color: "#111827", fontWeight: 500 }}>Inclusions</h3>
                                <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: "16px", fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}>
                                    {inclusionsList.map((inc, i) => (
                                        <li key={i} style={{ display: "flex", alignItems: "flex-start", gap: "16px", fontSize: "15px", color: "#374151", lineHeight: "1.7", fontWeight: 500 }}>
                                            <StitchIcon name="check" size={16} color="#fb923c" style={{ marginTop: "4px", flexShrink: 0 }} />
                                            <span data-field={`inclusions[${i}]`}>{renderFormattedText(inc)}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}
                        {exclusionsList.length > 0 && (
                            <div style={{ flex: 1 }}>
                                <p style={{ margin: "0 0 12px 0", fontSize: "11px", textTransform: "uppercase", letterSpacing: "3px", color: "#9ca3af", fontWeight: 700, fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}>What's Not Included</p>
                                <h3 style={{ margin: "0 0 32px 0", fontSize: "32px", color: "#111827", fontWeight: 500 }}>Exclusions</h3>
                                <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: "16px", fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}>
                                    {exclusionsList.map((exc, i) => (
                                        <li key={i} style={{ display: "flex", alignItems: "flex-start", gap: "16px", fontSize: "15px", color: "#6b7280", lineHeight: "1.7", fontWeight: 500 }}>
                                            <StitchIcon name="close" size={16} color="#9ca3af" style={{ marginTop: "4px", flexShrink: 0 }} />
                                            <span data-field={`exclusions[${i}]`}>{renderFormattedText(exc)}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}
                    </div>
                </section>
            )}

            {/* Pricing & Invoice */}
            <section data-pdf-section="pricing" style={{ padding: "88px 64px", background: "#ffffff" }}>
                <div style={{ textAlign: "center", marginBottom: "60px", pageBreakInside: "avoid", breakInside: "avoid" }}>
                    <p style={{ margin: "0 0 16px 0", fontSize: "11px", textTransform: "uppercase", letterSpacing: "4px", color: "#b48b63", fontWeight: 700, fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}>Commercials</p>
                    <h2 style={{ margin: 0, fontSize: "40px", color: "#111827", fontWeight: 500 }}>Payment Summary</h2>
                </div>

                <div style={{ maxWidth: "1000px", margin: "0 auto", fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}>
                    <div style={{ background: "#fdfcfb", border: "1px solid #f3e8d8", borderRadius: "16px", overflow: "hidden", marginBottom: "60px", boxShadow: "0 10px 30px rgba(0,0,0,0.02)" }}>
                        <div className="table-wrap" style={{ border: "none", borderRadius: 0, boxShadow: "none", margin: 0 }}>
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
                                            <td>{title || (itinerary as any)?.tripTitle || (itinerary as any)?.title || 'Package'}{adultPax > 0 ? ` (for ${adultPax} Adults${childPax ? `, ${childPax} Children` : ''})` : ''}</td>
                                            <td>1</td>
                                            <td>{formatCurrency(costWithMarkup, currency)}</td>
                                            <td>{formatCurrency(costWithMarkup, currency)}</td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                        <div style={{ background: "#fcfaf7", borderTop: "1px solid #f3e8d8", padding: "24px 32px", display: "flex", flexDirection: "column", gap: "10px", alignItems: "flex-end" }}>
                            <div style={{ display: "flex", justifyContent: "space-between", width: "320px", fontSize: "14px", color: "#6b7280" }}>
                                <span>Subtotal</span>
                                <span style={{ fontWeight: 600, color: "#1f2937" }}>{formatCurrency(costWithMarkup, currency)}</span>
                            </div>
                            <div style={{ display: "flex", justifyContent: "space-between", width: "320px", fontSize: "14px", color: "#6b7280" }}>
                                <span>Taxes & Fees{pricing?.taxPercentage ? ` (${pricing.taxPercentage}%)` : ''}</span>
                                <span style={{ fontWeight: 600, color: "#1f2937" }}>{taxAmount > 0 ? `+ ${formatCurrency(taxAmount, currency)}` : formatCurrency(taxAmount, currency)}</span>
                            </div>
                            <div style={{ width: "320px", height: "1px", background: "#f3e8d8", margin: "4px 0" }}></div>
                            <div style={{ display: "flex", justifyContent: "space-between", width: "320px", fontSize: "20px", color: "#b48b63", fontWeight: 800, fontFamily: "var(--font-mono)" }}>
                                <span>Grand Total</span>
                                <span>{formatCurrency(calculatedFinalTotal, currency)}</span>
                            </div>
                        </div>
                    </div>
 
                    {/* Payment Schedule — full width */}
                    {pricing?.milestones && pricing.milestones.length > 0 && (
                        <div style={{ background: "#fcfaf7", border: "1px solid #f3e8d8", borderRadius: "16px", padding: "32px", marginBottom: "40px" }}>
                            <h3 style={{ margin: "0 0 24px 0", fontSize: "18px", color: "#111827", fontWeight: 700, fontFamily: "'Noto Serif', 'Georgia', serif" }}>Payment Schedule</h3>
                            <div className="table-wrap" style={{ border: "none", borderRadius: 0, boxShadow: "none", margin: 0, background: "transparent" }}>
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
                                                    <td>{m.dueDate || m.date || 'Upon Confirmation'}</td>
                                                    <td>{pct ? `${pct}%` : '—'}</td>
                                                    <td>{formatCurrency(amount, currency)}</td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {/* Policies & Methods — below, side by side */}
                    {(paymentMethodsList.length > 0 || cancellationPolicyList.length > 0) && (
                        <div style={{ display: "flex", gap: "40px" }}>
                            {cancellationPolicyList.length > 0 && (
                                <div style={{ flex: 1, background: "#fcfaf7", border: "1px solid #f3e8d8", borderRadius: "16px", padding: "32px" }}>
                                    <h3 style={{ margin: "0 0 20px 0", fontSize: "16px", color: "#111827", fontWeight: 700, fontFamily: "'Noto Serif', 'Georgia', serif" }}>Cancellation Policy</h3>
                                    <div style={{ fontSize: "14px", color: "#6b7280", lineHeight: "1.7" }}>
                                        {cancellationPolicyList.map((p, i) => <div key={i}>• <span data-field={`cancellationPolicy[${i}]`}>{renderFormattedText(p)}</span></div>)}
                                    </div>
                                </div>
                            )}
                            {paymentMethodsList.length > 0 && (
                                <div style={{ flex: 1, background: "#fcfaf7", border: "1px solid #f3e8d8", borderRadius: "16px", padding: "32px" }}>
                                    <h3 style={{ margin: "0 0 20px 0", fontSize: "16px", color: "#111827", fontWeight: 700, fontFamily: "'Noto Serif', 'Georgia', serif" }}>Accepted Payment Methods</h3>
                                    <div style={{ fontSize: "14px", color: "#6b7280", lineHeight: "1.7" }}>
                                        {paymentMethodsList.map((p, i) => <div key={i}>• <span data-field={`conditions[${i}]`}>{renderFormattedText(p)}</span></div>)}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                    {termsAndConditionsList.length > 0 && (
                        <div style={{ marginTop: "32px", background: "#fcfaf7", border: "1px solid #f3e8d8", borderRadius: "16px", padding: "32px" }}>
                            <h3 style={{ margin: "0 0 20px 0", fontSize: "16px", color: "#111827", fontWeight: 700, fontFamily: "'Noto Serif', 'Georgia', serif" }}>Terms & Conditions</h3>
                            <div style={{ fontSize: "14px", color: "#6b7280", lineHeight: "1.7" }}>
                                {termsAndConditionsList.map((p, i) => <div key={i}>• <span data-field={`terms[${i}]`}>{renderFormattedText(p)}</span></div>)}
                            </div>
                        </div>
                    )}
                </div>
            </section>
            <DesertFooter agent={agent} agencySettings={agencySettings} clientName={clientName} itinerary={itinerary} />

            {isHtmlEditor && lightbox && lightbox.images.length > 0 && (
                <div
                    className="desert-lightbox"
                    role="dialog"
                    aria-modal="true"
                    aria-label={lightbox.title || 'Photo viewer'}
                    onClick={() => setLightbox(null)}
                >
                    <div className="desert-lightbox-inner" onClick={(e) => e.stopPropagation()}>
                        <img
                            src={lightbox.images[lightbox.index]}
                            alt={`${lightbox.title || 'Hotel'} photo ${lightbox.index + 1}`}
                            className="desert-lightbox-img"
                            crossOrigin="anonymous"
                        />
                        <div className="desert-lightbox-bar">
                            <span>
                                {lightbox.title ? `${lightbox.title} • ` : ''}
                                {lightbox.index + 1} / {lightbox.images.length}
                            </span>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                {lightbox.images.length > 1 && (
                                    <>
                                        <button
                                            type="button"
                                            className="desert-lightbox-btn"
                                            onClick={() => setLightbox((prev) => prev ? { ...prev, index: (prev.index - 1 + prev.images.length) % prev.images.length } : null)}
                                        >
                                            Prev
                                        </button>
                                        <button
                                            type="button"
                                            className="desert-lightbox-btn"
                                            onClick={() => setLightbox((prev) => prev ? { ...prev, index: (prev.index + 1) % prev.images.length } : null)}
                                        >
                                            Next
                                        </button>
                                    </>
                                )}
                                <button
                                    type="button"
                                    className="desert-lightbox-btn"
                                    onClick={() => setLightbox(null)}
                                    aria-label="Close photo viewer"
                                >
                                    <StitchIcon name="close" size={14} color="#ffffff" />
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
