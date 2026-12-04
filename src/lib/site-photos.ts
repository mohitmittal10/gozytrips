/**
 * Site & Destination Photo Service.
 *
 * Uses Wikipedia, Wikivoyage, and Wikimedia Commons APIs to fetch authentic,
 * high-resolution photography for real-world travel destinations, monuments,
 * temples, beaches, viewpoints, and cultural attractions.
 *
 * Falls back to curated category & destination scenery if an obscure activity
 * has no direct encyclopedia or travel guide entry.
 */

import {
    classifyActivityTerm,
    getTypedFallbackUrl,
    type ActivityCategory,
} from './constants';
import {
    generateWikimediaQueriesForStops,
    type WikimediaQueryResult,
    type WikimediaStopInput,
} from './wikimedia-query-planner';
import {
    resolveItineraryStopImages,
    type EngineSelectionResponse,
    type EngineStopInput,
} from './wikimedia-engine';
import {
    sanitizePhotoSearchTerm,
    sanitizeSearchQueries,
    stripTransitFromDescription,
    stripTransitNoise,
} from './photo-search-sanitizer';

const USER_AGENT = 'GozyTrips/1.0 (https://gozytrips.com; travel-assistant@gozytrips.com)';

// ─── Term Cleaning & Query Normalization ───────────────────────────────────────

/**
 * Strips activity noise, scheduling markers, and verbs so the search engine
 * queries the actual physical place or monument.
 */
export function cleanTerm(rawTerm: string): string {
    if (!rawTerm) return '';

    const withoutActivityNoise = rawTerm
        // Remove parenthetical annotations: "(Day 1)", "(Optional)", "(Ticket required)"
        .replace(/\(.*?\)/g, '')
        // Remove day tags: "Day 1", "Day 02"
        .replace(/\bday\s*\d+\b/gi, '')
        // Remove time/schedule markers
        .replace(/\b(morning|afternoon|evening|night|early|late|pm|am|hours?|stop|half[- ]day|full[- ]day)\b/gi, '')
        // Remove common activity verbs and action noise
        .replace(/\b(visit|visiting|explore|exploring|discover|enjoy|tour|touring|check[- ]in|check[- ]out|transfer|transferring|drive|driving|head|heading|route|arrive|arriving|depart|departing|stroll|walk|walking|sightseeing|ticket|entry|booking|experience|darshan|witness|attend)\b/gi, '')
        // Remove hotel / room filler so we find the scenic location instead of bedroom linen
        .replace(/\b(room|hotel\s*room|bed|dorm)\b/gi, '')
        // Remove generic stop words
        .replace(/\b(the|a|an|at|in|on|of|to|for|with|and|by|from)\b/gi, ' ')
        // Normalize spaces
        .replace(/\s+/g, ' ')
        .trim();

    return stripTransitNoise(withoutActivityNoise);
}

/**
 * Extracts the primary city/region name from an area string.
 */
export function cleanArea(rawArea?: string): string {
    if (!rawArea) return '';
    const base = rawArea
        .replace(/\(.*?\)/g, '')
        .replace(/\bday\s*\d+\b/gi, '')
        .split(',')[0]
        .trim();
    return sanitizePhotoSearchTerm(base, '');
}

// ─── Validation Helpers ────────────────────────────────────────────────────────

const INVALID_PATTERNS = [
    /\.svg($|\?)/i,
    /\.ogv($|\?)/i,
    /\.pdf($|\?)/i,
    /\.tif+($|\?)/i,
    /\b(map|locator|plan|diagram|coat_of_arms|flag|icon|logo|symbol|insignia|emblem)\b/i,
];

function isValidPhotoUrl(url: string | null | undefined): boolean {
    if (!url || typeof url !== 'string') return false;
    for (const pattern of INVALID_PATTERNS) {
        if (pattern.test(url)) return false;
    }
    return true;
}

// ─── Source 1: English Wikipedia ───────────────────────────────────────────────

interface WikiPage {
    pageid: number;
    title: string;
    index?: number;
    thumbnail?: { source: string; width: number; height: number };
    original?: { source: string; width: number; height: number };
}

async function fetchFromWikipedia(query: string, limit: number = 3): Promise<string[]> {
    if (!query) return [];
    try {
        const url = new URL('https://en.wikipedia.org/w/api.php');
        url.searchParams.set('action', 'query');
        url.searchParams.set('format', 'json');
        url.searchParams.set('prop', 'pageimages');
        url.searchParams.set('piprop', 'original|thumbnail');
        url.searchParams.set('pithumbsize', '1200');
        url.searchParams.set('generator', 'search');
        url.searchParams.set('gsrsearch', query);
        url.searchParams.set('gsrlimit', String(limit));

        const res = await fetch(url.toString(), {
            headers: { 'User-Agent': USER_AGENT },
            next: { revalidate: 86400 },
            signal: AbortSignal.timeout(6000),
        });

        if (!res.ok) return [];
        const data = await res.json();
        const pages: WikiPage[] = Object.values(data.query?.pages || {});

        // Sort by search result relevance index
        pages.sort((a, b) => (a.index || 99) - (b.index || 99));

        const photos: string[] = [];
        for (const page of pages) {
            const photo = page.thumbnail?.source || page.original?.source;
            if (photo && isValidPhotoUrl(photo)) {
                photos.push(photo);
            }
        }
        return photos;
    } catch {
        return [];
    }
}

// ─── Source 2: Wikivoyage (Travel Guide Destination & Sight Pages) ─────────────

async function fetchFromWikivoyage(query: string, limit: number = 3): Promise<string[]> {
    if (!query) return [];
    try {
        const url = new URL('https://en.wikivoyage.org/w/api.php');
        url.searchParams.set('action', 'query');
        url.searchParams.set('format', 'json');
        url.searchParams.set('prop', 'pageimages');
        url.searchParams.set('piprop', 'original|thumbnail');
        url.searchParams.set('pithumbsize', '1200');
        url.searchParams.set('generator', 'search');
        url.searchParams.set('gsrsearch', query);
        url.searchParams.set('gsrlimit', String(limit));

        const res = await fetch(url.toString(), {
            headers: { 'User-Agent': USER_AGENT },
            next: { revalidate: 86400 },
            signal: AbortSignal.timeout(6000),
        });

        if (!res.ok) return [];
        const data = await res.json();
        const pages: WikiPage[] = Object.values(data.query?.pages || {});

        pages.sort((a, b) => (a.index || 99) - (b.index || 99));

        const photos: string[] = [];
        for (const page of pages) {
            const photo = page.thumbnail?.source || page.original?.source;
            if (photo && isValidPhotoUrl(photo)) {
                photos.push(photo);
            }
        }
        return photos;
    } catch {
        return [];
    }
}

// ─── Source 3: Wikimedia Commons (Geotagged & Community Travel Photography) ─────

interface CommonsPage {
    pageid: number;
    title: string;
    index?: number;
    imageinfo?: Array<{
        url?: string;
        thumburl?: string;
        width?: number;
        height?: number;
    }>;
}

async function fetchFromCommons(query: string, limit: number = 30, offset: number = 0): Promise<string[]> {
    if (!query) return [];
    try {
        const cappedLimit = Math.min(Math.max(1, limit), 50);
        const url = new URL('https://commons.wikimedia.org/w/api.php');
        url.searchParams.set('action', 'query');
        url.searchParams.set('format', 'json');
        url.searchParams.set('prop', 'imageinfo');
        url.searchParams.set('iiprop', 'url|size');
        url.searchParams.set('iiurlwidth', '1200');
        url.searchParams.set('generator', 'search');
        url.searchParams.set('gsrsearch', query);
        url.searchParams.set('gsrnamespace', '6'); // File: namespace
        url.searchParams.set('gsrlimit', String(cappedLimit));
        if (offset > 0) {
            url.searchParams.set('gsroffset', String(Math.floor(offset)));
        }

        const res = await fetch(url.toString(), {
            headers: { 'User-Agent': USER_AGENT },
            next: { revalidate: 86400 },
            signal: AbortSignal.timeout(6000),
        });

        if (!res.ok) return [];
        const data = await res.json();
        const pages: CommonsPage[] = Object.values(data.query?.pages || {});

        pages.sort((a, b) => (a.index || 99) - (b.index || 99));

        const photos: string[] = [];
        for (const page of pages) {
            const info = page.imageinfo?.[0];
            const candidate = info?.thumburl || info?.url;
            if (candidate && isValidPhotoUrl(candidate)) {
                photos.push(candidate);
            }
        }
        return photos;
    } catch {
        return [];
    }
}

async function fetchFromCommonsGeo(
    latitude: number,
    longitude: number,
    radiusMeters: number = 1500,
    limit: number = 30
): Promise<string[]> {
    try {
        const clampedRadius = Math.max(100, Math.min(10000, Math.round(radiusMeters)));
        const cappedLimit = Math.min(Math.max(1, limit), 50);
        const url = new URL('https://commons.wikimedia.org/w/api.php');
        url.searchParams.set('action', 'query');
        url.searchParams.set('format', 'json');
        url.searchParams.set('prop', 'imageinfo');
        url.searchParams.set('iiprop', 'url|size');
        url.searchParams.set('iiurlwidth', '1200');
        url.searchParams.set('generator', 'geosearch');
        url.searchParams.set('ggscoord', `${latitude}|${longitude}`);
        url.searchParams.set('ggsradius', String(clampedRadius));
        url.searchParams.set('ggsnamespace', '6'); // File: namespace
        url.searchParams.set('ggslimit', String(cappedLimit));

        const res = await fetch(url.toString(), {
            headers: { 'User-Agent': USER_AGENT },
            next: { revalidate: 86400 },
            signal: AbortSignal.timeout(6000),
        });

        if (!res.ok) return [];
        const data = await res.json();
        const pages: CommonsPage[] = Object.values(data.query?.pages || {});

        const photos: string[] = [];
        for (const page of pages) {
            const info = page.imageinfo?.[0];
            const candidate = info?.thumburl || info?.url;
            if (candidate && isValidPhotoUrl(candidate)) {
                photos.push(candidate);
            }
        }
        return photos;
    } catch {
        return [];
    }
}

// ─── Query Waterfall Pipeline ──────────────────────────────────────────────────

/**
 * Searches for multiple relevant photos of a specific place, landmark, or activity.
 * Ideal for manual photo pickers where the user chooses from several visual options.
 */
export async function searchSitePhotos(
    term: string,
    fallbackArea?: string,
    limit: number = 30,
    offset: number = 0
): Promise<string[]> {
    const sanitizedArea = cleanArea(fallbackArea);
    const transitCleaned = sanitizePhotoSearchTerm(term, sanitizedArea);
    const sanitizedTerm = cleanTerm(transitCleaned) || sanitizedArea;
    const wikiLimit = Math.min(limit, 10);
    const voyLimit = Math.min(limit, 10);
    const commonsLimit = Math.min(limit, 30);

    const candidates: string[] = [];
    const seen = new Set<string>();

    const addPhotos = (urls: string[]) => {
        for (const u of urls) {
            if (u && !seen.has(u)) {
                seen.add(u);
                candidates.push(u);
            }
        }
    };

    // Paginated Load More fast-path: fetch the next Commons offset directly
    if (offset > 0) {
        const queries = Array.from(
            new Set([
                sanitizedTerm && sanitizedArea ? `${sanitizedTerm} ${sanitizedArea}` : '',
                sanitizedTerm,
                sanitizedArea,
            ].filter(Boolean))
        );
        const batches = await Promise.all(
            queries.map((q) => fetchFromCommons(q, commonsLimit, offset))
        );
        for (const batch of batches) {
            addPhotos(batch);
            if (candidates.length >= limit) break;
        }
        return candidates.slice(0, limit);
    }

    // 1. Query combined term+area and specific term in parallel for minimum latency
    const primaryQueries = Array.from(
        new Set([
            sanitizedTerm && sanitizedArea && sanitizedTerm.toLowerCase() !== sanitizedArea.toLowerCase()
                ? `${sanitizedTerm} ${sanitizedArea}`
                : '',
            sanitizedTerm,
        ].filter(Boolean))
    );

    if (primaryQueries.length > 0) {
        const roundResults = await Promise.all(
            primaryQueries.map((q) =>
                Promise.all([
                    fetchFromWikipedia(q, wikiLimit),
                    fetchFromWikivoyage(q, voyLimit),
                    fetchFromCommons(q, commonsLimit),
                ])
            )
        );
        for (const [wiki, voy, comm] of roundResults) {
            addPhotos([...wiki, ...voy, ...comm]);
            if (candidates.length >= limit) return candidates.slice(0, limit);
        }
    }

    // 2. Try destination / area alone as fallback
    if (sanitizedArea && candidates.length < limit) {
        const [areaWiki, areaVoy, areaComm] = await Promise.all([
            fetchFromWikipedia(sanitizedArea, wikiLimit),
            fetchFromWikivoyage(sanitizedArea, voyLimit),
            fetchFromCommons(sanitizedArea, commonsLimit),
        ]);
        addPhotos([...areaWiki, ...areaVoy, ...areaComm]);
    }

    return candidates.slice(0, limit);
}

/**
 * Searches for the single best photo for an itinerary day.
 *
 * Checks:
 * 1. Wikipedia / Wikivoyage for the specific site
 * 2. Wikimedia Commons for the site
 * 3. Area / destination focus
 * 4. Curated category fallback from constants
 */
export async function searchSitePhoto(
    specificTerm: string,
    fallbackArea?: string,
    dayIndex: number = 0
): Promise<string> {
    const cleanFallbackArea = cleanArea(fallbackArea);
    const effectiveTerm = sanitizePhotoSearchTerm(specificTerm, cleanFallbackArea);
    const category = classifyActivityTerm(effectiveTerm || specificTerm);

    // Skip encyclopedia API for mundane activities (food, rest, or transit with no destination fallback)
    if (category === 'food' || category === 'rest' || (category === 'transit_generic' && !cleanFallbackArea)) {
        return getTypedFallbackUrl(category, cleanFallbackArea || fallbackArea, dayIndex);
    }

    const photos = await searchSitePhotos(effectiveTerm || cleanFallbackArea, cleanFallbackArea || fallbackArea, 30);
    if (photos.length > 0) {
        // Deterministically select from top relevant results to avoid duplicates across days
        const topPool = photos.slice(0, 3);
        return topPool[dayIndex % topPool.length];
    }

    // Ultimate fallback to destination & category pool
    return getTypedFallbackUrl(category, cleanFallbackArea || fallbackArea, dayIndex);
}

/**
 * Batch fetches site photos for itinerary days in parallel.
 */
export async function fetchImagesForTerms(
    searchTerms: string[],
    areaNames?: string[]
): Promise<string[]> {
    if (!searchTerms || searchTerms.length === 0) return [];

    return Promise.all(
        searchTerms.map((term, i) =>
            searchSitePhoto(term, areaNames?.[i], i)
        )
    );
}

/**
 * Executes a structured WikimediaQueryResult search plan against Wikimedia Commons
 * (including geosearch when coordinates are provided) and Wikipedia/Wikivoyage.
 */
export async function searchSitePhotosWithPlan(
    plan: WikimediaQueryResult,
    fallbackTerm?: string,
    fallbackArea?: string,
    limit: number = 30
): Promise<string[]> {
    const commonsLimit = Math.min(limit, 30);
    const wikiLimit = Math.min(limit, 5);
    const candidates: string[] = [];
    const seen = new Set<string>();

    const addPhotos = (urls: string[]) => {
        for (const u of urls) {
            if (u && !seen.has(u)) {
                seen.add(u);
                candidates.push(u);
            }
        }
    };

    const sortedQueries = [...(plan.search_queries || [])]
        .filter((q) => q.query && q.query.trim().length > 0)
        .sort((a, b) => a.priority - b.priority);

    // 1. Run geographic search in parallel with the top exact_entity query if coordinates are enabled
    const geo = plan.geographic_search;
    const topQuery = sortedQueries[0]?.query?.trim();

    if (geo?.enabled && typeof geo.latitude === 'number' && typeof geo.longitude === 'number') {
        const [geoPhotos, topCommons, topWiki] = await Promise.all([
            fetchFromCommonsGeo(geo.latitude, geo.longitude, geo.suggested_search_radius_m ?? 1500, commonsLimit),
            topQuery ? fetchFromCommons(topQuery, commonsLimit) : Promise.resolve([]),
            topQuery ? fetchFromWikipedia(topQuery, wikiLimit) : Promise.resolve([]),
        ]);
        addPhotos([...topWiki, ...topCommons, ...geoPhotos]);
        if (candidates.length >= limit) return candidates.slice(0, limit);
    }

    // 2. Walk prioritized queries until we have enough candidate photos
    for (const qItem of sortedQueries) {
        const q = qItem.query.trim();
        if (!q) continue;

        if (qItem.priority <= 2) {
            const [comm, wiki, voy] = await Promise.all([
                fetchFromCommons(q, commonsLimit),
                fetchFromWikipedia(q, wikiLimit),
                fetchFromWikivoyage(q, wikiLimit),
            ]);
            addPhotos([...wiki, ...voy, ...comm]);
        } else {
            const comm = await fetchFromCommons(q, commonsLimit);
            addPhotos(comm);
        }

        if (candidates.length >= limit) {
            return candidates.slice(0, limit);
        }
    }

    // 3. Fallback to legacy term+area search if the plan yielded fewer than requested
    if (candidates.length === 0 && (fallbackTerm || fallbackArea)) {
        return searchSitePhotos(fallbackTerm || fallbackArea || '', fallbackArea, limit);
    }

    return candidates.slice(0, limit);
}

/**
 * Maps WikimediaStopInput + optional Gemini-generated WikimediaQueryResult into
 * the deterministic Wikimedia Image Engine's EngineStopInput contract.
 */
function toEngineStopInput(
    stop: WikimediaStopInput,
    index: number,
    plan: WikimediaQueryResult | null
): EngineStopInput {
    const city = sanitizePhotoSearchTerm(
        plan?.location_context?.city || stop.city,
        stop.destination_name || stop.itinerary_context
    ) || null;
    const locality = (plan?.location_context?.locality || stop.locality || '').trim() || null;
    const region = (plan?.location_context?.region || stop.state_or_region || '').trim() || null;
    const country = (plan?.location_context?.country || stop.country || '').trim() || null;
    const fallbackDestination = city || sanitizePhotoSearchTerm(stop.destination_name || stop.itinerary_context, '');

    const rawAttraction = (
        plan?.entity_name ||
        stop.attraction_name ||
        stop.stop_name ||
        stop.destination_name ||
        ''
    ).trim();
    const attraction = sanitizePhotoSearchTerm(rawAttraction, fallbackDestination);

    const rawQueries = plan?.search_queries?.length
        ? [...plan.search_queries]
              .sort((a, b) => a.priority - b.priority)
              .map((q) => q.query)
              .filter(Boolean)
        : [
              [attraction, city, country].filter(Boolean).join(' '),
              [attraction, locality, city].filter(Boolean).join(' '),
              attraction,
          ].filter(Boolean);

    const queries = sanitizeSearchQueries(
        rawQueries,
        [attraction || fallbackDestination, city, country].filter(Boolean).join(' ')
    );

    const mergedAliases = Array.from(
        new Set([
            ...(stop.known_aliases || []),
            ...(plan?.alternative_names || []),
        ].map((a) => a.trim()).filter(Boolean))
    );

    const safeIdPart = (attraction || `stop_${index}`).toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 48);

    return {
        stop_id: `stop_${index}_${safeIdPart}`,
        attraction_name: attraction || fallbackDestination || `Stop ${index + 1}`,
        destination_name: sanitizePhotoSearchTerm(stop.destination_name, fallbackDestination) || city,
        stop_description: stripTransitFromDescription(stop.stop_description) || null,
        stop_category: stop.stop_category || plan?.entity_type || null,
        locality,
        city,
        region,
        country,
        latitude: typeof stop.latitude === 'number' ? stop.latitude : (plan?.geographic_search?.latitude ?? null),
        longitude: typeof stop.longitude === 'number' ? stop.longitude : (plan?.geographic_search?.longitude ?? null),
        known_aliases: mergedAliases.length > 0 ? mergedAliases : null,
        local_name: stop.local_name || null,
        search_queries: queries,
        force_refresh: Boolean(stop.force_refresh) || undefined,
    };
}

/**
 * Runs the Gemini query planner once across all stops and converts them into
 * deterministic EngineStopInput payloads ready for parallel resolution.
 */
export async function planEngineStops(
    stops: WikimediaStopInput[],
    userId?: string
): Promise<EngineStopInput[]> {
    if (!stops || stops.length === 0) return [];

    const plans: Array<WikimediaQueryResult | null> = stops.map(() => null);
    if (userId) {
        const generated = await generateWikimediaQueriesForStops(stops, userId);
        generated.forEach((p, idx) => {
            plans[idx] = p || null;
        });
    }

    return stops.map((stop, idx) => toEngineStopInput(stop, idx, plans[idx]));
}

/**
 * Resolves verified Wikimedia Commons photographs (with explainable scoring,
 * confidence classification, attribution, and alternatives) for structured stops.
 * Never substitutes unrelated photography when no verified match is found.
 */
export async function resolveImagesForStops(
    stops: WikimediaStopInput[],
    userId?: string
): Promise<EngineSelectionResponse[]> {
    if (!stops || stops.length === 0) return [];
    const engineInputs = await planEngineStops(stops, userId);
    return resolveItineraryStopImages(engineInputs);
}

/**
 * Batch fetches verified image URLs for structured itinerary stops using the
 * deterministic Wikimedia Image Engine. Returns "" for stops with NO_VERIFIED_IMAGE
 * rather than substituting an unrelated photograph.
 */
export async function fetchImagesForStops(
    stops: WikimediaStopInput[],
    userId?: string
): Promise<string[]> {
    if (!stops || stops.length === 0) return [];

    const resolutions = await resolveImagesForStops(stops, userId);
    return resolutions.map((res) =>
        res.status === 'selected' && res.selected_image
            ? (res.selected_image.thumbnail_url || res.selected_image.image_url)
            : ''
    );
}
