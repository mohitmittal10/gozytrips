'use server';

import {
    fetchImagesForStops,
    fetchImagesForTerms,
    planEngineStops,
    resolveImagesForStops,
    searchSitePhotos,
} from '@/lib/site-photos';
import {
    type WikimediaStopInput,
} from '@/lib/wikimedia-query-planner';
import {
    resolveStopImage,
    type EngineSelectionResponse,
    type EngineStopInput,
} from '@/lib/wikimedia-engine';

/**
 * Server action to fetch authentic site & destination photos for itinerary days.
 * Queries Wikipedia, Wikivoyage, and Wikimedia Commons.
 */
export async function fetchItineraryImages(
    searchTerms: string[],
    areaNames?: string[]
): Promise<string[]> {
    if (!searchTerms || searchTerms.length === 0) {
        return [];
    }

    const { createServerComponentClient } = await import('@/lib/supabase/server');
    const supabase = await createServerComponentClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
        return [];
    }

    return fetchImagesForTerms(searchTerms, areaNames);
}

/**
 * Server action to fetch authentic Wikimedia Commons photos for structured
 * itinerary stops using the AI Wikimedia Commons search-query specialist.
 */
export async function fetchItineraryStopImages(
    stops: WikimediaStopInput[]
): Promise<string[]> {
    if (!stops || stops.length === 0) {
        return [];
    }

    const { createServerComponentClient } = await import('@/lib/supabase/server');
    const supabase = await createServerComponentClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
        return [];
    }

    return fetchImagesForStops(stops, user.id);
}

/**
 * Server action returning full deterministic Wikimedia engine selection results
 * (including status, confidence, score breakdown, attribution, and alternatives).
 */
export async function fetchVerifiedItineraryStopImages(
    stops: WikimediaStopInput[]
): Promise<EngineSelectionResponse[]> {
    if (!stops || stops.length === 0) {
        return [];
    }

    const { createServerComponentClient } = await import('@/lib/supabase/server');
    const supabase = await createServerComponentClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
        return [];
    }

    return resolveImagesForStops(stops, user.id);
}

/**
 * Server action that runs query planning once for all itinerary stops and
 * returns EngineStopInput payloads so the client can resolve each day in parallel.
 */
export async function planItineraryImageStops(
    stops: WikimediaStopInput[]
): Promise<EngineStopInput[]> {
    if (!stops || stops.length === 0) {
        return [];
    }

    const { createServerComponentClient } = await import('@/lib/supabase/server');
    const supabase = await createServerComponentClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
        return [];
    }

    return planEngineStops(stops, user.id);
}

/**
 * Server action that resolves a single pre-planned itinerary stop image.
 * Used for true per-day parallel progressive loading in the UI.
 */
export async function resolveSingleItineraryStopImage(
    stop: EngineStopInput
): Promise<EngineSelectionResponse | null> {
    if (!stop) {
        return null;
    }

    const { createServerComponentClient } = await import('@/lib/supabase/server');
    const supabase = await createServerComponentClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
        return null;
    }

    return resolveStopImage(stop);
}

/**
 * Server action to search for candidate photos for a specific place/sight.
 * Uses direct parallel Wikipedia, Wikivoyage, and Wikimedia Commons search
 * (without LLM planning or pixel decoding) for sub-second interactive results.
 */
export async function searchSiteCandidatePhotos(
    query: string,
    areaName?: string,
    limit: number = 8,
    _stopContext?: WikimediaStopInput,
    offset: number = 0
): Promise<string[]> {
    if (!query || !query.trim()) {
        return [];
    }

    const { createServerComponentClient } = await import('@/lib/supabase/server');
    const supabase = await createServerComponentClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
        return [];
    }

    return searchSitePhotos(query.trim(), areaName, limit, offset);
}
