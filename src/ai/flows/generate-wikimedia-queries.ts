'use server';

/**
 * @fileOverview Server action entrypoint for generating structured, high-precision
 * Wikimedia Commons search queries for an itinerary stop or attraction.
 */

import { checkRateLimit } from '@/lib/security/rate-limiter';
import {
  generateWikimediaQueriesFlow,
  sanitizeStopInput,
  type WikimediaQueryResult,
  type WikimediaSearchQuery,
  type WikimediaStopInput,
} from '@/lib/wikimedia-query-planner';

export type { WikimediaQueryResult, WikimediaSearchQuery, WikimediaStopInput };

export type GenerateWikimediaQueriesResult =
  | { success: true; data: WikimediaQueryResult }
  | { success: false; error: string };

/**
 * Generates structured Wikimedia Commons search queries for a single itinerary stop.
 */
export async function generateWikimediaQueries(
  input: WikimediaStopInput
): Promise<GenerateWikimediaQueriesResult> {
  try {
    const { createServerComponentClient } = await import('@/lib/supabase/server');
    const supabase = await createServerComponentClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return { success: false, error: 'Authentication required.' };
    }

    await checkRateLimit(user.id, 'wikimedia_query_generation', {
      maxCalls: 60,
      windowSeconds: 60,
    });

    const sanitized = sanitizeStopInput(input);
    const data = await generateWikimediaQueriesFlow(sanitized);
    return { success: true, data };
  } catch (err: any) {
    const errorMsg = err?.message || 'Failed to generate Wikimedia search queries.';
    console.error('[generateWikimediaQueries] error:', errorMsg);
    return { success: false, error: errorMsg };
  }
}
