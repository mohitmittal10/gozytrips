"use client";

import React, { useState, useEffect } from 'react';
import type { ThemeProps } from './classic-theme';
import { DEFAULT_CURRENCY } from '@/types/pricing';
import { getCurrencySymbol, formatCurrency } from '@/lib/utils/currency';
import { getTotalBudget, getCoverImage, getDayImage, formatTitleCase, formatDistance, formatDate, renderFormattedText, renderActivityText } from '../utils';
import { PdfDaywiseIndex } from '../pages';
import { groupHotelsByName, extractHotelImageUrls, getTotalHotelNights, sumStayNights, type GroupedHotel } from '../shared-blocks';
import {
    StitchIcon,
    getValidDayNumbers,
    formatDaySpan,
    splitRouteStops,
    calculateDuration,
    parseAirportDisplay,
    hexToRgb,
} from '../logistics-helpers';
import { AgencyLogoPlaque } from '../agency-brand';
import { calcPricingFromBaseCost, calcItemClientPrice } from '@/services/financial';
import type { FlightInfo, CabInfo, BusInfo } from '@/components/hotel-flight-editor';
import { resolveAgencyBankDetails, PdfBankPaymentCards } from '../bank-details';

const parseList = (text?: any): string[] => {
    if (!text) return [];
    if (Array.isArray(text)) {
        return text.map(s => String(s).trim().replace(/^[-•◆✓✕]\s*/, '')).filter(s => s.length > 0 && s !== '-');
    }
    if (typeof text !== 'string') return [String(text)];
    return text.split('\n').map(s => s.trim().replace(/^[-•◆✓✕]\s*/, '')).filter(s => s.length > 0 && s !== '-');
};

export const DarkTheme = ({
    itinerary, title, clientName, agencySettings, agent, hotels = [], flights = [], cabs = [], buses = [], pricing, baseCost = 0, finalTotal = 0, showTimestamps = true, inclusions, exclusions, termsAndConditions, cancellationPolicy, paymentMethods, daySummaries, aboutPlace, isHtmlEditor = false
}: ThemeProps) => {
    const accent = agent.primaryColor || "#a855f7";
    const rgbAccent = hexToRgb(accent, "168, 85, 247");
    const totalActivities = Array.isArray(itinerary.itinerary) ? itinerary.itinerary.reduce((sum, d) => sum + (d.timeline?.length || 0), 0) : 0;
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
    const transfersCount = cabs.length + buses.length;
    const hasTransit = flights.length > 0 || transfersCount > 0;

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
        <div className="dark-wrap" style={{ fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif", backgroundColor: "#070a13", color: "#e2e8f0", width: "100%" }}>
            <style>
                {`
                @import url('https://fonts.googleapis.com/css2?family=Outfit:wght@700;800;900&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap');
                .dark-wrap *, .dark-wrap *::before, .dark-wrap *::after { box-sizing: border-box; }

                .dark-wrap .table-wrap {
                    overflow-x: auto;
                    border-radius: 10px;
                    border: 1px solid rgba(255,255,255,0.06);
                    background: rgba(255,255,255,0.02);
                    margin-bottom: 40px;
                }
                .dark-wrap table { width: 100%; border-collapse: collapse; table-layout: fixed; display: table !important; }
                .dark-wrap thead { display: table-header-group !important; }
                .dark-wrap tbody { display: table-row-group !important; }
                .dark-wrap tr { display: table-row !important; }
                .dark-wrap th {
                    padding: 14px 20px;
                    font-size: 10px;
                    color: #64748b;
                    text-transform: uppercase;
                    letter-spacing: 2px;
                    font-weight: 800;
                    border-bottom: 1px solid rgba(255,255,255,0.1);
                    text-align: left;
                    display: table-cell !important;
                }
                .dark-wrap th:last-child { text-align: right; }
                .dark-wrap th:nth-child(2), .dark-wrap th:nth-child(3) { text-align: center; }
                .dark-wrap td {
                    padding: 16px 20px;
                    font-size: 14px;
                    color: #cbd5e1;
                    font-weight: 500;
                    border-bottom: 1px solid rgba(255,255,255,0.03);
                    vertical-align: middle;
                    display: table-cell !important;
                }
                .dark-wrap tbody tr:last-child td { border-bottom: none; }
                .dark-wrap td:first-child { font-weight: 700; color: #ffffff; text-align: left; }
                .dark-wrap td:nth-child(2), .dark-wrap td:nth-child(3) { text-align: center; color: #94a3b8; }
                .dark-wrap td:last-child { text-align: right; font-family: var(--font-mono); font-weight: 700; color: #ffffff; }

                .dark-wrap .invoice-table th:nth-child(1) { width: 55%; }
                .dark-wrap .invoice-table th:nth-child(2) { width: 10%; }
                .dark-wrap .invoice-table th:nth-child(3) { width: 15%; }
                .dark-wrap .invoice-table th:nth-child(4) { width: 20%; }

                .dark-wrap .payment-table th:nth-child(1) { width: 40%; }
                .dark-wrap .payment-table th:nth-child(2) { width: 20%; }
                .dark-wrap .payment-table th:nth-child(3) { width: 20%; }
                .dark-wrap .payment-table th:nth-child(4) { width: 20%; }

                /* Stitch Dark Timeline PDF Logistics Styling */
                .dark-wrap .dt-card {
                    background: rgba(255, 255, 255, 0.025);
                    border: 1px solid rgba(255, 255, 255, 0.07);
                    border-radius: 10px;
                    page-break-inside: avoid;
                }
                .dark-wrap .dt-inset {
                    background: rgba(255, 255, 255, 0.03);
                    border: 1px solid rgba(255, 255, 255, 0.05);
                    border-radius: 8px;
                }
                .dark-wrap .dt-mono {
                    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, var(--font-mono), monospace;
                    font-variant-numeric: tabular-nums;
                }
                .dark-wrap .dt-pill-bar {
                    display: flex;
                    flex-wrap: wrap;
                    align-items: center;
                    gap: 8px;
                }
                .dark-wrap .dt-pill {
                    padding: 4px 10px;
                    font-size: 11px;
                    color: #cbd5e1;
                    font-weight: 500;
                }
                .dark-wrap .dt-timeline-wrap {
                    position: relative;
                    padding-left: 28px;
                    display: flex;
                    flex-direction: column;
                    gap: 24px;
                }
                .dark-wrap .dt-chapter {
                    position: relative;
                    display: flex;
                    flex-direction: column;
                    gap: 12px;
                }
                .dark-wrap .dt-chapter-line {
                    position: absolute;
                    left: -18px;
                    top: 10px;
                    bottom: -34px;
                    width: 2px;
                    border-radius: 9999px;
                    z-index: 1;
                }
                .dark-wrap .dt-chapter-dot {
                    position: absolute;
                    left: -24px;
                    top: 3px;
                    width: 14px;
                    height: 14px;
                    border-radius: 9999px;
                    z-index: 2;
                }
                .dark-wrap .dt-chapter-head {
                    display: flex;
                    align-items: baseline;
                    justify-content: space-between;
                    gap: 12px;
                    flex-wrap: wrap;
                }
                .dark-wrap .dt-chapter-title {
                    margin: 0;
                    font-family: 'Outfit', sans-serif;
                    font-weight: 800;
                    font-size: 14px;
                    letter-spacing: 0.04em;
                    text-transform: uppercase;
                    color: #ffffff;
                }
                .dark-wrap .dt-chapter-sub {
                    font-size: 11px;
                    color: #94a3b8;
                    font-weight: 500;
                }
                .dark-wrap .dt-grid-12 {
                    display: grid;
                    grid-template-columns: repeat(12, minmax(0, 1fr));
                    gap: 12px;
                    align-items: stretch;
                }
                .dark-wrap .dt-span-7 { grid-column: span 7 / span 7; min-width: 0; }
                .dark-wrap .dt-span-5 { grid-column: span 5 / span 5; min-width: 0; }
                .dark-wrap .dt-span-6 { grid-column: span 6 / span 6; min-width: 0; }
                .dark-wrap .dt-span-12 { grid-column: span 12 / span 12; min-width: 0; }

                .dark-wrap .dt-grid-2 {
                    display: grid;
                    grid-template-columns: repeat(2, minmax(0, 1fr));
                    gap: 12px;
                    align-items: stretch;
                }
                .dark-wrap .dt-icon-box {
                    width: 28px;
                    height: 28px;
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    flex-shrink: 0;
                }
                .dark-wrap .dt-bento-grid {
                    position: relative;
                    display: grid;
                    gap: 6px;
                    height: 144px;
                    border-radius: 8px;
                    overflow: hidden;
                    background: #0f172a;
                }
                .dark-wrap .dt-bento-grid.bento-1 {
                    grid-template-columns: 1fr;
                    grid-template-rows: 1fr;
                }
                .dark-wrap .dt-bento-grid.bento-2 {
                    grid-template-columns: repeat(3, minmax(0, 1fr));
                    grid-template-rows: 1fr;
                }
                .dark-wrap .dt-bento-grid.bento-3 {
                    grid-template-columns: repeat(3, minmax(0, 1fr));
                    grid-template-rows: repeat(2, minmax(0, 1fr));
                }
                .dark-wrap .dt-bento-cell {
                    position: relative;
                    width: 100%;
                    height: 100%;
                    overflow: hidden;
                    min-width: 0;
                    min-height: 0;
                }
                .dark-wrap .dt-bento-cell.span-2-2 {
                    grid-column: span 2 / span 2;
                    grid-row: span 2 / span 2;
                }
                .dark-wrap .dt-bento-cell.span-2-1 {
                    grid-column: span 2 / span 2;
                }
                .dark-wrap .dt-bento-btn {
                    border: 0;
                    padding: 0;
                    background: transparent;
                    cursor: pointer;
                    display: block;
                }
                .dark-wrap .dt-bento-cell img {
                    width: 100%;
                    height: 100%;
                    object-fit: cover;
                    display: block;
                }
                .dark-wrap .dt-photo-pill {
                    position: absolute;
                    bottom: 6px;
                    right: 6px;
                    padding: 2px 8px;
                    border-radius: 9999px;
                    background: rgba(7, 10, 19, 0.85);
                    border: 1px solid rgba(255, 255, 255, 0.12);
                    color: #ffffff;
                    font-size: 10px;
                    font-weight: 500;
                    pointer-events: none;
                }
                .dark-wrap .dt-hbar {
                    padding: 12px 16px;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 16px;
                    flex-wrap: wrap;
                }
                .dark-wrap .dt-lightbox {
                    position: fixed;
                    top: 0;
                    left: 0;
                    width: 100%;
                    height: 100%;
                    z-index: 9999;
                    background: rgba(7, 10, 19, 0.92);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    padding: 24px;
                }
                .dark-wrap .dt-lightbox-inner {
                    max-width: 880px;
                    width: 100%;
                    background: #0f172a;
                    border: 1px solid rgba(${rgbAccent}, 0.35);
                    border-radius: 12px;
                    overflow: hidden;
                }
                .dark-wrap .dt-lightbox-img {
                    width: 100%;
                    max-height: 75vh;
                    object-fit: contain;
                    display: block;
                    background: #020617;
                }
                .dark-wrap .dt-lightbox-bar {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 12px;
                    padding: 12px 16px;
                    color: #f8fafc;
                    font-size: 12px;
                }
                .dark-wrap .dt-lightbox-btn {
                    background: rgba(255, 255, 255, 0.12);
                    border: 1px solid rgba(255, 255, 255, 0.14);
                    color: #ffffff;
                    border-radius: 6px;
                    padding: 6px 12px;
                    font-size: 11px;
                    font-weight: 600;
                    cursor: pointer;
                    display: inline-flex;
                    align-items: center;
                    gap: 4px;
                }

                @media (max-width: 639px) {
                    .dark-wrap .dt-span-7,
                    .dark-wrap .dt-span-5,
                    .dark-wrap .dt-span-6 {
                        grid-column: span 12 / span 12;
                    }
                    .dark-wrap .dt-grid-2 {
                        grid-template-columns: 1fr;
                    }
                }
                `}
            </style>

            {/* Cover Section */}
            <div data-pdf-section="cover" style={{ paddingBottom: "10px" }}>
                <div style={{ position: "relative", height: "300px", overflow: "hidden", background: "#0f172a" }}>
                    {getCoverImage(itinerary) ? (
                        <img
                            src={getCoverImage(itinerary)}
                            alt=""
                            style={{ width: "100%", height: "300px", objectFit: "cover", display: "block", filter: "brightness(0.35) saturate(0.7)" }}
                            crossOrigin="anonymous"
                        />
                    ) : null}
                    <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, rgba(7,10,19,0.82) 0%, rgba(7,10,19,0.62) 50%, rgba(7,10,19,0.88) 100%)" }} />
                    {/* Agency brand lockup — top right */}
                    {(agent.logoUrl || agent.companyName) && (
                        <div style={{ position: "absolute", top: "22px", right: "30px", zIndex: 10 }}>
                            <AgencyLogoPlaque
                                theme="dark"
                                logoUrl={agent.logoUrl}
                                companyName={agent.companyName}
                                accentColor={accent}
                                showName={Boolean(agent.companyName)}
                                maxHeight={30}
                                maxWidth={96}
                                monogramSize={26}
                                padding="7px 14px"
                            />
                        </div>
                    )}
                    <div style={{ position: "absolute", bottom: "40px", left: "45px", right: "45px", zIndex: 1 }}>
                        <h1 data-field="itinerary.title" style={{ fontSize: "40px", fontWeight: 900, margin: "0 0 8px 0", color: "#ffffff", lineHeight: "1.1", letterSpacing: "-1px", fontFamily: "'Outfit', sans-serif", textShadow: `0 0 20px rgba(${rgbAccent}, 0.3)` }}>{title}</h1>
                        {agent.agentName && <p style={{ fontSize: "13px", color: "#94a3b8", margin: 0, fontWeight: 500 }}>Prepared By: {agent.agentName}</p>}
                    </div>
                </div>

                {/* Accent bar with Neon glow */}
                <div style={{ height: "3px", background: `linear-gradient(to right, ${accent}, #ec4899, transparent)`, boxShadow: `0 0 8px ${accent}` }} />

                {/* Cover body */}
                <div style={{ padding: "36px 45px 45px 45px" }}>

                    {/* Overview Stat Strip (Duration / Travelers / Total Budget) */}
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "16px", marginBottom: "28px" }}>
                        <div style={{ padding: "16px 20px", background: "rgba(255,255,255,0.025)", borderRadius: "10px", border: "1px solid rgba(255,255,255,0.08)", borderTop: `2px solid ${accent}` }}>
                            <p style={{ margin: "0 0 6px 0", fontSize: "10px", textTransform: "uppercase", letterSpacing: "2px", color: "#64748b", fontWeight: 800 }}>Duration</p>
                            <p style={{ margin: 0, fontSize: "18px", fontWeight: 800, color: "#ffffff", fontFamily: "'Outfit', sans-serif" }}>
                                {totalDays} {totalDays === 1 ? 'Day' : 'Days'}{totalDays > 1 ? ` / ${totalDays - 1} ${totalDays - 1 === 1 ? 'Night' : 'Nights'}` : ''}
                            </p>
                        </div>
                        <div style={{ padding: "16px 20px", background: "rgba(255,255,255,0.025)", borderRadius: "10px", border: "1px solid rgba(255,255,255,0.08)", borderTop: "2px solid #ec4899" }}>
                            <p style={{ margin: "0 0 6px 0", fontSize: "10px", textTransform: "uppercase", letterSpacing: "2px", color: "#64748b", fontWeight: 800 }}>Travelers</p>
                            <p style={{ margin: 0, fontSize: "18px", fontWeight: 800, color: "#ffffff", fontFamily: "'Outfit', sans-serif" }}>
                                {adultPax} {adultPax === 1 ? 'Adult' : 'Adults'}{childPax > 0 ? `, ${childPax} ${childPax === 1 ? 'Child' : 'Children'}` : ''}{infantPax > 0 ? `, ${infantPax} ${infantPax === 1 ? 'Infant' : 'Infants'}` : ''}
                            </p>
                        </div>
                        <div style={{ padding: "16px 20px", background: "rgba(255,255,255,0.025)", borderRadius: "10px", border: "1px solid rgba(255,255,255,0.08)", borderTop: "2px solid #f59e0b" }}>
                            <p style={{ margin: "0 0 6px 0", fontSize: "10px", textTransform: "uppercase", letterSpacing: "2px", color: "#64748b", fontWeight: 800 }}>Total Budget</p>
                            <p className="dt-mono" style={{ margin: 0, fontSize: "18px", fontWeight: 800, color: accent }}>
                                {formatCurrency(calculatedFinalTotal || finalTotal || getTotalBudget(itinerary), currency)}
                            </p>
                        </div>
                    </div>

                    {/* Client & Consultant Details grid */}
                    <div style={{ display: "grid", gridTemplateColumns: clientName && (agent.agentName || agent.companyName) ? "1fr 1fr" : "1fr", gap: "20px", paddingTop: "25px", borderTop: "1px solid rgba(255,255,255,0.08)" }}>
                        {/* Client Info Card */}
                        {clientName ? (
                            <div style={{ padding: "20px 24px", background: "rgba(255,255,255,0.025)", borderRadius: "12px", border: "1px solid rgba(255,255,255,0.08)", borderLeft: `3px solid ${accent}` }}>
                                <p style={{ margin: "0 0 12px 0", fontSize: "10px", textTransform: "uppercase", letterSpacing: "2px", color: accent, fontWeight: 800 }}>Client Details</p>
                                <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                                    <div>
                                        <p style={{ margin: "0 0 2px 0", fontSize: "10px", textTransform: "uppercase", letterSpacing: "1px", color: "#64748b", fontWeight: 700 }}>Client Name</p>
                                        <p style={{ margin: 0, fontSize: "16px", fontWeight: 800, color: "#ffffff", fontFamily: "'Outfit', sans-serif" }}>{clientName}</p>
                                    </div>
                                    <div style={{ display: "flex", gap: "20px" }}>
                                        <div>
                                            <p style={{ margin: "0 0 2px 0", fontSize: "10px", textTransform: "uppercase", letterSpacing: "1px", color: "#64748b", fontWeight: 700 }}>Adults</p>
                                            <p style={{ margin: 0, fontSize: "13px", fontWeight: 700, color: "#cbd5e1" }}>{adultPax} {adultPax === 1 ? 'Adult' : 'Adults'}</p>
                                        </div>
                                        {childPax > 0 && (
                                            <div>
                                                <p style={{ margin: "0 0 2px 0", fontSize: "10px", textTransform: "uppercase", letterSpacing: "1px", color: "#64748b", fontWeight: 700 }}>Children</p>
                                                <p style={{ margin: 0, fontSize: "13px", fontWeight: 700, color: "#cbd5e1" }}>{childPax} {childPax === 1 ? 'Child' : 'Children'}</p>
                                            </div>
                                        )}
                                        {infantPax > 0 && (
                                            <div>
                                                <p style={{ margin: "0 0 2px 0", fontSize: "10px", textTransform: "uppercase", letterSpacing: "1px", color: "#64748b", fontWeight: 700 }}>Infants</p>
                                                <p style={{ margin: 0, fontSize: "13px", fontWeight: 700, color: "#cbd5e1" }}>{infantPax} {infantPax === 1 ? 'Infant' : 'Infants'}</p>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        ) : null}

                        {/* Consultant Info Card */}
                        {(agent.agentName || agent.companyName || agent.agentPhone || agent.agentEmail || agent.agentWebsite) ? (
                            <div style={{ padding: "20px 24px", background: "rgba(255,255,255,0.025)", borderRadius: "12px", border: "1px solid rgba(255,255,255,0.08)", borderLeft: "3px solid #ec4899" }}>
                                <p style={{ margin: "0 0 12px 0", fontSize: "10px", textTransform: "uppercase", letterSpacing: "2px", color: "#ec4899", fontWeight: 800 }}>Agency Consultant</p>
                                {agent.companyName && <p style={{ fontWeight: 800, color: "#ffffff", fontSize: "16px", margin: "0 0 4px 0", fontFamily: "'Outfit', sans-serif" }}>{agent.companyName}</p>}
                                {agent.agentName && <p style={{ fontWeight: 700, color: "#cbd5e1", fontSize: "14px", margin: "0 0 6px 0", fontFamily: "'Outfit', sans-serif" }}>{agent.agentName}</p>}
                                {agent.agentPhone && <p style={{ margin: "4px 0", fontSize: "12px", color: "#94a3b8", display: "flex", alignItems: "center", gap: "6px" }}><StitchIcon name="phone" size={12} color="#94a3b8" /> <span>{agent.agentPhone}</span></p>}
                                {agent.agentEmail && <p style={{ margin: "4px 0", fontSize: "12px", color: "#94a3b8", display: "flex", alignItems: "center", gap: "6px" }}><StitchIcon name="mail" size={12} color="#94a3b8" /> <span>{agent.agentEmail}</span></p>}
                                {agent.agentWebsite && <p style={{ margin: "4px 0 0 0", fontSize: "12px", color: accent, fontWeight: 700, textDecoration: "underline", display: "flex", alignItems: "center", gap: "6px" }}><StitchIcon name="language" size={12} color={accent} /> <span>{agent.agentWebsite}</span></p>}
                            </div>
                        ) : null}
                    </div>
                </div>
            </div>

            {/* About The Destination */}
            {aboutPlace && (
                <div data-pdf-section="about" style={{ padding: "10px 45px 45px 45px" }}>
                    <div style={{ display: "flex", gap: "40px", alignItems: "flex-start", background: "rgba(255,255,255,0.02)", padding: "30px", borderRadius: "10px", border: "1px solid rgba(255,255,255,0.06)", boxShadow: `0 4px 20px rgba(0,0,0,0.15)` }}>
                        {Array.isArray(itinerary.itinerary) && itinerary.itinerary.length > 0 && getDayImage(itinerary.itinerary[0]) ? (
                            <div style={{ flex: "0 0 260px" }}>
                                <img src={getDayImage(itinerary.itinerary[0])} alt="Destination" style={{ width: "100%", height: "260px", objectFit: "cover", borderRadius: "6px", display: "block", borderBottom: `3px solid ${accent}` }} crossOrigin="anonymous" />
                            </div>
                        ) : null}
                        <div style={{ flex: 1 }}>
                            <h3 style={{ margin: "0 0 10px 0", fontSize: "10px", color: accent, textTransform: "uppercase", letterSpacing: "3px", fontWeight: 800 }}>Destination</h3>
                            <h2 data-field="aboutPlace.title" style={{ margin: "0 0 20px 0", fontSize: "28px", color: "#ffffff", fontFamily: "'Outfit', sans-serif", fontWeight: 800, letterSpacing: "-0.5px" }}>{aboutPlace.title}</h2>
                            <div data-field="aboutPlace.description" style={{ margin: "0 0 24px 0", color: "#94a3b8", fontSize: "14px", lineHeight: "1.8", fontWeight: 500 }}>{renderFormattedText(aboutPlace.description)}</div>
                            
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
                                {(aboutPlace.highlights || []).map((hl: string, i: number) => (
                                    <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: "12px", background: "rgba(255,255,255,0.03)", padding: "12px", borderRadius: "6px", border: "1px solid rgba(255,255,255,0.04)" }}>
                                        <div style={{ flexShrink: 0, width: "6px", height: "6px", borderRadius: "50%", background: accent, marginTop: "6px", boxShadow: `0 0 8px ${accent}` }} />
                                        <span data-field={`aboutPlace.highlights[${i}]`} style={{ fontSize: "13px", color: "#cbd5e1", fontWeight: 600 }}>{renderFormattedText(hl)}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            <PdfDaywiseIndex itinerary={itinerary} accentColor={agent.primaryColor} theme="dark" daySummaries={daySummaries} />

            {/* Daily itinerary */}
            <div style={{ padding: "0 45px 45px" }}>
                {Array.isArray(itinerary.itinerary) && itinerary.itinerary.map((day, index) => {
                    const dayImg = getDayImage(day);
                    return (
                    <div key={index} data-pdf-section={`day-${index}`} style={{ marginBottom: "35px", display: "block" }}>

                        {/* Day header: thumbnail + info panel */}
                        <div style={{ display: "flex", alignItems: "stretch", marginBottom: "14px", borderRadius: "10px", overflow: "hidden", border: "1px solid rgba(255,255,255,0.06)", boxShadow: `0 4px 15px rgba(0,0,0,0.1)` }}>
                            {dayImg ? (
                                <img
                                    src={dayImg}
                                    alt={formatTitleCase(day.areaFocus)}
                                    style={{ width: "100px", height: "90px", objectFit: "cover", flexShrink: 0, display: "block", filter: "brightness(0.5) saturate(0.8)" }}
                                    crossOrigin="anonymous"
                                />
                            ) : null}
                            <div style={{ flex: 1, padding: "12px 20px", borderLeft: `3px solid ${accent}`, background: "rgba(255,255,255,0.03)", display: "flex", flexDirection: "column", justifyContent: "center" }}>
                                <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap", marginBottom: "6px" }}>
                                    <span style={{ display: "inline-flex", alignItems: "center", gap: "8px", background: "rgba(15, 23, 42, 0.9)", border: `1px solid rgba(${rgbAccent}, 0.55)`, borderRadius: "999px", padding: "3px 12px", fontSize: "11px", fontWeight: 800, color: "#f8fafc", letterSpacing: "1px", textTransform: "uppercase" }}>
                                        <span style={{ color: accent, fontFamily: "'Outfit', sans-serif" }}>Day {String(index + 1).padStart(2, '0')}</span>
                                        {day.date && formatDate(day.date) && <span style={{ color: "#e2e8f0", fontWeight: 700 }}>• {formatDate(day.date)}</span>}
                                    </span>
                                    {(day as any).dailyStats?.totalCost && (
                                        <span style={{ fontSize: "11px", fontWeight: 700, color: accent }}>{formatCurrency((day as any).dailyStats?.totalCost, (itinerary as any).pricing?.currency || DEFAULT_CURRENCY)}</span>
                                    )}
                                </div>
                                <h3 data-field={`days[${index}].location`} style={{ fontSize: "16px", fontWeight: 800, margin: 0, textTransform: "uppercase", letterSpacing: "1px", color: "#ffffff" }}>{formatTitleCase(day.areaFocus)}</h3>
                                {((day as any).stayCity || (day as any).meals) && (
                                    <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", marginTop: "6px", fontSize: "11px", fontWeight: 600, color: "#94a3b8" }}>
                                        {(day as any).stayCity && <span style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}><StitchIcon name="hotel" size={12} color="currentColor" /> Stay: {(day as any).stayCity}</span>}
                                        {(day as any).meals && <span style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}><StitchIcon name="restaurant" size={12} color="currentColor" /> Meals: {(day as any).meals}</span>}
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Activities */}
                        <div style={{ padding: "20px 24px", borderRadius: "10px", border: "1px solid rgba(255,255,255,0.04)", background: "rgba(255,255,255,0.015)", display: "flex", flexDirection: "column", gap: "12px" }}>
                            {Array.isArray(day.timeline) && day.timeline.map((step, si) => {
                                const showTime = showTimestamps !== false && Boolean(step.time);
                                return (
                                <div key={si} style={{ display: "flex", alignItems: "flex-start", gap: "20px", padding: "12px 16px", borderLeft: `2.5px solid rgba(${rgbAccent}, 0.35)`, borderRadius: "0 8px 8px 0", background: "rgba(255,255,255,0.025)" }}>
                                    {showTime ? (
                                        <span style={{ fontSize: "12px", fontWeight: 800, color: accent, width: "70px", flexShrink: 0, fontFamily: "'Outfit', sans-serif", lineHeight: "1.75" }}>{step.time}</span>
                                    ) : (
                                        <span style={{ width: "10px", height: "10px", borderRadius: "50%", background: accent, marginTop: "7px", flexShrink: 0 }} />
                                    )}
                                    <div data-field={`days[${index}].activities[${si}]`} style={{ margin: 0, fontSize: "13.5px", lineHeight: "1.75", color: "#cbd5e1", flex: 1, fontWeight: 500 }}>{renderActivityText(step.details)}</div>
                                </div>
                                );
                            })}
                        </div>
                    </div>
                ); })}
            </div>

            {/* Travel & Logistics (Stitch Dark Timeline PDF Design) */}
            {(hasHotels || hasTransit) && (() => {
                type ChapterBucket = {
                    dayKey: number;
                    hotels: { hotel: GroupedHotel; stayNumber: number }[];
                    flights: { flight: FlightInfo; globalIdx: number }[];
                    cabs: CabInfo[];
                    buses: BusInfo[];
                };

                const chapterMap = new Map<number, ChapterBucket>();
                const ensureBucket = (dayKey: number): ChapterBucket => {
                    const safeKey = typeof dayKey === 'number' && dayKey >= 0 ? dayKey : 0;
                    let b = chapterMap.get(safeKey);
                    if (!b) {
                        b = { dayKey: safeKey, hotels: [], flights: [], cabs: [], buses: [] };
                        chapterMap.set(safeKey, b);
                    }
                    return b;
                };

                groupedHotels.forEach((h, hIdx) => {
                    const sDays = Array.from(new Set((h.stays || []).map((s) => s.dayIndex).filter((d) => d >= 0))).sort((a, b) => a - b);
                    const key = sDays[0] ?? (typeof h.dayIndex === 'number' && h.dayIndex >= 0 ? h.dayIndex : 0);
                    ensureBucket(key).hotels.push({ hotel: h, stayNumber: hIdx + 1 });
                });
                flights.forEach((f, fIdx) => {
                    const fDays = getValidDayNumbers(f.dayIndex, f.dayIndices);
                    const key = fDays[0] ?? 0;
                    ensureBucket(key).flights.push({ flight: f, globalIdx: fIdx });
                });
                cabs.forEach((c) => {
                    const cDays = getValidDayNumbers(c.dayIndex, c.dayIndices);
                    const key = cDays[0] ?? 0;
                    ensureBucket(key).cabs.push(c);
                });
                buses.forEach((b) => {
                    const bDays = getValidDayNumbers(b.dayIndex, b.dayIndices);
                    const key = bDays[0] ?? 0;
                    ensureBucket(key).buses.push(b);
                });

                const chapters = Array.from(chapterMap.values()).sort((a, b) => a.dayKey - b.dayKey);
                const neonPalette = [
                    { hex: accent, rgb: rgbAccent },
                    { hex: '#ec4899', rgb: '236, 72, 153' },
                    { hex: '#f59e0b', rgb: '245, 158, 11' },
                ];

                const renderFlightCard = (f: FlightInfo, globalIdx: number, colClass?: string) => {
                    const fDays = getValidDayNumbers(f.dayIndex, f.dayIndices);
                    const isConnecting = f.flightType === 'connecting' || Boolean(f.connectingDepartureAirport || f.connectingArrivalAirport);
                    const leg1Dur = calculateDuration(f.departure, f.arrival);
                    const leg2Dur = isConnecting ? calculateDuration(f.connectingDeparture, f.connectingArrival) : null;
                    const fromParsed = parseAirportDisplay(f.departureAirport);
                    const toParsed = parseAirportDisplay(f.arrivalAirport);
                    const cFromParsed = parseAirportDisplay(f.connectingDepartureAirport);
                    const cToParsed = parseAirportDisplay(f.connectingArrivalAirport);
                    const isReturn = flights.length > 1 && globalIdx === flights.length - 1 && totalDays > 1 && fDays.includes(totalDays - 1);
                    const leg1Title = [f.airline, f.flightNumber].filter(Boolean).join(' ');
                    const leg2Title = [f.connectingAirline, f.connectingFlightNumber].filter(Boolean).join(' ');
                    const topBadge = [
                        isConnecting ? 'Connecting' : (f.flightType === 'direct' ? 'Direct' : ''),
                        !isConnecting && leg1Dur ? leg1Dur.formatted : '',
                    ].filter(Boolean).join(' • ');
                    const terminalFooter = [f.terminal, isConnecting ? f.connectingTerminal : ''].filter(Boolean).join(' • ');
                    const pnrFooter = [f.pnr, isConnecting && f.connectingPnr && f.connectingPnr !== f.pnr ? f.connectingPnr : ''].filter(Boolean).join(' / ');

                    return (
                        <article
                            key={`flight-card-${f.id || globalIdx}`}
                            className={`dt-card${colClass ? ` ${colClass}` : ''}`}
                            style={{ padding: "14px", display: "flex", flexDirection: "column", justifyContent: "space-between", gap: "10px" }}
                        >
                            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", flexWrap: "wrap" }}>
                                <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0 }}>
                                    <span className="dt-inset dt-icon-box">
                                        <StitchIcon name={isReturn ? 'flight_land' : 'flight_takeoff'} size={15} color={accent} />
                                    </span>
                                    {leg1Title && <span style={{ fontSize: "12px", fontWeight: 600, color: "#ffffff" }}>{leg1Title}</span>}
                                </div>
                                {topBadge && (
                                    <span style={{ fontSize: "10px", padding: "2px 8px", borderRadius: "9999px", background: "rgba(245, 158, 11, 0.15)", color: "#f59e0b", fontWeight: 600, whiteSpace: "nowrap" }}>
                                        {topBadge}
                                    </span>
                                )}
                            </div>

                            {(fromParsed.code || toParsed.code || f.departure || f.arrival || f.layover || (isConnecting && (cFromParsed.code || cToParsed.code))) && (
                                <div className="dt-inset" style={{ padding: "10px 12px", display: "flex", flexDirection: "column", gap: "8px" }}>
                                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
                                        <div style={{ minWidth: 0 }}>
                                            {fromParsed.code && <span style={{ display: "block", fontFamily: "'Outfit', sans-serif", fontWeight: 800, fontSize: "16px", color: "#ffffff" }}>{fromParsed.code}</span>}
                                            {f.departure && <span className="dt-mono" style={{ display: "block", fontSize: "11px", color: "#94a3b8" }}>{f.departure}</span>}
                                        </div>
                                        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "2px", flexShrink: 0 }}>
                                            {isConnecting && leg1Dur && <span className="dt-mono" style={{ fontSize: "10px", color: "#94a3b8" }}>{leg1Dur.formatted}</span>}
                                            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                                                <span style={{ width: "28px", height: "1px", background: `rgba(${rgbAccent}, 0.5)` }} />
                                                <StitchIcon name="flight" size={14} color={accent} style={{ transform: "rotate(90deg)" }} />
                                                <span style={{ width: "28px", height: "1px", background: `rgba(${rgbAccent}, 0.5)` }} />
                                            </div>
                                        </div>
                                        <div style={{ textAlign: "right", minWidth: 0 }}>
                                            {toParsed.code && <span style={{ display: "block", fontFamily: "'Outfit', sans-serif", fontWeight: 800, fontSize: "16px", color: "#ffffff" }}>{toParsed.code}</span>}
                                            {f.arrival && <span className="dt-mono" style={{ display: "block", fontSize: "11px", color: "#94a3b8" }}>{f.arrival}</span>}
                                        </div>
                                    </div>

                                    {f.layover && (
                                        <div style={{ paddingTop: "6px", borderTop: "1px dashed rgba(255,255,255,0.08)", display: "flex", alignItems: "center", gap: "6px", color: "#f59e0b", fontSize: "10.5px", fontWeight: 600 }}>
                                            <StitchIcon name="schedule" size={12} color="#f59e0b" />
                                            <span>Layover: {f.layover}</span>
                                        </div>
                                    )}

                                    {isConnecting && (cFromParsed.code || cToParsed.code || f.connectingDeparture || f.connectingArrival || leg2Title) && (
                                        <div style={{ paddingTop: "6px", borderTop: "1px dashed rgba(255,255,255,0.08)", display: "flex", flexDirection: "column", gap: "6px" }}>
                                            {leg2Title && <span style={{ fontSize: "11px", fontWeight: 600, color: "#cbd5e1" }}>{leg2Title}</span>}
                                            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
                                                <div style={{ minWidth: 0 }}>
                                                    {cFromParsed.code && <span style={{ display: "block", fontFamily: "'Outfit', sans-serif", fontWeight: 800, fontSize: "15px", color: "#ffffff" }}>{cFromParsed.code}</span>}
                                                    {f.connectingDeparture && <span className="dt-mono" style={{ display: "block", fontSize: "11px", color: "#94a3b8" }}>{f.connectingDeparture}</span>}
                                                </div>
                                                <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "2px", flexShrink: 0 }}>
                                                    {leg2Dur && <span className="dt-mono" style={{ fontSize: "10px", color: "#94a3b8" }}>{leg2Dur.formatted}</span>}
                                                    <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                                                        <span style={{ width: "24px", height: "1px", background: `rgba(${rgbAccent}, 0.5)` }} />
                                                        <StitchIcon name="flight" size={13} color={accent} style={{ transform: "rotate(90deg)" }} />
                                                        <span style={{ width: "24px", height: "1px", background: `rgba(${rgbAccent}, 0.5)` }} />
                                                    </div>
                                                </div>
                                                <div style={{ textAlign: "right", minWidth: 0 }}>
                                                    {cToParsed.code && <span style={{ display: "block", fontFamily: "'Outfit', sans-serif", fontWeight: 800, fontSize: "15px", color: "#ffffff" }}>{cToParsed.code}</span>}
                                                    {f.connectingArrival && <span className="dt-mono" style={{ display: "block", fontSize: "11px", color: "#94a3b8" }}>{f.connectingArrival}</span>}
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}

                            {(terminalFooter || pnrFooter) && (
                                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", fontSize: "11px", flexWrap: "wrap" }}>
                                    {terminalFooter ? <span style={{ color: "#64748b" }}>{terminalFooter}</span> : <span />}
                                    {pnrFooter && <span className="dt-mono" style={{ color: "#cbd5e1" }}>PNR: {pnrFooter}</span>}
                                </div>
                            )}
                        </article>
                    );
                };

                const renderFlightHBar = (f: FlightInfo, globalIdx: number) => {
                    const fDays = getValidDayNumbers(f.dayIndex, f.dayIndices);
                    const fDayLabel = formatDaySpan(fDays);
                    const leg1Dur = calculateDuration(f.departure, f.arrival);
                    const fromParsed = parseAirportDisplay(f.departureAirport);
                    const toParsed = parseAirportDisplay(f.arrivalAirport);
                    const isReturn = flights.length > 1 && globalIdx === flights.length - 1 && totalDays > 1 && fDays.includes(totalDays - 1);
                    const titleStr = [f.airline, f.flightNumber].filter(Boolean).join(' ');
                    const metaSub = [
                        f.flightType === 'direct' ? 'Direct' : '',
                        leg1Dur ? leg1Dur.formatted : '',
                        fDayLabel,
                    ].filter(Boolean).join(' • ');

                    return (
                        <article key={`flight-bar-${f.id || globalIdx}`} className="dt-card dt-hbar">
                            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                                <span className="dt-inset dt-icon-box">
                                    <StitchIcon name={isReturn ? 'flight_land' : 'flight_takeoff'} size={15} color={accent} />
                                </span>
                                <div>
                                    {titleStr && <span style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#ffffff" }}>{titleStr}</span>}
                                    {metaSub && <span style={{ display: "block", fontSize: "10px", color: "#f59e0b" }}>{metaSub}</span>}
                                </div>
                            </div>

                            <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
                                <span style={{ fontFamily: "'Outfit', sans-serif", fontWeight: 800, fontSize: "14px", color: "#ffffff" }}>
                                    {fromParsed.code}{f.departure ? <span className="dt-mono" style={{ fontSize: "12px", color: "#94a3b8", fontWeight: 400, marginLeft: "6px" }}>{f.departure}</span> : null}
                                </span>
                                <span className="dt-mono" style={{ color: accent, fontSize: "11px" }}>
                                    {f.flightType === 'direct' ? '→ Non-stop →' : '→'}
                                </span>
                                <span style={{ fontFamily: "'Outfit', sans-serif", fontWeight: 800, fontSize: "14px", color: "#ffffff" }}>
                                    {toParsed.code}{f.arrival ? <span className="dt-mono" style={{ fontSize: "12px", color: "#94a3b8", fontWeight: 400, marginLeft: "6px" }}>{f.arrival}</span> : null}
                                </span>
                            </div>

                            {(f.pnr || f.terminal) && (
                                <div style={{ textAlign: "right" }}>
                                    {f.pnr && <span className="dt-mono" style={{ display: "block", fontSize: "12px", color: "#ffffff" }}>PNR: {f.pnr}</span>}
                                    {f.terminal && <span style={{ display: "block", fontSize: "10px", color: "#64748b" }}>{f.terminal}</span>}
                                </div>
                            )}
                        </article>
                    );
                };

                const renderCabCard = (c: CabInfo, cIdx: number, colClass?: string) => {
                    const cDays = getValidDayNumbers(c.dayIndex, c.dayIndices);
                    const cDayLabel = formatDaySpan(cDays);
                    const subMeta = ['Cab', cDayLabel, c.pickupTime].filter(Boolean).join(' • ');
                    const driverMeta = [c.driverName, c.driverContact].filter(Boolean).join(' • ');

                    return (
                        <article
                            key={`cab-${c.id || cIdx}`}
                            className={`dt-card${colClass ? ` ${colClass}` : ''}`}
                            style={{ padding: "14px", display: "flex", flexDirection: "column", justifyContent: "space-between", gap: "10px" }}
                        >
                            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                <span className="dt-inset dt-icon-box">
                                    <StitchIcon name="directions_car" size={15} color="#ec4899" />
                                </span>
                                <div style={{ minWidth: 0 }}>
                                    {c.vehicleType && <span style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#ffffff" }}>{c.vehicleType}</span>}
                                    {subMeta && <span style={{ display: "block", fontSize: "10px", color: "#ec4899" }}>{subMeta}</span>}
                                </div>
                            </div>

                            {c.route && (
                                <div className="dt-inset" style={{ padding: "8px 12px" }}>
                                    <span style={{ display: "block", fontSize: "10px", color: "#94a3b8", marginBottom: "2px" }}>Covered Route</span>
                                    <p style={{ margin: 0, fontSize: "11px", fontWeight: 500, color: "#ffffff", lineHeight: 1.4 }}>{c.route}</p>
                                </div>
                            )}

                            {(driverMeta || c.bookingRef) && (
                                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", fontSize: "11px", flexWrap: "wrap" }}>
                                    {driverMeta ? <span style={{ color: "#64748b" }}>{driverMeta}</span> : <span />}
                                    {c.bookingRef && <span className="dt-mono" style={{ color: "#cbd5e1" }}>{c.bookingRef}</span>}
                                </div>
                            )}
                        </article>
                    );
                };

                const renderBusItem = (b: BusInfo, bIdx: number) => {
                    const bDays = getValidDayNumbers(b.dayIndex, b.dayIndices);
                    const bDayLabel = formatDaySpan(bDays);
                    const busStops = splitRouteStops(b.route, true);
                    const isTwoStop = busStops.length === 2;
                    const metaSub = ['Coach', bDayLabel, b.reportingTime ? `Report ${b.reportingTime}` : ''].filter(Boolean).join(' • ');

                    if (isTwoStop) {
                        return (
                            <article key={`bus-bar-${b.id || bIdx}`} className="dt-card dt-hbar">
                                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                                    <span className="dt-inset dt-icon-box">
                                        <StitchIcon name="directions_bus" size={15} color="#ec4899" />
                                    </span>
                                    <div>
                                        {b.busType && <span style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#ffffff" }}>{b.busType}</span>}
                                        {metaSub && <span style={{ display: "block", fontSize: "10px", color: "#94a3b8" }}>{metaSub}</span>}
                                    </div>
                                </div>

                                <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
                                    <span style={{ fontSize: "12px", fontWeight: 600, color: "#ffffff" }}>
                                        {busStops[0]}{b.departureTime ? <span className="dt-mono" style={{ fontSize: "11px", color: "#94a3b8", fontWeight: 400, marginLeft: "6px" }}>{b.departureTime}</span> : null}
                                    </span>
                                    <span className="dt-mono" style={{ color: "#ec4899", fontSize: "11px" }}>→</span>
                                    <span style={{ fontSize: "12px", fontWeight: 600, color: "#ffffff" }}>{busStops[1]}</span>
                                </div>

                                {b.pnr && (
                                    <div style={{ textAlign: "right" }}>
                                        <span className="dt-mono" style={{ display: "block", fontSize: "12px", color: "#ffffff" }}>{b.pnr}</span>
                                    </div>
                                )}
                            </article>
                        );
                    }

                    return (
                        <article key={`bus-card-${b.id || bIdx}`} className="dt-card" style={{ padding: "14px", display: "flex", flexDirection: "column", gap: "10px" }}>
                            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
                                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                    <span className="dt-inset dt-icon-box">
                                        <StitchIcon name="directions_bus" size={15} color="#ec4899" />
                                    </span>
                                    <div>
                                        {b.busType && <span style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#ffffff" }}>{b.busType}</span>}
                                        {metaSub && <span style={{ display: "block", fontSize: "10px", color: "#94a3b8" }}>{metaSub}</span>}
                                    </div>
                                </div>
                                {b.pnr && <span className="dt-mono" style={{ fontSize: "12px", color: "#ffffff" }}>{b.pnr}</span>}
                            </div>
                            {b.route && (
                                <div className="dt-inset" style={{ padding: "8px 12px" }}>
                                    <span style={{ display: "block", fontSize: "10px", color: "#94a3b8", marginBottom: "2px" }}>Covered Route</span>
                                    <p style={{ margin: 0, fontSize: "11px", fontWeight: 500, color: "#ffffff" }}>{b.route}</p>
                                    {b.departureTime && <span className="dt-mono" style={{ display: "block", marginTop: "4px", fontSize: "10.5px", color: "#cbd5e1" }}>Departs: {b.departureTime}</span>}
                                </div>
                            )}
                        </article>
                    );
                };

                return (
                    <div data-pdf-section="accommodations" style={{ padding: "0 45px 45px 45px" }}>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "20px", marginBottom: "24px", flexWrap: "wrap" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: "18px", flex: 1, minWidth: "200px" }}>
                                <h2 style={{ margin: 0, fontSize: "20px", color: "#ffffff", fontFamily: "'Outfit', sans-serif", fontWeight: 800, whiteSpace: "nowrap" }}>Travel &amp; Logistics</h2>
                                <div style={{ flex: 1, height: "1px", background: `linear-gradient(to right, rgba(${rgbAccent},0.5), transparent)` }} />
                            </div>

                            <div className="dt-pill-bar">
                                {hasHotels && (
                                    <span className="dt-inset dt-pill">
                                        {groupedHotels.length} {groupedHotels.length === 1 ? 'Stay' : 'Stays'}
                                        {totalHotelNights > 0 ? ` • ${totalHotelNights}N` : ''}
                                    </span>
                                )}
                                {flights.length > 0 && (
                                    <span className="dt-inset dt-pill">
                                        {flights.length} {flights.length === 1 ? 'Flight' : 'Flights'}
                                    </span>
                                )}
                                {transfersCount > 0 && (
                                    <span className="dt-inset dt-pill">
                                        {transfersCount} {transfersCount === 1 ? 'Transfer' : 'Transfers'}
                                    </span>
                                )}
                            </div>
                        </div>

                        {/* Chronological Vertical Journey Timeline */}
                        <div className="dt-timeline-wrap">
                            {chapters.map((chapter, chapIdx) => {
                                const nodeColor = neonPalette[chapIdx % neonPalette.length];
                                const nextColor = neonPalette[(chapIdx + 1) % neonPalette.length];
                                const isLastChapter = chapIdx === chapters.length - 1;
                                const dayEntry = Array.isArray(itinerary.itinerary) ? itinerary.itinerary[chapter.dayKey] : undefined;

                                // Derive chapter span label across its hotels / events
                                const stayEndDays = chapter.hotels.flatMap(({ hotel }) =>
                                    (hotel.stays || []).map((s) => s.dayIndex + Math.max(0, (s.nights || 1) - 1))
                                );
                                const maxChapterDay = Math.max(chapter.dayKey, ...(stayEndDays.length ? stayEndDays : [chapter.dayKey]));
                                const chapterDayPrefix = maxChapterDay > chapter.dayKey
                                    ? `Day ${String(chapter.dayKey + 1).padStart(2, '0')} – ${String(maxChapterDay + 1).padStart(2, '0')}`
                                    : `Day ${String(chapter.dayKey + 1).padStart(2, '0')}`;
                                const chapterHeading = dayEntry?.areaFocus
                                    ? `${chapterDayPrefix} • ${formatTitleCase(dayEntry.areaFocus)}`
                                    : chapterDayPrefix;
                                const chapterRightSub = [
                                    dayEntry?.date ? formatDate(dayEntry.date) : '',
                                    (dayEntry as any)?.stayCity || '',
                                ].filter(Boolean).join(' • ');

                                const pairFlightAndCab = chapter.flights.length === 1 && chapter.cabs.length === 1 && chapter.buses.length === 0;

                                return (
                                    <section key={`chap-${chapter.dayKey}`} className="dt-chapter">
                                        {!isLastChapter && (
                                            <span
                                                aria-hidden="true"
                                                className="dt-chapter-line"
                                                style={{
                                                    background: `linear-gradient(180deg, rgba(${nodeColor.rgb}, 0.72) 0%, rgba(${nextColor.rgb}, 0.6) 100%)`,
                                                }}
                                            />
                                        )}
                                        <span
                                            className="dt-chapter-dot"
                                            style={{
                                                background: nodeColor.hex,
                                                boxShadow: `0 0 0 4px rgba(${nodeColor.rgb}, 0.2)`,
                                            }}
                                        />

                                        <div className="dt-chapter-head">
                                            <h3 className="dt-chapter-title">{chapterHeading}</h3>
                                            {chapterRightSub && <span className="dt-chapter-sub">{chapterRightSub}</span>}
                                        </div>

                                        {/* Transit inside chapter */}
                                        {pairFlightAndCab ? (
                                            <div className="dt-grid-12">
                                                {renderFlightCard(chapter.flights[0].flight, chapter.flights[0].globalIdx, 'dt-span-7')}
                                                {renderCabCard(chapter.cabs[0], 0, 'dt-span-5')}
                                            </div>
                                        ) : (
                                            <>
                                                {chapter.flights.length === 1 && (() => {
                                                    const f = chapter.flights[0].flight;
                                                    const isConn = f.flightType === 'connecting' || Boolean(f.connectingDepartureAirport || f.connectingArrivalAirport);
                                                    const fromP = parseAirportDisplay(f.departureAirport);
                                                    const toP = parseAirportDisplay(f.arrivalAirport);
                                                    const canUseHBar = !isConn && !f.layover && fromP.code.length <= 6 && toP.code.length <= 6;
                                                    return canUseHBar
                                                        ? renderFlightHBar(f, chapter.flights[0].globalIdx)
                                                        : renderFlightCard(f, chapter.flights[0].globalIdx);
                                                })()}

                                                {chapter.flights.length > 1 && (
                                                    <div className="dt-grid-2">
                                                        {chapter.flights.map(({ flight, globalIdx }) => renderFlightCard(flight, globalIdx))}
                                                    </div>
                                                )}

                                                {chapter.cabs.length === 1 && renderCabCard(chapter.cabs[0], 0)}
                                                {chapter.cabs.length > 1 && (
                                                    <div className="dt-grid-2">
                                                        {chapter.cabs.map((c, cIdx) => renderCabCard(c, cIdx))}
                                                    </div>
                                                )}
                                            </>
                                        )}

                                        {chapter.buses.map((b, bIdx) => renderBusItem(b, bIdx))}

                                        {/* Stays starting in this chapter */}
                                        {chapter.hotels.map(({ hotel: h, stayNumber }) => {
                                            const validImages = extractHotelImageUrls(h);
                                            const visibleImages = validImages.slice(0, 3);
                                            const photoCount = validImages.length;
                                            const hasPhotos = visibleImages.length > 0;
                                            const layoutClass = photoCount >= 3 ? 'bento-3' : photoCount === 2 ? 'bento-2' : 'bento-1';
                                            const stayNights = sumStayNights(h.stays, h.nights);
                                            const stayBadge = `Stay ${String(stayNumber).padStart(2, '0')}${stayNights > 0 ? ` • ${stayNights} ${stayNights === 1 ? 'Night' : 'Nights'}` : ''}`;
                                            const hasMetaRow = Boolean(h.checkIn || h.checkOut || h.bookingRef);

                                            return (
                                                <article key={`stay-${h.id || stayNumber}`} className="dt-card dt-grid-12" style={{ padding: "12px", gap: "16px", alignItems: "center" }}>
                                                    {hasPhotos && (
                                                        <div className="dt-span-6">
                                                            <div className={`dt-bento-grid ${layoutClass}`}>
                                                                {visibleImages.map((src, imgIdx) => {
                                                                    const spanClass = photoCount >= 3
                                                                        ? (imgIdx === 0 ? 'dt-bento-cell span-2-2' : 'dt-bento-cell')
                                                                        : photoCount === 2
                                                                            ? (imgIdx === 0 ? 'dt-bento-cell span-2-1' : 'dt-bento-cell')
                                                                            : 'dt-bento-cell';

                                                                    return isHtmlEditor ? (
                                                                        <button
                                                                            key={imgIdx}
                                                                            type="button"
                                                                            className={`${spanClass} dt-bento-btn`}
                                                                            onClick={() => setLightbox({ images: validImages, index: imgIdx, title: h.name || '' })}
                                                                            aria-label={`View ${h.name || 'stay'} photo ${imgIdx + 1}`}
                                                                        >
                                                                            <img src={src} alt={`${h.name || 'Hotel'} view ${imgIdx + 1}`} crossOrigin="anonymous" />
                                                                        </button>
                                                                    ) : (
                                                                        <div key={imgIdx} className={spanClass}>
                                                                            <img src={src} alt={`${h.name || 'Hotel'} view ${imgIdx + 1}`} crossOrigin="anonymous" />
                                                                        </div>
                                                                    );
                                                                })}
                                                                <span className="dt-photo-pill">{photoCount} {photoCount === 1 ? 'photo' : 'photos'}</span>
                                                            </div>
                                                        </div>
                                                    )}

                                                    <div className={hasPhotos ? 'dt-span-6' : 'dt-span-12'} style={{ display: "flex", flexDirection: "column", gap: "10px", paddingRight: hasPhotos ? "4px" : "0" }}>
                                                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", flexWrap: "wrap" }}>
                                                            <span
                                                                style={{
                                                                    padding: "3px 10px",
                                                                    borderRadius: "9999px",
                                                                    background: `rgba(${nodeColor.rgb}, 0.15)`,
                                                                    border: `1px solid rgba(${nodeColor.rgb}, 0.3)`,
                                                                    color: nodeColor.hex,
                                                                    fontSize: "11px",
                                                                    fontWeight: 600,
                                                                }}
                                                            >
                                                                {stayBadge}
                                                            </span>
                                                            {h.address && <span style={{ fontSize: "12px", color: "#94a3b8" }}>{h.address}</span>}
                                                        </div>

                                                        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                                                            {!hasPhotos && (
                                                                <span className="dt-inset dt-icon-box" style={{ borderColor: `rgba(${nodeColor.rgb}, 0.3)` }}>
                                                                    <StitchIcon name="hotel" size={15} color={nodeColor.hex} />
                                                                </span>
                                                            )}
                                                            {h.name && (
                                                                <h4 style={{ margin: 0, fontFamily: "'Outfit', sans-serif", fontWeight: 800, fontSize: "18px", color: "#ffffff", lineHeight: 1.25 }}>
                                                                    {h.name}
                                                                </h4>
                                                            )}
                                                            {typeof h.starRating === 'number' && h.starRating > 0 && (
                                                                <span style={{ fontSize: "12px", color: "#f59e0b", letterSpacing: "1px" }} aria-label={`${h.starRating} stars`}>
                                                                    {'★'.repeat(Math.min(5, Math.round(h.starRating)))}
                                                                </span>
                                                            )}
                                                        </div>

                                                        {hasMetaRow && (
                                                            <div className="dt-inset" style={{ padding: "10px", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(85px, 1fr))", gap: "8px" }}>
                                                                {h.checkIn && (
                                                                    <div>
                                                                        <span style={{ display: "block", fontSize: "10px", color: "#94a3b8", marginBottom: "2px" }}>Check-in</span>
                                                                        <span className="dt-mono" style={{ fontSize: "12px", color: "#ffffff" }}>{h.checkIn}</span>
                                                                    </div>
                                                                )}
                                                                {h.checkOut && (
                                                                    <div>
                                                                        <span style={{ display: "block", fontSize: "10px", color: "#94a3b8", marginBottom: "2px" }}>Check-out</span>
                                                                        <span className="dt-mono" style={{ fontSize: "12px", color: "#ffffff" }}>{h.checkOut}</span>
                                                                    </div>
                                                                )}
                                                                {h.bookingRef && (
                                                                    <div style={{ textAlign: "right" }}>
                                                                        <span style={{ display: "block", fontSize: "10px", color: "#94a3b8", marginBottom: "2px" }}>Ref</span>
                                                                        <span className="dt-mono" style={{ fontSize: "12px", color: nodeColor.hex, wordBreak: "break-all" }}>{h.bookingRef}</span>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        )}
                                                    </div>
                                                </article>
                                            );
                                        })}
                                    </section>
                                );
                            })}
                        </div>
                    </div>
                );
            })()}

            {/* Inclusions & Exclusions */}
            {(inclusionsList.length > 0 || exclusionsList.length > 0) && (
                <div data-pdf-section="inclusions" style={{ padding: "0 45px 45px 45px" }}>
                    <div style={{ display: "flex", gap: "40px" }}>
                        {inclusionsList.length > 0 && (
                            <div style={{ flex: 1, background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.06)", borderRadius: "10px", padding: "30px" }}>
                                <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "20px" }}>
                                    <div style={{ width: "16px", height: "2px", background: accent, boxShadow: `0 0 8px ${accent}` }} />
                                    <h3 style={{ margin: 0, fontSize: "12px", color: "#ffffff", textTransform: "uppercase", letterSpacing: "2px", fontWeight: 800 }}>Inclusions</h3>
                                </div>
                                <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: "12px" }}>
                                    {inclusionsList.map((inc, i) => (
                                        <li key={i} style={{ display: "flex", gap: "12px", fontSize: "13px", color: "#cbd5e1", fontWeight: 500 }}><span style={{ color: accent }}>+</span> <span data-field={`inclusions[${i}]`}>{renderFormattedText(inc)}</span></li>
                                    ))}
                                </ul>
                            </div>
                        )}
                        {exclusionsList.length > 0 && (
                            <div style={{ flex: 1, background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.06)", borderRadius: "10px", padding: "30px" }}>
                                <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "20px" }}>
                                    <div style={{ width: "16px", height: "2px", background: "#64748b" }} />
                                    <h3 style={{ margin: 0, fontSize: "12px", color: "#ffffff", textTransform: "uppercase", letterSpacing: "2px", fontWeight: 800 }}>Exclusions</h3>
                                </div>
                                <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: "12px" }}>
                                    {exclusionsList.map((exc, i) => (
                                        <li key={i} style={{ display: "flex", gap: "12px", fontSize: "13px", color: "#94a3b8", fontWeight: 500 }}><span style={{ color: "#64748b" }}>-</span> <span data-field={`exclusions[${i}]`}>{renderFormattedText(exc)}</span></li>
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
                    <h2 style={{ margin: 0, fontSize: "20px", color: "#ffffff", fontFamily: "'Outfit', sans-serif", fontWeight: 800 }}>Investment Details</h2>
                    <div style={{ flex: 1, height: "1px", background: `linear-gradient(to right, rgba(${rgbAccent},0.5), transparent)` }} />
                </div>

                <div style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.06)", borderRadius: "10px", padding: "30px", marginBottom: "40px" }}>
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
                    <div style={{ borderTop: "1px solid rgba(255,255,255,0.05)", paddingTop: "20px", display: "flex", flexDirection: "column", gap: "10px", alignItems: "flex-end" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", width: "320px", fontSize: "13px", color: "#94a3b8" }}>
                            <span>Subtotal</span>
                            <span>{formatCurrency(costWithMarkup, currency)}</span>
                        </div>
                        <div style={{ display: "flex", justifyContent: "space-between", width: "320px", fontSize: "13px", color: "#94a3b8" }}>
                            <span>Taxes & Fees{pricing?.taxPercentage ? ` (${pricing.taxPercentage}%)` : ''}</span>
                            <span>{taxAmount > 0 ? `+ ${formatCurrency(taxAmount, currency)}` : formatCurrency(taxAmount, currency)}</span>
                        </div>
                        <div style={{ width: "320px", height: "1px", background: "rgba(255,255,255,0.1)", margin: "4px 0" }}></div>
                        <div style={{ display: "flex", justifyContent: "space-between", width: "320px", fontSize: "18px", color: accent, fontWeight: 800, fontFamily: "var(--font-mono)", textShadow: `0 0 10px rgba(${rgbAccent},0.5)` }}>
                            <span>Grand Total</span>
                            <span>{formatCurrency(calculatedFinalTotal, currency)}</span>
                        </div>
                    </div>
                </div>

                {/* Payment Schedule — full width */}
                {pricing?.milestones && pricing.milestones.length > 0 && (
                    <div style={{ marginBottom: "30px" }}>
                        <div style={{ fontSize: "10px", color: "#64748b", textTransform: "uppercase", letterSpacing: "2px", fontWeight: 800, marginBottom: "20px", display: "inline-block", borderBottom: `1px solid ${accent}`, paddingBottom: "4px" }}>Payment Schedule</div>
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
                            <div style={{ flex: 1 }}>
                                <div style={{ fontSize: "10px", color: "#64748b", textTransform: "uppercase", letterSpacing: "2px", fontWeight: 800, marginBottom: "10px" }}>Cancellation Policy</div>
                                <div style={{ fontSize: "12px", color: "#94a3b8", lineHeight: "1.7" }}>
                                    {cancellationPolicyList.map((p, i) => <div key={i}>• <span data-field={`cancellationPolicy[${i}]`}>{renderFormattedText(p)}</span></div>)}
                                </div>
                            </div>
                        )}
                        {paymentMethodsList.length > 0 && (
                            <div style={{ flex: 1 }}>
                                <div style={{ fontSize: "10px", color: "#64748b", textTransform: "uppercase", letterSpacing: "2px", fontWeight: 800, marginBottom: "10px" }}>Payment Methods</div>
                                <div style={{ fontSize: "12px", color: "#94a3b8", lineHeight: "1.7" }}>
                                    {paymentMethodsList.map((p, i) => <div key={i}>• <span data-field={`conditions[${i}]`}>{renderFormattedText(p)}</span></div>)}
                                </div>
                            </div>
                        )}
                    </div>
                )}
                {termsAndConditionsList.length > 0 && (
                    <div style={{ marginTop: "24px", borderTop: "1px solid rgba(255,255,255,0.08)", paddingTop: "20px" }}>
                        <div style={{ fontSize: "10px", color: "#64748b", textTransform: "uppercase", letterSpacing: "2px", fontWeight: 800, marginBottom: "10px" }}>Terms & Conditions</div>
                        <div style={{ fontSize: "12px", color: "#94a3b8", lineHeight: "1.7" }}>
                            {termsAndConditionsList.map((p, i) => <div key={i}>• <span data-field={`terms[${i}]`}>{renderFormattedText(p)}</span></div>)}
                        </div>
                    </div>
                )}
            </div>

            {/* Detailed Agency Footer */}
            <div data-pdf-section="footer" style={{ padding: "45px", borderTop: "1px solid rgba(255,255,255,0.1)", background: "rgba(255,255,255,0.02)" }}>
                {(() => {
                    const bankDetailsObj = resolveAgencyBankDetails({
                        agencySettings,
                        agent,
                        itinerary,
                        companyName: agent.companyName,
                    });
                    if (!bankDetailsObj.hasBankData) return null;
                    return (
                        <div style={{ marginBottom: "35px" }}>
                            <PdfBankPaymentCards
                                details={bankDetailsObj}
                                config={{
                                    sectionTitle: "Payment & Tax Information",
                                    sectionTitleStyle: {
                                        fontSize: "15px",
                                        color: "#ffffff",
                                        fontFamily: "'Outfit', sans-serif",
                                        fontWeight: 800,
                                        margin: "0 0 20px 0",
                                        letterSpacing: "1px",
                                        textTransform: "uppercase",
                                    },
                                    cardStyle: {
                                        padding: "18px 20px",
                                        background: "rgba(255,255,255,0.025)",
                                        borderRadius: "10px",
                                        border: "1px solid rgba(255,255,255,0.08)",
                                    },
                                    eyebrowColor: accent,
                                    labelColor: "#94a3b8",
                                    valueColor: "#ffffff",
                                    dividerColor: "rgba(255,255,255,0.08)",
                                    showIcons: true,
                                    companyName: agent.companyName,
                                }}
                            />
                        </div>
                    );
                })()}

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid rgba(255,255,255,0.08)", paddingTop: "24px", marginBottom: "20px", flexWrap: "wrap", gap: "24px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
                        {(agent.logoUrl || agent.companyName) && (
                            <AgencyLogoPlaque
                                theme="dark"
                                logoUrl={agent.logoUrl}
                                companyName={agent.companyName}
                                accentColor={accent}
                                maxHeight={34}
                                maxWidth={106}
                                monogramSize={32}
                                padding="6px 12px"
                            />
                        )}
                        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
                            <div style={{ fontSize: "18px", fontWeight: 900, color: accent, letterSpacing: "1px", fontFamily: "'Outfit', sans-serif", textShadow: `0 0 10px rgba(${rgbAccent}, 0.5)` }}>{agent.companyName}</div>
                            {agent.tagline && <p style={{ margin: "4px 0 0 0", color: "#cbd5e1", fontSize: "12px", fontWeight: 700 }}>{agent.tagline}</p>}
                            {agent.agentName && <p style={{ margin: "2px 0 0 0", color: "#64748b", fontSize: "11px" }}>Curated by {agent.agentName}</p>}
                        </div>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", color: "#94a3b8", textAlign: "right" }}>
                        {agent.agentPhone && <p style={{ margin: 0 }}>Tel: <strong style={{ color: "#ffffff" }}>{agent.agentPhone}</strong></p>}
                        {agent.agentEmail && <p style={{ margin: 0 }}>Email: <strong style={{ color: "#ffffff" }}>{agent.agentEmail}</strong></p>}
                        {agent.agentWebsite && <p style={{ margin: 0 }}>Web: <strong style={{ color: accent, textShadow: `0 0 8px rgba(${rgbAccent},0.3)` }}>{agent.agentWebsite}</strong></p>}
                    </div>
                </div>
                
                
            </div>

            {isHtmlEditor && lightbox && lightbox.images.length > 0 && (
                <div
                    className="dt-lightbox"
                    role="dialog"
                    aria-modal="true"
                    aria-label={lightbox.title || 'Photo viewer'}
                    onClick={() => setLightbox(null)}
                >
                    <div className="dt-lightbox-inner" onClick={(e) => e.stopPropagation()}>
                        <img
                            src={lightbox.images[lightbox.index]}
                            alt={`${lightbox.title || 'Stay'} photo ${lightbox.index + 1}`}
                            className="dt-lightbox-img"
                            crossOrigin="anonymous"
                        />
                        <div className="dt-lightbox-bar">
                            <span>
                                {lightbox.title ? `${lightbox.title} • ` : ''}
                                {lightbox.index + 1} / {lightbox.images.length}
                            </span>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                {lightbox.images.length > 1 && (
                                    <>
                                        <button
                                            type="button"
                                            className="dt-lightbox-btn"
                                            onClick={() => setLightbox((prev) => prev ? { ...prev, index: (prev.index - 1 + prev.images.length) % prev.images.length } : null)}
                                        >
                                            Prev
                                        </button>
                                        <button
                                            type="button"
                                            className="dt-lightbox-btn"
                                            onClick={() => setLightbox((prev) => prev ? { ...prev, index: (prev.index + 1) % prev.images.length } : null)}
                                        >
                                            Next
                                        </button>
                                    </>
                                )}
                                <button
                                    type="button"
                                    className="dt-lightbox-btn"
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


