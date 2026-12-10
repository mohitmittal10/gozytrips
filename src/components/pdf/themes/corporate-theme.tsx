"use client";

import React, { useState, useEffect } from 'react';
import type { ThemeProps } from './classic-theme';
import { DEFAULT_CURRENCY } from '@/types/pricing';
import { getCurrencySymbol, formatCurrency } from '@/lib/utils/currency';
import { getTotalBudget, getDayImage, formatTitleCase, formatDistance, formatDate, renderFormattedText, renderActivityText } from '../utils';
import { getThematicBackground, glassStyles } from '../styles';
import { PdfDaywiseIndex } from '../pages';
import { groupHotelsByName, extractHotelImageUrls, getTotalHotelNights } from '../shared-blocks';
import {
    StitchIcon,
    getValidDayNumbers,
    formatDaySpan,
    formatStayChipLabel,
    calculateDuration,
    parseAirportDisplay,
} from '../logistics-helpers';
import { AgencyLogoPlaque, getContrastTextColor } from '../agency-brand';
import { calcPricingFromBaseCost, calcItemClientPrice } from '@/services/financial';
import { resolveAgencyBankDetails, PdfBankPaymentCards } from '../bank-details';

const parseList = (text?: any): string[] => {
    if (!text) return [];
    if (Array.isArray(text)) {
        return text.map(s => String(s).trim().replace(/^[-•◆✓✕]\s*/, '')).filter(s => s.length > 0 && s !== '-');
    }
    if (typeof text !== 'string') return [String(text)];
    return text.split('\n').map(s => s.trim().replace(/^[-•◆✓✕]\s*/, '')).filter(s => s.length > 0 && s !== '-');
};

export const CorporateTheme = ({
    itinerary, title, clientName, agencySettings, agent, hotels = [], flights = [], cabs = [], buses = [], pricing, baseCost = 0, finalTotal = 0, showTimestamps = true, inclusions, exclusions, termsAndConditions, cancellationPolicy, paymentMethods, daySummaries, aboutPlace, isHtmlEditor = false
}: ThemeProps) => {
    const brandColor = agent.primaryColor || "#0f172a";
    const brandTextColor = getContrastTextColor(brandColor, "#ffffff");
    const brandSubTextColor = brandTextColor === "#ffffff" ? "#e2e8f0" : "#334155";
    const brandDividerColor = brandTextColor === "#ffffff" ? "rgba(255,255,255,0.22)" : "rgba(15,23,42,0.22)";
    const totalActivities = Array.isArray(itinerary.itinerary) ? itinerary.itinerary.reduce((s, d) => s + (d.timeline?.length || 0), 0) : 0;
    const currency = pricing?.currency || DEFAULT_CURRENCY;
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
    const airTransitSummary = flights.length === 0
        ? ''
        : connectingFlightsCount === 0
            ? `${flights.length} Direct ${flights.length === 1 ? 'Flight' : 'Flights'}`
            : directFlightsCount === 0
                ? `${flights.length} Connecting ${flights.length === 1 ? 'Flight' : 'Flights'}`
                : `${flights.length} Flights (${directFlightsCount} Direct • ${connectingFlightsCount} Connecting)`;

    const groundFleetSummary = [
        cabs.length > 0 ? `${cabs.length} ${cabs.length === 1 ? 'Cab' : 'Cabs'}` : '',
        buses.length > 0 ? `${buses.length} ${buses.length === 1 ? 'Coach' : 'Coaches'}` : '',
    ].filter(Boolean).join(' • ');

    const transitModeLabel = [
        flights.length > 0 && 'Air',
        cabs.length > 0 && 'Private Cab',
        buses.length > 0 && 'Scenic Coach',
    ].filter(Boolean).join(' • ');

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
        <div className="corporate-wrap" style={{ fontFamily: "'Montserrat', 'Helvetica Neue', sans-serif", backgroundColor: "#f8fafc", backgroundImage: `url("${getThematicBackground(itinerary, 'corporate', brandColor)}")`, backgroundRepeat: "repeat", color: "#1e293b", width: "100%" }}>
            <style>
                {`
                @import url('https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600;700;800&display=swap');
                .corporate-wrap *, .corporate-wrap *::before, .corporate-wrap *::after { box-sizing: border-box; }

                .corporate-wrap .table-wrap {
                    overflow-x: auto;
                    border-radius: 8px;
                    border: 1px solid rgba(148,163,184,0.3);
                    background: rgba(255,255,255,0.8);
                    margin-bottom: 40px;
                }
                .corporate-wrap table { width: 100%; border-collapse: collapse; table-layout: fixed; display: table !important; }
                .corporate-wrap thead { display: table-header-group !important; }
                .corporate-wrap tbody { display: table-row-group !important; }
                .corporate-wrap tr { display: table-row !important; }
                .corporate-wrap th {
                    padding: 16px 20px;
                    font-size: 11px;
                    color: ${brandColor};
                    text-transform: uppercase;
                    letter-spacing: 1px;
                    font-weight: 800;
                    border-bottom: 1px solid rgba(148,163,184,0.3);
                    text-align: left;
                    display: table-cell !important;
                }
                .corporate-wrap th:last-child { text-align: right; }
                .corporate-wrap th:nth-child(2), .corporate-wrap th:nth-child(3) { text-align: center; }
                .corporate-wrap td {
                    padding: 16px 20px;
                    font-size: 13px;
                    color: #334155;
                    font-weight: 500;
                    border-bottom: 1px solid rgba(148,163,184,0.15);
                    vertical-align: middle;
                    display: table-cell !important;
                }
                .corporate-wrap tbody tr:last-child td { border-bottom: none; }
                .corporate-wrap td:first-child { font-weight: 700; color: #0f172a; text-align: left; }
                .corporate-wrap td:nth-child(2), .corporate-wrap td:nth-child(3) { text-align: center; color: #475569; }
                .corporate-wrap td:last-child { text-align: right; font-family: var(--font-mono); font-weight: 700; color: #0f172a; }

                .corporate-wrap .invoice-table th:nth-child(1) { width: 55%; }
                .corporate-wrap .invoice-table th:nth-child(2) { width: 10%; }
                .corporate-wrap .invoice-table th:nth-child(3) { width: 15%; }
                .corporate-wrap .invoice-table th:nth-child(4) { width: 20%; }

                .corporate-wrap .payment-table th:nth-child(1) { width: 40%; }
                .corporate-wrap .payment-table th:nth-child(2) { width: 20%; }
                .corporate-wrap .payment-table th:nth-child(3) { width: 20%; }
                .corporate-wrap .payment-table th:nth-child(4) { width: 20%; }

                /* Stitch Corporate Executive PDF Logistics Styling */
                .corporate-wrap .cx-mono {
                    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, var(--font-mono), monospace;
                    font-variant-numeric: tabular-nums;
                }
                .corporate-wrap .cx-card {
                    background: rgba(255, 255, 255, 0.82);
                    border: 1px solid rgba(148, 163, 184, 0.28);
                    border-radius: 8px;
                    overflow: hidden;
                    page-break-inside: avoid;
                }
                .corporate-wrap .cx-tint {
                    background: rgba(15, 23, 42, 0.04);
                }
                .corporate-wrap .cx-kpi-strip {
                    background: rgba(15, 23, 42, 0.04);
                    border: 1px solid rgba(148, 163, 184, 0.25);
                    border-radius: 8px;
                    display: grid;
                    grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
                    margin-bottom: 24px;
                }
                .corporate-wrap .cx-kpi-cell {
                    padding: 10px 16px;
                    border-right: 1px solid rgba(148, 163, 184, 0.25);
                    min-width: 0;
                }
                .corporate-wrap .cx-kpi-cell:last-child {
                    border-right: none;
                }
                .corporate-wrap .cx-kpi-lbl {
                    display: block;
                    font-weight: 700;
                    font-size: 10px;
                    text-transform: uppercase;
                    letter-spacing: 0.8px;
                    color: #64748b;
                    margin-bottom: 2px;
                }
                .corporate-wrap .cx-kpi-val {
                    display: block;
                    font-weight: 700;
                    font-size: 12px;
                    color: ${brandColor};
                }
                .corporate-wrap .cx-subhead {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 12px;
                    padding: 0 4px;
                    margin-bottom: 10px;
                    flex-wrap: wrap;
                }
                .corporate-wrap .cx-subhead-title {
                    margin: 0;
                    font-weight: 800;
                    font-size: 13.5px;
                    text-transform: uppercase;
                    letter-spacing: 0.8px;
                    color: ${brandColor};
                }
                .corporate-wrap .cx-subhead-meta {
                    font-weight: 700;
                    font-size: 10px;
                    text-transform: uppercase;
                    letter-spacing: 0.8px;
                    color: #64748b;
                }

                /* Scoped Executive Schedule Table overrides generic .corporate-wrap th/td */
                .corporate-wrap table.cx-schedule-table {
                    width: 100%;
                    border-collapse: collapse;
                    table-layout: fixed;
                    display: table !important;
                }
                .corporate-wrap table.cx-schedule-table thead {
                    background: rgba(15, 23, 42, 0.04);
                    border-bottom: 1px solid rgba(148, 163, 184, 0.28);
                    display: table-header-group !important;
                }
                .corporate-wrap table.cx-schedule-table th {
                    padding: 10px 14px;
                    font-size: 10px;
                    font-weight: 700;
                    text-transform: uppercase;
                    letter-spacing: 0.8px;
                    color: ${brandColor};
                    border-bottom: 1px solid rgba(148, 163, 184, 0.28);
                    text-align: left !important;
                }
                .corporate-wrap table.cx-schedule-table th:last-child {
                    text-align: right !important;
                }
                .corporate-wrap table.cx-schedule-table td {
                    padding: 12px 14px;
                    font-size: 12px;
                    font-weight: 400;
                    color: #334155;
                    border-bottom: 1px solid rgba(148, 163, 184, 0.22);
                    vertical-align: top;
                    text-align: left !important;
                    word-break: break-word;
                }
                .corporate-wrap table.cx-schedule-table tbody tr:last-child td {
                    border-bottom: none;
                }
                .corporate-wrap table.cx-schedule-table td:last-child {
                    text-align: right !important;
                    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, var(--font-mono), monospace;
                    font-variant-numeric: tabular-nums;
                    font-weight: 600;
                    color: ${brandColor};
                }
                .corporate-wrap .cx-mode-badge {
                    display: inline-flex;
                    align-items: center;
                    gap: 4px;
                    padding: 3px 8px;
                    border-radius: 4px;
                    font-weight: 700;
                    font-size: 10px;
                    text-transform: uppercase;
                    letter-spacing: 0.5px;
                    white-space: nowrap;
                }
                .corporate-wrap .cx-mode-badge.is-navy {
                    background: ${brandColor};
                    color: #ffffff;
                }
                .corporate-wrap .cx-mode-badge.is-tint {
                    background: rgba(15, 23, 42, 0.04);
                    border: 1px solid rgba(148, 163, 184, 0.28);
                    color: ${brandColor};
                }
                .corporate-wrap .cx-dur-pill {
                    display: inline-block;
                    margin-top: 4px;
                    padding: 2px 6px;
                    border-radius: 4px;
                    background: rgba(245, 158, 11, 0.16);
                    color: #0f172a;
                    font-weight: 700;
                    font-size: 10px;
                    font-variant-numeric: tabular-nums;
                }
                .corporate-wrap .cx-layover-pill {
                    display: inline-flex;
                    align-items: center;
                    gap: 4px;
                    margin-top: 6px;
                    padding: 2px 7px;
                    border-radius: 4px;
                    background: rgba(245, 158, 11, 0.18);
                    color: #92400e;
                    font-weight: 700;
                    font-size: 10px;
                }
                .corporate-wrap .cx-subleg {
                    margin-top: 7px;
                    padding-top: 7px;
                    border-top: 1px dashed rgba(148, 163, 184, 0.35);
                }

                /* Section 2: Accommodations */
                .corporate-wrap .cx-hotel-head {
                    background: rgba(15, 23, 42, 0.04);
                    padding: 8px 16px;
                    border-bottom: 1px solid rgba(148, 163, 184, 0.25);
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 8px;
                    flex-wrap: wrap;
                }
                .corporate-wrap .cx-hotel-body {
                    padding: 14px;
                    display: grid;
                    grid-template-columns: repeat(12, minmax(0, 1fr));
                    gap: 16px;
                    align-items: center;
                }
                .corporate-wrap .cx-span-5 { grid-column: span 5 / span 5; min-width: 0; }
                .corporate-wrap .cx-span-7 { grid-column: span 7 / span 7; min-width: 0; }
                .corporate-wrap .cx-span-12 { grid-column: span 12 / span 12; min-width: 0; }

                .corporate-wrap .cx-bento-grid {
                    display: grid;
                    gap: 4px;
                    height: 128px;
                    border-radius: 6px;
                    overflow: hidden;
                    background: #e2e8f0;
                }
                .corporate-wrap .cx-bento-grid.bento-1 {
                    grid-template-columns: 1fr;
                    grid-template-rows: 1fr;
                }
                .corporate-wrap .cx-bento-grid.bento-2 {
                    grid-template-columns: repeat(3, minmax(0, 1fr));
                    grid-template-rows: 1fr;
                }
                .corporate-wrap .cx-bento-grid.bento-3 {
                    grid-template-columns: repeat(3, minmax(0, 1fr));
                    grid-template-rows: repeat(2, minmax(0, 1fr));
                }
                .corporate-wrap .cx-bento-cell {
                    position: relative;
                    width: 100%;
                    height: 100%;
                    overflow: hidden;
                    min-width: 0;
                    min-height: 0;
                }
                .corporate-wrap .cx-bento-cell.span-2-2 {
                    grid-column: span 2 / span 2;
                    grid-row: span 2 / span 2;
                }
                .corporate-wrap .cx-bento-cell.span-2-1 {
                    grid-column: span 2 / span 2;
                }
                .corporate-wrap .cx-bento-btn {
                    border: 0;
                    padding: 0;
                    background: transparent;
                    cursor: pointer;
                    display: block;
                }
                .corporate-wrap .cx-bento-cell img {
                    width: 100%;
                    height: 100%;
                    object-fit: cover;
                    display: block;
                }
                .corporate-wrap .cx-check-box {
                    background: rgba(15, 23, 42, 0.04);
                    border: 1px solid rgba(148, 163, 184, 0.25);
                    border-radius: 6px;
                    display: grid;
                    grid-template-columns: repeat(auto-fit, minmax(110px, 1fr));
                }
                .corporate-wrap .cx-check-cell {
                    padding: 8px 12px;
                    border-right: 1px solid rgba(148, 163, 184, 0.25);
                    min-width: 0;
                }
                .corporate-wrap .cx-check-cell:last-child {
                    border-right: none;
                }
                .corporate-wrap .cx-lightbox {
                    position: fixed;
                    top: 0;
                    left: 0;
                    width: 100%;
                    height: 100%;
                    z-index: 9999;
                    background: rgba(15, 23, 42, 0.88);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    padding: 24px;
                }
                .corporate-wrap .cx-lightbox-inner {
                    max-width: 880px;
                    width: 100%;
                    background: #0f172a;
                    border: 1px solid rgba(255, 255, 255, 0.16);
                    border-radius: 8px;
                    overflow: hidden;
                }
                .corporate-wrap .cx-lightbox-img {
                    width: 100%;
                    max-height: 75vh;
                    object-fit: contain;
                    display: block;
                    background: #020617;
                }
                .corporate-wrap .cx-lightbox-bar {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 12px;
                    padding: 12px 16px;
                    color: #f8fafc;
                    font-size: 12px;
                }
                .corporate-wrap .cx-lightbox-btn {
                    background: rgba(255, 255, 255, 0.14);
                    border: none;
                    color: #ffffff;
                    border-radius: 4px;
                    padding: 6px 12px;
                    font-size: 11px;
                    font-weight: 600;
                    cursor: pointer;
                    display: inline-flex;
                    align-items: center;
                    gap: 4px;
                }

                @media (max-width: 639px) {
                    .corporate-wrap .cx-span-5,
                    .corporate-wrap .cx-span-7 {
                        grid-column: span 12 / span 12;
                    }
                    .corporate-wrap table.cx-schedule-table th,
                    .corporate-wrap table.cx-schedule-table td {
                        padding: 9px 8px;
                        font-size: 11px;
                    }
                    .corporate-wrap .cx-kpi-cell {
                        border-right: none;
                        border-bottom: 1px solid rgba(148, 163, 184, 0.25);
                    }
                    .corporate-wrap .cx-kpi-cell:last-child {
                        border-bottom: none;
                    }
                }
                `}
            </style>
            {/* Letterhead — cover section */}
            <div data-pdf-section="cover" style={{ paddingBottom: "10px" }}>
                <div style={{ position: "relative", background: brandColor, padding: "35px 50px", color: brandTextColor, display: "flex", justifyContent: "space-between", alignItems: "center", gap: "24px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "20px" }}>
                        {(agent.logoUrl || agent.companyName) && (
                            <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
                                <AgencyLogoPlaque
                                    theme="corporate"
                                    logoUrl={agent.logoUrl}
                                    companyName={agent.companyName}
                                    accentColor={brandColor}
                                    maxHeight={42}
                                    maxWidth={130}
                                    monogramSize={34}
                                    padding="6px 12px"
                                />
                                <div style={{ width: "1px", height: "40px", background: brandDividerColor }} />
                            </div>
                        )}
                        <div>
                            <h1 data-field="agency.companyName" style={{ fontSize: "22px", fontWeight: 800, margin: "0 0 4px 0", letterSpacing: "1.5px", textTransform: "uppercase", color: brandTextColor }}>{agent.companyName}</h1>
                            {agent.tagline && (
                                <p data-field="agency.tagline" style={{ fontSize: "11px", opacity: 0.85, margin: 0, fontWeight: 500, letterSpacing: "1px", textTransform: "uppercase", color: brandSubTextColor }}>{agent.tagline}</p>
                            )}
                        </div>
                    </div>
                    <div style={{ textAlign: "right", fontSize: "12px", lineHeight: "1.8", opacity: 0.95, fontWeight: 500 }}>
                        <p data-field="consultant.name" style={{ margin: "2px 0", fontWeight: 700, color: brandTextColor }}>{agent.agentName}</p>
                        {agent.agentPhone && <p data-field="agency.phone" style={{ margin: "2px 0", color: brandSubTextColor }}>{agent.agentPhone}</p>}
                        {agent.agentEmail && <p data-field="agency.email" style={{ margin: "2px 0", color: brandSubTextColor }}>{agent.agentEmail}</p>}
                    </div>
                </div>

                <div style={{ padding: "40px 50px", background: "rgba(248,250,252,0.38)" }}>
                    {/* Title */}
                    <div style={{ marginBottom: "35px", paddingBottom: "24px", borderBottom: `2px solid ${brandColor}` }}>
                        <h2 data-field="itinerary.title" style={{ fontSize: "26px", fontWeight: 800, margin: "0 0 10px 0", color: brandColor, letterSpacing: "-0.5px" }}>{title}</h2>
                        <p style={{ fontSize: "13px", color: "#64748b", margin: 0, fontWeight: 600 }}>Document generated: {new Date().toLocaleDateString()} • {itinerary.itinerary?.length || 0}-day comprehensive itinerary</p>
                    </div>

                    {agent.agentBio && (
                        <div style={{ background: "rgba(255,255,255,0.72)", border: "1px solid rgba(148,163,184,0.2)", borderLeft: `4px solid ${brandColor}`, borderRadius: "8px", padding: "20px 24px", marginBottom: "35px", fontSize: "13.5px", color: "#475569", lineHeight: "1.75", boxShadow: "0 8px 24px rgba(15,23,42,0.05)" }}>
                            {agent.agentBio}
                        </div>
                    )}

                    {/* Summary table */}
                    <div style={{ ...glassStyles, width: "100%", marginBottom: "40px", fontSize: "13px", display: "flex", flexDirection: "column", borderRadius: "12px", border: "1px solid #e2e8f0", overflow: "hidden" }}>
                        <div style={{ display: "flex", borderBottom: `2px solid ${brandColor}`, background: "rgba(15, 23, 42, 0.04)" }}>
                            <div style={{ padding: "12px 20px", flex: "0 0 40%", color: brandColor, textTransform: "uppercase", fontSize: "11px", letterSpacing: "1.5px", fontWeight: 800 }}>Metric</div>
                            <div style={{ padding: "12px 20px", flex: "0 0 60%", color: brandColor, textTransform: "uppercase", fontSize: "11px", letterSpacing: "1.5px", fontWeight: 800 }}>Details</div>
                        </div>
                        {clientName && (
                            <div style={{ display: "flex", borderBottom: "1px solid rgba(148,163,184,0.18)", background: "rgba(255,255,255,0.56)" }}>
                                <div style={{ padding: "12px 20px", flex: "0 0 40%", fontWeight: 600 }}>Client / Traveler</div>
                                <div data-field="booking.guestNames" style={{ padding: "12px 20px", flex: "0 0 60%", fontWeight: 700, color: brandColor }}>{clientName}</div>
                            </div>
                        )}
                        <div style={{ display: "flex", borderBottom: "1px solid rgba(148,163,184,0.18)", background: "rgba(255,255,255,0.5)" }}>
                            <div style={{ padding: "12px 20px", flex: "0 0 40%", fontWeight: 600 }}>Travelers</div>
                            <div style={{ padding: "12px 20px", flex: "0 0 60%", fontWeight: 700, color: brandColor }}>
                                {adultPax} {adultPax === 1 ? 'Adult' : 'Adults'}{childPax > 0 ? `, ${childPax} ${childPax === 1 ? 'Child' : 'Children'}` : ''}{infantPax > 0 ? `, ${infantPax} ${infantPax === 1 ? 'Infant' : 'Infants'}` : ''}
                            </div>
                        </div>
                        <div style={{ display: "flex", borderBottom: "1px solid rgba(148,163,184,0.18)", background: "rgba(255,255,255,0.56)" }}>
                            <div style={{ padding: "12px 20px", flex: "0 0 40%", fontWeight: 600 }}>Total Duration</div>
                            <div style={{ padding: "12px 20px", flex: "0 0 60%", fontWeight: 700, color: brandColor }}>{itinerary.itinerary?.length || 0} Days</div>
                        </div>
                        <div style={{ display: "flex", borderBottom: "1px solid rgba(148,163,184,0.18)", background: "rgba(255,255,255,0.5)" }}>
                            <div style={{ padding: "12px 20px", flex: "0 0 40%", fontWeight: 600 }}>Estimated Budget</div>
                            <div style={{ padding: "12px 20px", flex: "0 0 60%", fontWeight: 700, color: brandColor }}>{formatCurrency(finalTotal || getTotalBudget(itinerary), (itinerary as any).pricing?.currency || DEFAULT_CURRENCY)}</div>
                        </div>
                        <div style={{ display: "flex", borderBottom: agent.agentWebsite ? "1px solid rgba(148,163,184,0.18)" : "none", background: "rgba(255,255,255,0.56)" }}>
                            <div style={{ padding: "12px 20px", flex: "0 0 40%", fontWeight: 600 }}>Total Activities</div>
                            <div style={{ padding: "12px 20px", flex: "0 0 60%", fontWeight: 700, color: brandColor }}>{itinerary.itinerary?.reduce((s, d) => s + (d.timeline?.length || 0), 0) || 0} Scheduled</div>
                        </div>
                        {agent.agentWebsite && (
                            <div style={{ display: "flex", background: "rgba(255,255,255,0.52)" }}>
                                <div style={{ padding: "12px 20px", flex: "0 0 40%", fontWeight: 600 }}>Corporate Website</div>
                                <div style={{ padding: "12px 20px", flex: "0 0 60%", color: brandColor, fontWeight: 700, textDecoration: "underline" }}>{agent.agentWebsite}</div>
                            </div>
                        )}
                    </div>
                </div>{/* end cover section */}
            </div>

            {/* About The Destination */}
            {aboutPlace && (
                <div data-pdf-section="about" style={{ padding: "10px 50px 40px 50px", pageBreakInside: "avoid" }}>
                    <div style={{ background: "rgba(255,255,255,0.7)", border: "1px solid rgba(148,163,184,0.3)", borderRadius: "8px", overflow: "hidden", display: "flex", gap: "0" }}>
                        {Array.isArray(itinerary.itinerary) && itinerary.itinerary.length > 0 && getDayImage(itinerary.itinerary[0]) ? (
                            <div style={{ flex: "0 0 280px" }}>
                                <img src={getDayImage(itinerary.itinerary[0])} alt="Destination" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} crossOrigin="anonymous" />
                            </div>
                        ) : null}
                        <div style={{ flex: 1, padding: "30px 40px" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "16px" }}>
                                <div style={{ width: "24px", height: "2px", background: brandColor }} />
                                <h3 style={{ margin: 0, fontSize: "11px", color: brandColor, textTransform: "uppercase", letterSpacing: "1.5px", fontWeight: 800 }}>Destination Overview</h3>
                            </div>
                            <h2 style={{ margin: "0 0 16px 0", fontSize: "24px", color: "#0f172a", fontWeight: 800, letterSpacing: "-0.5px" }}>{aboutPlace.title}</h2>
                            <div style={{ margin: "0 0 20px 0", color: "#475569", fontSize: "13.5px", lineHeight: "1.7", fontWeight: 500 }}>{renderFormattedText(aboutPlace.description)}</div>

                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                                {(aboutPlace.highlights || []).map((hl: string, i: number) => (
                                    <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: "10px" }}>
                                        <div style={{ flexShrink: 0, width: "6px", height: "6px", borderRadius: "1px", background: brandColor, marginTop: "6px" }} />
                                        <span style={{ fontSize: "12px", color: "#334155", fontWeight: 600 }}>{renderFormattedText(hl)}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            <PdfDaywiseIndex itinerary={itinerary} accentColor={agent.primaryColor} theme="corporate" daySummaries={daySummaries} />

            {/* Daily */}
            <div style={{ padding: "0 50px 50px 50px" }}>
                {Array.isArray(itinerary.itinerary) && itinerary.itinerary.map((day, index) => {
                    const dayImg = getDayImage(day);
                    return (
                    <div key={index} data-pdf-section={`day-${index}`} style={{ marginBottom: "30px", display: "block" }}>

                        {/* Day header with photo */}
                        <div style={{ background: brandColor, color: "white", padding: "0", display: "flex", alignItems: "stretch", borderRadius: "8px 8px 0 0", overflow: "hidden" }}>
                            {dayImg ? (
                                <img src={dayImg} alt={formatTitleCase(day.areaFocus)} style={{ width: "120px", height: "70px", objectFit: "cover", display: "block", flexShrink: 0 }} crossOrigin="anonymous" />
                            ) : null}
                            <div style={{ padding: "12px 24px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", flex: 1 }}>
                                <div>
                                    <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
                                        <span style={{ display: "inline-flex", alignItems: "center", background: "rgba(15, 23, 42, 0.45)", border: "1px solid rgba(255, 255, 255, 0.32)", borderRadius: "999px", padding: "3px 10px", fontSize: "11px", fontWeight: 800, color: "#ffffff", letterSpacing: "0.8px", textTransform: "uppercase", flexShrink: 0 }}>
                                            Day {index + 1}
                                        </span>
                                        <h3 data-field={`days[${index}].location`} style={{ fontSize: "16px", margin: 0, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.5px" }}>{formatTitleCase(day.areaFocus)}</h3>
                                    </div>
                                    {((day as any).stayCity || (day as any).meals) && (
                                        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginTop: "6px", fontSize: "11px", fontWeight: 600, color: "rgba(255,255,255,0.92)" }}>
                                            {(day as any).stayCity && <span style={{ background: "rgba(15, 23, 42, 0.3)", padding: "2px 8px", borderRadius: "4px", display: "inline-flex", alignItems: "center", gap: "4px" }}><StitchIcon name="hotel" size={12} color="currentColor" /> Stay: {(day as any).stayCity}</span>}
                                            {(day as any).meals && <span style={{ background: "rgba(15, 23, 42, 0.3)", padding: "2px 8px", borderRadius: "4px", display: "inline-flex", alignItems: "center", gap: "4px" }}><StitchIcon name="restaurant" size={12} color="currentColor" /> Meals: {(day as any).meals}</span>}
                                        </div>
                                    )}
                                </div>
                                {formatDate(day.date) && (
                                    <span style={{ display: "inline-flex", alignItems: "center", background: "rgba(15, 23, 42, 0.45)", border: "1px solid rgba(255, 255, 255, 0.32)", borderRadius: "999px", padding: "4px 12px", fontSize: "11.5px", fontWeight: 700, color: "#ffffff", whiteSpace: "nowrap", flexShrink: 0 }}>
                                        {formatDate(day.date)}
                                    </span>
                                )}
                            </div>
                        </div>

                        {/* Activity table */}
                        <div style={{ width: "100%", fontSize: "12.5px", display: "flex", flexDirection: "column", background: "transparent" }}>
                            {Array.isArray(day.timeline) && day.timeline.map((step, si) => {
                                const showTime = showTimestamps !== false && Boolean(step.time);
                                return (
                                <div key={si} style={{ display: "flex", alignItems: "flex-start", padding: "8px 0", gap: showTime ? undefined : "12px" }}>
                                    {showTime ? (
                                        <div style={{ padding: "0 16px 0 0", flex: "0 0 90px", fontWeight: 600, color: brandColor, lineHeight: "1.6", fontSize: "11px" }}>{step.time}</div>
                                    ) : (
                                        <span style={{ width: "6px", height: "6px", borderRadius: "50%", background: brandColor, marginTop: "7px", flexShrink: 0 }} />
                                    )}
                                    <div data-field={`days[${index}].activities[${si}]`} style={{ flex: 1, lineHeight: "1.6", color: "#334155", fontWeight: 400 }}>{renderActivityText(step.details)}</div>
                                </div>
                                );
                            })}
                        </div>

                        {(day as any).dailyStats?.totalCost && (
                            <div style={{ display: "flex", gap: "30px", padding: "10px 20px", background: "rgba(255,255,255,0.44)", border: "1px solid rgba(148,163,184,0.18)", borderTop: "none", borderRadius: "0 0 8px 8px", fontSize: "12px", color: "#64748b", fontWeight: 700 }}>
                                <span>Day Estimated Budget: {formatCurrency((day as any).dailyStats?.totalCost, (itinerary as any).pricing?.currency || DEFAULT_CURRENCY)}</span>
                            </div>
                        )}
                    </div>
                ); })}
            </div>

            {/* Travel & Logistics (Stitch Corporate Executive PDF Design) */}
            {(hasHotels || hasTransit) && (() => {
                const toCompactDay = (daysArr: number[]): string => {
                    if (daysArr.length === 0) return '';
                    const span = formatDaySpan(daysArr);
                    return span.replace(/^Days?\s+/, 'D');
                };

                return (
                    <div data-pdf-section="accommodations" style={{ padding: "0 50px 40px 50px" }}>
                        <div style={{ marginBottom: "20px", paddingBottom: "14px", borderBottom: `2px solid ${brandColor}` }}>
                            <h2 style={{ margin: 0, fontSize: "20px", color: brandColor, fontWeight: 800, letterSpacing: "-0.5px" }}>Travel &amp; Logistics</h2>
                        </div>

                        {/* Executive KPI Strip */}
                        <div className="cx-kpi-strip">
                            {totalDays > 0 && (
                                <div className="cx-kpi-cell">
                                    <span className="cx-kpi-lbl">Duration</span>
                                    <span className="cx-kpi-val">
                                        {totalDays} {totalDays === 1 ? 'Day' : 'Days'}
                                        {totalDays > 1 ? ` / ${totalDays - 1} ${totalDays - 1 === 1 ? 'Night' : 'Nights'}` : ''}
                                    </span>
                                </div>
                            )}
                            {hasHotels && (
                                <div className="cx-kpi-cell">
                                    <span className="cx-kpi-lbl">Accommodations</span>
                                    <span className="cx-kpi-val">
                                        {groupedHotels.length} {groupedHotels.length === 1 ? 'Stay' : 'Stays'}
                                        {totalHotelNights > 0 ? ` • ${totalHotelNights} ${totalHotelNights === 1 ? 'Night' : 'Nights'}` : ''}
                                    </span>
                                </div>
                            )}
                            {flights.length > 0 && (
                                <div className="cx-kpi-cell">
                                    <span className="cx-kpi-lbl">Air Transit</span>
                                    <span className="cx-kpi-val">{airTransitSummary}</span>
                                </div>
                            )}
                            {groundFleetSummary && (
                                <div className="cx-kpi-cell">
                                    <span className="cx-kpi-lbl">Ground Fleet</span>
                                    <span className="cx-kpi-val">{groundFleetSummary}</span>
                                </div>
                            )}
                        </div>

                        {/* Section 1: Executive Transit & Logistics Schedule */}
                        {hasTransit && (
                            <div style={{ marginBottom: hasHotels ? "28px" : "0" }}>
                                <div className="cx-subhead">
                                    <h3 className="cx-subhead-title">1. Transit &amp; Logistics Schedule</h3>
                                    {transitModeLabel && <span className="cx-subhead-meta">{transitModeLabel}</span>}
                                </div>

                                <div className="cx-card">
                                    <table className="cx-schedule-table">
                                        <colgroup>
                                            <col style={{ width: '17%' }} />
                                            <col style={{ width: '25%' }} />
                                            <col style={{ width: '21%' }} />
                                            <col style={{ width: '22%' }} />
                                            <col style={{ width: '15%' }} />
                                        </colgroup>
                                        <thead>
                                            <tr>
                                                <th>Day / Mode</th>
                                                <th>Carrier / Vehicle</th>
                                                <th>Route</th>
                                                <th>Schedule</th>
                                                <th>Reference</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {flights.map((f, idx) => {
                                                const fDays = getValidDayNumbers(f.dayIndex, f.dayIndices);
                                                const dCompact = toCompactDay(fDays);
                                                const isConnecting = f.flightType === 'connecting' || Boolean(f.connectingDepartureAirport || f.connectingArrivalAirport);
                                                const leg1Dur = calculateDuration(f.departure, f.arrival);
                                                const leg2Dur = isConnecting ? calculateDuration(f.connectingDeparture, f.connectingArrival) : null;
                                                const fromParsed = parseAirportDisplay(f.departureAirport);
                                                const toParsed = parseAirportDisplay(f.arrivalAirport);
                                                const cFromParsed = parseAirportDisplay(f.connectingDepartureAirport);
                                                const cToParsed = parseAirportDisplay(f.connectingArrivalAirport);
                                                const isReturn = flights.length > 1 && idx === flights.length - 1 && totalDays > 1 && fDays.includes(totalDays - 1);
                                                const leg1Carrier = [f.airline, f.flightNumber].filter(Boolean).join(' ');
                                                const leg1Sub = [
                                                    isConnecting ? 'Connecting' : (f.flightType === 'direct' ? 'Direct' : ''),
                                                    f.terminal,
                                                ].filter(Boolean).join(' • ');
                                                const leg2Carrier = [f.connectingAirline, f.connectingFlightNumber].filter(Boolean).join(' ');
                                                const leg1Cities = [fromParsed.city, toParsed.city].filter(Boolean).join(' to ');
                                                const leg2Cities = [cFromParsed.city, cToParsed.city].filter(Boolean).join(' to ');

                                                return (
                                                    <tr key={`cx-f-${f.id || idx}`}>
                                                        <td>
                                                            <span className="cx-mode-badge is-navy">
                                                                <StitchIcon name={isReturn ? 'flight_land' : 'flight_takeoff'} size={12} color="#ffffff" />
                                                                <span>{dCompact ? `${dCompact} • Flight` : 'Flight'}</span>
                                                            </span>
                                                        </td>
                                                        <td>
                                                            {leg1Carrier && <span style={{ display: "block", fontWeight: 700, color: brandColor }}>{leg1Carrier}</span>}
                                                            {leg1Sub && <span style={{ display: "block", fontSize: "11px", color: "#64748b", marginTop: "2px" }}>{leg1Sub}</span>}
                                                            {isConnecting && (leg2Carrier || f.connectingTerminal) && (
                                                                <div className="cx-subleg">
                                                                    {leg2Carrier && <span style={{ display: "block", fontWeight: 700, color: brandColor }}>{leg2Carrier}</span>}
                                                                    {f.connectingTerminal && <span style={{ display: "block", fontSize: "11px", color: "#64748b", marginTop: "2px" }}>{f.connectingTerminal}</span>}
                                                                </div>
                                                            )}
                                                        </td>
                                                        <td>
                                                            {(fromParsed.code || toParsed.code) && (
                                                                <span className="cx-mono" style={{ display: "block", fontWeight: 600, color: brandColor }}>
                                                                    {[fromParsed.code, toParsed.code].filter(Boolean).join(' → ')}
                                                                </span>
                                                            )}
                                                            {leg1Cities && <span style={{ display: "block", fontSize: "11px", color: "#64748b", marginTop: "2px" }}>{leg1Cities}</span>}
                                                            {isConnecting && (cFromParsed.code || cToParsed.code) && (
                                                                <div className="cx-subleg">
                                                                    <span className="cx-mono" style={{ display: "block", fontWeight: 600, color: brandColor }}>
                                                                        {[cFromParsed.code, cToParsed.code].filter(Boolean).join(' → ')}
                                                                    </span>
                                                                    {leg2Cities && <span style={{ display: "block", fontSize: "11px", color: "#64748b", marginTop: "2px" }}>{leg2Cities}</span>}
                                                                </div>
                                                            )}
                                                        </td>
                                                        <td>
                                                            {(f.departure || f.arrival) && (
                                                                <span className="cx-mono" style={{ display: "block", color: brandColor }}>
                                                                    {[f.departure, f.arrival].filter(Boolean).join(' – ')}
                                                                </span>
                                                            )}
                                                            {leg1Dur && (
                                                                <span className="cx-dur-pill">
                                                                    {leg1Dur.formatted}{f.flightType === 'direct' && !isConnecting ? ' Non-stop' : ''}
                                                                </span>
                                                            )}
                                                            {f.layover && (
                                                                <div>
                                                                    <span className="cx-layover-pill">
                                                                        <StitchIcon name="schedule" size={11} color="#92400e" />
                                                                        <span>Layover: {f.layover}</span>
                                                                    </span>
                                                                </div>
                                                            )}
                                                            {isConnecting && (f.connectingDeparture || f.connectingArrival || leg2Dur) && (
                                                                <div className="cx-subleg">
                                                                    {(f.connectingDeparture || f.connectingArrival) && (
                                                                        <span className="cx-mono" style={{ display: "block", color: brandColor }}>
                                                                            {[f.connectingDeparture, f.connectingArrival].filter(Boolean).join(' – ')}
                                                                        </span>
                                                                    )}
                                                                    {leg2Dur && <span className="cx-dur-pill">{leg2Dur.formatted}</span>}
                                                                </div>
                                                            )}
                                                        </td>
                                                        <td>
                                                            {f.pnr && <div>{f.pnr}</div>}
                                                            {isConnecting && f.connectingPnr && f.connectingPnr !== f.pnr && (
                                                                <div style={{ marginTop: f.pnr ? "6px" : 0, fontSize: "11px", color: "#64748b" }}>
                                                                    {f.connectingPnr}
                                                                </div>
                                                            )}
                                                        </td>
                                                    </tr>
                                                );
                                            })}

                                            {cabs.map((c, idx) => {
                                                const cDays = getValidDayNumbers(c.dayIndex, c.dayIndices);
                                                const dCompact = toCompactDay(cDays);
                                                const cabSub = [c.driverName, c.driverContact].filter(Boolean).join(' • ');

                                                return (
                                                    <tr key={`cx-c-${c.id || idx}`}>
                                                        <td>
                                                            <span className="cx-mode-badge is-tint">
                                                                <StitchIcon name="directions_car" size={12} color={brandColor} />
                                                                <span>{dCompact ? `${dCompact} • Cab` : 'Cab'}</span>
                                                            </span>
                                                        </td>
                                                        <td>
                                                            {c.vehicleType && <span style={{ display: "block", fontWeight: 700, color: brandColor }}>{c.vehicleType}</span>}
                                                            {cabSub && <span style={{ display: "block", fontSize: "11px", color: "#64748b", marginTop: "2px" }}>{cabSub}</span>}
                                                        </td>
                                                        <td colSpan={2}>
                                                            {c.route && <span style={{ display: "block", fontWeight: 600, color: brandColor }}>{c.route}</span>}
                                                            {c.pickupTime && (
                                                                <span className="cx-mono" style={{ display: "block", fontSize: "11px", color: "#64748b", marginTop: "2px" }}>
                                                                    Pickup: {c.pickupTime}
                                                                </span>
                                                            )}
                                                        </td>
                                                        <td>
                                                            {c.bookingRef && <div>{c.bookingRef}</div>}
                                                        </td>
                                                    </tr>
                                                );
                                            })}

                                            {buses.map((b, idx) => {
                                                const bDays = getValidDayNumbers(b.dayIndex, b.dayIndices);
                                                const dCompact = toCompactDay(bDays);

                                                return (
                                                    <tr key={`cx-b-${b.id || idx}`}>
                                                        <td>
                                                            <span className="cx-mode-badge is-tint">
                                                                <StitchIcon name="directions_bus" size={12} color={brandColor} />
                                                                <span>{dCompact ? `${dCompact} • Coach` : 'Coach'}</span>
                                                            </span>
                                                        </td>
                                                        <td>
                                                            {b.busType && <span style={{ display: "block", fontWeight: 700, color: brandColor }}>{b.busType}</span>}
                                                        </td>
                                                        <td>
                                                            {b.route && <span style={{ display: "block", fontWeight: 600, color: brandColor }}>{b.route}</span>}
                                                        </td>
                                                        <td>
                                                            {b.departureTime && <span className="cx-mono" style={{ display: "block", color: brandColor }}>Departs {b.departureTime}</span>}
                                                            {b.reportingTime && <span className="cx-mono" style={{ display: "block", fontSize: "11px", color: "#64748b", marginTop: "2px" }}>Report {b.reportingTime}</span>}
                                                        </td>
                                                        <td>
                                                            {b.pnr && <div>{b.pnr}</div>}
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}

                        {/* Section 2: Confirmed Accommodations */}
                        {hasHotels && (
                            <div>
                                <div className="cx-subhead">
                                    <h3 className="cx-subhead-title">{hasTransit ? '2' : '1'}. Confirmed Accommodations</h3>
                                    <span className="cx-subhead-meta">
                                        {groupedHotels.length} {groupedHotels.length === 1 ? 'Property' : 'Properties'}
                                    </span>
                                </div>

                                <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                                    {groupedHotels.map((h, i) => {
                                        const validImages = extractHotelImageUrls(h);
                                        const visibleImages = validImages.slice(0, 3);
                                        const photoCount = validImages.length;
                                        const hasPhotos = visibleImages.length > 0;
                                        const layoutClass = photoCount >= 3 ? 'bento-3' : photoCount === 2 ? 'bento-2' : 'bento-1';
                                        const stayChip = formatStayChipLabel(h.stays, h.nights);
                                        const headerLeft = [
                                            `Stay ${String(i + 1).padStart(2, '0')}`,
                                            stayChip,
                                        ].filter(Boolean).join(' • ');
                                        const metaSub = [
                                            h.address,
                                            photoCount > 0 ? `${photoCount} Property ${photoCount === 1 ? 'Photo' : 'Photos'}` : '',
                                        ].filter(Boolean).join(' • ');
                                        const hasCheckTimes = Boolean(h.checkIn || h.checkOut);

                                        return (
                                            <article key={`cx-h-${h.id || i}`} className="cx-card">
                                                <div className="cx-hotel-head">
                                                    <span style={{ fontWeight: 700, fontSize: "11px", textTransform: "uppercase", letterSpacing: "0.8px", color: brandColor }}>
                                                        {headerLeft}
                                                    </span>
                                                    {h.bookingRef && (
                                                        <span className="cx-mono" style={{ fontWeight: 600, fontSize: "11px", color: brandColor }}>
                                                            REF: {h.bookingRef}
                                                        </span>
                                                    )}
                                                </div>

                                                <div className="cx-hotel-body">
                                                    {hasPhotos && (
                                                        <div className="cx-span-5">
                                                            <div className={`cx-bento-grid ${layoutClass}`}>
                                                                {visibleImages.map((src, imgIdx) => {
                                                                    const spanClass = photoCount >= 3
                                                                        ? (imgIdx === 0 ? 'cx-bento-cell span-2-2' : 'cx-bento-cell')
                                                                        : photoCount === 2
                                                                            ? (imgIdx === 0 ? 'cx-bento-cell span-2-1' : 'cx-bento-cell')
                                                                            : 'cx-bento-cell';

                                                                    return isHtmlEditor ? (
                                                                        <button
                                                                            key={imgIdx}
                                                                            type="button"
                                                                            className={`${spanClass} cx-bento-btn`}
                                                                            onClick={() => setLightbox({ images: validImages, index: imgIdx, title: h.name || '' })}
                                                                            aria-label={`View ${h.name || 'property'} photo ${imgIdx + 1}`}
                                                                        >
                                                                            <img src={src} alt={`${h.name || 'Property'} view ${imgIdx + 1}`} crossOrigin="anonymous" />
                                                                        </button>
                                                                    ) : (
                                                                        <div key={imgIdx} className={spanClass}>
                                                                            <img src={src} alt={`${h.name || 'Property'} view ${imgIdx + 1}`} crossOrigin="anonymous" />
                                                                        </div>
                                                                    );
                                                                })}
                                                            </div>
                                                        </div>
                                                    )}

                                                    <div className={hasPhotos ? 'cx-span-7' : 'cx-span-12'} style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                                                        <div>
                                                            <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                                                                {!hasPhotos && <StitchIcon name="hotel" size={16} color={brandColor} />}
                                                                {h.name && <h4 style={{ margin: 0, fontWeight: 800, fontSize: "16px", color: brandColor }}>{h.name}</h4>}
                                                                {typeof h.starRating === 'number' && h.starRating > 0 && (
                                                                    <span style={{ fontSize: "11px", color: "#d97706", letterSpacing: "1px" }} aria-label={`${h.starRating} stars`}>
                                                                        {'★'.repeat(Math.min(5, Math.round(h.starRating)))}
                                                                    </span>
                                                                )}
                                                            </div>
                                                            {metaSub && <span style={{ display: "block", fontSize: "12px", color: "#64748b", marginTop: "2px" }}>{metaSub}</span>}
                                                        </div>

                                                        {hasCheckTimes && (
                                                            <div className="cx-check-box">
                                                                {h.checkIn && (
                                                                    <div className="cx-check-cell">
                                                                        <span className="cx-kpi-lbl" style={{ marginBottom: "2px" }}>Check-in</span>
                                                                        <span className="cx-mono" style={{ fontWeight: 600, fontSize: "12px", color: brandColor }}>{h.checkIn}</span>
                                                                    </div>
                                                                )}
                                                                {h.checkOut && (
                                                                    <div className="cx-check-cell">
                                                                        <span className="cx-kpi-lbl" style={{ marginBottom: "2px" }}>Check-out</span>
                                                                        <span className="cx-mono" style={{ fontWeight: 600, fontSize: "12px", color: brandColor }}>{h.checkOut}</span>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </article>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </div>
                );
            })()}

            {/* Inclusions & Exclusions */}
            {(inclusionsList.length > 0 || exclusionsList.length > 0) && (
                <div data-pdf-section="inclusions" style={{ padding: "0 50px 40px 50px" }}>
                    <div style={{ display: "flex", gap: "30px" }}>
                        {inclusionsList.length > 0 && (
                            <div style={{ flex: 1, background: "rgba(255,255,255,0.7)", border: "1px solid rgba(148,163,184,0.2)", borderRadius: "8px", overflow: "hidden" }}>
                                <div style={{ background: "rgba(15, 23, 42, 0.04)", padding: "16px 20px", borderBottom: "1px solid rgba(148,163,184,0.2)" }}>
                                    <h3 style={{ margin: 0, fontSize: "13px", color: brandColor, textTransform: "uppercase", letterSpacing: "1px", fontWeight: 800 }}>Inclusions</h3>
                                </div>
                                <ul style={{ margin: 0, padding: "20px", listStyle: "none", display: "flex", flexDirection: "column", gap: "12px" }}>
                                    {inclusionsList.map((inc, i) => (
                                        <li key={i} style={{ display: "flex", alignItems: "flex-start", gap: "12px", fontSize: "13px", color: "#334155", fontWeight: 500 }}>
                                            <StitchIcon name="check" size={14} color={brandColor} style={{ marginTop: "2px", flexShrink: 0 }} />
                                            <span data-field={`inclusions[${i}]`}>{renderFormattedText(inc)}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}
                        {exclusionsList.length > 0 && (
                            <div style={{ flex: 1, background: "rgba(255,255,255,0.7)", border: "1px solid rgba(148,163,184,0.2)", borderRadius: "8px", overflow: "hidden" }}>
                                <div style={{ background: "rgba(15, 23, 42, 0.04)", padding: "16px 20px", borderBottom: "1px solid rgba(148,163,184,0.2)" }}>
                                    <h3 style={{ margin: 0, fontSize: "13px", color: brandColor, textTransform: "uppercase", letterSpacing: "1px", fontWeight: 800 }}>Exclusions</h3>
                                </div>
                                <ul style={{ margin: 0, padding: "20px", listStyle: "none", display: "flex", flexDirection: "column", gap: "12px" }}>
                                    {exclusionsList.map((exc, i) => (
                                        <li key={i} style={{ display: "flex", alignItems: "flex-start", gap: "12px", fontSize: "13px", color: "#475569", fontWeight: 500 }}>
                                            <StitchIcon name="close" size={14} color="#94a3b8" style={{ marginTop: "2px", flexShrink: 0 }} />
                                            <span data-field={`exclusions[${i}]`}>{renderFormattedText(exc)}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Pricing & Invoice */}
            <div data-pdf-section="pricing" style={{ padding: "0 50px 60px 50px" }}>
                <div style={{ marginBottom: "24px", paddingBottom: "16px", borderBottom: `2px solid ${brandColor}` }}>
                    <h2 style={{ margin: 0, fontSize: "20px", color: brandColor, fontWeight: 800, letterSpacing: "-0.5px" }}>Commercials & Schedule</h2>
                </div>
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
                                            <td>{title || (itinerary as any)?.tripTitle || (itinerary as any)?.title || 'Package'}{adultPax > 0 ? ` (for ${adultPax} Adults${childPax ? `, ${childPax} Children` : ''})` : ''}</td>
                                            <td>1</td>
                                            <td>{formatCurrency(costWithMarkup, currency)}</td>
                                            <td>{formatCurrency(costWithMarkup, currency)}</td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>

                        <div style={{ background: "rgba(15, 23, 42, 0.02)", border: "1px solid rgba(148,163,184,0.2)", borderTop: "none", padding: "20px 24px", display: "flex", flexDirection: "column", gap: "10px", alignItems: "flex-end", borderRadius: "0 0 8px 8px", marginTop: "-40px", marginBottom: "40px" }}>
                            <div style={{ display: "flex", justifyContent: "space-between", width: "320px", fontSize: "13px", color: "#475569" }}>
                                <span>Subtotal:</span>
                                <span style={{ fontWeight: 600, color: "#0f172a" }}>{formatCurrency(costWithMarkup, currency)}</span>
                            </div>
                            <div style={{ display: "flex", justifyContent: "space-between", width: "320px", fontSize: "13px", color: "#475569" }}>
                                <span>Taxes & Fees{pricing?.taxPercentage ? ` (${pricing.taxPercentage}%)` : ''}:</span>
                                <span style={{ fontWeight: 600, color: "#0f172a" }}>{taxAmount > 0 ? `+ ${formatCurrency(taxAmount, currency)}` : formatCurrency(taxAmount, currency)}</span>
                            </div>
                            <div style={{ width: "320px", height: "1px", background: "rgba(148,163,184,0.3)", margin: "4px 0" }}></div>
                            <div style={{ display: "flex", justifyContent: "space-between", width: "320px", fontSize: "16px", color: brandColor, fontWeight: 800 }}>
                                <span>Grand Total:</span>
                                <span style={{ fontFamily: "var(--font-mono)" }}>{formatCurrency(calculatedFinalTotal, currency)}</span>
                            </div>
                        </div>

                        {/* Payment Schedule — full width */}
                        {pricing?.milestones && pricing.milestones.length > 0 && (
                            <div style={{ background: "rgba(255,255,255,0.7)", border: "1px solid rgba(148,163,184,0.2)", borderRadius: "8px", overflow: "hidden", marginBottom: "24px" }}>
                                <div style={{ background: "rgba(15, 23, 42, 0.04)", padding: "14px 20px", borderBottom: "1px solid rgba(148,163,184,0.2)" }}>
                                    <h3 style={{ margin: 0, fontSize: "12px", color: brandColor, textTransform: "uppercase", letterSpacing: "1px", fontWeight: 800 }}>Payment Schedule</h3>
                                </div>
                                <div className="table-wrap" style={{ border: "none", borderRadius: 0, boxShadow: "none", margin: 0 }}>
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
                            <div style={{ display: "flex", gap: "30px" }}>
                                {cancellationPolicyList.length > 0 && (
                                    <div style={{ flex: 1, background: "rgba(255,255,255,0.7)", border: "1px solid rgba(148,163,184,0.2)", borderRadius: "8px", overflow: "hidden" }}>
                                        <div style={{ background: "rgba(15, 23, 42, 0.04)", padding: "12px 20px", borderBottom: "1px solid rgba(148,163,184,0.2)" }}>
                                            <h3 style={{ margin: 0, fontSize: "12px", color: brandColor, textTransform: "uppercase", letterSpacing: "1px", fontWeight: 800 }}>Cancellation Policy</h3>
                                        </div>
                                        <div style={{ padding: "16px 20px", fontSize: "12px", color: "#475569", lineHeight: "1.6" }}>
                                            {cancellationPolicyList.map((p, i) => <div key={i}>• <span data-field={`cancellationPolicy[${i}]`}>{renderFormattedText(p)}</span></div>)}
                                        </div>
                                    </div>
                                )}
                                {paymentMethodsList.length > 0 && (
                                    <div style={{ flex: 1, background: "rgba(255,255,255,0.7)", border: "1px solid rgba(148,163,184,0.2)", borderRadius: "8px", overflow: "hidden" }}>
                                        <div style={{ background: "rgba(15, 23, 42, 0.04)", padding: "12px 20px", borderBottom: "1px solid rgba(148,163,184,0.2)" }}>
                                            <h3 style={{ margin: 0, fontSize: "12px", color: brandColor, textTransform: "uppercase", letterSpacing: "1px", fontWeight: 800 }}>Accepted Methods</h3>
                                        </div>
                                        <div style={{ padding: "16px 20px", fontSize: "12px", color: "#475569", lineHeight: "1.6" }}>
                                            {paymentMethodsList.map((p, i) => <div key={i}>• <span data-field={`conditions[${i}]`}>{renderFormattedText(p)}</span></div>)}
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                        {termsAndConditionsList.length > 0 && (
                            <div style={{ marginTop: "24px", background: "rgba(255,255,255,0.7)", border: "1px solid rgba(148,163,184,0.2)", borderRadius: "8px", overflow: "hidden" }}>
                                <div style={{ background: "rgba(15, 23, 42, 0.04)", padding: "12px 20px", borderBottom: "1px solid rgba(148,163,184,0.2)" }}>
                                    <h3 style={{ margin: 0, fontSize: "12px", color: brandColor, textTransform: "uppercase", letterSpacing: "1px", fontWeight: 800 }}>Terms & Conditions</h3>
                                </div>
                                <div style={{ padding: "16px 20px", fontSize: "12px", color: "#475569", lineHeight: "1.6" }}>
                                    {termsAndConditionsList.map((p, i) => <div key={i}>• <span data-field={`terms[${i}]`}>{renderFormattedText(p)}</span></div>)}
                                </div>
                            </div>
                        )}
                    </div>

                {/* Detailed Footer */}
                <div data-pdf-section="footer" style={{ padding: "40px 50px 20px 50px", borderTop: `2px solid ${brandColor}`, background: "white" }}>
                    {(() => {
                        const bankDetailsObj = resolveAgencyBankDetails({
                            agencySettings,
                            agent,
                            itinerary,
                            companyName: agent.companyName,
                        });
                        if (!bankDetailsObj.hasBankData) return null;
                        return (
                            <div style={{ marginBottom: "30px" }}>
                                <PdfBankPaymentCards
                                    details={bankDetailsObj}
                                    config={{
                                        sectionTitle: "Agency Remittance Details",
                                        sectionTitleStyle: {
                                            fontSize: "16px",
                                            color: brandColor,
                                            fontWeight: 800,
                                            margin: "0 0 20px 0",
                                            letterSpacing: "-0.5px",
                                        },
                                        cardStyle: {
                                            padding: "18px",
                                            background: "rgba(248,250,252,0.9)",
                                            border: "1px solid rgba(148,163,184,0.25)",
                                            borderRadius: "8px",
                                        },
                                        eyebrowColor: brandColor,
                                        labelColor: "#64748b",
                                        valueColor: "#0f172a",
                                        dividerColor: "rgba(148,163,184,0.25)",
                                        showIcons: true,
                                        companyName: agent.companyName,
                                    }}
                                />
                            </div>
                        );
                    })()}

                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid rgba(148,163,184,0.2)", paddingTop: "24px", marginBottom: "24px", flexWrap: "wrap", gap: "20px" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
                            {(agent.logoUrl || agent.companyName) && (
                                <AgencyLogoPlaque
                                    theme="corporate"
                                    logoUrl={agent.logoUrl}
                                    companyName={agent.companyName}
                                    accentColor={brandColor}
                                    maxHeight={34}
                                    maxWidth={108}
                                    monogramSize={30}
                                    padding="5px 10px"
                                />
                            )}
                            <div>
                                <p style={{ margin: 0, fontSize: "14px", fontWeight: 800, color: brandColor, letterSpacing: "1px", textTransform: "uppercase" }}>{agent.companyName}</p>
                                {agent.agentName && <p style={{ margin: "2px 0 0 0", fontSize: "11px", color: "#64748b" }}>Curated by {agent.agentName}</p>}
                            </div>
                        </div>
                        <div style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "11px", color: "#475569", textAlign: "right" }}>
                            {agent.agentPhone && <p style={{ margin: 0 }}>Phone: <strong>{agent.agentPhone}</strong></p>}
                            {agent.agentEmail && <p style={{ margin: 0 }}>Email: <strong>{agent.agentEmail}</strong></p>}
                            {agent.agentWebsite && <p style={{ margin: 0 }}>Web: <strong>{agent.agentWebsite}</strong></p>}
                        </div>
                    </div>
                    
                    
                </div>

                {isHtmlEditor && lightbox && lightbox.images.length > 0 && (
                    <div
                        className="cx-lightbox"
                        role="dialog"
                        aria-modal="true"
                        aria-label={lightbox.title || 'Photo viewer'}
                        onClick={() => setLightbox(null)}
                    >
                        <div className="cx-lightbox-inner" onClick={(e) => e.stopPropagation()}>
                            <img
                                src={lightbox.images[lightbox.index]}
                                alt={`${lightbox.title || 'Property'} photo ${lightbox.index + 1}`}
                                className="cx-lightbox-img"
                                crossOrigin="anonymous"
                            />
                            <div className="cx-lightbox-bar">
                                <span>
                                    {lightbox.title ? `${lightbox.title} • ` : ''}
                                    {lightbox.index + 1} / {lightbox.images.length}
                                </span>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    {lightbox.images.length > 1 && (
                                        <>
                                            <button
                                                type="button"
                                                className="cx-lightbox-btn"
                                                onClick={() => setLightbox((prev) => prev ? { ...prev, index: (prev.index - 1 + prev.images.length) % prev.images.length } : null)}
                                            >
                                                Prev
                                            </button>
                                            <button
                                                type="button"
                                                className="cx-lightbox-btn"
                                                onClick={() => setLightbox((prev) => prev ? { ...prev, index: (prev.index + 1) % prev.images.length } : null)}
                                            >
                                                Next
                                            </button>
                                        </>
                                    )}
                                    <button
                                        type="button"
                                        className="cx-lightbox-btn"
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


