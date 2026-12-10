"use client";

import React, { useState, useEffect } from 'react';
import type { TravelItineraryOutput } from '@/ai/flows/generate-travel-itinerary';
import type { HotelInfo, FlightInfo, CabInfo, BusInfo } from '@/components/hotel-flight-editor';
import { DEFAULT_CURRENCY } from '@/types/pricing';
import { getCurrencySymbol, formatCurrency } from '@/lib/utils/currency';
import { getAgentInfo, getTotalBudget, getCoverImage, getDayImage, formatTitleCase, formatDistance, formatDate, renderFormattedText, renderActivityText } from '../utils';
import { getThematicBackground, glassStyles } from '../styles';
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
import { PdfPhoneIcon, PdfMailIcon, PdfGlobeIcon, PdfCheckIcon } from '../pdf-icons';
import { resolveAgencyBankDetails, PdfBankPaymentCards } from '../bank-details';

export type ThemeProps = {
    itinerary: TravelItineraryOutput;
    title: string;
    clientName?: string;
    agencySettings?: any;
    agent: ReturnType<typeof getAgentInfo>;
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

const parseList = (text?: any): string[] => {
    if (!text) return [];
    if (Array.isArray(text)) {
        return text.map(s => String(s).trim().replace(/^[-•◆✓✕]\s*/, '')).filter(s => s.length > 0 && s !== '-');
    }
    if (typeof text !== 'string') return [String(text)];
    return text.split('\n').map(s => s.trim().replace(/^[-•◆✓✕]\s*/, '')).filter(s => s.length > 0 && s !== '-');
};

function hexToRgb(hex: string): string {
    const s = hex.replace('#', '');
    if (s.length === 3) {
        return `${parseInt(s[0] + s[0], 16)}, ${parseInt(s[1] + s[1], 16)}, ${parseInt(s[2] + s[2], 16)}`;
    }
    if (s.length === 6) {
        return `${parseInt(s.substring(0, 2), 16)}, ${parseInt(s.substring(2, 4), 16)}, ${parseInt(s.substring(4, 6), 16)}`;
    }
    return "168, 85, 247";
}

const CONTENT_PADDING_X = "50px";
const TIMELINE_COL_WIDTH = 82;
const TIMELINE_GAP = 24;

export const ClassicTheme = ({
    itinerary, title, clientName, agencySettings, agent, hotels = [], flights = [], cabs = [], buses = [], pricing, baseCost = 0, finalTotal = 0, showTimestamps = true, inclusions, exclusions, termsAndConditions, cancellationPolicy, paymentMethods, daySummaries, aboutPlace, isHtmlEditor = false
}: ThemeProps) => {
    const accent = agent.primaryColor || "#a855f7";
    const rgbAccent = hexToRgb(accent);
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

    const tagline = agent.tagline || agencySettings?.tagline || agencySettings?.brand_tagline || (isHtmlEditor ? '' : "Your custom travel blueprint, prepared by experts.");

    return (
        <div className="classic-wrap" style={{ fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif", backgroundColor: "#f8fafc", backgroundImage: `url("${getThematicBackground(itinerary, 'classic', agent.primaryColor)}")`, backgroundRepeat: "repeat", color: "#1e293b", width: "100%" }}>
            <style>
                {`
                .classic-wrap *, .classic-wrap *::before, .classic-wrap *::after { box-sizing: border-box; }

                .classic-wrap .table-wrap {
                    overflow-x: auto;
                    border-radius: 12px;
                    border: 1px solid #e2e8f0;
                    background: white;
                    margin-bottom: 20px;
                }
                .classic-wrap table { width: 100%; border-collapse: collapse; table-layout: fixed; display: table !important; }
                .classic-wrap thead { background: rgba(15,23,42,0.03); border-bottom: 1px solid #e2e8f0; display: table-header-group !important; }
                .classic-wrap tbody { display: table-row-group !important; }
                .classic-wrap tr { display: table-row !important; }
                .classic-wrap th {
                    padding: 16px 24px;
                    font-size: 12px;
                    color: #64748b;
                    text-transform: uppercase;
                    letter-spacing: 1px;
                    font-weight: 800;
                    border-bottom: 1px solid #e2e8f0;
                    text-align: left;
                    display: table-cell !important;
                }
                .classic-wrap th:last-child { text-align: right; }
                .classic-wrap th:nth-child(2), .classic-wrap th:nth-child(3) { text-align: center; }
                .classic-wrap td {
                    padding: 20px 24px;
                    font-size: 15px;
                    color: #334155;
                    font-weight: 500;
                    border-bottom: 1px solid #e2e8f0;
                    vertical-align: middle;
                    display: table-cell !important;
                }
                .classic-wrap tbody tr:last-child td { border-bottom: none; }
                .classic-wrap td:first-child { font-weight: 700; color: #0f172a; text-align: left; }
                .classic-wrap td:nth-child(2), .classic-wrap td:nth-child(3) { text-align: center; color: #475569; }
                .classic-wrap td:last-child { text-align: right; font-family: var(--font-mono); font-weight: 700; color: #0f172a; }

                .classic-wrap .invoice-table th:nth-child(1) { width: 55%; }
                .classic-wrap .invoice-table th:nth-child(2) { width: 10%; }
                .classic-wrap .invoice-table th:nth-child(3) { width: 15%; }
                .classic-wrap .invoice-table th:nth-child(4) { width: 20%; }

                .classic-wrap .payment-table th:nth-child(1) { width: 40%; }
                .classic-wrap .payment-table th:nth-child(2) { width: 20%; }
                .classic-wrap .payment-table th:nth-child(3) { width: 20%; }
                .classic-wrap .payment-table th:nth-child(4) { width: 20%; }

                .classic-wrap .cl-card {
                    background: rgba(255, 255, 255, 0.85);
                    border: 1px solid #e2e8f0;
                    border-radius: 16px;
                    box-shadow: 0 4px 20px -2px rgba(0, 0, 0, 0.05);
                    page-break-inside: avoid;
                }
                .classic-wrap .cl-inset {
                    background: rgba(15, 23, 42, 0.03);
                    border: 1px solid #e2e8f0;
                    border-radius: 10px;
                }
                .classic-wrap .cl-mono {
                    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, var(--font-mono), monospace;
                    font-variant-numeric: tabular-nums;
                }
                .classic-wrap .cl-stays-grid {
                    display: grid;
                    gap: 20px;
                    align-items: stretch;
                }
                .classic-wrap .cl-stays-grid.cols-1 { grid-template-columns: 1fr; }
                .classic-wrap .cl-stays-grid.cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
                .classic-wrap .cl-stays-grid.cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
                .classic-wrap .cl-bento-grid {
                    display: grid;
                    gap: 4px;
                    height: 156px;
                    border-radius: 10px;
                    overflow: hidden;
                    background: #e2e8f0;
                }
                .classic-wrap .cl-bento-grid.bento-1 { grid-template-columns: 1fr; grid-template-rows: 1fr; }
                .classic-wrap .cl-bento-grid.bento-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); grid-template-rows: 1fr; }
                .classic-wrap .cl-bento-grid.bento-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); grid-template-rows: repeat(2, minmax(0, 1fr)); }
                .classic-wrap .cl-bento-cell {
                    position: relative;
                    overflow: hidden;
                    width: 100%;
                    height: 100%;
                }
                .classic-wrap .cl-bento-cell.span-2-2 {
                    grid-column: span 2 / span 2;
                    grid-row: span 2 / span 2;
                }
                .classic-wrap .cl-bento-btn {
                    border: 0;
                    padding: 0;
                    background: transparent;
                    cursor: pointer;
                    display: block;
                }
                .classic-wrap .cl-bento-cell img {
                    width: 100%;
                    height: 100%;
                    object-fit: cover;
                    display: block;
                }
                .classic-wrap .cl-transit-grid {
                    display: grid;
                    grid-template-columns: repeat(2, minmax(0, 1fr));
                    gap: 18px;
                    align-items: stretch;
                }
                .classic-wrap .cl-lightbox {
                    position: fixed;
                    inset: 0;
                    z-index: 9999;
                    background: rgba(15, 23, 42, 0.88);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    padding: 24px;
                }
                .classic-wrap .cl-lightbox-inner {
                    max-width: 880px;
                    width: 100%;
                    background: #0f172a;
                    border: 1px solid rgba(255, 255, 255, 0.16);
                    border-radius: 16px;
                    overflow: hidden;
                }
                .classic-wrap .cl-lightbox-img {
                    width: 100%;
                    max-height: 75vh;
                    object-fit: contain;
                    display: block;
                    background: #020617;
                }
                .classic-wrap .cl-lightbox-bar {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 12px;
                    padding: 12px 16px;
                    color: #f8fafc;
                    font-size: 12px;
                }
                .classic-wrap .cl-lightbox-btn {
                    background: rgba(255, 255, 255, 0.14);
                    border: none;
                    color: #ffffff;
                    border-radius: 8px;
                    padding: 6px 12px;
                    font-size: 11px;
                    font-weight: 600;
                    cursor: pointer;
                    display: inline-flex;
                    align-items: center;
                    gap: 4px;
                }
                @media (max-width: 639px) {
                    .classic-wrap .cl-stays-grid.cols-2,
                    .classic-wrap .cl-stays-grid.cols-3,
                    .classic-wrap .cl-transit-grid {
                        grid-template-columns: 1fr;
                    }
                }
                `}
            </style>
            {/* Hero — cover section */}
            <div data-pdf-section="cover" style={{ paddingBottom: "10px" }}>
                <div style={{ position: "relative", height: "320px", overflow: "hidden", marginBottom: "35px", borderRadius: "0 0 24px 24px", background: `linear-gradient(135deg, rgba(${rgbAccent}, 0.95), rgba(15, 23, 42, 0.95))` }}>
                    {getCoverImage(itinerary) ? (
                        <img src={getCoverImage(itinerary)} alt="" style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", objectFit: "cover" }} crossOrigin="anonymous" />
                    ) : null}
                    <div style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, background: `linear-gradient(135deg, rgba(${rgbAccent}, 0.85), rgba(15, 23, 42, 0.8))` }} />
                    {/* Agency brand lockup — top right */}
                    {(agent.logoUrl || agent.companyName) && (
                        <div style={{ position: "absolute", top: "22px", right: "30px", zIndex: 10 }}>
                            <AgencyLogoPlaque
                                theme="classic"
                                logoUrl={agent.logoUrl}
                                companyName={agent.companyName}
                                accentColor={accent}
                                showName={Boolean(agent.companyName)}
                                maxHeight={32}
                                maxWidth={104}
                                monogramSize={28}
                                padding="7px 14px"
                            />
                        </div>
                    )}
                    <div style={{ position: "absolute", bottom: "45px", left: 0, right: 0, width: "100%", padding: `0 ${CONTENT_PADDING_X}`, boxSizing: "border-box", zIndex: 1, color: "white", textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center" }}>
                        <h1 data-field="itinerary.title" style={{ fontSize: "44px", fontWeight: 900, margin: "0 auto 10px auto", textShadow: "0 4px 12px rgba(0,0,0,0.35)", fontFamily: "'Outfit', sans-serif", letterSpacing: "-1.5px", lineHeight: "1.08", textAlign: "center" }}>{title}</h1>
                        <p style={{ fontSize: "16px", opacity: 0.9, margin: "0 auto", fontWeight: 500, letterSpacing: "0.2px", textAlign: "center" }}>{tagline}</p>
                    </div>
                </div>

                <div style={{ padding: `0 ${CONTENT_PADDING_X}`, background: "rgba(248,250,252,0.18)" }}>
                    {/* Header info row: Client & Agent details */}
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "24px", borderBottom: "1px solid #e2e8f0", paddingBottom: "30px", marginBottom: "35px" }}>
                        {/* Client details */}
                        {clientName ? (
                            <div style={{ flex: "1 1 280px", minWidth: "220px", display: "flex", flexDirection: "column", gap: "4px" }}>
                                <span style={{ fontSize: "11px", color: agent.primaryColor || "#a855f7", textTransform: "uppercase", letterSpacing: "1.5px", fontWeight: 800, marginBottom: "2px" }}>Prepared For</span>
                                <h2 style={{ fontSize: "22px", margin: 0, color: "#0f172a", fontWeight: 800, letterSpacing: "-0.5px" }}>{clientName}</h2>
                                <p style={{ color: "#64748b", fontSize: "13px", margin: "4px 0 0 0", fontWeight: 600 }}>
                                    {adultPax} Adult{adultPax !== 1 ? 's' : ''}
                                    {childPax > 0 ? `, ${childPax} Child${childPax !== 1 ? 'ren' : ''}` : ''}
                                    {infantPax > 0 ? `, ${infantPax} Infant${infantPax !== 1 ? 's' : ''}` : ''}
                                </p>
                            </div>
                        ) : null}

                        {/* Agency details */}
                        {(agent.companyName || agent.agentName || agent.agentPhone || agent.agentEmail || agent.agentWebsite) ? (
                            <div style={{ flex: "1 1 280px", minWidth: "200px", textAlign: clientName ? "right" : "left", display: "flex", flexDirection: "column", alignItems: clientName ? "flex-end" : "flex-start", gap: "4px" }}>
                                <span style={{ fontSize: "11px", color: "#64748b", textTransform: "uppercase", letterSpacing: "1.5px", fontWeight: 800, marginBottom: "2px" }}>Prepared By</span>
                                {agent.companyName && <h2 data-field="agency.companyName" style={{ fontSize: "20px", margin: 0, color: "#0f172a", fontWeight: 800, letterSpacing: "-0.5px" }}>{agent.companyName}</h2>}
                                {agent.agentName && <p data-field="agency.agentName" style={{ color: agent.primaryColor || "#a855f7", fontSize: "13.5px", margin: "2px 0 4px 0", fontWeight: 700 }}>{agent.agentName}</p>}
                                {agent.agentPhone && <p data-field="agency.phone" style={{ color: "#64748b", fontSize: "12px", margin: "1px 0" }}>{agent.agentPhone}</p>}
                                {agent.agentEmail && <p data-field="agency.email" style={{ color: "#64748b", fontSize: "12px", margin: "1px 0" }}>{agent.agentEmail}</p>}
                                {agent.agentWebsite && <p data-field="agency.website" style={{ color: agent.primaryColor || "#a855f7", fontSize: "12.5px", margin: "4px 0 0 0", fontWeight: 600, textDecoration: "underline" }}>{agent.agentWebsite}</p>}
                            </div>
                        ) : null}
                    </div>

                    {/* Stat cards */}
                    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "stretch", gap: "20px", marginBottom: "40px" }}>
                        <div style={{ ...glassStyles, flex: "1 1 180px", borderRadius: "16px", padding: "20px 24px", borderLeft: "4px solid #3b82f6", boxShadow: "0 4px 20px -2px rgba(0,0,0,0.05)" }}>
                            <h3 style={{ margin: "0 0 6px 0", fontSize: "11px", color: "#64748b", textTransform: "uppercase", letterSpacing: "1.5px", fontWeight: 800 }}>Duration</h3>
                            <p style={{ margin: 0, fontSize: "20px", fontWeight: 900, color: "#0f172a", fontFamily: "'Outfit', sans-serif" }}>{itinerary.itinerary?.length || 0} Days</p>
                        </div>
                        <div style={{ ...glassStyles, flex: "1 1 180px", borderRadius: "16px", padding: "20px 24px", borderLeft: `4px solid ${accent}`, boxShadow: "0 4px 20px -2px rgba(0,0,0,0.05)" }}>
                            <h3 style={{ margin: "0 0 6px 0", fontSize: "11px", color: "#64748b", textTransform: "uppercase", letterSpacing: "1.5px", fontWeight: 800 }}>Travelers</h3>
                            <p style={{ margin: 0, fontSize: "18px", fontWeight: 900, color: "#0f172a", fontFamily: "'Outfit', sans-serif" }}>
                                {adultPax} {adultPax === 1 ? 'Adult' : 'Adults'}{childPax > 0 ? `, ${childPax} ${childPax === 1 ? 'Child' : 'Children'}` : ''}{infantPax > 0 ? `, ${infantPax} ${infantPax === 1 ? 'Infant' : 'Infants'}` : ''}
                            </p>
                        </div>
                        <div style={{ ...glassStyles, flex: "1 1 180px", borderRadius: "16px", padding: "20px 24px", borderLeft: "4px solid #ec4899", boxShadow: "0 4px 20px -2px rgba(0,0,0,0.05)" }}>
                            <h3 style={{ margin: "0 0 6px 0", fontSize: "11px", color: "#64748b", textTransform: "uppercase", letterSpacing: "1.5px", fontWeight: 800 }}>Total Budget</h3>
                            <p style={{ margin: 0, fontSize: "20px", fontWeight: 900, color: "#0f172a", fontFamily: "'Outfit', sans-serif" }}>{formatCurrency(finalTotal || getTotalBudget(itinerary), (itinerary as any).pricing?.currency || DEFAULT_CURRENCY)}</p>
                        </div>
                    </div>
                </div>{/* end cover section */}
            </div>

            {/* About The Destination */}
            {aboutPlace && (
                <div data-pdf-section="about" style={{ padding: `20px ${CONTENT_PADDING_X} 45px ${CONTENT_PADDING_X}` }}>
                    <div style={{ ...glassStyles, borderRadius: "24px", padding: "40px", display: "flex", gap: "40px", alignItems: "stretch", boxShadow: "0 10px 30px -10px rgba(0,0,0,0.05)", borderLeft: `6px solid ${agent.primaryColor}` }}>
                        {Array.isArray(itinerary.itinerary) && itinerary.itinerary.length > 0 && getDayImage(itinerary.itinerary[0]) ? (
                            <div style={{ flex: "0 0 320px", borderRadius: "16px", overflow: "hidden", position: "relative" }}>
                                <img src={getDayImage(itinerary.itinerary[0])} alt="Destination" style={{ width: "100%", height: "100%", objectFit: "cover", position: "absolute", top: 0, left: 0 }} crossOrigin="anonymous" />
                            </div>
                        ) : null}
                        <div style={{ flex: 1 }}>
                            <h3 style={{ margin: "0 0 16px 0", fontSize: "14px", color: agent.primaryColor, textTransform: "uppercase", letterSpacing: "1px", fontWeight: 800 }}>About The Destination</h3>
                            <h2 data-field="aboutPlace.title" style={{ margin: "0 0 20px 0", fontSize: "28px", color: "#0f172a", fontFamily: "'Outfit', sans-serif", fontWeight: 800, letterSpacing: "-0.5px" }}>{aboutPlace.title}</h2>
                            <div data-field="aboutPlace.description" style={{ margin: "0 0 24px 0", color: "#475569", fontSize: "15px", lineHeight: "1.7" }}>{renderFormattedText(aboutPlace.description)}</div>
                            
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
                                {(aboutPlace.highlights || []).map((hl: string, i: number) => (
                                    <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: "12px" }}>
                                        <div style={{ flexShrink: 0, width: "20px", height: "20px", borderRadius: "50%", background: `rgba(${rgbAccent}, 0.1)`, display: "flex", alignItems: "center", justifyContent: "center", color: agent.primaryColor, marginTop: "2px" }}><PdfCheckIcon size={11} color={agent.primaryColor} /></div>
                                        <span data-field={`aboutPlace.highlights[${i}]`} style={{ fontSize: "14px", color: "#334155", fontWeight: 500, lineHeight: "1.5" }}>{renderFormattedText(hl)}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            <PdfDaywiseIndex itinerary={itinerary} accentColor={agent.primaryColor} theme="classic" daySummaries={daySummaries} />

            {/* Daily itineraries */}
            <div style={{ padding: `45px ${CONTENT_PADDING_X} 45px ${CONTENT_PADDING_X}` }}>
                {Array.isArray(itinerary.itinerary) && itinerary.itinerary.map((day, index) => {
                    const dayImg = getDayImage(day);
                    return (
                    <div key={index} data-pdf-section={`day-${index}`} style={{ marginBottom: "35px", display: "block" }}>

                        {/* Photo + header block */}
                        <div style={{ display: "block", border: "1px solid #e2e8f0", borderBottom: "none", borderRadius: "20px 20px 0 0", overflow: "hidden" }}>
                            {dayImg ? (
                                <div style={{ height: "200px", display: "block", position: "relative" }}>
                                    <img src={dayImg} alt={formatTitleCase(day.areaFocus)} style={{ width: "100%", height: "200px", objectFit: "cover", display: "block" }} crossOrigin="anonymous" />
                                    <div style={{ position: "absolute", inset: 0, background: "linear-gradient(to top, rgba(0,0,0,0.1), transparent)" }} />
                                </div>
                            ) : null}
                            <div style={{ background: `linear-gradient(135deg, ${agent.primaryColor || "#a855f7"} 0%, #ec4899 100%)`, padding: "20px 30px", color: "white" }}>
                                <span style={{ fontSize: "12px", opacity: 0.95, textTransform: "uppercase", letterSpacing: "2px", fontWeight: 800 }}>Day {index + 1} • {formatDate(day.date)}</span>
                                <h3 data-field={`days[${index}].location`} style={{ margin: "5px 0 0 0", fontSize: "24px", fontWeight: 900, letterSpacing: "-0.5px", fontFamily: "'Outfit', sans-serif" }}>{formatTitleCase(day.areaFocus)}</h3>
                                {((day as any).stayCity || (day as any).meals) && (
                                    <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", marginTop: "10px", fontSize: "11px", fontWeight: 600 }}>
                                        {(day as any).stayCity && <span style={{ background: "rgba(255,255,255,0.22)", padding: "3px 8px", borderRadius: "5px" }}>🏨 Stay: {(day as any).stayCity}</span>}
                                        {(day as any).meals && <span style={{ background: "rgba(255,255,255,0.22)", padding: "3px 8px", borderRadius: "5px" }}>🍽️ Meals: {(day as any).meals}</span>}
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Timeline steps */}
                        <div style={{ ...glassStyles, borderRadius: "0 0 20px 20px", padding: "30px 35px", border: "1px solid rgba(148,163,184,0.18)", borderTop: "none", position: "relative", background: "rgba(255,255,255,0.58)" }}>
                            {Array.isArray(day.timeline) && day.timeline.map((step, si) => (
                                <div key={si} style={{ display: "flex", alignItems: "flex-start", gap: `${TIMELINE_GAP}px`, marginBottom: si === day.timeline.length - 1 ? "0" : "20px", position: "relative" }}>
                                    {si < day.timeline.length - 1 && (
                                        <div style={{
                                            position: "absolute",
                                            left: showTimestamps !== false ? `${TIMELINE_COL_WIDTH / 2 - 1}px` : `${24 / 2 - 1}px`,
                                            top: showTimestamps !== false ? "28px" : "16px",
                                            bottom: showTimestamps !== false ? "-20px" : "-26px",
                                            width: "2px",
                                            background: "#cbd5e1",
                                            zIndex: 0,
                                        }} />
                                    )}
                                    {showTimestamps !== false ? (
                                        <div style={{
                                            position: "relative",
                                            width: `${TIMELINE_COL_WIDTH}px`,
                                            height: "28px",
                                            flexShrink: 0,
                                            background: "#ffffff",
                                            border: `2px solid ${agent.primaryColor || "#a855f7"}`,
                                            borderRadius: "30px",
                                            boxShadow: "0 2px 8px rgba(0,0,0,0.04)",
                                            boxSizing: "border-box",
                                            zIndex: 1,
                                        }}>
                                            <span style={{
                                                position: "absolute",
                                                top: "50%",
                                                left: "50%",
                                                transform: "translate(-50%, -50%)",
                                                fontWeight: 800,
                                                color: agent.primaryColor || "#a855f7",
                                                fontSize: "11px",
                                                lineHeight: 1,
                                                whiteSpace: "nowrap",
                                                textAlign: "center",
                                            }}>
                                                {step.time}
                                            </span>
                                        </div>
                                    ) : (
                                        <div style={{ width: "24px", flexShrink: 0, display: "flex", justifyContent: "center", paddingTop: "10px" }}>
                                            <span style={{
                                                width: "10px",
                                                height: "10px",
                                                borderRadius: "50%",
                                                background: `linear-gradient(135deg, ${agent.primaryColor || "#a855f7"}, #ec4899)`,
                                                flexShrink: 0,
                                                boxShadow: "0 0 0 4px rgba(236,72,153,0.15)",
                                                zIndex: 1,
                                                display: "block",
                                            }} />
                                        </div>
                                    )}
                                    <div data-field={`days[${index}].activities[${si}]`} style={{ margin: 0, paddingTop: showTimestamps !== false ? "4px" : "0", fontSize: "14px", lineHeight: "1.75", color: "#334155", flex: 1, minWidth: 0, wordBreak: "break-word", fontWeight: 500 }}>
                                        {renderActivityText(step.details)}
                                    </div>

                                </div>
                            ))}
                            {(day as any).dailyStats?.totalCost && (
                                <div style={{ marginTop: "24px", paddingTop: "20px", borderTop: "1px solid #e2e8f0", display: "flex", gap: "20px", fontSize: "13px", color: "#64748b", fontWeight: 700 }}>
                                    <div style={{ background: "rgba(15, 23, 42, 0.04)", padding: "6px 16px", borderRadius: "8px", display: "inline-flex", alignItems: "center" }}>
                                        Day Cost: {formatCurrency((day as any).dailyStats?.totalCost, (itinerary as any).pricing?.currency || DEFAULT_CURRENCY)}
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                ); })}
            </div>

            {/* Travel & Logistics */}
            {(hasHotels || hasTransit) && (
                <div data-pdf-section="accommodations" style={{ padding: `20px ${CONTENT_PADDING_X} 45px ${CONTENT_PADDING_X}` }}>
                    <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", flexWrap: "wrap", gap: "12px", marginBottom: "24px" }}>
                        <div>
                            <span style={{ fontSize: "11px", color: accent, textTransform: "uppercase", letterSpacing: "1.6px", fontWeight: 800, display: "block", marginBottom: "4px" }}>Accommodations &amp; Transit</span>
                            <h2 style={{ margin: 0, fontSize: "28px", color: "#0f172a", fontFamily: "'Outfit', sans-serif", fontWeight: 800, letterSpacing: "-0.5px" }}>Travel &amp; Logistics</h2>
                        </div>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", fontSize: "12px", fontWeight: 700, color: "#475569" }}>
                            {hasHotels && (
                                <span style={{ background: "rgba(255,255,255,0.8)", border: "1px solid #e2e8f0", borderRadius: "9999px", padding: "6px 14px" }}>
                                    {groupedHotels.length} {groupedHotels.length === 1 ? 'Property' : 'Properties'}{totalHotelNights > 0 ? ` • ${totalHotelNights} ${totalHotelNights === 1 ? 'Night' : 'Nights'}` : ''}
                                </span>
                            )}
                            {hasTransit && (
                                <span style={{ background: "rgba(255,255,255,0.8)", border: "1px solid #e2e8f0", borderRadius: "9999px", padding: "6px 14px" }}>
                                    {transitCount} {transitCount === 1 ? 'Transfer' : 'Transfers'}
                                </span>
                            )}
                        </div>
                    </div>

                    {hasHotels && (
                        <div style={{ marginBottom: hasTransit ? "28px" : "0" }}>
                            <div className={`cl-stays-grid cols-${Math.min(3, Math.max(1, groupedHotels.length))}`}>
                                {groupedHotels.map((h, i) => {
                                    const validImages = extractHotelImageUrls(h);
                                    const visibleImages = validImages.slice(0, 3);
                                    const photoCount = validImages.length;
                                    const hasPhotos = visibleImages.length > 0;
                                    const layoutClass = photoCount >= 3 ? 'bento-3' : photoCount === 2 ? 'bento-2' : 'bento-1';
                                    const stayDays = Array.from(new Set((h.stays || []).map((s) => s.dayIndex).filter((d) => d >= 0))).sort((a, b) => a - b);
                                    const stayNights = sumStayNights(h.stays, h.nights);
                                    const dayLabel = formatDaySpan(stayDays);
                                    const stayChip = [dayLabel, stayNights > 0 ? `${stayNights} ${stayNights === 1 ? 'Night' : 'Nights'}` : ''].filter(Boolean).join(' • ');

                                    return (
                                        <article key={`hotel-${h.id || i}`} className="cl-card" style={{ padding: "18px", display: "flex", flexDirection: "column", justifyContent: "space-between", gap: "14px", borderTop: `3px solid ${accent}` }}>
                                            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                                                {(stayChip || h.address) && (
                                                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", flexWrap: "wrap" }}>
                                                        {stayChip ? <span style={{ fontSize: "10.5px", fontWeight: 800, textTransform: "uppercase", letterSpacing: "1px", color: accent }}>{stayChip}</span> : <span />}
                                                        {h.address && <span style={{ fontSize: "11px", color: "#64748b", fontWeight: 600 }}>{h.address}</span>}
                                                    </div>
                                                )}

                                                {hasPhotos && (
                                                    <div className={`cl-bento-grid ${layoutClass}`}>
                                                        {visibleImages.map((src, imgIdx) => {
                                                            const spanClass = photoCount >= 3
                                                                ? (imgIdx === 0 ? 'cl-bento-cell span-2-2' : 'cl-bento-cell')
                                                                : 'cl-bento-cell';
                                                            return isHtmlEditor ? (
                                                                <button
                                                                    key={imgIdx}
                                                                    type="button"
                                                                    className={`${spanClass} cl-bento-btn`}
                                                                    onClick={() => setLightbox({ images: validImages, index: imgIdx, title: h.name || '' })}
                                                                    aria-label={`View ${h.name || 'property'} photo ${imgIdx + 1}`}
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
                                                )}

                                                <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                                                    {!hasPhotos && (
                                                        <span style={{ width: "36px", height: "36px", borderRadius: "10px", background: `rgba(${rgbAccent}, 0.12)`, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                                                            <StitchIcon name="hotel" size={18} color={accent} />
                                                        </span>
                                                    )}
                                                    <h4 style={{ margin: 0, fontSize: "17px", color: "#0f172a", fontWeight: 800 }}>{h.name}</h4>
                                                    {typeof h.starRating === 'number' && h.starRating > 0 && (
                                                        <span style={{ fontSize: "11px", color: "#d97706", letterSpacing: "1px" }} aria-label={`${h.starRating} stars`}>
                                                            {'★'.repeat(Math.min(5, Math.round(h.starRating)))}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>

                                            {(h.checkIn || h.checkOut || h.bookingRef) && (
                                                <div className="cl-inset" style={{ padding: "12px 14px", display: "flex", flexDirection: "column", gap: "6px", fontSize: "12.5px" }}>
                                                    {h.checkIn && <div style={{ display: "flex", justifyContent: "space-between", gap: "8px" }}><span style={{ color: "#64748b", fontWeight: 600 }}>Check-in</span><span className="cl-mono" style={{ fontWeight: 700, color: "#0f172a" }}>{h.checkIn}</span></div>}
                                                    {h.checkOut && <div style={{ display: "flex", justifyContent: "space-between", gap: "8px" }}><span style={{ color: "#64748b", fontWeight: 600 }}>Check-out</span><span className="cl-mono" style={{ fontWeight: 700, color: "#0f172a" }}>{h.checkOut}</span></div>}
                                                    {h.bookingRef && <div style={{ display: "flex", justifyContent: "space-between", gap: "8px", paddingTop: (h.checkIn || h.checkOut) ? "6px" : 0, borderTop: (h.checkIn || h.checkOut) ? "1px solid #e2e8f0" : "none" }}><span style={{ color: "#64748b", fontWeight: 600 }}>Booking Ref</span><span className="cl-mono" style={{ fontWeight: 700, color: "#0f172a" }}>{h.bookingRef}</span></div>}
                                                </div>
                                            )}
                                        </article>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {hasTransit && (
                        <div className="cl-transit-grid">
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
                                const leg1Title = [f.airline, f.flightNumber].filter(Boolean).join(' ');
                                const leg2Title = [f.connectingAirline, f.connectingFlightNumber].filter(Boolean).join(' ');
                                const pnrFooter = [f.pnr, isConnecting && f.connectingPnr && f.connectingPnr !== f.pnr ? f.connectingPnr : ''].filter(Boolean).join(' / ');
                                const terminalFooter = [f.terminal, isConnecting ? f.connectingTerminal : ''].filter(Boolean).join(' • ');

                                return (
                                    <article key={`flight-${f.id || idx}`} className="cl-card" style={{ padding: "18px", display: "flex", flexDirection: "column", justifyContent: "space-between", gap: "12px" }}>
                                        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "10px" }}>
                                            <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
                                                <span style={{ width: "36px", height: "36px", borderRadius: "10px", background: `rgba(${rgbAccent}, 0.12)`, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                                                    <StitchIcon name={isReturn ? 'flight_land' : 'flight_takeoff'} size={18} color={accent} />
                                                </span>
                                                <div style={{ minWidth: 0 }}>
                                                    <span style={{ display: "block", fontSize: "10.5px", fontWeight: 800, textTransform: "uppercase", letterSpacing: "1px", color: accent }}>Flight{fDayLabel ? ` • ${fDayLabel}` : ''}</span>
                                                    {leg1Title && <h4 style={{ margin: "2px 0 0 0", fontSize: "16px", color: "#0f172a", fontWeight: 800 }}>{leg1Title}</h4>}
                                                </div>
                                            </div>
                                            <span style={{ fontSize: "10.5px", fontWeight: 700, padding: "3px 10px", borderRadius: "9999px", background: "#f1f5f9", color: "#334155", whiteSpace: "nowrap" }}>
                                                {isConnecting ? 'Connecting' : 'Direct'}
                                            </span>
                                        </div>

                                        {(fromParsed.code || toParsed.code || f.departure || f.arrival || f.layover || (isConnecting && (cFromParsed.code || cToParsed.code))) && (
                                            <div className="cl-inset" style={{ padding: "12px 14px", display: "flex", flexDirection: "column", gap: "8px" }}>
                                                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
                                                    <div>
                                                        {fromParsed.code && <span style={{ display: "block", fontSize: "17px", fontWeight: 800, color: "#0f172a" }}>{fromParsed.code}</span>}
                                                        {f.departure && <span className="cl-mono" style={{ display: "block", fontSize: "11.5px", color: "#475569" }}>{f.departure}</span>}
                                                    </div>
                                                    <div style={{ textAlign: "center", flexShrink: 0 }}>
                                                        {leg1Dur && <span style={{ display: "block", fontSize: "10px", fontWeight: 700, color: "#64748b", marginBottom: "2px" }}>{leg1Dur.formatted}</span>}
                                                        <span style={{ display: "block", width: "54px", height: "2px", background: accent, margin: "0 auto" }} />
                                                    </div>
                                                    <div style={{ textAlign: "right" }}>
                                                        {toParsed.code && <span style={{ display: "block", fontSize: "17px", fontWeight: 800, color: "#0f172a" }}>{toParsed.code}</span>}
                                                        {f.arrival && <span className="cl-mono" style={{ display: "block", fontSize: "11.5px", color: "#475569" }}>{f.arrival}</span>}
                                                    </div>
                                                </div>
                                                {f.layover && (
                                                    <div style={{ paddingTop: "6px", borderTop: "1px dashed #cbd5e1", display: "flex", alignItems: "center", gap: "6px", fontSize: "11px", fontWeight: 700, color: "#b45309" }}>
                                                        <StitchIcon name="schedule" size={12} color="#b45309" />
                                                        <span>Layover: {f.layover}</span>
                                                    </div>
                                                )}
                                                {isConnecting && (cFromParsed.code || cToParsed.code || f.connectingDeparture || f.connectingArrival || leg2Title) && (
                                                    <div style={{ paddingTop: "8px", borderTop: "1px dashed #cbd5e1", display: "flex", flexDirection: "column", gap: "6px" }}>
                                                        {leg2Title && <span style={{ fontSize: "12px", fontWeight: 700, color: "#0f172a" }}>{leg2Title}</span>}
                                                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
                                                            <div>
                                                                {cFromParsed.code && <span style={{ display: "block", fontSize: "15px", fontWeight: 800, color: "#0f172a" }}>{cFromParsed.code}</span>}
                                                                {f.connectingDeparture && <span className="cl-mono" style={{ display: "block", fontSize: "11px", color: "#475569" }}>{f.connectingDeparture}</span>}
                                                            </div>
                                                            <div style={{ textAlign: "center", flexShrink: 0 }}>
                                                                {leg2Dur && <span style={{ display: "block", fontSize: "10px", fontWeight: 700, color: "#64748b", marginBottom: "2px" }}>{leg2Dur.formatted}</span>}
                                                                <span style={{ display: "block", width: "44px", height: "2px", background: accent, margin: "0 auto" }} />
                                                            </div>
                                                            <div style={{ textAlign: "right" }}>
                                                                {cToParsed.code && <span style={{ display: "block", fontSize: "15px", fontWeight: 800, color: "#0f172a" }}>{cToParsed.code}</span>}
                                                                {f.connectingArrival && <span className="cl-mono" style={{ display: "block", fontSize: "11px", color: "#475569" }}>{f.connectingArrival}</span>}
                                                            </div>
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        )}

                                        {(terminalFooter || pnrFooter) && (
                                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", fontSize: "11.5px", paddingTop: "8px", borderTop: "1px solid #e2e8f0" }}>
                                                {terminalFooter ? <span style={{ color: "#64748b", fontWeight: 600 }}>{terminalFooter}</span> : <span />}
                                                {pnrFooter && <span className="cl-mono" style={{ fontWeight: 700, color: "#0f172a" }}>PNR: {pnrFooter}</span>}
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
                                    <article key={`cab-${c.id || idx}`} className="cl-card" style={{ padding: "18px", display: "flex", flexDirection: "column", justifyContent: "space-between", gap: "12px" }}>
                                        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "10px" }}>
                                            <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
                                                <span style={{ width: "36px", height: "36px", borderRadius: "10px", background: `rgba(${rgbAccent}, 0.12)`, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                                                    <StitchIcon name="directions_car" size={18} color={accent} />
                                                </span>
                                                <div style={{ minWidth: 0 }}>
                                                    <span style={{ display: "block", fontSize: "10.5px", fontWeight: 800, textTransform: "uppercase", letterSpacing: "1px", color: accent }}>Cab{cDayLabel ? ` • ${cDayLabel}` : ''}</span>
                                                    {c.vehicleType && <h4 style={{ margin: "2px 0 0 0", fontSize: "16px", color: "#0f172a", fontWeight: 800 }}>{c.vehicleType}</h4>}
                                                </div>
                                            </div>
                                            {c.pickupTime && <span className="cl-mono" style={{ fontSize: "11px", fontWeight: 700, padding: "3px 10px", borderRadius: "9999px", background: "#f1f5f9", color: "#334155" }}>{c.pickupTime}</span>}
                                        </div>
                                        {c.route && (
                                            <div className="cl-inset" style={{ padding: "12px 14px" }}>
                                                <span style={{ display: "block", fontSize: "10px", fontWeight: 800, textTransform: "uppercase", letterSpacing: "1px", color: "#64748b", marginBottom: "4px" }}>Covered Route</span>
                                                <p style={{ margin: 0, fontSize: "13px", fontWeight: 600, color: "#0f172a", lineHeight: 1.5 }}>{c.route}</p>
                                            </div>
                                        )}
                                        {(driverFooter || c.bookingRef) && (
                                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", fontSize: "11.5px", paddingTop: "8px", borderTop: "1px solid #e2e8f0" }}>
                                                {driverFooter ? <span style={{ color: "#64748b", fontWeight: 600 }}>{driverFooter}</span> : <span />}
                                                {c.bookingRef && <span className="cl-mono" style={{ fontWeight: 700, color: "#0f172a" }}>REF: {c.bookingRef}</span>}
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
                                    <article key={`bus-${b.id || idx}`} className="cl-card" style={{ padding: "18px", display: "flex", flexDirection: "column", justifyContent: "space-between", gap: "12px" }}>
                                        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "10px" }}>
                                            <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
                                                <span style={{ width: "36px", height: "36px", borderRadius: "10px", background: `rgba(${rgbAccent}, 0.12)`, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                                                    <StitchIcon name="directions_bus" size={18} color={accent} />
                                                </span>
                                                <div style={{ minWidth: 0 }}>
                                                    <span style={{ display: "block", fontSize: "10.5px", fontWeight: 800, textTransform: "uppercase", letterSpacing: "1px", color: accent }}>Coach{bDayLabel ? ` • ${bDayLabel}` : ''}</span>
                                                    {b.busType && <h4 style={{ margin: "2px 0 0 0", fontSize: "16px", color: "#0f172a", fontWeight: 800 }}>{b.busType}</h4>}
                                                </div>
                                            </div>
                                            {b.reportingTime && <span className="cl-mono" style={{ fontSize: "11px", fontWeight: 700, padding: "3px 10px", borderRadius: "9999px", background: "#f1f5f9", color: "#334155" }}>Report {b.reportingTime}</span>}
                                        </div>
                                        {isTwoStop ? (
                                            <div className="cl-inset" style={{ padding: "12px 14px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
                                                <div>
                                                    <span style={{ display: "block", fontSize: "13px", fontWeight: 800, color: "#0f172a" }}>{busStops[0]}</span>
                                                    {b.departureTime && <span className="cl-mono" style={{ display: "block", fontSize: "11.5px", color: "#475569" }}>{b.departureTime}</span>}
                                                </div>
                                                <span style={{ width: "44px", height: "2px", background: accent, flexShrink: 0 }} />
                                                <div style={{ textAlign: "right" }}>
                                                    <span style={{ display: "block", fontSize: "13px", fontWeight: 800, color: "#0f172a" }}>{busStops[1]}</span>
                                                </div>
                                            </div>
                                        ) : b.route ? (
                                            <div className="cl-inset" style={{ padding: "12px 14px" }}>
                                                <span style={{ display: "block", fontSize: "10px", fontWeight: 800, textTransform: "uppercase", letterSpacing: "1px", color: "#64748b", marginBottom: "4px" }}>Covered Route</span>
                                                <p style={{ margin: 0, fontSize: "13px", fontWeight: 600, color: "#0f172a", lineHeight: 1.5 }}>{b.route}</p>
                                            </div>
                                        ) : null}
                                        {((!isTwoStop && b.departureTime) || b.pnr) && (
                                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", fontSize: "11.5px", paddingTop: "8px", borderTop: "1px solid #e2e8f0" }}>
                                                {!isTwoStop && b.departureTime ? <span className="cl-mono" style={{ color: "#64748b", fontWeight: 600 }}>Departs {b.departureTime}</span> : <span />}
                                                {b.pnr && <span className="cl-mono" style={{ fontWeight: 700, color: "#0f172a" }}>REF: {b.pnr}</span>}
                                            </div>
                                        )}
                                    </article>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}

            {/* Inclusions & Exclusions */}
            {(inclusionsList.length > 0 || exclusionsList.length > 0) && (
                <div data-pdf-section="inclusions" style={{ padding: `20px ${CONTENT_PADDING_X} 45px ${CONTENT_PADDING_X}` }}>
                    <div style={{ display: "flex", gap: "24px" }}>
                        {inclusionsList.length > 0 && (
                            <div style={{ flex: 1, ...glassStyles, borderRadius: "20px", padding: "30px", borderTop: `4px solid ${agent.primaryColor || "#a855f7"}` }}>
                                <h3 style={{ margin: "0 0 20px 0", fontSize: "20px", color: "#0f172a", fontWeight: 800, fontFamily: "'Outfit', sans-serif" }}>Inclusions</h3>
                                <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: "12px" }}>
                                     {inclusionsList.map((inc, i) => (
                                        <li key={i} style={{ display: "flex", gap: "12px", fontSize: "14px", color: "#334155" }}><span style={{ color: agent.primaryColor || "#a855f7", fontWeight: 800 }}>+</span> <span data-field={`inclusions[${i}]`}>{renderFormattedText(inc)}</span></li>
                                    ))}
                                </ul>
                            </div>
                        )}
                        {exclusionsList.length > 0 && (
                            <div style={{ flex: 1, ...glassStyles, borderRadius: "20px", padding: "30px", borderTop: `4px solid #94a3b8` }}>
                                <h3 style={{ margin: "0 0 20px 0", fontSize: "20px", color: "#0f172a", fontWeight: 800, fontFamily: "'Outfit', sans-serif" }}>Exclusions</h3>
                                <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: "12px" }}>
                                     {exclusionsList.map((exc, i) => (
                                        <li key={i} style={{ display: "flex", gap: "12px", fontSize: "14px", color: "#334155" }}><span style={{ color: "#94a3b8", fontWeight: 800 }}>-</span> <span data-field={`exclusions[${i}]`}>{renderFormattedText(exc)}</span></li>
                                    ))}
                                </ul>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Pricing & Invoice */}
            <div data-pdf-section="pricing" style={{ padding: `20px ${CONTENT_PADDING_X} 60px ${CONTENT_PADDING_X}` }}>
                <div style={{ ...glassStyles, borderRadius: "24px", padding: "40px" }}>
                    <h2 style={{ margin: "0 0 10px 0", fontSize: "28px", color: "#0f172a", fontFamily: "'Outfit', sans-serif", fontWeight: 800, letterSpacing: "-0.5px", textAlign: "center" }}>Package Invoice</h2>
                    <p style={{ margin: "0 0 40px 0", color: "#64748b", fontSize: "15px", textAlign: "center" }}>Complete cost breakdown & payment schedule</p>

                    <div style={{ border: "1px solid #e2e8f0", borderRadius: "16px", overflow: "hidden", marginBottom: "40px" }}>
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
                        <div style={{ background: "rgba(15,23,42,0.02)", padding: "24px", display: "flex", flexDirection: "column", gap: "12px", alignItems: "flex-end" }}>
                            <div style={{ display: "flex", gap: "40px", fontSize: "14px", color: "#475569" }}>
                                <span style={{ width: "160px" }}>Subtotal:</span>
                                <span style={{ width: "120px", textAlign: "right", fontFamily: "var(--font-mono)", fontWeight: 600 }}>{formatCurrency(costWithMarkup, currency)}</span>
                            </div>
                            <div style={{ display: "flex", gap: "40px", fontSize: "14px", color: "#475569" }}>
                                <span style={{ width: "160px" }}>Taxes & Fees{pricing?.taxPercentage ? ` (${pricing.taxPercentage}%)` : ''}:</span>
                                <span style={{ width: "120px", textAlign: "right", fontFamily: "var(--font-mono)", fontWeight: 600 }}>{taxAmount > 0 ? `+ ${formatCurrency(taxAmount, currency)}` : formatCurrency(taxAmount, currency)}</span>
                            </div>
                            <div style={{ width: "280px", height: "1px", background: "#cbd5e1", margin: "8px 0" }}></div>
                            <div style={{ display: "flex", gap: "40px", fontSize: "18px", color: "#0f172a", fontWeight: 800 }}>
                                <span style={{ width: "160px" }}>Grand Total:</span>
                                <span style={{ width: "120px", textAlign: "right", fontFamily: "var(--font-mono)", color: agent.primaryColor }}>{formatCurrency(calculatedFinalTotal, currency)}</span>
                            </div>
                        </div>
                    </div>

                    {/* Payment Schedule — full width */}
                    {pricing?.milestones && pricing.milestones.length > 0 && (
                        <>
                            <h3 style={{ margin: "0 0 20px 0", fontSize: "18px", color: "#0f172a", fontWeight: 800 }}>Payment Schedule</h3>
                            <div style={{ border: "1px solid #e2e8f0", borderRadius: "12px", overflow: "hidden", marginBottom: "40px" }}>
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
                        </>
                    )}

                    {/* Policies & Methods — below, side by side */}
                    {(paymentMethodsList.length > 0 || cancellationPolicyList.length > 0) && (
                        <div style={{ display: "flex", gap: "40px" }}>
                            {paymentMethodsList.length > 0 && (
                                <div style={{ flex: 1 }}>
                                    <h3 style={{ margin: "0 0 12px 0", fontSize: "14px", color: "#0f172a", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.5px" }}>Payment Methods</h3>
                                    <div style={{ fontSize: "13px", color: "#475569", lineHeight: "1.6" }}>
                                        {paymentMethodsList.map((p, i) => <div key={i}>• <span data-field={`conditions[${i}]`}>{renderFormattedText(p)}</span></div>)}
                                    </div>
                                </div>
                            )}
                            {cancellationPolicyList.length > 0 && (
                                <div style={{ flex: 1 }}>
                                    <h3 style={{ margin: "0 0 12px 0", fontSize: "14px", color: "#0f172a", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.5px" }}>Cancellation Policy</h3>
                                    <div style={{ fontSize: "13px", color: "#475569", lineHeight: "1.6" }}>
                                        {cancellationPolicyList.map((p, i) => <div key={i}>• <span data-field={`cancellationPolicy[${i}]`}>{renderFormattedText(p)}</span></div>)}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                    {termsAndConditionsList.length > 0 && (
                        <div style={{ marginTop: "32px", borderTop: "1px solid #e2e8f0", paddingTop: "24px" }}>
                            <h3 style={{ margin: "0 0 12px 0", fontSize: "14px", color: "#0f172a", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.5px" }}>Terms & Conditions</h3>
                            <div style={{ fontSize: "13px", color: "#475569", lineHeight: "1.6" }}>
                                {termsAndConditionsList.map((p, i) => <div key={i}>• <span data-field={`terms[${i}]`}>{renderFormattedText(p)}</span></div>)}
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Footer */}
            <div data-pdf-section="footer" style={{ padding: `40px ${CONTENT_PADDING_X} 60px ${CONTENT_PADDING_X}`, background: "#0f172a", color: "white" }}>
                {(() => {
                    const bankDetailsObj = resolveAgencyBankDetails({
                        agencySettings,
                        agent,
                        itinerary,
                        companyName: agent.companyName,
                    });
                    if (!bankDetailsObj.hasBankData) return null;
                    return (
                        <div style={{ marginBottom: "40px" }}>
                            <PdfBankPaymentCards
                                details={bankDetailsObj}
                                config={{
                                    sectionTitle: "Agency Account Details",
                                    sectionTitleStyle: {
                                        textAlign: "center",
                                        fontSize: "24px",
                                        fontWeight: 800,
                                        margin: "0 0 28px 0",
                                        fontFamily: "'Outfit', sans-serif",
                                        color: "#ffffff",
                                    },
                                    cardStyle: {
                                        background: "rgba(255,255,255,0.05)",
                                        padding: "20px",
                                        borderRadius: "16px",
                                        border: "1px solid rgba(255,255,255,0.1)",
                                    },
                                    eyebrowColor: accent,
                                    labelColor: "rgba(255,255,255,0.65)",
                                    valueColor: "#ffffff",
                                    dividerColor: "rgba(255,255,255,0.1)",
                                    showIcons: true,
                                    companyName: agent.companyName,
                                }}
                            />
                        </div>
                    );
                })()}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "20px", paddingTop: "36px", borderTop: "1px solid rgba(255,255,255,0.1)", flexWrap: "wrap", gap: "24px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
                        {(agent.logoUrl || agent.companyName) && (
                            <AgencyLogoPlaque
                                theme="classic"
                                logoUrl={agent.logoUrl}
                                companyName={agent.companyName}
                                accentColor={accent}
                                maxHeight={34}
                                maxWidth={108}
                                monogramSize={32}
                                padding="6px 12px"
                            />
                        )}
                        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
                            <div style={{ fontSize: "24px", fontWeight: 900, background: `linear-gradient(to right, ${accent}, #ec4899)`, WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", fontFamily: "'Outfit', sans-serif" }}>{agent.companyName}</div>
                            {tagline && <p style={{ margin: "4px 0 0 0", color: "#94a3b8", fontSize: "13px", fontWeight: 600 }}>{tagline}</p>}
                            {agent.agentName && <p style={{ margin: "2px 0 0 0", color: "#64748b", fontSize: "11px" }}>Curated by {agent.agentName}</p>}
                        </div>
                    </div>
                    
                    <div style={{ display: "flex", flexDirection: "column", gap: "6px", alignItems: "flex-end", textAlign: "right" }}>
                        {agent.agentPhone && <p style={{ margin: 0, color: "#cbd5e1", fontSize: "12px", display: "flex", alignItems: "center", gap: "6px" }}><PdfPhoneIcon size={12} color="#cbd5e1" /> <span>{agent.agentPhone}</span></p>}
                        {agent.agentEmail && <p style={{ margin: 0, color: "#cbd5e1", fontSize: "12px", display: "flex", alignItems: "center", gap: "6px" }}><PdfMailIcon size={12} color="#cbd5e1" /> <span>{agent.agentEmail}</span></p>}
                        {agent.agentWebsite && <p style={{ margin: 0, color: accent, fontSize: "12px", fontWeight: 600, display: "flex", alignItems: "center", gap: "6px" }}><PdfGlobeIcon size={12} color={accent} /> <span>{agent.agentWebsite}</span></p>}
                    </div>
                </div>
                <div style={{ textAlign: "center", marginTop: "30px", fontSize: "10px", color: "#475569" }}>
                    Generated on {new Date().toLocaleDateString()} • Designed in The Lab
                </div>
            </div>

            {isHtmlEditor && lightbox && lightbox.images.length > 0 && (
                <div
                    className="cl-lightbox"
                    role="dialog"
                    aria-modal="true"
                    aria-label={lightbox.title || 'Photo viewer'}
                    onClick={() => setLightbox(null)}
                >
                    <div className="cl-lightbox-inner" onClick={(e) => e.stopPropagation()}>
                        <img
                            src={lightbox.images[lightbox.index]}
                            alt={`${lightbox.title || 'Property'} photo ${lightbox.index + 1}`}
                            className="cl-lightbox-img"
                        />
                        <div className="cl-lightbox-bar">
                            <span>{lightbox.title || 'Property Photo'} ({lightbox.index + 1} / {lightbox.images.length})</span>
                            <div style={{ display: "flex", gap: "8px" }}>
                                {lightbox.images.length > 1 && (
                                    <>
                                        <button type="button" className="cl-lightbox-btn" onClick={() => setLightbox((prev) => prev ? { ...prev, index: (prev.index - 1 + prev.images.length) % prev.images.length } : null)}>Prev</button>
                                        <button type="button" className="cl-lightbox-btn" onClick={() => setLightbox((prev) => prev ? { ...prev, index: (prev.index + 1) % prev.images.length } : null)}>Next</button>
                                    </>
                                )}
                                <button type="button" className="cl-lightbox-btn" onClick={() => setLightbox(null)}>Close</button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};


