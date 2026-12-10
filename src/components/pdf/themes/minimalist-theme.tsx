"use client";

import React, { useState, useEffect } from 'react';
import type { ThemeProps } from './classic-theme';
import { DEFAULT_CURRENCY } from '@/types/pricing';
import { getCurrencySymbol, formatCurrency } from '@/lib/utils/currency';
import { getTotalBudget, getCoverImage, getDayImage, formatTitleCase, formatDistance, formatDate, renderFormattedText, renderActivityText } from '../utils';
import { getThematicBackground } from '../styles';
import { PdfDaywiseIndex } from '../pages';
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

export const MinimalistTheme = ({
    itinerary, title, clientName, agencySettings, agent, hotels = [], flights = [], cabs = [], buses = [], pricing, baseCost = 0, finalTotal = 0, showTimestamps = true, inclusions, exclusions, termsAndConditions, cancellationPolicy, paymentMethods, daySummaries, aboutPlace, isHtmlEditor = false
}: ThemeProps) => {
    const accent = agent.primaryColor || "#000000";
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
        <div className="minimalist-wrap" style={{ fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif", backgroundColor: "#f8fafc", backgroundImage: `url("${getThematicBackground(itinerary, 'minimalist', accent)}")`, backgroundRepeat: "repeat", color: "#0f172a", width: "100%" }}>
            <style>
                {`
                @import url('https://fonts.googleapis.com/css2?family=Outfit:wght@500;600;700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap');
                .minimalist-wrap *, .minimalist-wrap *::before, .minimalist-wrap *::after { box-sizing: border-box; }

                .minimalist-wrap .table-wrap {
                    overflow-x: auto;
                    margin-bottom: 20px;
                    background: white;
                }
                .minimalist-wrap table { width: 100%; border-collapse: collapse; table-layout: fixed; display: table !important; }
                .minimalist-wrap thead { display: table-header-group !important; }
                .minimalist-wrap tbody { display: table-row-group !important; }
                .minimalist-wrap tr { display: table-row !important; }
                .minimalist-wrap th {
                    padding: 16px;
                    font-size: 9px;
                    color: #64748b;
                    text-transform: uppercase;
                    letter-spacing: 2px;
                    font-weight: 800;
                    border-bottom: 2px solid #0f172a;
                    text-align: left;
                    display: table-cell !important;
                }
                .minimalist-wrap th:last-child { text-align: right; }
                .minimalist-wrap th:nth-child(2), .minimalist-wrap th:nth-child(3) { text-align: center; }
                .minimalist-wrap td {
                    padding: 20px 16px;
                    font-size: 14px;
                    color: #0f172a;
                    font-weight: 500;
                    border-bottom: 1px solid rgba(148,163,184,0.1);
                    vertical-align: middle;
                    display: table-cell !important;
                }
                .minimalist-wrap tbody tr:last-child td { border-bottom: none; }
                .minimalist-wrap td:first-child { font-weight: 700; color: #0f172a; text-align: left; }
                .minimalist-wrap td:nth-child(2), .minimalist-wrap td:nth-child(3) { text-align: center; color: #475569; }
                .minimalist-wrap td:last-child { text-align: right; font-family: var(--font-mono); font-weight: 700; color: #0f172a; }

                .minimalist-wrap .invoice-table th:nth-child(1) { width: 55%; }
                .minimalist-wrap .invoice-table th:nth-child(2) { width: 10%; }
                .minimalist-wrap .invoice-table th:nth-child(3) { width: 15%; }
                .minimalist-wrap .invoice-table th:nth-child(4) { width: 20%; }

                .minimalist-wrap .payment-table th:nth-child(1) { width: 40%; }
                .minimalist-wrap .payment-table th:nth-child(2) { width: 20%; }
                .minimalist-wrap .payment-table th:nth-child(3) { width: 20%; }
                .minimalist-wrap .payment-table th:nth-child(4) { width: 20%; }

                /* Stitch Swiss Grid PDF Logistics Styling */
                .minimalist-wrap .sw-card {
                    background: #ffffff;
                    border: 1px solid rgba(148, 163, 184, 0.24);
                    border-top: 3px solid ${accent};
                    border-radius: 2px;
                    page-break-inside: avoid;
                }
                .minimalist-wrap .sw-inset {
                    background: rgba(15, 23, 42, 0.03);
                }
                .minimalist-wrap .sw-micro {
                    font-family: 'Plus Jakarta Sans', 'Inter', sans-serif;
                    font-size: 9.5px;
                    font-weight: 600;
                    letter-spacing: 2.2px;
                    text-transform: uppercase;
                }
                .minimalist-wrap .sw-heading {
                    font-family: 'Outfit', sans-serif;
                    font-weight: 700;
                    text-transform: uppercase;
                    letter-spacing: 0.04em;
                }
                .minimalist-wrap .sw-mono {
                    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, var(--font-mono), monospace;
                    font-variant-numeric: tabular-nums;
                }
                .minimalist-wrap .sw-summary-grid {
                    display: grid;
                    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
                    margin-bottom: 24px;
                }
                .minimalist-wrap .sw-summary-cell {
                    padding: 12px 14px;
                    display: flex;
                    flex-direction: column;
                    justify-content: space-between;
                    gap: 4px;
                    border-right: 1px solid #e2e8f0;
                }
                .minimalist-wrap .sw-summary-cell:last-child {
                    border-right: none;
                }
                .minimalist-wrap .sw-sec-head {
                    display: flex;
                    align-items: baseline;
                    justify-content: space-between;
                    gap: 12px;
                    border-bottom: 1px solid #e2e8f0;
                    padding-bottom: 8px;
                    margin-bottom: 12px;
                }
                .minimalist-wrap .sw-stays-grid {
                    display: grid;
                    gap: 16px;
                    align-items: stretch;
                }
                .minimalist-wrap .sw-stays-grid.cols-1 {
                    grid-template-columns: 1fr;
                }
                .minimalist-wrap .sw-stays-grid.cols-2 {
                    grid-template-columns: repeat(2, minmax(0, 1fr));
                }
                .minimalist-wrap .sw-stays-grid.cols-3 {
                    grid-template-columns: repeat(3, minmax(0, 1fr));
                }
                .minimalist-wrap .sw-bento-grid {
                    display: grid;
                    gap: 4px;
                    height: 144px;
                    overflow: hidden;
                    border-radius: 2px;
                    background: #e2e8f0;
                }
                .minimalist-wrap .sw-bento-grid.bento-1 {
                    grid-template-columns: 1fr;
                    grid-template-rows: 1fr;
                }
                .minimalist-wrap .sw-bento-grid.bento-2 {
                    grid-template-columns: repeat(3, minmax(0, 1fr));
                    grid-template-rows: 1fr;
                }
                .minimalist-wrap .sw-bento-grid.bento-3 {
                    grid-template-columns: repeat(3, minmax(0, 1fr));
                    grid-template-rows: repeat(2, minmax(0, 1fr));
                }
                .minimalist-wrap .sw-bento-cell {
                    position: relative;
                    width: 100%;
                    height: 100%;
                    overflow: hidden;
                    min-width: 0;
                    min-height: 0;
                }
                .minimalist-wrap .sw-bento-cell.span-2-2 {
                    grid-column: span 2 / span 2;
                    grid-row: span 2 / span 2;
                }
                .minimalist-wrap .sw-bento-cell.span-2-1 {
                    grid-column: span 2 / span 2;
                }
                .minimalist-wrap .sw-bento-btn {
                    border: 0;
                    padding: 0;
                    background: transparent;
                    cursor: pointer;
                    display: block;
                }
                .minimalist-wrap .sw-bento-cell img {
                    width: 100%;
                    height: 100%;
                    object-fit: cover;
                    display: block;
                }
                .minimalist-wrap .sw-hotel-footer {
                    border-top: 1px solid #e2e8f0;
                    display: grid;
                    grid-template-columns: repeat(2, minmax(0, 1fr));
                }
                .minimalist-wrap .sw-hotel-footer-cell {
                    padding: 10px;
                    min-width: 0;
                }
                .minimalist-wrap .sw-hotel-footer-cell.has-sep {
                    border-right: 1px solid #e2e8f0;
                }
                .minimalist-wrap .sw-hotel-ref-bar {
                    grid-column: span 2 / span 2;
                    border-top: 1px solid #e2e8f0;
                    padding: 8px 10px;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 8px;
                }
                .minimalist-wrap .sw-transit-grid {
                    display: grid;
                    grid-template-columns: repeat(2, minmax(0, 1fr));
                    gap: 16px;
                    align-items: stretch;
                }
                .minimalist-wrap .sw-transit-icon-box {
                    width: 32px;
                    height: 32px;
                    border-radius: 2px;
                    border: 1px solid #e2e8f0;
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    flex-shrink: 0;
                }
                .minimalist-wrap .sw-badge-box {
                    padding: 2px 8px;
                    border: 1px solid #e2e8f0;
                    color: #0f172a;
                    flex-shrink: 0;
                    white-space: nowrap;
                }
                .minimalist-wrap .sw-route-box {
                    padding: 12px;
                    border: 1px solid #e2e8f0;
                    display: flex;
                    flex-direction: column;
                    gap: 8px;
                }
                .minimalist-wrap .sw-route-row {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 8px;
                }
                .minimalist-wrap .sw-rule {
                    width: 56px;
                    height: 1px;
                    background: ${accent};
                    margin: 4px 0;
                    display: block;
                }
                .minimalist-wrap .sw-layover-row {
                    padding-top: 8px;
                    border-top: 1px dashed #cbd5e1;
                    display: flex;
                    align-items: center;
                    gap: 6px;
                    color: #b45309;
                    font-size: 10.5px;
                    font-weight: 700;
                }
                .minimalist-wrap .sw-card-foot {
                    padding-top: 8px;
                    border-top: 1px solid #e2e8f0;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 8px;
                    flex-wrap: wrap;
                }
                .minimalist-wrap .sw-lightbox {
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
                .minimalist-wrap .sw-lightbox-inner {
                    max-width: 880px;
                    width: 100%;
                    background: #0f172a;
                    border: 1px solid rgba(255, 255, 255, 0.18);
                    border-top: 3px solid ${accent};
                    border-radius: 2px;
                    overflow: hidden;
                }
                .minimalist-wrap .sw-lightbox-img {
                    width: 100%;
                    max-height: 75vh;
                    object-fit: contain;
                    display: block;
                    background: #020617;
                }
                .minimalist-wrap .sw-lightbox-bar {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 12px;
                    padding: 12px 16px;
                    color: #f8fafc;
                    font-size: 12px;
                }
                .minimalist-wrap .sw-lightbox-btn {
                    background: rgba(255, 255, 255, 0.14);
                    border: none;
                    color: #ffffff;
                    border-radius: 2px;
                    padding: 6px 12px;
                    font-size: 11px;
                    font-weight: 600;
                    cursor: pointer;
                    display: inline-flex;
                    align-items: center;
                    gap: 4px;
                }

                @media (max-width: 639px) {
                    .minimalist-wrap .sw-stays-grid.cols-2,
                    .minimalist-wrap .sw-stays-grid.cols-3,
                    .minimalist-wrap .sw-transit-grid {
                        grid-template-columns: 1fr;
                    }
                    .minimalist-wrap .sw-summary-cell {
                        border-right: none;
                        border-bottom: 1px solid #e2e8f0;
                    }
                    .minimalist-wrap .sw-summary-cell:last-child {
                        border-bottom: none;
                    }
                }
                `}
            </style>

            {/* Cover Section */}
            <div data-pdf-section="cover" style={{ paddingBottom: "10px" }}>
                <div style={{ height: "240px", overflow: "hidden", position: "relative", background: "#0f172a" }}>
                    {getCoverImage(itinerary) ? (
                        <img
                            src={getCoverImage(itinerary)}
                            alt=""
                            style={{ width: "100%", height: "240px", objectFit: "cover", display: "block", filter: "brightness(0.7)" }}
                            crossOrigin="anonymous"
                        />
                    ) : null}
                    <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, rgba(15,23,42,0.52) 0%, rgba(15,23,42,0.28) 50%, rgba(15,23,42,0.7) 100%)" }} />
                    {/* Agency brand lockup — top right */}
                    {(agent.logoUrl || agent.companyName) && (
                        <div style={{ position: "absolute", top: "22px", right: "30px", zIndex: 10 }}>
                            <AgencyLogoPlaque
                                theme="minimalist"
                                logoUrl={agent.logoUrl}
                                companyName={agent.companyName}
                                accentColor={accent}
                                showName={Boolean(agent.companyName)}
                                maxHeight={28}
                                maxWidth={92}
                                monogramSize={24}
                                padding="6px 12px"
                            />
                        </div>
                    )}
                    <div style={{ position: "absolute", bottom: "35px", left: "45px", right: "45px", color: "#fff" }}>
                        <h1 data-field="itinerary.title" style={{ fontSize: "40px", fontWeight: 900, margin: 0, lineHeight: "1.1", textTransform: "uppercase", letterSpacing: "-1px", fontFamily: "'Outfit', sans-serif" }}>{title}</h1>
                    </div>
                </div>

                {/* Thin Accent bar */}
                <div style={{ height: "3px", background: accent }} />

                {/* Main cover body */}
                <div style={{ padding: "45px", background: "rgba(255,255,255,0.42)" }}>
                    <p style={{ fontSize: "14px", color: "#64748b", margin: "0 0 35px 0", lineHeight: "1.7", fontWeight: 500 }}>
                        {agent.tagline || (agent.agentName ? `${itinerary.itinerary?.length || 0}-day travel itinerary · Prepared by ${agent.agentName}` : `${itinerary.itinerary?.length || 0}-day travel itinerary`)}
                    </p>

                    {/* Stat cards row */}
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "16px", marginBottom: "40px", pageBreakInside: "avoid" }}>
                        {[
                            clientName ? { label: "Guest / Client", value: clientName } : null,
                            { label: "Travelers", value: `${adultPax} Adults${childPax > 0 ? `, ${childPax} Children` : ''}${infantPax > 0 ? `, ${infantPax} Infants` : ''}` },
                            { label: "Duration", value: `${itinerary.itinerary?.length || 0} Days` },
                            { label: "Est. Budget", value: formatCurrency(calculatedFinalTotal || finalTotal || getTotalBudget(itinerary), (itinerary as any).pricing?.currency || DEFAULT_CURRENCY) },
                        ].filter(Boolean).map((stat: any, i) => (
                            <div key={i} style={{ flex: "1 1 180px", padding: "18px 20px", border: "1px solid rgba(148,163,184,0.24)", borderTop: `3px solid ${accent}`, background: "rgba(255,255,255,0.62)", borderRadius: "8px", boxShadow: "0 8px 24px rgba(15,23,42,0.04)" }}>
                                <p style={{ fontSize: "9px", textTransform: "uppercase", letterSpacing: "2.5px", color: "#64748b", margin: "0 0 6px 0", fontWeight: 800 }}>{stat.label}</p>
                                <p style={{ fontSize: "16px", fontWeight: 900, margin: 0, color: "#0f172a", fontFamily: "'Outfit', sans-serif", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{stat.value}</p>
                            </div>
                        ))}
                    </div>

                    {/* Client & Agency details section */}
                    <div style={{ display: "grid", gridTemplateColumns: clientName && (agent.companyName || agent.agentName) ? "1fr 1fr" : "1fr", gap: "24px", paddingTop: "30px", borderTop: "1px solid #e2e8f0", pageBreakInside: "avoid" }}>
                        {/* Client Details Box */}
                        {clientName ? (
                            <div style={{ padding: "24px", background: "rgba(255,255,255,0.7)", border: "1px solid rgba(148,163,184,0.24)", borderTop: `3px solid ${accent}`, borderRadius: "8px", boxShadow: "0 8px 24px rgba(15,23,42,0.04)" }}>
                                <p style={{ margin: "0 0 14px 0", fontSize: "10px", textTransform: "uppercase", letterSpacing: "2.5px", color: accent, fontWeight: 800 }}>Client Details</p>
                                <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                                    <div>
                                        <p style={{ margin: "0 0 2px 0", fontSize: "10px", textTransform: "uppercase", letterSpacing: "1.5px", color: "#64748b", fontWeight: 700 }}>Client Name</p>
                                        <p style={{ margin: 0, fontSize: "16px", fontWeight: 800, color: "#0f172a", fontFamily: "'Outfit', sans-serif" }}>{clientName}</p>
                                    </div>
                                    <div style={{ display: "flex", gap: "24px" }}>
                                        <div>
                                            <p style={{ margin: "0 0 2px 0", fontSize: "10px", textTransform: "uppercase", letterSpacing: "1.5px", color: "#64748b", fontWeight: 700 }}>Adults</p>
                                            <p style={{ margin: 0, fontSize: "13.5px", fontWeight: 700, color: "#334155" }}>{adultPax} {adultPax === 1 ? 'Adult' : 'Adults'}</p>
                                        </div>
                                        {childPax > 0 && (
                                            <div>
                                                <p style={{ margin: "0 0 2px 0", fontSize: "10px", textTransform: "uppercase", letterSpacing: "1.5px", color: "#64748b", fontWeight: 700 }}>Children</p>
                                                <p style={{ margin: 0, fontSize: "13.5px", fontWeight: 700, color: "#334155" }}>{childPax} {childPax === 1 ? 'Child' : 'Children'}</p>
                                            </div>
                                        )}
                                        {infantPax > 0 && (
                                            <div>
                                                <p style={{ margin: "0 0 2px 0", fontSize: "10px", textTransform: "uppercase", letterSpacing: "1.5px", color: "#64748b", fontWeight: 700 }}>Infants</p>
                                                <p style={{ margin: 0, fontSize: "13.5px", fontWeight: 700, color: "#334155" }}>{infantPax} {infantPax === 1 ? 'Infant' : 'Infants'}</p>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        ) : null}

                        {/* Agency Details Box */}
                        {(agent.companyName || agent.agentName || agent.agentPhone || agent.agentEmail || agent.agentWebsite) ? (
                            <div style={{ padding: "24px", background: "rgba(255,255,255,0.7)", border: "1px solid rgba(148,163,184,0.24)", borderTop: "3px solid #3b82f6", borderRadius: "8px", boxShadow: "0 8px 24px rgba(15,23,42,0.04)" }}>
                                <p style={{ margin: "0 0 14px 0", fontSize: "10px", textTransform: "uppercase", letterSpacing: "2.5px", color: "#3b82f6", fontWeight: 800 }}>Agency Details</p>
                                {agent.companyName && <p style={{ fontWeight: 800, color: "#0f172a", fontSize: "16px", margin: "0 0 4px 0", fontFamily: "'Outfit', sans-serif" }}>{agent.companyName}</p>}
                                {agent.agentName && <p style={{ fontSize: "12px", color: "#64748b", margin: "0 0 10px 0", fontWeight: 600 }}>Consultant: <strong style={{ color: "#0f172a" }}>{agent.agentName}</strong></p>}
                                {agent.agentPhone && <p style={{ margin: "4px 0", fontSize: "12px", color: "#475569", display: "flex", alignItems: "center", gap: "6px" }}><StitchIcon name="phone" size={12} color="#475569" /> <span>{agent.agentPhone}</span></p>}
                                {agent.agentEmail && <p style={{ margin: "4px 0", fontSize: "12px", color: "#475569", display: "flex", alignItems: "center", gap: "6px" }}><StitchIcon name="mail" size={12} color="#475569" /> <span>{agent.agentEmail}</span></p>}
                                {agent.agentWebsite && <p style={{ margin: "4px 0 0 0", fontSize: "12px", color: accent, fontWeight: 700, textDecoration: "underline", display: "flex", alignItems: "center", gap: "6px" }}><StitchIcon name="language" size={12} color={accent} /> <span>{agent.agentWebsite}</span></p>}
                            </div>
                        ) : null}
                    </div>
                </div>
            </div>

            {/* About The Destination */}
            {aboutPlace && (
                <div data-pdf-section="about" style={{ padding: "0 45px 45px 45px", pageBreakInside: "avoid" }}>
                    <div style={{ display: "flex", gap: "40px", alignItems: "flex-start" }}>
                        {Array.isArray(itinerary.itinerary) && itinerary.itinerary.length > 0 && getDayImage(itinerary.itinerary[0]) ? (
                            <div style={{ flex: "0 0 240px" }}>
                                <img src={getDayImage(itinerary.itinerary[0])} alt="Destination" style={{ width: "100%", height: "300px", objectFit: "cover", display: "block" }} crossOrigin="anonymous" />
                            </div>
                        ) : null}
                        <div style={{ flex: 1 }}>
                            <h3 style={{ margin: "0 0 10px 0", fontSize: "10px", color: "#64748b", textTransform: "uppercase", letterSpacing: "3px", fontWeight: 700 }}>About Destination</h3>
                            <h2 data-field="aboutPlace.title" style={{ margin: "0 0 20px 0", fontSize: "32px", color: "#0f172a", fontFamily: "'Outfit', sans-serif", fontWeight: 800, letterSpacing: "-1px" }}>{aboutPlace.title}</h2>
                            <div data-field="aboutPlace.description" style={{ margin: "0 0 30px 0", color: "#334155", fontSize: "14px", lineHeight: "1.8", fontWeight: 500 }}>{renderFormattedText(aboutPlace.description)}</div>
                            
                            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                                {(aboutPlace.highlights || []).map((hl: string, i: number) => (
                                    <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: "12px", borderBottom: "1px solid rgba(148,163,184,0.2)", paddingBottom: "12px" }}>
                                        <div style={{ flexShrink: 0, width: "16px", height: "16px", borderRadius: "50%", border: `1.5px solid ${accent}`, display: "flex", alignItems: "center", justifyContent: "center", marginTop: "2px" }}>
                                            <div style={{ width: "6px", height: "6px", borderRadius: "50%", background: accent }} />
                                        </div>
                                        <span data-field={`aboutPlace.highlights[${i}]`} style={{ fontSize: "13px", color: "#0f172a", fontWeight: 600 }}>{renderFormattedText(hl)}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            <PdfDaywiseIndex itinerary={itinerary} accentColor={accent} theme="minimalist" daySummaries={daySummaries} />

            {/* Daily itinerary */}
            <div style={{ padding: "0 45px 45px" }}>
                {Array.isArray(itinerary.itinerary) && itinerary.itinerary.map((day, index) => {
                    const dayImg = getDayImage(day);
                    return (
                    <div key={index} data-pdf-section={`day-${index}`} style={{ marginBottom: "35px", display: "block" }}>

                        {/* Day header */}
                        <div style={{ display: "flex", alignItems: "center", gap: "16px", marginBottom: "16px", pageBreakInside: "avoid", pageBreakAfter: "avoid", breakInside: "avoid" }}>
                            {dayImg ? (
                                <img
                                    src={dayImg}
                                    alt={formatTitleCase(day.areaFocus)}
                                    style={{ width: "80px", height: "80px", objectFit: "cover", flexShrink: 0, display: "block", borderRadius: "8px" }}
                                    crossOrigin="anonymous"
                                />
                            ) : null}
                            <div style={{ flex: 1, padding: "10px 0", display: "flex", flexDirection: "column", justifyContent: "center" }}>
                                <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap", marginBottom: "6px" }}>
                                    <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", background: "#0f172a", color: "#ffffff", padding: "3px 12px", borderRadius: "999px", fontSize: "11px", fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase" }}>
                                        <span>Day {String(index + 1).padStart(2, '0')}</span>
                                        {day.date && formatDate(day.date) && <span style={{ color: "#cbd5e1" }}>• {formatDate(day.date)}</span>}
                                    </span>
                                    {(day as any).dailyStats?.totalCost && (
                                        <span style={{ fontSize: "11px", fontWeight: 700, color: accent }}>{formatCurrency((day as any).dailyStats?.totalCost, (itinerary as any).pricing?.currency || DEFAULT_CURRENCY)}</span>
                                    )}
                                </div>
                                <h3 data-field={`days[${index}].location`} style={{ fontSize: "16px", fontWeight: 800, margin: 0, textTransform: "uppercase", letterSpacing: "1px", color: "#0f172a" }}>{formatTitleCase(day.areaFocus)}</h3>
                                {((day as any).stayCity || (day as any).meals) && (
                                    <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", marginTop: "6px", fontSize: "11px", fontWeight: 600, color: "#475569" }}>
                                        {(day as any).stayCity && <span style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}><StitchIcon name="hotel" size={12} color="currentColor" /> Stay: {(day as any).stayCity}</span>}
                                        {(day as any).meals && <span style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}><StitchIcon name="restaurant" size={12} color="currentColor" /> Meals: {(day as any).meals}</span>}
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Activities */}
                        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                            {Array.isArray(day.timeline) && day.timeline.map((step, si) => {
                                const showTime = showTimestamps !== false && Boolean(step.time);
                                return (
                                <div key={si} className="pdf-no-cut" style={{ display: "flex", alignItems: "flex-start", gap: "24px", padding: "14px 20px", background: "rgba(255,255,255,0.58)", borderRadius: "8px", border: "1px solid rgba(148,163,184,0.18)", pageBreakInside: "avoid", boxShadow: "0 6px 20px rgba(15,23,42,0.03)" }}>
                                    {showTime ? (
                                        <div style={{ width: "70px", flexShrink: 0, fontSize: "12px", fontWeight: 800, color: accent, fontFamily: "'Outfit', sans-serif", lineHeight: "1.7" }}>{step.time}</div>
                                    ) : (
                                        <span style={{ width: "10px", height: "10px", borderRadius: "50%", background: accent, marginTop: "7px", flexShrink: 0 }} />
                                    )}
                                    <div data-field={`days[${index}].activities[${si}]`} style={{ flex: 1, margin: 0, fontSize: "13.5px", lineHeight: "1.7", color: "#334155", fontWeight: 500 }}>{renderActivityText(step.details)}</div>
                                </div>
                                );
                            })}
                        </div>
                    </div>
                ); })}
            </div>

            {/* Travel & Logistics (Stitch Swiss Grid PDF Design) */}
            {(hasHotels || hasTransit) && (
                <div data-pdf-section="accommodations" style={{ padding: "0 45px 45px 45px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "20px", marginBottom: "22px" }}>
                        <h2 style={{ margin: 0, fontSize: "14px", color: "#0f172a", textTransform: "uppercase", letterSpacing: "3px", fontWeight: 800 }}>Travel &amp; Logistics</h2>
                        <div style={{ flex: 1, height: "1px", background: "rgba(148,163,184,0.3)" }} />
                    </div>

                    {/* Swiss Summary Matrix Strip */}
                    {(() => {
                        const f0Origin = flights.length > 0 ? parseAirportDisplay(flights[0]?.departureAirport).code : '';
                        const f0Dest = flights.length > 0 ? parseAirportDisplay(flights[0]?.arrivalAirport).code : '';
                        const lastDest = flights.length > 0
                            ? parseAirportDisplay(flights[flights.length - 1]?.connectingArrivalAirport || flights[flights.length - 1]?.arrivalAirport).code
                            : '';
                        const corridorLabel = flights.length > 1 && f0Origin && f0Dest && f0Origin === lastDest && f0Origin !== f0Dest
                            ? `${f0Origin} ⇄ ${f0Dest}`
                            : (f0Origin && f0Dest && f0Origin !== f0Dest ? `${f0Origin} → ${f0Dest}` : '');

                        return (
                            <div className="sw-card sw-summary-grid">
                                {totalDays > 0 && (
                                    <div className="sw-summary-cell">
                                        <span className="sw-micro" style={{ color: "#64748b" }}>Duration</span>
                                        <span className="sw-heading" style={{ fontSize: "14px", color: "#0f172a" }}>
                                            {totalDays}D{totalDays > 1 ? ` / ${totalDays - 1}N` : ''}
                                        </span>
                                    </div>
                                )}
                                {corridorLabel && (
                                    <div className="sw-summary-cell">
                                        <span className="sw-micro" style={{ color: "#64748b" }}>Corridor</span>
                                        <span className="sw-mono" style={{ fontSize: "12px", fontWeight: 600, color: "#0f172a" }}>{corridorLabel}</span>
                                    </div>
                                )}
                                {hasHotels && (
                                    <div className="sw-summary-cell">
                                        <span className="sw-micro" style={{ color: "#64748b" }}>Stays</span>
                                        <span className="sw-heading" style={{ fontSize: "14px", color: "#0f172a" }}>
                                            {String(groupedHotels.length).padStart(2, '0')} {groupedHotels.length === 1 ? 'Property' : 'Properties'}
                                            {totalHotelNights > 0 ? ` • ${totalHotelNights}N` : ''}
                                        </span>
                                    </div>
                                )}
                                {hasTransit && (
                                    <div className="sw-summary-cell">
                                        <span className="sw-micro" style={{ color: "#64748b" }}>Logistics</span>
                                        <span className="sw-heading" style={{ fontSize: "14px", color: "#0f172a" }}>
                                            {String(transitCount).padStart(2, '0')} {transitCount === 1 ? 'Transfer' : 'Transfers'}
                                        </span>
                                    </div>
                                )}
                            </div>
                        );
                    })()}

                    {/* Section 01: Accommodations (3-Column Rigid Swiss Module Grid) */}
                    {hasHotels && (
                        <div style={{ marginBottom: hasTransit ? "28px" : "0" }}>
                            <div className="sw-sec-head">
                                <h3 className="sw-heading" style={{ margin: 0, fontSize: "16px", color: "#0f172a" }}>01 / Accommodations</h3>
                                <span className="sw-micro" style={{ color: "#64748b" }}>
                                    {groupedHotels.length} {groupedHotels.length === 1 ? 'Property' : 'Properties'}
                                </span>
                            </div>

                            <div className={`sw-stays-grid cols-${Math.min(3, Math.max(1, groupedHotels.length))}`}>
                                {groupedHotels.map((h, i) => {
                                    const validImages = extractHotelImageUrls(h);
                                    const visibleImages = validImages.slice(0, 3);
                                    const photoCount = validImages.length;
                                    const hasPhotos = visibleImages.length > 0;
                                    const layoutClass = photoCount >= 3 ? 'bento-3' : photoCount === 2 ? 'bento-2' : 'bento-1';
                                    const stayDays = Array.from(new Set((h.stays || []).map((s) => s.dayIndex).filter((d) => d >= 0))).sort((a, b) => a - b);
                                    const stayNights = sumStayNights(h.stays, h.nights);
                                    const dayLabel = formatDaySpan(stayDays);
                                    const stayChip = [dayLabel, stayNights > 0 ? `${stayNights}N` : ''].filter(Boolean).join(' • ');
                                    const hasCheckTimes = Boolean(h.checkIn || h.checkOut);
                                    const hasFooter = hasCheckTimes || Boolean(h.bookingRef);

                                    return (
                                        <article key={`hotel-${h.id || i}`} className="sw-card" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
                                            <div>
                                                {(stayChip || h.address) && (
                                                    <div style={{ padding: "12px 14px 8px 14px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "6px", flexWrap: "wrap" }}>
                                                        {stayChip ? <span className="sw-micro" style={{ color: "#0f172a" }}>{stayChip}</span> : <span />}
                                                        {h.address && <span className="sw-micro" style={{ color: "#64748b" }}>{h.address}</span>}
                                                    </div>
                                                )}

                                                {hasPhotos && (
                                                    <div style={{ padding: "0 14px" }}>
                                                        <div className={`sw-bento-grid ${layoutClass}`}>
                                                            {visibleImages.map((src, imgIdx) => {
                                                                const spanClass = photoCount >= 3
                                                                    ? (imgIdx === 0 ? 'sw-bento-cell span-2-2' : 'sw-bento-cell')
                                                                    : photoCount === 2
                                                                        ? (imgIdx === 0 ? 'sw-bento-cell span-2-1' : 'sw-bento-cell')
                                                                        : 'sw-bento-cell';

                                                                return isHtmlEditor ? (
                                                                    <button
                                                                        key={imgIdx}
                                                                        type="button"
                                                                        className={`${spanClass} sw-bento-btn`}
                                                                        onClick={() => setLightbox({ images: validImages, index: imgIdx, title: h.name || '' })}
                                                                        aria-label={`View ${h.name || 'accommodation'} photo ${imgIdx + 1}`}
                                                                    >
                                                                        <img src={src} alt={`${h.name || 'Hotel'} view ${imgIdx + 1}`} crossOrigin="anonymous" />
                                                                    </button>
                                                                ) : (
                                                                    <div key={imgIdx} className={spanClass}>
                                                                        <img src={src} alt={`${h.name || 'Hotel'} view ${imgIdx + 1}`} crossOrigin="anonymous" />
                                                                    </div>
                                                                );
                                                            })}
                                                        </div>
                                                    </div>
                                                )}

                                                <div style={{ padding: "14px", display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                                                    {!hasPhotos && (
                                                        <span className="sw-transit-icon-box sw-inset">
                                                            <StitchIcon name="hotel" size={15} color={accent} />
                                                        </span>
                                                    )}
                                                    {h.name && (
                                                        <h4 className="sw-heading" style={{ margin: 0, fontSize: "14px", color: "#0f172a", lineHeight: 1.35 }}>{h.name}</h4>
                                                    )}
                                                    {typeof h.starRating === 'number' && h.starRating > 0 && (
                                                        <span style={{ fontSize: "11px", color: "#d97706", letterSpacing: "1px" }} aria-label={`${h.starRating} stars`}>
                                                            {'★'.repeat(Math.min(5, Math.round(h.starRating)))}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>

                                            {hasFooter && (
                                                <div className="sw-inset sw-hotel-footer">
                                                    {h.checkIn && (
                                                        <div className={`sw-hotel-footer-cell${h.checkOut ? ' has-sep' : ''}`} style={{ gridColumn: h.checkOut ? undefined : 'span 2 / span 2' }}>
                                                            <span className="sw-micro" style={{ display: "block", color: "#64748b", marginBottom: "2px" }}>Check-in</span>
                                                            <span className="sw-heading sw-mono" style={{ fontSize: "12px", color: "#0f172a" }}>{h.checkIn}</span>
                                                        </div>
                                                    )}
                                                    {h.checkOut && (
                                                        <div className="sw-hotel-footer-cell" style={{ gridColumn: h.checkIn ? undefined : 'span 2 / span 2' }}>
                                                            <span className="sw-micro" style={{ display: "block", color: "#64748b", marginBottom: "2px" }}>Check-out</span>
                                                            <span className="sw-heading sw-mono" style={{ fontSize: "12px", color: "#0f172a" }}>{h.checkOut}</span>
                                                        </div>
                                                    )}
                                                    {h.bookingRef && (
                                                        <div className="sw-hotel-ref-bar" style={{ borderTop: hasCheckTimes ? '1px solid #e2e8f0' : 'none' }}>
                                                            <span className="sw-micro" style={{ color: "#64748b" }}>Ref</span>
                                                            <span className="sw-mono" style={{ fontSize: "11px", fontWeight: 600, color: "#0f172a", wordBreak: "break-all" }}>{h.bookingRef}</span>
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

                    {/* Section 02: Transit & Logistics (2x2 Swiss Architectural Spec Grid) */}
                    {hasTransit && (
                        <div>
                            <div className="sw-sec-head">
                                <h3 className="sw-heading" style={{ margin: 0, fontSize: "16px", color: "#0f172a" }}>
                                    {hasHotels ? '02' : '01'} / Transit &amp; Logistics
                                </h3>
                                <span className="sw-micro" style={{ color: "#64748b" }}>
                                    {[flights.length > 0 && 'Air', cabs.length > 0 && 'Private Cab', buses.length > 0 && 'Coach'].filter(Boolean).join(' • ')}
                                </span>
                            </div>

                            <div className="sw-transit-grid">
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
                                    const isReturnFlight = flights.length > 1 && idx === flights.length - 1 && totalDays > 1 && fDays.includes(totalDays - 1);
                                    const leg1Title = [f.airline, f.flightNumber].filter(Boolean).join(' ');
                                    const leg2Title = [f.connectingAirline, f.connectingFlightNumber].filter(Boolean).join(' ');
                                    const typeChip = isConnecting ? 'Connecting' : (f.flightType === 'direct' ? 'Direct' : '');
                                    const terminalFooter = [f.terminal, isConnecting ? f.connectingTerminal : ''].filter(Boolean).join(' • ');
                                    const pnrFooter = [f.pnr, isConnecting && f.connectingPnr && f.connectingPnr !== f.pnr ? f.connectingPnr : ''].filter(Boolean).join(' / ');

                                    return (
                                        <article key={`flight-${f.id || idx}`} className="sw-card" style={{ padding: "16px", display: "flex", flexDirection: "column", justifyContent: "space-between", gap: "12px" }}>
                                            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "10px" }}>
                                                <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
                                                    <span className="sw-transit-icon-box sw-inset">
                                                        <StitchIcon name={isReturnFlight ? 'flight_land' : 'flight_takeoff'} size={16} color={accent} />
                                                    </span>
                                                    <div style={{ minWidth: 0 }}>
                                                        <span className="sw-micro" style={{ display: "block", color: "#64748b" }}>
                                                            Flight{fDayLabel ? ` • ${fDayLabel}` : ''}
                                                        </span>
                                                        {leg1Title && (
                                                            <h4 className="sw-heading" style={{ margin: "2px 0 0 0", fontSize: "14px", color: "#0f172a" }}>{leg1Title}</h4>
                                                        )}
                                                    </div>
                                                </div>
                                                {typeChip && <span className="sw-micro sw-inset sw-badge-box">{typeChip}</span>}
                                            </div>

                                            {(fromParsed.code || toParsed.code || f.departure || f.arrival || f.layover || (isConnecting && (cFromParsed.code || cToParsed.code))) && (
                                                <div className="sw-inset sw-route-box">
                                                    <div className="sw-route-row">
                                                        <div style={{ minWidth: 0 }}>
                                                            {fromParsed.code && <span className="sw-heading" style={{ display: "block", fontSize: "18px", color: "#0f172a" }}>{fromParsed.code}</span>}
                                                            {f.departure && <span className="sw-heading sw-mono" style={{ display: "block", fontSize: "11.5px", color: "#334155" }}>{f.departure}</span>}
                                                        </div>
                                                        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "0 4px", flexShrink: 0 }}>
                                                            {leg1Dur && <span className="sw-micro" style={{ color: "#64748b" }}>{leg1Dur.formatted}</span>}
                                                            <span className="sw-rule" />
                                                            {isConnecting ? (
                                                                <span className="sw-micro" style={{ color: "#64748b" }}>Leg 1</span>
                                                            ) : f.flightType === 'direct' ? (
                                                                <span className="sw-micro" style={{ color: "#64748b" }}>Non-stop</span>
                                                            ) : null}
                                                        </div>
                                                        <div style={{ textAlign: "right", minWidth: 0 }}>
                                                            {toParsed.code && <span className="sw-heading" style={{ display: "block", fontSize: "18px", color: "#0f172a" }}>{toParsed.code}</span>}
                                                            {f.arrival && <span className="sw-heading sw-mono" style={{ display: "block", fontSize: "11.5px", color: "#334155" }}>{f.arrival}</span>}
                                                        </div>
                                                    </div>

                                                    {f.layover && (
                                                        <div className="sw-layover-row">
                                                            <StitchIcon name="schedule" size={12} color="#b45309" />
                                                            <span className="sw-micro" style={{ color: "#b45309", letterSpacing: "1.4px" }}>Layover: {f.layover}</span>
                                                        </div>
                                                    )}

                                                    {isConnecting && (cFromParsed.code || cToParsed.code || f.connectingDeparture || f.connectingArrival || leg2Title) && (
                                                        <div style={{ paddingTop: "8px", borderTop: "1px dashed #cbd5e1", display: "flex", flexDirection: "column", gap: "6px" }}>
                                                            {leg2Title && <span className="sw-heading" style={{ fontSize: "12px", color: "#0f172a" }}>{leg2Title}</span>}
                                                            <div className="sw-route-row">
                                                                <div style={{ minWidth: 0 }}>
                                                                    {cFromParsed.code && <span className="sw-heading" style={{ display: "block", fontSize: "16px", color: "#0f172a" }}>{cFromParsed.code}</span>}
                                                                    {f.connectingDeparture && <span className="sw-heading sw-mono" style={{ display: "block", fontSize: "11px", color: "#334155" }}>{f.connectingDeparture}</span>}
                                                                </div>
                                                                <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "0 4px", flexShrink: 0 }}>
                                                                    {leg2Dur && <span className="sw-micro" style={{ color: "#64748b" }}>{leg2Dur.formatted}</span>}
                                                                    <span className="sw-rule" />
                                                                    <span className="sw-micro" style={{ color: "#64748b" }}>Leg 2</span>
                                                                </div>
                                                                <div style={{ textAlign: "right", minWidth: 0 }}>
                                                                    {cToParsed.code && <span className="sw-heading" style={{ display: "block", fontSize: "16px", color: "#0f172a" }}>{cToParsed.code}</span>}
                                                                    {f.connectingArrival && <span className="sw-heading sw-mono" style={{ display: "block", fontSize: "11px", color: "#334155" }}>{f.connectingArrival}</span>}
                                                                </div>
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            )}

                                            {(terminalFooter || pnrFooter) && (
                                                <div className="sw-card-foot">
                                                    {terminalFooter ? <span className="sw-micro" style={{ color: "#64748b" }}>{terminalFooter}</span> : <span />}
                                                    {pnrFooter && <span className="sw-mono" style={{ fontSize: "12px", fontWeight: 600, color: "#0f172a" }}>PNR: {pnrFooter}</span>}
                                                </div>
                                            )}
                                        </article>
                                    );
                                })}

                                {cabs.map((c, idx) => {
                                    const cDays = getValidDayNumbers(c.dayIndex, c.dayIndices);
                                    const cDayLabel = formatDaySpan(cDays);
                                    const driverFooter = [c.driverName, c.driverContact].filter(Boolean).join(' • ');

                                    return (
                                        <article key={`cab-${c.id || idx}`} className="sw-card" style={{ padding: "16px", display: "flex", flexDirection: "column", justifyContent: "space-between", gap: "12px" }}>
                                            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "10px" }}>
                                                <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
                                                    <span className="sw-transit-icon-box sw-inset">
                                                        <StitchIcon name="directions_car" size={16} color={accent} />
                                                    </span>
                                                    <div style={{ minWidth: 0 }}>
                                                        <span className="sw-micro" style={{ display: "block", color: "#64748b" }}>
                                                            Cab{cDayLabel ? ` • ${cDayLabel}` : ''}
                                                        </span>
                                                        {c.vehicleType && (
                                                            <h4 className="sw-heading" style={{ margin: "2px 0 0 0", fontSize: "14px", color: "#0f172a" }}>{c.vehicleType}</h4>
                                                        )}
                                                    </div>
                                                </div>
                                                {c.pickupTime && <span className="sw-micro sw-inset sw-badge-box sw-mono">{c.pickupTime}</span>}
                                            </div>

                                            {c.route && (
                                                <div className="sw-inset sw-route-box" style={{ gap: "4px" }}>
                                                    <span className="sw-micro" style={{ color: "#64748b" }}>Covered Route</span>
                                                    <p style={{ margin: 0, fontSize: "12px", fontWeight: 600, color: "#0f172a", lineHeight: 1.5 }}>{c.route}</p>
                                                </div>
                                            )}

                                            {(driverFooter || c.bookingRef) && (
                                                <div className="sw-card-foot">
                                                    {driverFooter ? <span className="sw-micro" style={{ color: "#64748b" }}>{driverFooter}</span> : <span />}
                                                    {c.bookingRef && <span className="sw-mono" style={{ fontSize: "12px", fontWeight: 600, color: "#0f172a" }}>REF: {c.bookingRef}</span>}
                                                </div>
                                            )}
                                        </article>
                                    );
                                })}

                                {buses.map((b, idx) => {
                                    const bDays = getValidDayNumbers(b.dayIndex, b.dayIndices);
                                    const bDayLabel = formatDaySpan(bDays);
                                    const busStops = splitRouteStops(b.route, true);
                                    const isTwoStop = busStops.length === 2;

                                    return (
                                        <article key={`bus-${b.id || idx}`} className="sw-card" style={{ padding: "16px", display: "flex", flexDirection: "column", justifyContent: "space-between", gap: "12px" }}>
                                            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "10px" }}>
                                                <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
                                                    <span className="sw-transit-icon-box sw-inset">
                                                        <StitchIcon name="directions_bus" size={16} color={accent} />
                                                    </span>
                                                    <div style={{ minWidth: 0 }}>
                                                        <span className="sw-micro" style={{ display: "block", color: "#64748b" }}>
                                                            Coach{bDayLabel ? ` • ${bDayLabel}` : ''}
                                                        </span>
                                                        {b.busType && (
                                                            <h4 className="sw-heading" style={{ margin: "2px 0 0 0", fontSize: "14px", color: "#0f172a" }}>{b.busType}</h4>
                                                        )}
                                                    </div>
                                                </div>
                                                {b.reportingTime && <span className="sw-micro sw-inset sw-badge-box sw-mono">Report {b.reportingTime}</span>}
                                            </div>

                                            {isTwoStop ? (
                                                <div className="sw-inset sw-route-box">
                                                    <div className="sw-route-row">
                                                        <div style={{ minWidth: 0 }}>
                                                            <span className="sw-heading" style={{ display: "block", fontSize: "12px", color: "#0f172a" }}>{busStops[0]}</span>
                                                            {b.departureTime && <span className="sw-heading sw-mono" style={{ display: "block", fontSize: "11.5px", color: "#334155" }}>{b.departureTime}</span>}
                                                        </div>
                                                        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "0 4px", flexShrink: 0 }}>
                                                            <span className="sw-rule" style={{ width: "44px" }} />
                                                        </div>
                                                        <div style={{ textAlign: "right", minWidth: 0 }}>
                                                            <span className="sw-heading" style={{ display: "block", fontSize: "12px", color: "#0f172a" }}>{busStops[1]}</span>
                                                        </div>
                                                    </div>
                                                </div>
                                            ) : b.route ? (
                                                <div className="sw-inset sw-route-box" style={{ gap: "4px" }}>
                                                    <span className="sw-micro" style={{ color: "#64748b" }}>Covered Route</span>
                                                    <p style={{ margin: 0, fontSize: "12px", fontWeight: 600, color: "#0f172a", lineHeight: 1.5 }}>{b.route}</p>
                                                </div>
                                            ) : null}

                                            {((!isTwoStop && b.departureTime) || b.pnr) && (
                                                <div className="sw-card-foot">
                                                    {!isTwoStop && b.departureTime ? (
                                                        <span className="sw-micro sw-mono" style={{ color: "#64748b" }}>Departs {b.departureTime}</span>
                                                    ) : <span />}
                                                    {b.pnr && <span className="sw-mono" style={{ fontSize: "12px", fontWeight: 600, color: "#0f172a" }}>REF: {b.pnr}</span>}
                                                </div>
                                            )}
                                        </article>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* Inclusions & Exclusions */}
            {(inclusionsList.length > 0 || exclusionsList.length > 0) && (
                <div data-pdf-section="inclusions" style={{ padding: "0 45px 45px 45px" }}>
                    <div style={{ display: "flex", gap: "40px" }}>
                        {inclusionsList.length > 0 && (
                            <div style={{ flex: 1 }}>
                                <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "20px" }}>
                                    <div style={{ width: "16px", height: "2px", background: accent }} />
                                    <h3 style={{ margin: 0, fontSize: "12px", color: "#0f172a", textTransform: "uppercase", letterSpacing: "2px", fontWeight: 800 }}>Inclusions</h3>
                                </div>
                                <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: "10px" }}>
                                     {inclusionsList.map((inc, i) => (
                                        <li key={i} style={{ display: "flex", gap: "12px", fontSize: "13px", color: "#334155", fontWeight: 500 }}><span style={{ color: accent }}>+</span> <span data-field={`inclusions[${i}]`}>{renderFormattedText(inc)}</span></li>
                                    ))}
                                </ul>
                            </div>
                        )}
                        {exclusionsList.length > 0 && (
                            <div style={{ flex: 1 }}>
                                <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "20px" }}>
                                    <div style={{ width: "16px", height: "2px", background: "#94a3b8" }} />
                                    <h3 style={{ margin: 0, fontSize: "12px", color: "#0f172a", textTransform: "uppercase", letterSpacing: "2px", fontWeight: 800 }}>Exclusions</h3>
                                </div>
                                <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: "10px" }}>
                                     {exclusionsList.map((exc, i) => (
                                        <li key={i} style={{ display: "flex", gap: "12px", fontSize: "13px", color: "#475569", fontWeight: 500 }}><span style={{ color: "#94a3b8" }}>-</span> <span data-field={`exclusions[${i}]`}>{renderFormattedText(exc)}</span></li>
                                    ))}
                                </ul>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Pricing & Invoice */}
            <div data-pdf-section="pricing" style={{ padding: "0 45px 60px 45px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "20px", marginBottom: "30px" }}>
                    <h2 style={{ margin: 0, fontSize: "14px", color: "#0f172a", textTransform: "uppercase", letterSpacing: "3px", fontWeight: 800 }}>Invoice & Schedule</h2>
                    <div style={{ flex: 1, height: "1px", background: "rgba(148,163,184,0.3)" }} />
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
                <div style={{ background: "white", borderTop: "1px solid rgba(148,163,184,0.2)", padding: "20px 16px", display: "flex", flexDirection: "column", gap: "8px", alignItems: "flex-end", marginBottom: "40px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", width: "260px", fontSize: "12px", color: "#475569" }}>
                        <span>Subtotal</span>
                        <span>{formatCurrency(costWithMarkup, currency)}</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", width: "260px", fontSize: "12px", color: "#475569", marginTop: "4px" }}>
                        <span>Taxes & Fees{pricing?.taxPercentage ? ` (${pricing.taxPercentage}%)` : ''}</span>
                        <span>{taxAmount > 0 ? `+ ${formatCurrency(taxAmount, currency)}` : formatCurrency(taxAmount, currency)}</span>
                    </div>
                    <div style={{ width: "260px", height: "1px", background: "rgba(148,163,184,0.2)", margin: "6px 0" }}></div>
                    <div style={{ display: "flex", justifyContent: "space-between", width: "260px", fontSize: "18px", color: accent, fontWeight: 800, fontFamily: "var(--font-mono)" }}>
                        <span>Grand Total</span>
                        <span>{formatCurrency(calculatedFinalTotal, currency)}</span>
                    </div>
                </div>

                {/* Payment Schedule — full width */}
                {pricing?.milestones && pricing.milestones.length > 0 && (
                    <div style={{ marginBottom: "30px" }}>
                        <div style={{ fontSize: "10px", color: "#64748b", textTransform: "uppercase", letterSpacing: "2px", fontWeight: 800, marginBottom: "16px" }}>Payment Schedule</div>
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
                    <div style={{ display: "flex", gap: "40px" }}>
                        {paymentMethodsList.length > 0 && (
                            <div style={{ flex: 1 }}>
                                <div style={{ fontSize: "10px", color: "#64748b", textTransform: "uppercase", letterSpacing: "2px", fontWeight: 800, marginBottom: "8px" }}>Payment Methods</div>
                                <div style={{ fontSize: "12px", color: "#475569", lineHeight: "1.6" }}>
                                     {paymentMethodsList.map((p, i) => <div key={i}>- <span data-field={`conditions[${i}]`}>{renderFormattedText(p)}</span></div>)}
                                </div>
                            </div>
                        )}
                        {cancellationPolicyList.length > 0 && (
                            <div style={{ flex: 1 }}>
                                <div style={{ fontSize: "10px", color: "#64748b", textTransform: "uppercase", letterSpacing: "2px", fontWeight: 800, marginBottom: "8px" }}>Cancellation Policy</div>
                                <div style={{ fontSize: "12px", color: "#475569", lineHeight: "1.6" }}>
                                     {cancellationPolicyList.map((p, i) => <div key={i}>- <span data-field={`cancellationPolicy[${i}]`}>{renderFormattedText(p)}</span></div>)}
                                </div>
                            </div>
                        )}
                    </div>
                )}
                {termsAndConditionsList.length > 0 && (
                    <div style={{ marginTop: "24px", borderTop: "1px solid rgba(15,23,42,0.08)", paddingTop: "20px" }}>
                        <div style={{ fontSize: "10px", color: "#64748b", textTransform: "uppercase", letterSpacing: "2px", fontWeight: 800, marginBottom: "8px" }}>Terms & Conditions</div>
                        <div style={{ fontSize: "12px", color: "#475569", lineHeight: "1.6" }}>
                            {termsAndConditionsList.map((p, i) => <div key={i}>- <span data-field={`terms[${i}]`}>{renderFormattedText(p)}</span></div>)}
                        </div>
                    </div>
                )}
            </div>

            {/* Detailed Footer */}
            <div data-pdf-section="footer" style={{ padding: "40px 45px", borderTop: "2px solid #0f172a", background: "#0f172a", color: "white" }}>
                {(() => {
                    const bankDetailsObj = resolveAgencyBankDetails({
                        agencySettings,
                        agent,
                        itinerary,
                        companyName: agent.companyName,
                    });
                    if (!bankDetailsObj.hasBankData) return null;
                    return (
                        <div style={{ marginBottom: "36px" }}>
                            <PdfBankPaymentCards
                                details={bankDetailsObj}
                                config={{
                                    cardStyle: {
                                        padding: "16px 18px",
                                        border: "1px solid rgba(255,255,255,0.1)",
                                        background: "rgba(255,255,255,0.03)",
                                    },
                                    eyebrowColor: accent,
                                    labelColor: "rgba(255,255,255,0.55)",
                                    valueColor: "#ffffff",
                                    dividerColor: "rgba(255,255,255,0.1)",
                                    showIcons: false,
                                    companyName: agent.companyName,
                                }}
                            />
                        </div>
                    );
                })()}
                
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid rgba(255,255,255,0.1)", paddingTop: "30px", marginBottom: "20px", flexWrap: "wrap", gap: "24px", fontSize: "12px", color: "rgba(255,255,255,0.7)" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
                        {(agent.logoUrl || agent.companyName) && (
                            <AgencyLogoPlaque
                                theme="minimalist"
                                logoUrl={agent.logoUrl}
                                companyName={agent.companyName}
                                accentColor={accent}
                                maxHeight={32}
                                maxWidth={104}
                                monogramSize={28}
                                padding="5px 10px"
                            />
                        )}
                        <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                            <span style={{ color: "white", fontWeight: 800, textTransform: "uppercase", letterSpacing: "1px" }}>{agent.companyName}</span>
                            {agent.agentName && <span style={{ fontSize: "10px", color: "rgba(255,255,255,0.4)" }}>Curated by {agent.agentName}</span>}
                        </div>
                    </div>
                    
                    <div style={{ display: "flex", flexDirection: "column", gap: "4px", textAlign: "right" }}>
                        {agent.agentPhone && <span style={{ fontSize: "11px" }}>T: {agent.agentPhone}</span>}
                        {agent.agentEmail && <span style={{ fontSize: "11px" }}>E: {agent.agentEmail}</span>}
                        {agent.agentWebsite && <span style={{ fontSize: "11px", color: "white", fontWeight: 600 }}>W: {agent.agentWebsite}</span>}
                    </div>
                </div>
                
                <div style={{ display: "flex", justifyContent: "space-between", borderTop: "1px solid rgba(255,255,255,0.05)", paddingTop: "12px", fontSize: "9px", color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "1.5px" }}>
                    <span>Prepared by {agent.companyName}</span>
                    <span>{new Date().toLocaleDateString()}</span>
                </div>
            </div>

            {isHtmlEditor && lightbox && lightbox.images.length > 0 && (
                <div
                    className="sw-lightbox"
                    role="dialog"
                    aria-modal="true"
                    aria-label={lightbox.title || 'Photo viewer'}
                    onClick={() => setLightbox(null)}
                >
                    <div className="sw-lightbox-inner" onClick={(e) => e.stopPropagation()}>
                        <img
                            src={lightbox.images[lightbox.index]}
                            alt={`${lightbox.title || 'Accommodation'} photo ${lightbox.index + 1}`}
                            className="sw-lightbox-img"
                            crossOrigin="anonymous"
                        />
                        <div className="sw-lightbox-bar">
                            <span>
                                {lightbox.title ? `${lightbox.title} • ` : ''}
                                {lightbox.index + 1} / {lightbox.images.length}
                            </span>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                {lightbox.images.length > 1 && (
                                    <>
                                        <button
                                            type="button"
                                            className="sw-lightbox-btn"
                                            onClick={() => setLightbox((prev) => prev ? { ...prev, index: (prev.index - 1 + prev.images.length) % prev.images.length } : null)}
                                        >
                                            Prev
                                        </button>
                                        <button
                                            type="button"
                                            className="sw-lightbox-btn"
                                            onClick={() => setLightbox((prev) => prev ? { ...prev, index: (prev.index + 1) % prev.images.length } : null)}
                                        >
                                            Next
                                        </button>
                                    </>
                                )}
                                <button
                                    type="button"
                                    className="sw-lightbox-btn"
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


