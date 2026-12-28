import React from 'react';
import type { TravelItineraryOutput } from '@/ai/flows/generate-travel-itinerary';
import { extractTripCost } from '@/services/financial/FinancialService';
import { cleanHtmlToBulletText } from '@/lib/sanitize-itinerary-html';
import { sanitizeRichHtml } from '@/lib/security/html-sanitizer';

export const getTotalBudget = (itinerary: any): number => {
    if (!itinerary) return 0;
    if (typeof itinerary === 'number') return itinerary;
    if (typeof itinerary.finalTotal === 'number' && itinerary.finalTotal > 0) return itinerary.finalTotal;
    if (typeof itinerary.client_price === 'number' && itinerary.client_price > 0) return itinerary.client_price;
    if (typeof itinerary.estimatedTotal === 'number' && itinerary.estimatedTotal > 0) return itinerary.estimatedTotal;
    if (typeof itinerary.totalBudget === 'number' && itinerary.totalBudget > 0) return itinerary.totalBudget;
    if (typeof itinerary.budget === 'number' && itinerary.budget > 0) return itinerary.budget;
    if (typeof itinerary.pricing?.finalTotal === 'number' && itinerary.pricing.finalTotal > 0) return itinerary.pricing.finalTotal;

    return extractTripCost(itinerary);
};

export const getAgentInfo = (userProfile: any, agencySettings?: any, liveData?: any) => {
    const overrides = liveData?.agencyOverrides || liveData?.agency || {};
    const consultant = liveData?.consultant || {};

    const primaryColor =
        overrides.primaryColor ||
        overrides.primary_color ||
        userProfile?.brand_color ||
        userProfile?.brandColor ||
        agencySettings?.primary_color ||
        agencySettings?.primaryColor ||
        agencySettings?.brand_color ||
        agencySettings?.brandColor ||
        "";

    const agentName =
        consultant.name ||
        overrides.agentName ||
        overrides.agent_name ||
        userProfile?.full_name ||
        userProfile?.display_name ||
        userProfile?.name ||
        agencySettings?.agent_name ||
        agencySettings?.agentName ||
        agencySettings?.full_name ||
        agencySettings?.name ||
        "";

    let companyName =
        overrides.companyName ||
        overrides.company_name ||
        overrides.brandName ||
        overrides.brand_name ||
        userProfile?.company_name ||
        userProfile?.companyName ||
        userProfile?.brand_name ||
        agencySettings?.brand_name ||
        agencySettings?.brandName ||
        agencySettings?.company_name ||
        agencySettings?.companyName ||
        agencySettings?.agency_name ||
        agencySettings?.agencyName ||
        "";

    // Guard: If companyName accidentally equals the agent's personal name (e.g. from prior erroneous data-field saves),
    // and a real company/brand name exists on profile or agency settings, restore the real company name.
    const realBrandOrCompany =
        userProfile?.company_name ||
        userProfile?.companyName ||
        userProfile?.brand_name ||
        agencySettings?.brand_name ||
        agencySettings?.brandName ||
        agencySettings?.company_name ||
        agencySettings?.companyName ||
        agencySettings?.agency_name ||
        agencySettings?.agencyName ||
        "";

    if (
        realBrandOrCompany &&
        companyName &&
        agentName &&
        (companyName.trim().toLowerCase() === agentName.trim().toLowerCase() ||
            companyName.trim().toLowerCase() === (userProfile?.full_name || "").trim().toLowerCase())
    ) {
        companyName = realBrandOrCompany;
    }

    // Strip any emojis from agency name for clean presentation in itineraries
    companyName = companyName
        .replace(/[\p{Extended_Pictographic}\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, "")
        .trim();

    const agentPhone =
        overrides.phone ||
        overrides.agentPhone ||
        userProfile?.business_phone ||
        userProfile?.phone ||
        agencySettings?.phone ||
        agencySettings?.business_phone ||
        agencySettings?.contact_phone ||
        agencySettings?.agentPhone ||
        "";

    const agentEmail =
        overrides.email ||
        overrides.agentEmail ||
        userProfile?.business_email ||
        userProfile?.email ||
        agencySettings?.email ||
        agencySettings?.business_email ||
        agencySettings?.agentEmail ||
        "";

    const agentWebsite =
        overrides.website ||
        overrides.agentWebsite ||
        userProfile?.website ||
        agencySettings?.website ||
        agencySettings?.agentWebsite ||
        "";

    const agentBio =
        overrides.bio ||
        overrides.agentBio ||
        userProfile?.bio ||
        agencySettings?.bio ||
        agencySettings?.description ||
        agencySettings?.agentBio ||
        "";

    const tagline =
        overrides.tagline ||
        agencySettings?.tagline ||
        agencySettings?.brand_tagline ||
        agencySettings?.brandTagline ||
        userProfile?.tagline ||
        "";

    const bankDetails =
        overrides.bankDetails ||
        agencySettings?.bank_details ||
        agencySettings?.bankDetails ||
        userProfile?.bank_details ||
        "";

    const upi =
        overrides.upi ||
        agencySettings?.upi ||
        agencySettings?.upi_id ||
        agencySettings?.upiId ||
        userProfile?.upi ||
        userProfile?.upi_id ||
        "";

    const logoUrl =
        overrides.logoUrl ||
        overrides.logo_url ||
        overrides.logo ||
        agencySettings?.logo_url ||
        agencySettings?.logoUrl ||
        agencySettings?.logo ||
        agencySettings?.brand_logo ||
        agencySettings?.brandLogo ||
        userProfile?.logo_url ||
        userProfile?.logoUrl ||
        userProfile?.logo ||
        "";

    return {
        primaryColor,
        agentName,
        companyName,
        agentPhone,
        agentEmail,
        agentWebsite,
        agentBio,
        tagline,
        bankDetails,
        upi,
        logoUrl,
    };
};

export const getPrimaryDestination = (itinerary: any) =>
    itinerary?.itinerary?.[0]?.areaFocus?.split(',')[0]?.trim() ||
    itinerary?.starting_location ||
    (Array.isArray(itinerary?.destinations) ? itinerary?.destinations[0] : null) ||
    "Destination";

export const resolveAboutPlace = (rawAboutPlace: any, itineraryData: any) => {
    const primaryDest = getPrimaryDestination(itineraryData);
    const rawAbout = rawAboutPlace || itineraryData?.aboutPlace || itineraryData?.about_place || {};

    const title =
        rawAbout?.title ||
        itineraryData?.aboutPlaceTitle ||
        (primaryDest !== "Destination" ? `Discover ${primaryDest}` : "About The Destination");

    const description =
        rawAbout?.description ||
        rawAbout?.aboutText ||
        itineraryData?.overview ||
        itineraryData?.summary ||
        itineraryData?.aboutText ||
        `Explore the breathtaking sights, rich culture, and unforgettable experiences awaiting you on this luxury journey to ${primaryDest !== "Destination" ? primaryDest : "your destination"}.`;

    const rawHighlights =
        (Array.isArray(rawAbout?.highlights) && rawAbout.highlights.length > 0)
            ? rawAbout.highlights
            : (Array.isArray(itineraryData?.highlights) && itineraryData.highlights.length > 0)
                ? itineraryData.highlights
                : (itineraryData?.itinerary || [])
                    .map((d: any) => d.areaFocus || d.title || d.themeTitle)
                    .filter(Boolean)
                    .slice(0, 4);

    const highlights = rawHighlights.length > 0 ? rawHighlights : [
        `Curated daily excursions in ${primaryDest !== "Destination" ? primaryDest : "top locations"}`,
        "Handpicked luxury accommodations & stays",
        "Seamless transfers & dedicated travel support",
        "Exclusive local cultural & culinary experiences"
    ];

    const heroImageUrl = rawAbout?.heroImageUrl || itineraryData?.heroImageUrl || null;

    return {
        title,
        description,
        highlights,
        heroImageUrl,
    };
};

export const FALLBACK_IMG = '';
export const getDayImage = (day: any): string => day?.imageUrl || "";
export const getCoverImage = (itinerary: TravelItineraryOutput): string => {
    if (!itinerary?.itinerary || itinerary.itinerary.length === 0) return "";
    return getDayImage(itinerary.itinerary[0]);
};

export const formatTitleCase = (str?: string | null): string => {
    if (!str || typeof str !== 'string') return "";
    const trimmed = str.trim();
    if (!trimmed) return "";

    const minorWords = new Set(['a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'from', 'in', 'into', 'nor', 'of', 'on', 'or', 'so', 'the', 'to', 'via', 'with']);

    return trimmed
        .split(/\s+/)
        .map((word, index) => {
            const lower = word.toLowerCase();
            if (/^\d+[nd]$/i.test(word) || /^\d+n\d+d$/i.test(word)) {
                return word.toUpperCase();
            }
            if (index > 0 && minorWords.has(lower)) {
                return lower;
            }
            if (word === word.toUpperCase() && word.length > 1 && !/^[IVXLCDM]+$/i.test(word)) {
                return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
            }
            return word.charAt(0).toUpperCase() + word.slice(1);
        })
        .join(" ");
};

export const formatDistance = (dist: string | number) => {
    if (!dist) return "0";
    const numMatch = String(dist).match(/[\d.]+/);
    return numMatch ? numMatch[0] : "0";
};

export const formatDate = (dateStr: string) => {
    if (!dateStr || typeof dateStr !== 'string') return "";
    return dateStr.replace(/^DAY\s*\d+/i, '').replace(/^-/, '').trim();
};

export const formatPlural = (count: number, singular: string, plural: string) => {
    return `${count} ${count === 1 ? singular : plural}`;
};

export const getSanitizedTitle = (title: string, itinerary: TravelItineraryOutput): string => {
    const displayTitle = title || (itinerary as any)?.tripTitle || (itinerary as any)?.title || "";
    return formatTitleCase(displayTitle);
};

const LEADING_TIMESTAMP_RE = /^\s*(?:\d{1,2}:\d{2}\s*(?:AM|PM)?(?:\s*(?:-|–|—|to)\s*\d{1,2}:\d{2}\s*(?:AM|PM)?)?\s*[:\-–—•]?\s*)+/i;

/** Removes duplicate leading timestamps from activity text while preserving bullet structure. */
export const stripLeadingActivityTimestamp = (val: string): string => {
    if (!val) return '';
    let cleaned = val;
    let prev = '';
    while (cleaned !== prev) {
        prev = cleaned;
        const bulletMatch = cleaned.match(/^(\s*[•●]\s*)/);
        if (bulletMatch) {
            const rest = cleaned.slice(bulletMatch[0].length).replace(LEADING_TIMESTAMP_RE, '');
            if (rest !== cleaned.slice(bulletMatch[0].length)) {
                cleaned = rest ? `${bulletMatch[0]}${rest}` : '';
            }
        } else {
            cleaned = cleaned.replace(LEADING_TIMESTAMP_RE, '');
        }
    }
    return cleaned.trimStart();
};

export const renderFormattedText = (
    val: any,
    options?: { hideLeadingBullet?: boolean; stripLeadingTimestamp?: boolean }
): React.ReactNode => {
    if (val === undefined || val === null || val === '') return null;
    let str = String(val);

    // Self-heal any corrupted DOM/React markup or data-field attributes
    if (/<(span|div|p|header|section|ul|ol|li)[^>]*style=/i.test(str) || /data-field=/i.test(str)) {
        str = cleanHtmlToBulletText(str);
    }

    if (options?.stripLeadingTimestamp) {
        str = stripLeadingActivityTimestamp(str);
    }

    const hasHtmlTags = /<[a-z][\s\S]*>/i.test(str);
    if (hasHtmlTags) {
        const cleanHtml = sanitizeRichHtml(str);
        return React.createElement('span', { dangerouslySetInnerHTML: { __html: cleanHtml } });
    }
    // Detect structured bullet/sub-pointer content (lines starting with • or -)
    if (str.includes('\n')) {
        const lines = str.split('\n');
        const hasBullets = lines.some(l => /^\s*[•\-–]\s/.test(l.trim()) || /^\s*•/.test(l));
        if (hasBullets) {
            let isFirstLine = true;
            return React.createElement('span', { style: { display: 'flex', flexDirection: 'column', gap: '4px', whiteSpace: 'pre-line' } },
                lines.map((line, i) => {
                    const trimmed = line.trim();
                    if (!trimmed) return null;
                    const wasFirst = isFirstLine;
                    isFirstLine = false;
                    const isBullet = /^•\s*/.test(trimmed);
                    const isSub = /^[-–]\s/.test(trimmed) || (!isBullet && /^\s{2,}/.test(line));
                    const text = trimmed.replace(/^[•\-–]\s*/, '');
                    if (isBullet) {
                        if (wasFirst && options?.hideLeadingBullet) {
                            return React.createElement('span', {
                                key: i,
                                style: { display: 'block', fontWeight: 600, lineHeight: '1.6' }
                            }, text);
                        }
                        return React.createElement('span', {
                            key: i,
                            style: { display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600 }
                        },
                            React.createElement('span', { style: { flexShrink: 0, fontSize: '10px' } }, '●'),
                            React.createElement('span', { style: { flex: 1, lineHeight: '1.6' } }, text)
                        );
                    }
                    if (isSub) {
                        return React.createElement('span', {
                            key: i,
                            style: { display: 'flex', alignItems: 'center', gap: '8px', paddingLeft: '18px', opacity: 0.8 }
                        },
                            React.createElement('span', { style: { flexShrink: 0, fontSize: '8px' } }, '▸'),
                            React.createElement('span', { style: { flex: 1, lineHeight: '1.55' } }, text)
                        );
                    }
                    return React.createElement('span', { key: i, style: { display: 'block', lineHeight: '1.6' } }, trimmed);
                }).filter(Boolean)
            );
        }
        if (options?.hideLeadingBullet) {
            str = str.replace(/^\s*[●•]\s*/, '').replace(/^\s*[-–]\s+/, '');
        }
        return React.createElement('span', { style: { whiteSpace: 'pre-line' } }, str);
    }
    if (options?.hideLeadingBullet) {
        str = str.replace(/^\s*[●•]\s*/, '').replace(/^\s*[-–]\s+/, '');
    }
    return str;
};

/** Renders a timeline activity description without duplicate timestamps or redundant leading bullets. */
export const renderActivityText = (val: any): React.ReactNode => {
    return renderFormattedText(val, {
        stripLeadingTimestamp: true,
        hideLeadingBullet: true,
    });
};

export const cleanSummaryText = (str: any): string => {
    if (str === undefined || str === null || str === '') return '';
    let cleaned = String(str);
    let prev = '';
    while (cleaned !== prev) {
        prev = cleaned;
        cleaned = cleaned.replace(/^\s*(?:\d{1,2}:\d{2}\s*(?:AM|PM|am|pm)?\s*[-–—•]?\s*)+/gi, '').trim();
        cleaned = cleaned.replace(/^\s*(?:[-•◆✓✕✦\*\+]\s*|\d+[\.\)]\s*)+/gi, '').trim();
    }
    return cleaned;
};

/** Strips leading/trailing itinerary action words so only the clean destination name remains. */
export const extractDestinationName = (raw?: string): string => {
    if (!raw || typeof raw !== 'string') return '';
    let cleaned = raw
        .split(/[,•|→–—]/)[0]
        .split(/\s+(?:&|and|via|with)\s+/i)[0]
        .trim();

    const prefixPatterns = [
        /^(?:full|half)?\s*day\s+(?:excursion|trip|tour|sightseeing)\s+(?:to|in|at|of|around)\s+/i,
        /^(?:arrival|arrive|arriving)\s+(?:in|at|to)\s+/i,
        /^(?:departure|depart|departing)\s+(?:from|at)\s+/i,
        /^(?:transfer|drive|fly|journey|travel|proceed|head|return)\s+(?:to|from|towards|back to)\s+/i,
        /^(?:local\s+)?sightseeing\s+(?:in|at|of|around)\s+/i,
        /^(?:check[- ]?in|check[- ]?out|overnight|stay|leisure|free\s+day|relax)\s+(?:in|at|from)\s+/i,
        /^(?:explore|discover|visit|welcome\s+to|tour\s+of|trip\s+to|excursion\s+to)\s+/i,
    ];
    let prev = '';
    while (cleaned !== prev) {
        prev = cleaned;
        for (const re of prefixPatterns) {
            cleaned = cleaned.replace(re, '').trim();
        }
    }

    cleaned = cleaned
        .replace(/\s+(?:sightseeing|city\s+tour|day\s+tour|tour|excursion|arrival|departure|transfer|stay|getaway)$/i, '')
        .replace(/\s*\([^)]*\)\s*$/g, '')
        .trim();

    return cleaned ? formatTitleCase(cleaned) : '';
};



