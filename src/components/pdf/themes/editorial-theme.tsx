"use client";

import React, { useState, useEffect } from 'react';
import type { ThemeProps } from './classic-theme';
import { DEFAULT_CURRENCY } from '@/types/pricing';
import { getCurrencySymbol, formatCurrency } from '@/lib/utils/currency';
import { getTotalBudget, getCoverImage, getDayImage, formatTitleCase, formatDistance, formatDate, renderFormattedText, renderActivityText } from '../utils';
import { getThematicBackground, glassStyles } from '../styles';
import { PdfDaywiseIndex } from '../pages';
import { groupHotelsByName, extractHotelImageUrls, getTotalHotelNights } from '../shared-blocks';
import {
    StitchIcon,
    getValidDayNumbers,
    formatDaySpan,
    formatStayChipLabel,
    splitRouteStops,
    calculateDuration,
    parseAirportDisplay,
    hexToRgb,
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

export const EditorialTheme = ({
    itinerary, title, clientName, agencySettings, agent, hotels = [], flights = [], cabs = [], buses = [], pricing, baseCost = 0, finalTotal = 0, showTimestamps = true, inclusions, exclusions, termsAndConditions, cancellationPolicy, paymentMethods, daySummaries, aboutPlace, isHtmlEditor = false
}: ThemeProps) => {
    const gold = agent.primaryColor || "#b8860b";
    const rgbGold = hexToRgb(gold, "184, 134, 11");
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
    const flightCountLabel = flights.length === 0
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
        <div className="editorial-wrap" style={{ fontFamily: "'Plus Jakarta Sans', 'Georgia', serif", backgroundColor: "#fdfcfa", backgroundImage: `url("${getThematicBackground(itinerary, 'editorial', gold)}")`, backgroundRepeat: "repeat", color: "#2c2c2c", width: "100%" }}>
            <style>
                {`
                @import url('https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,500;0,600;1,400;1,500&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap');
                .editorial-wrap *, .editorial-wrap *::before, .editorial-wrap *::after { box-sizing: border-box; }

                .editorial-wrap .table-wrap {
                    overflow-x: auto;
                    margin-bottom: 20px;
                }
                .editorial-wrap table { width: 100%; border-collapse: collapse; table-layout: fixed; display: table !important; }
                .editorial-wrap thead { display: table-header-group !important; }
                .editorial-wrap tbody { display: table-row-group !important; }
                .editorial-wrap tr { display: table-row !important; }
                .editorial-wrap th {
                    padding: 16px 20px;
                    font-size: 11px;
                    color: #64748b;
                    text-transform: uppercase;
                    letter-spacing: 2px;
                    font-weight: 700;
                    border-bottom: 1px solid rgba(15,23,42,0.1);
                    text-align: left;
                    display: table-cell !important;
                }
                .editorial-wrap th:last-child { text-align: right; }
                .editorial-wrap th:nth-child(2), .editorial-wrap th:nth-child(3) { text-align: center; }
                .editorial-wrap td {
                    padding: 16px 20px;
                    font-size: 14px;
                    color: #334155;
                    font-weight: 500;
                    border-bottom: 1px solid rgba(15,23,42,0.05);
                    vertical-align: middle;
                    display: table-cell !important;
                }
                .editorial-wrap tbody tr:last-child td { border-bottom: none; }
                .editorial-wrap td:first-child { font-weight: 700; color: #1e293b; text-align: left; }
                .editorial-wrap td:nth-child(2), .editorial-wrap td:nth-child(3) { text-align: center; color: #475569; }
                .editorial-wrap td:last-child { text-align: right; font-family: var(--font-mono); font-weight: 700; color: #0f172a; }

                .editorial-wrap .invoice-table th:nth-child(1) { width: 55%; }
                .editorial-wrap .invoice-table th:nth-child(2) { width: 10%; }
                .editorial-wrap .invoice-table th:nth-child(3) { width: 15%; }
                .editorial-wrap .invoice-table th:nth-child(4) { width: 20%; }

                .editorial-wrap .payment-table th:nth-child(1) { width: 40%; }
                .editorial-wrap .payment-table th:nth-child(2) { width: 20%; }
                .editorial-wrap .payment-table th:nth-child(3) { width: 20%; }
                .editorial-wrap .payment-table th:nth-child(4) { width: 20%; }

                /* Stitch Editorial PDF Logistics Spread */
                .editorial-wrap .ed-label {
                    font-family: 'Plus Jakarta Sans', sans-serif;
                    font-size: 10px;
                    letter-spacing: 2px;
                    text-transform: uppercase;
                }
                .editorial-wrap .ed-heading {
                    font-family: 'Playfair Display', Georgia, serif;
                    font-style: italic;
                    font-weight: 400;
                }
                .editorial-wrap .ed-mono {
                    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, var(--font-mono), monospace;
                    font-variant-numeric: tabular-nums;
                }
                .editorial-wrap .ed-index-strip {
                    width: 100%;
                    margin-bottom: 28px;
                    padding: 12px 0;
                    border-top: 1px solid rgba(${rgbGold}, 0.18);
                    border-bottom: 1px solid rgba(${rgbGold}, 0.18);
                    display: grid;
                    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
                }
                .editorial-wrap .ed-index-cell {
                    padding: 2px 14px;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    text-align: center;
                    gap: 3px;
                    border-right: 1px solid rgba(${rgbGold}, 0.16);
                }
                .editorial-wrap .ed-index-cell:last-child {
                    border-right: none;
                }
                .editorial-wrap .ed-index-val {
                    font-family: 'Plus Jakarta Sans', sans-serif;
                    font-size: 12px;
                    font-weight: 600;
                    color: #0f172a;
                }
                .editorial-wrap .ed-spread {
                    display: grid;
                    grid-template-columns: repeat(12, minmax(0, 1fr));
                    gap: 24px;
                    align-items: start;
                }
                .editorial-wrap .ed-col-left {
                    grid-column: span 7 / span 7;
                    display: flex;
                    flex-direction: column;
                    gap: 16px;
                    min-width: 0;
                }
                .editorial-wrap .ed-col-right {
                    grid-column: span 5 / span 5;
                    display: flex;
                    flex-direction: column;
                    gap: 16px;
                    min-width: 0;
                }
                .editorial-wrap .ed-col-full {
                    grid-column: span 12 / span 12;
                    display: flex;
                    flex-direction: column;
                    gap: 16px;
                    min-width: 0;
                }
                .editorial-wrap .ed-col-full-grid {
                    display: grid;
                    grid-template-columns: repeat(2, minmax(0, 1fr));
                    gap: 18px;
                }
                .editorial-wrap .ed-col-head {
                    display: flex;
                    align-items: baseline;
                    justify-content: space-between;
                    gap: 8px;
                    padding-bottom: 8px;
                    border-bottom: 1px solid rgba(${rgbGold}, 0.18);
                }
                .editorial-wrap .ed-col-title {
                    margin: 0;
                    font-family: 'Playfair Display', Georgia, serif;
                    font-style: italic;
                    font-weight: 400;
                    font-size: 24px;
                    line-height: 1.2;
                    color: #0f172a;
                }
                .editorial-wrap .ed-card {
                    background: #ffffff;
                    border: 1px solid rgba(${rgbGold}, 0.16);
                    border-top: 3px solid ${gold};
                    border-radius: 2px;
                    padding: 15px;
                    display: flex;
                    flex-direction: column;
                    gap: 12px;
                    page-break-inside: avoid;
                }
                .editorial-wrap .ed-row-between {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 8px;
                    flex-wrap: wrap;
                }
                .editorial-wrap .ed-plate-grid {
                    position: relative;
                    display: grid;
                    gap: 4px;
                    height: 160px;
                    overflow: hidden;
                    border-radius: 2px;
                    background: #f1f5f9;
                }
                .editorial-wrap .ed-plate-grid.bento-1 {
                    grid-template-columns: 1fr;
                    grid-template-rows: 1fr;
                }
                .editorial-wrap .ed-plate-grid.bento-2 {
                    grid-template-columns: repeat(3, minmax(0, 1fr));
                    grid-template-rows: 1fr;
                }
                .editorial-wrap .ed-plate-grid.bento-3 {
                    grid-template-columns: repeat(3, minmax(0, 1fr));
                    grid-template-rows: repeat(2, minmax(0, 1fr));
                }
                .editorial-wrap .ed-plate-cell {
                    position: relative;
                    width: 100%;
                    height: 100%;
                    overflow: hidden;
                    min-width: 0;
                    min-height: 0;
                }
                .editorial-wrap .ed-plate-cell.span-2-2 {
                    grid-column: span 2 / span 2;
                    grid-row: span 2 / span 2;
                }
                .editorial-wrap .ed-plate-cell.span-2-1 {
                    grid-column: span 2 / span 2;
                }
                .editorial-wrap .ed-plate-btn {
                    border: 0;
                    padding: 0;
                    background: transparent;
                    cursor: pointer;
                    display: block;
                }
                .editorial-wrap .ed-plate-cell img {
                    width: 100%;
                    height: 100%;
                    object-fit: cover;
                    display: block;
                }
                .editorial-wrap .ed-hotel-name {
                    margin: 0;
                    font-family: 'Playfair Display', Georgia, serif;
                    font-style: italic;
                    font-weight: 400;
                    font-size: 20px;
                    line-height: 1.25;
                    color: #0f172a;
                }
                .editorial-wrap .ed-hotel-meta {
                    padding-top: 10px;
                    border-top: 1px solid rgba(${rgbGold}, 0.16);
                    display: grid;
                    grid-template-columns: repeat(auto-fit, minmax(85px, 1fr));
                    gap: 8px;
                }
                .editorial-wrap .ed-transit-title {
                    margin: 0;
                    font-family: 'Playfair Display', Georgia, serif;
                    font-style: italic;
                    font-weight: 400;
                    font-size: 18px;
                    line-height: 1.25;
                    color: #0f172a;
                }
                .editorial-wrap .ed-route-band {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 8px;
                    padding: 9px 0;
                    border-top: 1px solid rgba(${rgbGold}, 0.16);
                    border-bottom: 1px solid rgba(${rgbGold}, 0.16);
                }
                .editorial-wrap .ed-route-band.is-sub {
                    border-top: 1px dashed rgba(${rgbGold}, 0.24);
                    padding-top: 8px;
                    margin-top: -4px;
                }
                .editorial-wrap .ed-gold-rule {
                    width: 52px;
                    height: 1px;
                    background: ${gold};
                    margin: 4px 0;
                    display: block;
                }
                .editorial-wrap .ed-layover-bar {
                    display: inline-flex;
                    align-items: center;
                    gap: 5px;
                    align-self: flex-start;
                    padding: 3px 8px;
                    background: rgba(${rgbGold}, 0.08);
                    border: 1px solid rgba(${rgbGold}, 0.25);
                    border-radius: 2px;
                    color: #92400e;
                    font-size: 10px;
                    font-weight: 600;
                }
                .editorial-wrap .ed-lightbox {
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
                .editorial-wrap .ed-lightbox-inner {
                    max-width: 880px;
                    width: 100%;
                    background: #0f172a;
                    border: 1px solid rgba(${rgbGold}, 0.4);
                    border-radius: 2px;
                    overflow: hidden;
                }
                .editorial-wrap .ed-lightbox-img {
                    width: 100%;
                    max-height: 75vh;
                    object-fit: contain;
                    display: block;
                    background: #020617;
                }
                .editorial-wrap .ed-lightbox-bar {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 12px;
                    padding: 12px 16px;
                    color: #f8fafc;
                    font-size: 12px;
                }
                .editorial-wrap .ed-lightbox-btn {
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
                    .editorial-wrap .ed-col-left,
                    .editorial-wrap .ed-col-right,
                    .editorial-wrap .ed-col-full {
                        grid-column: span 12 / span 12;
                    }
                    .editorial-wrap .ed-col-full-grid {
                        grid-template-columns: 1fr;
                    }
                    .editorial-wrap .ed-index-cell {
                        border-right: none;
                        border-bottom: 1px solid rgba(${rgbGold}, 0.14);
                        padding: 6px 8px;
                    }
                    .editorial-wrap .ed-index-cell:last-child {
                        border-bottom: none;
                    }
                }
                `}
            </style>
            {/* Cover */}
            <div data-pdf-section="cover" style={{ paddingBottom: "10px" }}>
                <div style={{ position: "relative", height: "460px", overflow: "hidden", background: "#0f172a" }}>
                    {getCoverImage(itinerary) ? (
                        <img src={getCoverImage(itinerary)} alt="" style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", objectFit: "cover" }} crossOrigin="anonymous" />
                    ) : null}
                    <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: "130px", background: "linear-gradient(180deg, rgba(15,23,42,0.58) 0%, transparent 100%)", pointerEvents: "none" }} />
                    <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: "65%", background: "linear-gradient(to top, rgba(15,23,42,0.82) 0%, rgba(15,23,42,0.52) 60%, transparent 100%)" }} />
                    {/* Agency brand badge — top right */}
                    {(agent.logoUrl || agent.companyName) && (
                        <div style={{ position: "absolute", top: "22px", right: "30px", zIndex: 10 }}>
                            <AgencyLogoPlaque
                                theme="editorial"
                                logoUrl={agent.logoUrl}
                                companyName={agent.companyName}
                                accentColor={gold}
                                showName={Boolean(agent.companyName)}
                                maxHeight={30}
                                maxWidth={100}
                                monogramSize={26}
                                padding="7px 14px"
                            />
                        </div>
                    )}
                    <div style={{ position: "absolute", bottom: "50px", left: "60px", right: "60px", color: "white", zIndex: 1 }}>
                        <h1 style={{ fontSize: "48px", fontWeight: "normal", margin: "0 0 20px 0", lineHeight: "1.15", fontFamily: "'Playfair Display', serif", fontStyle: "italic", letterSpacing: "-0.5px" }}>{title}</h1>
                        <div style={{ width: "80px", height: "2px", background: gold, marginBottom: "20px" }} />
                        <p style={{ fontSize: "14px", opacity: 0.9, margin: 0, fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 500, letterSpacing: "1px", textTransform: "uppercase" }}>{agent.tagline || (agent.agentName ? `${itinerary.itinerary?.length || 0}-Day Curated Journey • Designed by ${agent.agentName}` : `${itinerary.itinerary?.length || 0}-Day Curated Journey`)}</p>
                    </div>
                </div>

                <div style={{ padding: "50px 60px 20px 60px", background: "rgba(253,252,250,0.2)" }}>
                    {/* Agent info */}
                    <div style={{ display: "flex", gap: "60px", marginBottom: "40px", borderBottom: `1px solid rgba(${gold === "#b8860b" ? "184,134,11" : "15,23,42"}, 0.15)`, paddingBottom: "35px", pageBreakInside: "avoid" }}>
                        <div style={{ flex: 2 }}>
                            {agent.agentBio && (
                                <blockquote style={{ fontSize: "18px", lineHeight: "1.85", color: "#475569", fontStyle: "italic", margin: 0, padding: "24px", borderRadius: "16px", fontFamily: "'Playfair Display', serif", borderLeft: `3px solid ${gold}`, ...glassStyles }}>
                                    &ldquo;{agent.agentBio}&rdquo;
                                </blockquote>
                            )}
                        </div>
                        {(agent.companyName || agent.agentName || agent.agentPhone || agent.agentEmail || agent.agentWebsite) ? (
                            <div style={{ flex: 1, fontSize: "13px", color: "#64748b", fontFamily: "'Plus Jakarta Sans', sans-serif", lineHeight: "2.1", alignSelf: "center" }}>
                                {agent.companyName && <p data-field="agency.companyName" style={{ fontWeight: 800, color: gold, fontSize: "11px", textTransform: "uppercase", letterSpacing: "1.8px", margin: "0 0 2px 0" }}>{agent.companyName}</p>}
                                {agent.agentName && <p data-field="agency.agentName" style={{ fontWeight: 800, color: "#0f172a", fontSize: "16px", margin: "0 0 8px 0", fontFamily: "'Playfair Display', serif", fontStyle: "italic" }}>{agent.agentName}</p>}
                                {agent.agentPhone && <p style={{ margin: "1px 0" }}>{agent.agentPhone}</p>}
                                {agent.agentEmail && <p style={{ margin: "1px 0" }}>{agent.agentEmail}</p>}
                                {agent.agentWebsite && <p style={{ margin: "3px 0", color: gold, fontWeight: 700 }}>{agent.agentWebsite}</p>}
                            </div>
                        ) : null}
                        {clientName ? (
                            <div style={{ flex: 1, fontSize: "13px", color: "#64748b", fontFamily: "'Plus Jakarta Sans', sans-serif", lineHeight: "2.1", alignSelf: "center", borderLeft: "1px solid #e2e8f0", paddingLeft: "30px" }}>
                                <p style={{ fontWeight: 800, color: "#0f172a", fontSize: "15px", margin: "0 0 8px 0", fontFamily: "'Playfair Display', serif", fontStyle: "italic" }}>Prepared For</p>
                                <p style={{ margin: "1px 0", fontWeight: 700, color: "#0f172a" }}>{clientName}</p>
                                <p style={{ margin: "1px 0", color: "#64748b" }}>{adultPax} {adultPax === 1 ? 'Adult' : 'Adults'}{childPax > 0 ? `, ${childPax} ${childPax === 1 ? 'Child' : 'Children'}` : ''}{infantPax > 0 ? `, ${infantPax} ${infantPax === 1 ? 'Infant' : 'Infants'}` : ''}</p>
                            </div>
                        ) : null}
                    </div>

                    {/* Metric strip */}
                    <div style={{ display: "flex", justifyContent: "space-between", gap: "40px", marginBottom: "40px", textAlign: "center", pageBreakInside: "avoid", background: "rgba(255,255,255,0.22)", border: "1px solid rgba(184,134,11,0.08)", borderRadius: "20px", padding: "24px 28px", boxShadow: "0 10px 30px rgba(15,23,42,0.04)" }}>
                        <div style={{ flex: 1 }}>
                            <p style={{ fontSize: "36px", fontWeight: "normal", color: gold, margin: "0 0 4px 0", fontFamily: "'Playfair Display', serif", fontStyle: "italic" }}>{itinerary.itinerary?.length || 0}</p>
                            <p style={{ fontSize: "10.5px", textTransform: "uppercase", letterSpacing: "3px", color: "#94a3b8", fontFamily: "'Plus Jakarta Sans', sans-serif", margin: 0, fontWeight: 700 }}>Days Away</p>
                        </div>
                        <div style={{ width: "1px", background: "#e2e8f0" }} />
                        <div style={{ flex: 2 }}>
                            <p style={{ fontSize: "36px", fontWeight: "normal", color: gold, margin: "0 0 4px 0", fontFamily: "'Playfair Display', serif", fontStyle: "italic" }}>{formatCurrency(calculatedFinalTotal || finalTotal || getTotalBudget(itinerary), (itinerary as any).pricing?.currency || DEFAULT_CURRENCY)}</p>
                            <p style={{ fontSize: "10.5px", textTransform: "uppercase", letterSpacing: "3px", color: "#94a3b8", fontFamily: "'Plus Jakarta Sans', sans-serif", margin: 0, fontWeight: 700 }}>Total Budget</p>
                        </div>
                        <div style={{ width: "1px", background: "#e2e8f0" }} />
                        <div style={{ flex: 1 }}>
                            <p style={{ fontSize: "36px", fontWeight: "normal", color: gold, margin: "0 0 4px 0", fontFamily: "'Playfair Display', serif", fontStyle: "italic" }}>{itinerary.itinerary?.reduce((s, d) => s + (d.timeline?.length || 0), 0) || 0}</p>
                            <p style={{ fontSize: "10.5px", textTransform: "uppercase", letterSpacing: "3px", color: "#94a3b8", fontFamily: "'Plus Jakarta Sans', sans-serif", margin: 0, fontWeight: 700 }}>Events</p>
                        </div>
                    </div>
                </div>{/* end cover */}
            </div>

            {/* About The Destination */}
            {aboutPlace && (
                <div data-pdf-section="about" style={{ padding: "10px 60px 40px 60px", pageBreakInside: "avoid" }}>
                    <div style={{ display: "flex", gap: "50px", alignItems: "stretch", padding: "40px", background: "rgba(255,255,255,0.4)", borderRadius: "2px", border: "1px solid rgba(184,134,11,0.15)" }}>
                        {Array.isArray(itinerary.itinerary) && itinerary.itinerary.length > 0 && getDayImage(itinerary.itinerary[0]) ? (
                            <div style={{ flex: "0 0 300px", position: "relative" }}>
                                <img src={getDayImage(itinerary.itinerary[0])} alt="Destination" style={{ width: "100%", height: "100%", objectFit: "cover" }} crossOrigin="anonymous" />
                                <div style={{ position: "absolute", inset: 0, border: `1px solid ${gold}`, mixBlendMode: "overlay" }} />
                            </div>
                        ) : null}
                        <div style={{ flex: 1 }}>
                            <h3 style={{ margin: "0 0 16px 0", fontSize: "11px", color: gold, textTransform: "uppercase", letterSpacing: "3px", fontWeight: 700, fontFamily: "'Plus Jakarta Sans', sans-serif" }}>About The Destination</h3>
                            <h2 data-field="aboutPlace.title" style={{ margin: "0 0 24px 0", fontSize: "32px", color: "#0f172a", fontFamily: "'Playfair Display', serif", fontStyle: "italic", fontWeight: "normal" }}>{aboutPlace.title}</h2>
                            <div data-field="aboutPlace.description" style={{ margin: "0 0 30px 0", color: "#475569", fontSize: "14.5px", lineHeight: "1.9", fontFamily: "'Plus Jakarta Sans', sans-serif" }}>{renderFormattedText(aboutPlace.description)}</div>
                            
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "20px" }}>
                                {(aboutPlace.highlights || []).map((hl: string, i: number) => (
                                    <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: "12px" }}>
                                        <div style={{ flexShrink: 0, width: "4px", height: "4px", borderRadius: "50%", background: gold, marginTop: "8px" }} />
                                        <span data-field={`aboutPlace.highlights[${i}]`} style={{ fontSize: "13.5px", color: "#334155", lineHeight: "1.6", fontFamily: "'Plus Jakarta Sans', sans-serif" }}>{renderFormattedText(hl)}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            <PdfDaywiseIndex itinerary={itinerary} accentColor={gold} theme="editorial" daySummaries={daySummaries} />

            {/* Daily */}
            {Array.isArray(itinerary.itinerary) && itinerary.itinerary.map((day, index) => {
                const dayImg = getDayImage(day);
                return (
                <div key={index} data-pdf-section={`day-${index}`} style={{ marginBottom: "20px", padding: "40px 60px", display: "block", background: "rgba(253,252,250,0.12)" }}>
                    
                    {/* Photo header */}
                    {dayImg ? (
                        <div style={{ height: "260px", marginBottom: "30px", borderRadius: "12px", overflow: "hidden", pageBreakInside: "avoid", pageBreakAfter: "avoid", position: "relative", display: "block" }}>
                            <img src={dayImg} alt={formatTitleCase(day.areaFocus)} style={{ width: "100%", height: "260px", objectFit: "cover", display: "block" }} crossOrigin="anonymous" />
                            <div style={{ position: "absolute", inset: 0, background: "linear-gradient(to top, rgba(15,23,42,0.92) 20%, rgba(15,23,42,0.4) 55%, transparent)" }} />
                            <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, padding: "28px 35px" }}>
                                <div style={{ display: "inline-flex", alignItems: "center", gap: "8px", background: "rgba(15, 23, 42, 0.88)", border: `1px solid ${gold}`, borderRadius: "999px", padding: "5px 14px", marginBottom: "10px", boxShadow: "0 2px 10px rgba(0,0,0,0.35)" }}>
                                    <span style={{ color: "#ffffff", fontSize: "11px", letterSpacing: "2px", textTransform: "uppercase", fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 800 }}>
                                        Day {String(index + 1).padStart(2, '0')}{formatDate(day.date) ? ` • ${formatDate(day.date)}` : ''}
                                    </span>
                                </div>
                                <h3 data-field={`days[${index}].location`} style={{ color: "white", fontSize: "28px", fontWeight: "normal", margin: 0, fontFamily: "'Playfair Display', serif", fontStyle: "italic", textShadow: "0 2px 8px rgba(0,0,0,0.45)" }}>{formatTitleCase(day.areaFocus)}</h3>
                                {((day as any).stayCity || (day as any).meals) && (
                                    <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", marginTop: "8px", fontSize: "11px", fontStyle: "normal", fontWeight: 600, color: "rgba(255,255,255,0.9)" }}>
                                        {(day as any).stayCity && <span style={{ background: "rgba(15,23,42,0.65)", border: "1px solid rgba(255,255,255,0.2)", padding: "2px 8px", borderRadius: "4px", display: "inline-flex", alignItems: "center", gap: "5px" }}><StitchIcon name="hotel" size={12} color="currentColor" /> Stay: {(day as any).stayCity}</span>}
                                        {(day as any).meals && <span style={{ background: "rgba(15,23,42,0.65)", border: "1px solid rgba(255,255,255,0.2)", padding: "2px 8px", borderRadius: "4px", display: "inline-flex", alignItems: "center", gap: "5px" }}><StitchIcon name="restaurant" size={12} color="currentColor" /> Meals: {(day as any).meals}</span>}
                                    </div>
                                )}
                            </div>
                        </div>
                    ) : (
                        <div style={{ marginBottom: "20px", paddingBottom: "12px", borderBottom: `2px solid ${gold}` }}>
                            <div style={{ display: "inline-flex", alignItems: "center", gap: "8px", background: "#0f172a", border: `1px solid ${gold}`, borderRadius: "999px", padding: "4px 12px", marginBottom: "8px" }}>
                                <span style={{ color: "#ffffff", fontSize: "11px", letterSpacing: "2px", textTransform: "uppercase", fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 800 }}>
                                    Day {String(index + 1).padStart(2, '0')}{formatDate(day.date) ? ` • ${formatDate(day.date)}` : ''}
                                </span>
                            </div>
                            <h3 data-field={`days[${index}].location`} style={{ color: "#0f172a", fontSize: "28px", fontWeight: "normal", margin: 0, fontFamily: "'Playfair Display', serif", fontStyle: "italic" }}>{formatTitleCase(day.areaFocus)}</h3>
                            {((day as any).stayCity || (day as any).meals) && (
                                <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", marginTop: "8px", fontSize: "11px", fontStyle: "normal", fontWeight: 600, color: "#475569" }}>
                                    {(day as any).stayCity && <span style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}><StitchIcon name="hotel" size={12} color="currentColor" /> Stay: {(day as any).stayCity}</span>}
                                    {(day as any).meals && <span style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}><StitchIcon name="restaurant" size={12} color="currentColor" /> Meals: {(day as any).meals}</span>}
                                </div>
                            )}
                        </div>
                    )}

                    {/* Activities */}
                    <div style={{ padding: "24px 28px 24px 10px", display: "flex", flexDirection: "column", gap: "25px", background: "rgba(255,255,255,0.18)", borderRadius: "16px", border: "1px solid rgba(184,134,11,0.08)", boxShadow: "0 10px 30px rgba(15,23,42,0.03)" }}>
                        {Array.isArray(day.timeline) && day.timeline.map((step, si) => {
                            const showTime = showTimestamps !== false && Boolean(step.time);
                            return (
                            <div key={si} className="pdf-no-cut" style={{ display: "flex", alignItems: "flex-start", gap: "18px", paddingLeft: "24px", borderLeft: `1.5px solid ${gold}`, pageBreakInside: "avoid" }}>
                                {showTime ? (
                                    <p style={{ fontSize: "12.5px", color: gold, fontWeight: 800, margin: 0, fontFamily: "'Plus Jakarta Sans', sans-serif", letterSpacing: "1.5px", width: "74px", flexShrink: 0, lineHeight: "1.85", textTransform: "uppercase" }}>{step.time}</p>
                                ) : (
                                    <span style={{ width: "8px", height: "8px", borderRadius: "50%", background: gold, marginTop: "10px", flexShrink: 0 }} />
                                )}
                                <div data-field={`days[${index}].activities[${si}]`} style={{ fontSize: "15px", lineHeight: "1.85", color: "#334155", margin: 0, fontWeight: 500, flex: 1 }}>{renderActivityText(step.details)}</div>
                            </div>
                            );
                        })}
                    </div>

                    {(day as any).dailyStats?.totalCost && (
                        <div style={{ display: "flex", gap: "30px", marginTop: "24px", paddingTop: "15px", borderTop: "1px solid #e2e8f0", fontSize: "12px", color: gold, fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 700, pageBreakInside: "avoid" }}>
                            <span>EST. COST FOR THE DAY: {formatCurrency((day as any).dailyStats?.totalCost, (itinerary as any).pricing?.currency || DEFAULT_CURRENCY)}</span>
                        </div>
                    )}
                </div>
            ); })}

            {/* Travel & Logistics (Stitch Editorial Magazine PDF Spread) */}
            {(hasHotels || hasTransit) && (
                <div data-pdf-section="accommodations" style={{ padding: "40px 60px", background: "rgba(253,252,250,0.4)" }}>
                    <h2 style={{ margin: "0 0 24px 0", fontSize: "32px", color: "#0f172a", fontFamily: "'Playfair Display', serif", fontStyle: "italic", fontWeight: "normal", textAlign: "center" }}>Travel &amp; Logistics</h2>

                    {/* Editorial Index Strip */}
                    <div className="ed-index-strip">
                        {hasHotels && (
                            <div className="ed-index-cell">
                                <span className="ed-label" style={{ color: "#64748b" }}>Accommodations</span>
                                <span className="ed-index-val">
                                    {groupedHotels.length} {groupedHotels.length === 1 ? 'Stay' : 'Stays'}
                                    {totalHotelNights > 0 ? ` • ${totalHotelNights} ${totalHotelNights === 1 ? 'Night' : 'Nights'}` : ''}
                                </span>
                            </div>
                        )}
                        {flights.length > 0 && (() => {
                            const f0Origin = parseAirportDisplay(flights[0]?.departureAirport).code;
                            const f0Dest = parseAirportDisplay(flights[0]?.arrivalAirport).code;
                            const lastDest = parseAirportDisplay(
                                flights[flights.length - 1]?.connectingArrivalAirport || flights[flights.length - 1]?.arrivalAirport
                            ).code;
                            const airRouteBadge = flights.length > 1 && f0Origin && f0Dest && f0Origin === lastDest && f0Origin !== f0Dest
                                ? `${f0Origin} ⇄ ${f0Dest} • ${flightCountLabel}`
                                : flightCountLabel;
                            return (
                                <div className="ed-index-cell">
                                    <span className="ed-label" style={{ color: "#64748b" }}>Air Route</span>
                                    <span className="ed-index-val ed-mono">{airRouteBadge}</span>
                                </div>
                            );
                        })()}
                        {groundSummaryText && (
                            <div className="ed-index-cell">
                                <span className="ed-label" style={{ color: "#64748b" }}>Ground Transfers</span>
                                <span className="ed-index-val">{groundSummaryText}</span>
                            </div>
                        )}
                    </div>

                    {/* 2-Column Magazine Spread: Curated Residences (Left 7 cols) + Transit Ledger (Right 5 cols) */}
                    <div className="ed-spread">
                        {hasHotels && (
                            <section className={hasTransit ? "ed-col-left" : "ed-col-full"}>
                                <div className="ed-col-head">
                                    <h3 className="ed-col-title">Curated Residences</h3>
                                    <span className="ed-label" style={{ color: "#64748b" }}>
                                        {groupedHotels.length} {groupedHotels.length === 1 ? 'Property' : 'Properties'}
                                    </span>
                                </div>

                                <div className={!hasTransit && groupedHotels.length > 1 ? "ed-col-full-grid" : "ed-col-left"} style={{ gridColumn: "auto" }}>
                                    {groupedHotels.map((h, i) => {
                                        const validImages = extractHotelImageUrls(h);
                                        const visibleImages = validImages.slice(0, 3);
                                        const photoCount = validImages.length;
                                        const hasPhotos = visibleImages.length > 0;
                                        const layoutClass = photoCount >= 3 ? 'bento-3' : photoCount === 2 ? 'bento-2' : 'bento-1';
                                        const stayChip = formatStayChipLabel(h.stays, h.nights);
                                        const hasMetaRow = Boolean(h.checkIn || h.checkOut || h.bookingRef);

                                        return (
                                            <article key={`hotel-${h.id || i}`} className="ed-card">
                                                {(stayChip || h.address) && (
                                                    <div className="ed-row-between">
                                                        {stayChip ? <span className="ed-label" style={{ color: gold, fontWeight: 600 }}>{stayChip}</span> : <span />}
                                                        {h.address && <span className="ed-label" style={{ color: "#64748b" }}>{h.address}</span>}
                                                    </div>
                                                )}

                                                {hasPhotos && (
                                                    <div className={`ed-plate-grid ${layoutClass}`}>
                                                        {visibleImages.map((src, imgIdx) => {
                                                            const spanClass = photoCount >= 3
                                                                ? (imgIdx === 0 ? 'ed-plate-cell span-2-2' : 'ed-plate-cell')
                                                                : photoCount === 2
                                                                    ? (imgIdx === 0 ? 'ed-plate-cell span-2-1' : 'ed-plate-cell')
                                                                    : 'ed-plate-cell';

                                                            return isHtmlEditor ? (
                                                                <button
                                                                    key={imgIdx}
                                                                    type="button"
                                                                    className={`${spanClass} ed-plate-btn`}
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
                                                    </div>
                                                )}

                                                <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: "8px", flexWrap: "wrap" }}>
                                                    <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0, flexWrap: "wrap" }}>
                                                        {!hasPhotos && <StitchIcon name="hotel" size={16} color={gold} />}
                                                        {h.name && <h4 className="ed-hotel-name">{h.name}</h4>}
                                                        {typeof h.starRating === 'number' && h.starRating > 0 && (
                                                            <span style={{ fontSize: "11px", color: "#d97706", letterSpacing: "1px" }} aria-label={`${h.starRating} stars`}>
                                                                {'★'.repeat(Math.min(5, Math.round(h.starRating)))}
                                                            </span>
                                                        )}
                                                    </div>
                                                    {photoCount > 0 && (
                                                        <span className="ed-label" style={{ color: "#64748b", flexShrink: 0 }}>
                                                            {photoCount} {photoCount === 1 ? 'Photo' : 'Photos'}
                                                        </span>
                                                    )}
                                                </div>

                                                {hasMetaRow && (
                                                    <div className="ed-hotel-meta">
                                                        {h.checkIn && (
                                                            <div>
                                                                <span className="ed-label" style={{ display: "block", color: "#64748b", marginBottom: "2px" }}>Check-in</span>
                                                                <span className="ed-mono" style={{ fontSize: "12px", color: "#0f172a" }}>{h.checkIn}</span>
                                                            </div>
                                                        )}
                                                        {h.checkOut && (
                                                            <div>
                                                                <span className="ed-label" style={{ display: "block", color: "#64748b", marginBottom: "2px" }}>Check-out</span>
                                                                <span className="ed-mono" style={{ fontSize: "12px", color: "#0f172a" }}>{h.checkOut}</span>
                                                            </div>
                                                        )}
                                                        {h.bookingRef && (
                                                            <div style={{ textAlign: "right" }}>
                                                                <span className="ed-label" style={{ display: "block", color: "#64748b", marginBottom: "2px" }}>Ref</span>
                                                                <span className="ed-mono" style={{ fontSize: "12px", color: "#0f172a", wordBreak: "break-all" }}>{h.bookingRef}</span>
                                                            </div>
                                                        )}
                                                    </div>
                                                )}
                                            </article>
                                        );
                                    })}
                                </div>
                            </section>
                        )}

                        {hasTransit && (
                            <aside className={hasHotels ? "ed-col-right" : "ed-col-full"}>
                                <div className="ed-col-head">
                                    <h3 className="ed-col-title">Transit Ledger</h3>
                                    <span className="ed-label" style={{ color: "#64748b" }}>
                                        {[flights.length > 0 && 'Air', (cabs.length > 0 || buses.length > 0) && 'Ground'].filter(Boolean).join(' & ')}
                                    </span>
                                </div>

                                <div className={!hasHotels && (flights.length + cabs.length + buses.length) > 1 ? "ed-col-full-grid" : "ed-col-right"} style={{ gridColumn: "auto" }}>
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
                                        const flightTypeText = isConnecting ? 'Connecting' : (f.flightType === 'direct' ? 'Direct' : '');
                                        const terminalFooter = [f.terminal, isConnecting ? f.connectingTerminal : ''].filter(Boolean).join(' • ');
                                        const pnrFooter = [f.pnr, isConnecting && f.connectingPnr && f.connectingPnr !== f.pnr ? f.connectingPnr : ''].filter(Boolean).join(' / ');

                                        return (
                                            <article key={`flight-${f.id || idx}`} className="ed-card">
                                                <div className="ed-row-between">
                                                    <span className="ed-label" style={{ color: gold, fontWeight: 600, display: "inline-flex", alignItems: "center", gap: "6px" }}>
                                                        <StitchIcon name={isReturnFlight ? 'flight_land' : 'flight_takeoff'} size={13} color={gold} />
                                                        <span>Flight{fDayLabel ? ` • ${fDayLabel}` : ''}</span>
                                                    </span>
                                                    {flightTypeText && <span className="ed-label" style={{ color: "#64748b" }}>{flightTypeText}</span>}
                                                </div>

                                                {leg1Title && <h4 className="ed-transit-title">{leg1Title}</h4>}

                                                {(fromParsed.code || toParsed.code || f.departure || f.arrival) && (
                                                    <div className="ed-route-band">
                                                        <div style={{ minWidth: 0 }}>
                                                            {fromParsed.code && <span style={{ display: "block", fontWeight: 600, fontSize: "14px", color: "#0f172a" }}>{fromParsed.code}</span>}
                                                            {f.departure && <span className="ed-mono" style={{ display: "block", fontSize: "11px", color: "#64748b" }}>{f.departure}</span>}
                                                        </div>
                                                        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "0 4px", flexShrink: 0 }}>
                                                            {leg1Dur && <span className="ed-mono" style={{ fontSize: "10px", color: "#64748b" }}>{leg1Dur.formatted}</span>}
                                                            <span className="ed-gold-rule" />
                                                            {isConnecting ? (
                                                                <span className="ed-label" style={{ color: "#64748b" }}>Leg 1</span>
                                                            ) : f.flightType === 'direct' ? (
                                                                <span className="ed-label" style={{ color: "#64748b" }}>Non-stop</span>
                                                            ) : null}
                                                        </div>
                                                        <div style={{ textAlign: "right", minWidth: 0 }}>
                                                            {toParsed.code && <span style={{ display: "block", fontWeight: 600, fontSize: "14px", color: "#0f172a" }}>{toParsed.code}</span>}
                                                            {f.arrival && <span className="ed-mono" style={{ display: "block", fontSize: "11px", color: "#64748b" }}>{f.arrival}</span>}
                                                        </div>
                                                    </div>
                                                )}

                                                {f.layover && (
                                                    <span className="ed-layover-bar">
                                                        <StitchIcon name="schedule" size={11} color="#92400e" />
                                                        <span>Layover: {f.layover}</span>
                                                    </span>
                                                )}

                                                {isConnecting && (cFromParsed.code || cToParsed.code || f.connectingDeparture || f.connectingArrival || leg2Title) && (
                                                    <>
                                                        {leg2Title && (
                                                            <h5 className="ed-transit-title" style={{ fontSize: "15px", marginTop: "-2px" }}>{leg2Title}</h5>
                                                        )}
                                                        <div className="ed-route-band is-sub">
                                                            <div style={{ minWidth: 0 }}>
                                                                {cFromParsed.code && <span style={{ display: "block", fontWeight: 600, fontSize: "13.5px", color: "#0f172a" }}>{cFromParsed.code}</span>}
                                                                {f.connectingDeparture && <span className="ed-mono" style={{ display: "block", fontSize: "11px", color: "#64748b" }}>{f.connectingDeparture}</span>}
                                                            </div>
                                                            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "0 4px", flexShrink: 0 }}>
                                                                {leg2Dur && <span className="ed-mono" style={{ fontSize: "10px", color: "#64748b" }}>{leg2Dur.formatted}</span>}
                                                                <span className="ed-gold-rule" />
                                                                <span className="ed-label" style={{ color: "#64748b" }}>Leg 2</span>
                                                            </div>
                                                            <div style={{ textAlign: "right", minWidth: 0 }}>
                                                                {cToParsed.code && <span style={{ display: "block", fontWeight: 600, fontSize: "13.5px", color: "#0f172a" }}>{cToParsed.code}</span>}
                                                                {f.connectingArrival && <span className="ed-mono" style={{ display: "block", fontSize: "11px", color: "#64748b" }}>{f.connectingArrival}</span>}
                                                            </div>
                                                        </div>
                                                    </>
                                                )}

                                                {(terminalFooter || pnrFooter) && (
                                                    <div className="ed-row-between">
                                                        {terminalFooter ? <span className="ed-label" style={{ color: "#64748b" }}>{terminalFooter}</span> : <span />}
                                                        {pnrFooter && <span className="ed-mono" style={{ fontSize: "12px", color: "#0f172a" }}>{pnrFooter}</span>}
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
                                            <article key={`cab-${c.id || idx}`} className="ed-card">
                                                <div className="ed-row-between">
                                                    <span className="ed-label" style={{ color: gold, fontWeight: 600, display: "inline-flex", alignItems: "center", gap: "6px" }}>
                                                        <StitchIcon name="directions_car" size={13} color={gold} />
                                                        <span>Cab{cDayLabel ? ` • ${cDayLabel}` : ''}</span>
                                                    </span>
                                                    {c.pickupTime && <span className="ed-mono" style={{ fontSize: "11px", color: "#64748b" }}>Pickup {c.pickupTime}</span>}
                                                </div>

                                                {c.vehicleType && <h4 className="ed-transit-title">{c.vehicleType}</h4>}

                                                {c.route && (
                                                    <div style={{ padding: "8px 0", borderTop: `1px solid rgba(${rgbGold}, 0.16)`, borderBottom: `1px solid rgba(${rgbGold}, 0.16)`, display: "flex", flexDirection: "column", gap: "4px" }}>
                                                        <span className="ed-label" style={{ color: "#64748b" }}>Covered Route</span>
                                                        <p style={{ margin: 0, fontSize: "12px", color: "#0f172a", fontWeight: 500, lineHeight: 1.5 }}>{c.route}</p>
                                                    </div>
                                                )}

                                                {(driverFooter || c.bookingRef) && (
                                                    <div className="ed-row-between">
                                                        {driverFooter ? <span className="ed-label" style={{ color: "#64748b" }}>{driverFooter}</span> : <span />}
                                                        {c.bookingRef && <span className="ed-mono" style={{ fontSize: "12px", color: "#0f172a" }}>{c.bookingRef}</span>}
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
                                            <article key={`bus-${b.id || idx}`} className="ed-card">
                                                <div className="ed-row-between">
                                                    <span className="ed-label" style={{ color: gold, fontWeight: 600, display: "inline-flex", alignItems: "center", gap: "6px" }}>
                                                        <StitchIcon name="directions_bus" size={13} color={gold} />
                                                        <span>Coach{bDayLabel ? ` • ${bDayLabel}` : ''}</span>
                                                    </span>
                                                    {b.reportingTime && <span className="ed-mono" style={{ fontSize: "11px", color: "#64748b" }}>Report {b.reportingTime}</span>}
                                                </div>

                                                {b.busType && <h4 className="ed-transit-title">{b.busType}</h4>}

                                                {isTwoStop ? (
                                                    <div className="ed-route-band">
                                                        <div style={{ minWidth: 0 }}>
                                                            <span style={{ display: "block", fontWeight: 600, fontSize: "12.5px", color: "#0f172a" }}>{busStops[0]}</span>
                                                            {b.departureTime && <span className="ed-mono" style={{ display: "block", fontSize: "11px", color: "#64748b" }}>{b.departureTime}</span>}
                                                        </div>
                                                        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "0 4px", flexShrink: 0 }}>
                                                            <span className="ed-gold-rule" style={{ width: "36px" }} />
                                                        </div>
                                                        <div style={{ textAlign: "right", minWidth: 0 }}>
                                                            <span style={{ display: "block", fontWeight: 600, fontSize: "12.5px", color: "#0f172a" }}>{busStops[1]}</span>
                                                        </div>
                                                    </div>
                                                ) : b.route ? (
                                                    <div style={{ padding: "8px 0", borderTop: `1px solid rgba(${rgbGold}, 0.16)`, borderBottom: `1px solid rgba(${rgbGold}, 0.16)`, display: "flex", flexDirection: "column", gap: "4px" }}>
                                                        <span className="ed-label" style={{ color: "#64748b" }}>Covered Route</span>
                                                        <p style={{ margin: 0, fontSize: "12px", color: "#0f172a", fontWeight: 500, lineHeight: 1.5 }}>{b.route}</p>
                                                    </div>
                                                ) : null}

                                                {((!isTwoStop && b.departureTime) || b.pnr) && (
                                                    <div className="ed-row-between">
                                                        {!isTwoStop && b.departureTime ? (
                                                            <span className="ed-mono" style={{ fontSize: "11px", color: "#64748b" }}>Departs {b.departureTime}</span>
                                                        ) : <span />}
                                                        {b.pnr && <span className="ed-mono" style={{ fontSize: "12px", color: "#0f172a" }}>{b.pnr}</span>}
                                                    </div>
                                                )}
                                            </article>
                                        );
                                    })}
                                </div>
                            </aside>
                        )}
                    </div>
                </div>
            )}

            {/* Inclusions & Exclusions */}
            {(inclusionsList.length > 0 || exclusionsList.length > 0) && (
                <div data-pdf-section="inclusions" style={{ padding: "40px 60px" }}>
                    <div style={{ display: "flex", gap: "40px" }}>
                        {inclusionsList.length > 0 && (
                            <div style={{ flex: 1 }}>
                                <h3 style={{ margin: "0 0 24px 0", fontSize: "24px", color: "#0f172a", fontFamily: "'Playfair Display', serif", fontStyle: "italic", fontWeight: "normal", borderBottom: "1px solid rgba(184,134,11,0.2)", paddingBottom: "15px" }}>Inclusions</h3>
                                <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: "16px", fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
                                    {inclusionsList.map((inc, i) => (
                                        <li key={i} style={{ display: "flex", gap: "15px", fontSize: "13.5px", color: "#334155", lineHeight: "1.6" }}><span style={{ color: gold, fontSize: "16px" }}>•</span> <span>{renderFormattedText(inc)}</span></li>
                                    ))}
                                </ul>
                            </div>
                        )}
                        {exclusionsList.length > 0 && (
                            <div style={{ flex: 1 }}>
                                <h3 style={{ margin: "0 0 24px 0", fontSize: "24px", color: "#0f172a", fontFamily: "'Playfair Display', serif", fontStyle: "italic", fontWeight: "normal", borderBottom: "1px solid rgba(15,23,42,0.1)", paddingBottom: "15px" }}>Exclusions</h3>
                                <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: "16px", fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
                                    {exclusionsList.map((exc, i) => (
                                        <li key={i} style={{ display: "flex", gap: "15px", fontSize: "13.5px", color: "#475569", lineHeight: "1.6" }}><span style={{ color: "#94a3b8", fontSize: "16px" }}>•</span> <span>{renderFormattedText(exc)}</span></li>
                                    ))}
                                </ul>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Pricing & Invoice */}
            <div data-pdf-section="pricing" style={{ padding: "40px 60px 80px 60px", background: "rgba(253,252,250,0.4)" }}>
                <h2 style={{ margin: "0 0 40px 0", fontSize: "32px", color: "#0f172a", fontFamily: "'Playfair Display', serif", fontStyle: "italic", fontWeight: "normal", textAlign: "center" }}>Investment Summary</h2>

                <div style={{ border: "1px solid rgba(184,134,11,0.2)", borderRadius: "2px", background: "white", marginBottom: "50px" }}>
                    <div style={{ padding: "30px" }}>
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
                        <div style={{ borderTop: "1px solid rgba(15,23,42,0.1)", paddingTop: "20px", display: "flex", flexDirection: "column", gap: "10px", alignItems: "flex-end" }}>
                            <div style={{ display: "flex", justifyContent: "space-between", width: "260px", fontSize: "14px", color: "#475569" }}>
                                <span>Subtotal</span>
                                <span style={{ fontWeight: 600, color: "#1e293b" }}>{formatCurrency(costWithMarkup, currency)}</span>
                            </div>
                            <div style={{ display: "flex", justifyContent: "space-between", width: "260px", fontSize: "14px", color: "#475569" }}>
                                <span>Taxes & Fees{pricing?.taxPercentage ? ` (${pricing.taxPercentage}%)` : ''}</span>
                                <span style={{ fontWeight: 600, color: "#1e293b" }}>{taxAmount > 0 ? `+ ${formatCurrency(taxAmount, currency)}` : formatCurrency(taxAmount, currency)}</span>
                            </div>
                            <div style={{ width: "260px", height: "1px", background: "rgba(15,23,42,0.1)", margin: "4px 0" }}></div>
                            <div style={{ display: "flex", justifyContent: "space-between", width: "260px", fontSize: "18px", color: gold, fontWeight: 700 }}>
                                <span>Total Valuation</span>
                                <span>{formatCurrency(calculatedFinalTotal, currency)}</span>
                            </div>
                        </div>
                    </div>
                </div>

                <div style={{ display: "flex", gap: "50px", fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
                    <div style={{ width: "100%" }}>
                        {pricing?.milestones && pricing.milestones.length > 0 && (
                            <>
                                <h3 style={{ margin: "0 0 20px 0", fontSize: "13px", color: "#0f172a", textTransform: "uppercase", letterSpacing: "2px", fontWeight: 700 }}>Payment Terms</h3>
                                <div className="table-wrap" style={{ border: "none", borderRadius: 0, boxShadow: "none", margin: "0 0 40px 0" }}>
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
                            </>
                        )}

                        {/* Policies & Methods — below, side by side */}
                        {(paymentMethodsList.length > 0 || cancellationPolicyList.length > 0) && (
                            <div style={{ display: "flex", gap: "50px" }}>
                                {paymentMethodsList.length > 0 && (
                                    <div style={{ flex: 1 }}>
                                        <h3 style={{ margin: "0 0 15px 0", fontSize: "11px", color: "#0f172a", textTransform: "uppercase", letterSpacing: "2px", fontWeight: 700 }}>Payment Methods</h3>
                                        <div style={{ fontSize: "13px", color: "#475569", lineHeight: "1.7" }}>
                                            {paymentMethodsList.map((p, i) => <div key={i}><span data-field={`conditions[${i}]`}>{renderFormattedText(p)}</span></div>)}
                                        </div>
                                    </div>
                                )}
                                {cancellationPolicyList.length > 0 && (
                                    <div style={{ flex: 1 }}>
                                        <h3 style={{ margin: "0 0 15px 0", fontSize: "11px", color: "#0f172a", textTransform: "uppercase", letterSpacing: "2px", fontWeight: 700 }}>Cancellation Policy</h3>
                                        <div style={{ fontSize: "13px", color: "#475569", lineHeight: "1.7" }}>
                                            {cancellationPolicyList.map((p, i) => <div key={i}><span data-field={`cancellationPolicy[${i}]`}>{renderFormattedText(p)}</span></div>)}
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                        {termsAndConditionsList.length > 0 && (
                            <div style={{ marginTop: "32px", borderTop: "1px solid rgba(15,23,42,0.08)", paddingTop: "24px" }}>
                                <h3 style={{ margin: "0 0 15px 0", fontSize: "11px", color: "#0f172a", textTransform: "uppercase", letterSpacing: "2px", fontWeight: 700 }}>Terms & Conditions</h3>
                                <div style={{ fontSize: "13px", color: "#475569", lineHeight: "1.7" }}>
                                    {termsAndConditionsList.map((p, i) => <div key={i}><span data-field={`terms[${i}]`}>{renderFormattedText(p)}</span></div>)}
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Footer */}
            <div data-pdf-section="footer" style={{ padding: "60px", background: "#0f172a", color: "white", textAlign: "center", fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
                {(() => {
                    const bankDetailsObj = resolveAgencyBankDetails({
                        agencySettings,
                        agent,
                        itinerary,
                        companyName: agent.companyName,
                    });
                    if (!bankDetailsObj.hasBankData) return null;
                    return (
                        <div style={{ maxWidth: "860px", margin: "0 auto 50px auto" }}>
                            <PdfBankPaymentCards
                                details={bankDetailsObj}
                                config={{
                                    sectionTitle: "Agency Details",
                                    sectionTitleStyle: {
                                        fontSize: "24px",
                                        color: "white",
                                        fontFamily: "'Playfair Display', serif",
                                        fontStyle: "italic",
                                        fontWeight: "normal",
                                        margin: "0 0 32px 0",
                                        textAlign: "center",
                                    },
                                    cardStyle: {
                                        padding: "20px",
                                        border: "1px solid rgba(255,255,255,0.12)",
                                        background: "rgba(255,255,255,0.02)",
                                    },
                                    eyebrowColor: gold,
                                    labelColor: "rgba(255,255,255,0.55)",
                                    valueColor: "#ffffff",
                                    dividerColor: "rgba(255,255,255,0.12)",
                                    showIcons: true,
                                    companyName: agent.companyName,
                                }}
                            />
                        </div>
                    );
                })()}

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid rgba(255,255,255,0.1)", paddingTop: "40px", marginBottom: "30px", flexWrap: "wrap", gap: "24px", textAlign: "left" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
                        {(agent.logoUrl || agent.companyName) && (
                            <AgencyLogoPlaque
                                theme="editorial"
                                logoUrl={agent.logoUrl}
                                companyName={agent.companyName}
                                accentColor={gold}
                                maxHeight={36}
                                maxWidth={112}
                                monogramSize={34}
                                padding="7px 12px"
                            />
                        )}
                        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
                            <h2 style={{ fontSize: "20px", fontWeight: "normal", color: gold, margin: "0 0 8px 0", fontFamily: "'Playfair Display', serif", fontStyle: "italic" }}>{agent.companyName}</h2>
                            <p style={{ fontSize: "13px", letterSpacing: "4px", textTransform: "uppercase", color: "white", margin: 0, fontWeight: 700, fontFamily: "'Plus Jakarta Sans', sans-serif" }}>{agent.tagline || "Travel Itinerary & Advisory"}</p>
                            {agent.agentName && (
                                <p style={{ fontSize: "11px", color: "rgba(255,255,255,0.5)", margin: "4px 0 0 0", fontFamily: "'Plus Jakarta Sans', sans-serif" }}>Curated by {agent.agentName}</p>
                            )}
                        </div>
                    </div>
                    
                    <div style={{ display: "flex", flexDirection: "column", gap: "6px", fontSize: "12px", color: "rgba(255,255,255,0.7)", textAlign: "right", fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
                        {agent.agentPhone && <p style={{ margin: 0 }}>T: <strong style={{ color: "white" }}>{agent.agentPhone}</strong></p>}
                        {agent.agentEmail && <p style={{ margin: 0 }}>E: <strong style={{ color: "white" }}>{agent.agentEmail}</strong></p>}
                        {agent.agentWebsite && <p style={{ margin: 0 }}>W: <strong style={{ color: gold }}>{agent.agentWebsite}</strong></p>}
                    </div>
                </div>
                
                <div style={{ textAlign: "center", borderTop: "1px solid rgba(255,255,255,0.05)", paddingTop: "16px", fontSize: "11px", color: "rgba(255,255,255,0.4)", fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
                    Curated on {new Date().toLocaleDateString()} · Editorial Edition
                </div>
            </div>

            {isHtmlEditor && lightbox && lightbox.images.length > 0 && (
                <div
                    className="ed-lightbox"
                    role="dialog"
                    aria-modal="true"
                    aria-label={lightbox.title || 'Photo viewer'}
                    onClick={() => setLightbox(null)}
                >
                    <div className="ed-lightbox-inner" onClick={(e) => e.stopPropagation()}>
                        <img
                            src={lightbox.images[lightbox.index]}
                            alt={`${lightbox.title || 'Residence'} photo ${lightbox.index + 1}`}
                            className="ed-lightbox-img"
                            crossOrigin="anonymous"
                        />
                        <div className="ed-lightbox-bar">
                            <span>
                                {lightbox.title ? `${lightbox.title} • ` : ''}
                                {lightbox.index + 1} / {lightbox.images.length}
                            </span>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                {lightbox.images.length > 1 && (
                                    <>
                                        <button
                                            type="button"
                                            className="ed-lightbox-btn"
                                            onClick={() => setLightbox((prev) => prev ? { ...prev, index: (prev.index - 1 + prev.images.length) % prev.images.length } : null)}
                                        >
                                            Prev
                                        </button>
                                        <button
                                            type="button"
                                            className="ed-lightbox-btn"
                                            onClick={() => setLightbox((prev) => prev ? { ...prev, index: (prev.index + 1) % prev.images.length } : null)}
                                        >
                                            Next
                                        </button>
                                    </>
                                )}
                                <button
                                    type="button"
                                    className="ed-lightbox-btn"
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

