/**
 * @fileOverview Server-only Wikimedia Commons search-query planner using Genkit + Gemini.
 * Converts structured itinerary stop metadata into prioritized Wikimedia Commons search queries.
 */

import { ai } from '@/ai/genkit';
import { PRIMARY_GEMINI_MODEL, callPromptWithResilience } from '@/ai/prompt-resilience';
import { googleAI } from '@genkit-ai/google-genai';
import { z } from 'zod';
import { logTokenUsage } from '@/lib/token-tracker';
import { sanitizeText } from '@/lib/security/input-sanitizer';
import { checkRateLimit } from '@/lib/security/rate-limiter';
import { assertNoInjection } from '@/lib/security/prompt-guard';
import {
  sanitizePhotoSearchTerm,
  sanitizeSearchQueries,
  stripTransitFromDescription,
} from '@/lib/photo-search-sanitizer';

// ── Schemas ───────────────────────────────────────────────────────────────────

export const WikimediaStopInputSchema = z.object({
  destination_name: z.string().max(200).nullable().optional(),
  attraction_name: z.string().max(200).nullable().optional(),
  stop_name: z.string().max(200).nullable().optional(),
  stop_description: z.string().max(1500).nullable().optional(),
  stop_category: z.string().max(100).nullable().optional(),
  city: z.string().max(150).nullable().optional(),
  locality: z.string().max(150).nullable().optional(),
  state_or_region: z.string().max(150).nullable().optional(),
  country: z.string().max(150).nullable().optional(),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  known_aliases: z.array(z.string().max(150)).max(10).nullable().optional(),
  local_name: z.string().max(200).nullable().optional(),
  itinerary_context: z.string().max(500).nullable().optional(),
  force_refresh: z.boolean().optional(),
});

export type WikimediaStopInput = z.infer<typeof WikimediaStopInputSchema>;

const WikimediaSearchQueryItemSchema = z.object({
  priority: z.number().int().min(1).max(6),
  query_type: z.enum([
    'exact_entity',
    'location_enriched',
    'alternative_name',
    'category_context',
    'recognised_viewpoint',
    'broader_fallback',
  ]),
  query: z.string(),
  purpose: z.string(),
});

export const WikimediaQueryOutputSchema = z.object({
  entity_name: z.string(),
  entity_type: z.string(),
  alternative_names: z.array(z.string()).max(8).optional().default([]),
  location_context: z.object({
    locality: z.string(),
    city: z.string(),
    region: z.string(),
    country: z.string(),
  }),
  geographic_search: z.object({
    enabled: z.boolean(),
    latitude: z.number().nullable(),
    longitude: z.number().nullable(),
    suggested_search_radius_m: z.number().nullable(),
  }),
  search_queries: z.array(WikimediaSearchQueryItemSchema).min(1).max(6),
  disambiguation_required: z.boolean(),
  accuracy_notes: z.array(z.string()),
});

export type WikimediaSearchQuery = z.infer<typeof WikimediaSearchQueryItemSchema>;
export type WikimediaQueryResult = z.infer<typeof WikimediaQueryOutputSchema>;

// ── Prompt & Flow ─────────────────────────────────────────────────────────────

const wikimediaQueriesPrompt = ai.definePrompt({
  name: 'wikimediaQueriesPromptV1',
  model: googleAI.model(PRIMARY_GEMINI_MODEL),
  input: { schema: WikimediaStopInputSchema },
  output: { schema: WikimediaQueryOutputSchema },
  prompt: `You are an expert geographical information researcher and Wikimedia Commons search-query specialist working for Wanderlabs, a global travel itinerary application.

YOUR SOLE RESPONSIBILITY:
Convert an itinerary stop's information into highly relevant, accurate search keywords for retrieving REAL photographs from Wikimedia Commons.

You are NOT generating image prompts.
You are NOT describing imaginary photographs.
You are NOT generating travel recommendations.

You must generate search queries that help retrieve actual photographs of the specific real-world place or attraction.

==================================================
1. INPUT DATA
==================================================
- destination_name: {{destination_name}}
- attraction_name: {{attraction_name}}
- stop_name: {{stop_name}}
- stop_description: {{stop_description}}
- stop_category: {{stop_category}}
- city: {{city}}
- locality: {{locality}}
- state_or_region: {{state_or_region}}
- country: {{country}}
- latitude: {{latitude}}
- longitude: {{longitude}}
- known_aliases: {{known_aliases}}
- local_name: {{local_name}}
- itinerary_context: {{itinerary_context}}

Use only the information provided and geographical knowledge that you can establish with high confidence.

==================================================
2. PRIMARY OBJECTIVE
==================================================
Generate keywords that maximise the probability of retrieving photographs of the EXACT destination, attraction, viewpoint, building, natural feature or place mentioned in the itinerary.

Search relevance must be prioritised in this order:
1. Exact attraction or place identification.
2. Correct city, locality and country.
3. Known alternative or historical names.
4. Relevant geographical or architectural context.
5. Relevant viewpoint or visual perspective, when established.

The exact place must always take precedence over generic destination photography.

==================================================
3. SEARCH QUERY GENERATION RULES
==================================================
Generate 4 to 6 distinct search queries. Each query must serve a different retrieval purpose:

- priority 1 (query_type: "exact_entity"): EXACT ENTITY MATCH — Official or most recognisable name + city/region/country when useful.
- priority 2 (query_type: "location_enriched"): LOCATION-ENRICHED MATCH — Attraction name + neighbourhood, locality or geographical area. Avoid unrelated nearby locations.
- priority 3 (query_type: "alternative_name"): ALTERNATIVE NAME MATCH — Established alternate names, historical names, local-language names or transliterations. Never invent aliases.
- priority 4 (query_type: "category_context"): CATEGORY AND CONTEXT MATCH — Add the actual type of attraction (palace, temple, waterfall, mountain, lake, historic street, beach, viewpoint, museum, etc.).
- priority 5 (query_type: "recognised_viewpoint"): RECOGNISED VIEWPOINT MATCH — Only when a recognised viewpoint or photographic location is known to be associated with the target. Do not assume one exists.
- priority 6 (query_type: "broader_fallback"): BROADER FALLBACK — Destination and its most relevant geographical or landmark identifiers, retaining enough specificity to avoid unrelated results.

Not every optional query must be returned if it would introduce unsupported or repetitive information.

==================================================
4. IMPORTANT KEYWORD RULES
==================================================
DO:
- Use actual place names and relevant location context.
- Prefer concise, meaningful terms found in real photographic file titles, descriptions and Commons categories.
- Use local names where confidently known.
- Distinguish the exact attraction from its surrounding city.
- Preserve the identity of lesser-known villages and places.
- Generate varied queries instead of rearranging the same words repeatedly.

DO NOT:
- Add generic terms like beautiful, stunning, amazing, aesthetic, HD, 4K, wallpaper, cinematic, photo, photos, image, images, picture, pictures, pic, pics, or photography.
- Generate AI image-generation prompts.
- Add unrelated famous landmarks from the same city.
- Confuse a city with a particular attraction.
- Invent viewpoints or photography spots.
- Add activities that do not depict the actual place.
- Include transit, transport, or logistics words such as "transit", "transfer", "commute", "journey", "departure", "arrival", "return", "cab", "taxi", "bus", "train", "flight", "airport", "railway station", "highway", "check-in", "check-out", or "overnight" in entity_name or search_queries — always query the actual destination city or landmark instead.
- Include the entire itinerary description as a query.
- Use broad country-level keywords when a specific attraction name is available.
- Treat nearby attractions as interchangeable.

==================================================
5. GEOGRAPHICAL ACCURACY
==================================================
If coordinates (latitude & longitude) are provided:
- Preserve the original latitude and longitude without modifying or approximating them.
- Set geographic_search.enabled = true and suggest an appropriate search radius in meters (e.g. 500–5000).
If coordinates are missing:
- Set geographic_search.enabled = false, latitude = null, longitude = null, suggested_search_radius_m = null.

If the location is ambiguous:
- Prefer place name + locality + region + country, do not assume the most famous place with that name, and set disambiguation_required = true.

==================================================
6. OUTPUT FORMAT
==================================================
- entity_name MUST be ONLY the clean canonical name of the specific landmark, monument, valley, village, or destination (e.g. "Hadimba Temple", "Solang Valley", "Naggar Castle", "Manali") — strip descriptive/scenery noise like "cedar forest", "landscape", or "excursion".
- entity_type MUST be one of: monument, building, viewpoint, waterfall, village, beach, mountain, lake, natural_attraction, general_destination.
- alternative_names MUST list only well-established official/local/historical aliases (e.g. ["Hidimba Devi Temple", "Dhungari Temple"]), or [] if none.
Return ONLY valid JSON matching the schema. Missing string data should be "".`,
});

export const generateWikimediaQueriesFlow = ai.defineFlow(
  {
    name: 'generateWikimediaQueriesFlowV1',
    inputSchema: WikimediaStopInputSchema,
    outputSchema: WikimediaQueryOutputSchema,
  },
  async (input) => {
    const result = await callPromptWithResilience<WikimediaStopInput, WikimediaQueryResult>(
      wikimediaQueriesPrompt,
      input,
      { maxPrimaryAttempts: 1 }
    );
    const output = result.output;

    if (!output) {
      throw new Error('Failed to generate Wikimedia Commons search queries.');
    }

    const fallbackDest =
      sanitizePhotoSearchTerm(
        input.city || input.destination_name || input.attraction_name || input.stop_name,
        input.itinerary_context
      ) || '';

    const cleanEntityName = sanitizePhotoSearchTerm(output.entity_name, fallbackDest);
    if (cleanEntityName) {
      output.entity_name = cleanEntityName;
    }

    const cleanLocationCity = sanitizePhotoSearchTerm(output.location_context?.city, fallbackDest);
    if (output.location_context && cleanLocationCity) {
      output.location_context.city = cleanLocationCity;
    }

    const cleanedQueryStrings = sanitizeSearchQueries(
      output.search_queries.map((q) => q.query),
      cleanEntityName || fallbackDest
    );
    const cleanedItems = output.search_queries
      .map((item) => ({
        ...item,
        query: sanitizePhotoSearchTerm(item.query, ''),
      }))
      .filter((item) => item.query.length >= 2);

    if (cleanedItems.length > 0) {
      output.search_queries = cleanedItems;
    } else if (cleanedQueryStrings.length > 0) {
      output.search_queries = cleanedQueryStrings.map((q, idx) => ({
        priority: Math.min(6, idx + 1),
        query_type: idx === 0 ? 'exact_entity' : 'broader_fallback',
        query: q,
        purpose: 'Destination fallback after removing transit terms',
      }));
    }

    // Preserve exact input coordinates if provided
    if (typeof input.latitude === 'number' && typeof input.longitude === 'number') {
      output.geographic_search = {
        enabled: true,
        latitude: input.latitude,
        longitude: input.longitude,
        suggested_search_radius_m: output.geographic_search.suggested_search_radius_m ?? 1500,
      };
    }

    if (result.usage) {
      try {
        await logTokenUsage(
          'generateWikimediaQueriesFlow',
          result.modelUsed,
          result.usage.inputTokens || 0,
          result.usage.outputTokens || 0
        );
      } catch {
        // Non-blocking token telemetry
      }
    }

    return output;
  }
);

export function sanitizeStopInput(input: WikimediaStopInput): WikimediaStopInput {
  const fallbackDest = sanitizePhotoSearchTerm(
    input.city || input.destination_name || input.itinerary_context,
    input.itinerary_context
  );
  const cleanCity = input.city ? sanitizePhotoSearchTerm(input.city, fallbackDest) : null;
  const cleanDest = input.destination_name
    ? sanitizePhotoSearchTerm(input.destination_name, cleanCity || fallbackDest)
    : null;
  const cleanAttraction = input.attraction_name
    ? sanitizePhotoSearchTerm(input.attraction_name, cleanCity || cleanDest || fallbackDest)
    : null;
  const cleanStopName = input.stop_name
    ? sanitizePhotoSearchTerm(input.stop_name, cleanCity || cleanDest || fallbackDest)
    : null;
  const cleanDesc = input.stop_description
    ? stripTransitFromDescription(sanitizeText(input.stop_description, 1500))
    : null;

  return {
    destination_name: cleanDest ? sanitizeText(cleanDest, 200) : null,
    attraction_name: cleanAttraction ? sanitizeText(cleanAttraction, 200) : null,
    stop_name: cleanStopName ? sanitizeText(cleanStopName, 200) : null,
    stop_description: cleanDesc ? sanitizeText(cleanDesc, 1500) : null,
    stop_category: input.stop_category ? sanitizeText(input.stop_category, 100) : null,
    city: cleanCity ? sanitizeText(cleanCity, 150) : null,
    locality: input.locality ? sanitizeText(input.locality, 150) : null,
    state_or_region: input.state_or_region ? sanitizeText(input.state_or_region, 150) : null,
    country: input.country ? sanitizeText(input.country, 150) : null,
    latitude: typeof input.latitude === 'number' ? input.latitude : null,
    longitude: typeof input.longitude === 'number' ? input.longitude : null,
    known_aliases: Array.isArray(input.known_aliases)
      ? input.known_aliases.map((a) => sanitizeText(a, 150)).filter(Boolean)
      : null,
    local_name: input.local_name ? sanitizeText(input.local_name, 200) : null,
    itinerary_context: input.itinerary_context ? sanitizeText(input.itinerary_context, 500) : null,
    force_refresh: Boolean(input.force_refresh) || undefined,
  };
}

/**
 * Generates structured Wikimedia Commons search queries for multiple itinerary stops
 * in parallel for an authenticated server-side userId.
 */
export async function generateWikimediaQueriesForStops(
  stops: WikimediaStopInput[],
  userId: string
): Promise<Array<WikimediaQueryResult | null>> {
  if (!stops || stops.length === 0 || !userId) return stops.map(() => null);

  try {
    await checkRateLimit(userId, 'wikimedia_query_generation', {
      maxCalls: 60,
      windowSeconds: 60,
    });

    const capped = stops.slice(0, 30);
    const results: Array<WikimediaQueryResult | null> = new Array(capped.length).fill(null);
    const concurrency = 6;
    let cursor = 0;

    const worker = async () => {
      while (cursor < capped.length) {
        const idx = cursor++;
        const stop = capped[idx];
        try {
          assertNoInjection({
            attraction_name: stop.attraction_name,
            destination_name: stop.destination_name,
            stop_description: stop.stop_description,
          });
          const sanitized = sanitizeStopInput(stop);
          results[idx] = await generateWikimediaQueriesFlow(sanitized);
        } catch (err) {
          console.warn('[generateWikimediaQueriesForStops] stop fallback:', err instanceof Error ? err.message : err);
          results[idx] = null;
        }
      }
    };

    await Promise.all(
      Array.from({ length: Math.min(concurrency, capped.length) }, () => worker())
    );
    return results;
  } catch (err) {
    console.warn('[generateWikimediaQueriesForStops] batch fallback:', err instanceof Error ? err.message : err);
    return stops.map(() => null);
  }
}
