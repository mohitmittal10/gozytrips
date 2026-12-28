import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerComponentClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { authorizeCron } from '@/lib/security/cron-auth';
import { checkRateLimit, RateLimitError } from '@/lib/security/rate-limiter';
import { generateWikimediaQueriesForStops } from '@/lib/wikimedia-query-planner';
import {
  resolveItineraryStopImages,
  resolveStopImage,
  type EngineStopInput,
} from '@/lib/wikimedia-engine';

const StopInputSchema = z.object({
  stop_id: z.string().min(1).max(200),
  attraction_name: z.string().min(1).max(250),
  destination_name: z.string().max(250).nullable().optional(),
  stop_description: z.string().max(2000).nullable().optional(),
  stop_category: z.string().max(100).nullable().optional(),
  locality: z.string().max(150).nullable().optional(),
  city: z.string().max(150).nullable().optional(),
  region: z.string().max(150).nullable().optional(),
  country: z.string().max(150).nullable().optional(),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  known_aliases: z.array(z.string().max(150)).max(15).nullable().optional(),
  local_name: z.string().max(200).nullable().optional(),
  search_queries: z.array(z.string().max(250)).max(10).optional().default([]),
  target_aspect_ratio: z.number().min(0.25).max(4).optional(),
  target_orientation: z.enum(['landscape', 'portrait', 'any']).optional(),
  allow_animated: z.boolean().optional(),
  force_refresh: z.boolean().optional(),
});

const ResolveRequestSchema = z.union([
  StopInputSchema.extend({
    mode: z.enum(['sync', 'enqueue']).optional().default('sync'),
  }),
  z.object({
    stops: z.array(StopInputSchema).min(1).max(30),
    mode: z.enum(['sync', 'enqueue']).optional().default('sync'),
  }),
]);

function hasValidServiceSecret(request: Request): boolean {
  return authorizeCron(request);
}

/**
 * Ensures supplied search_queries are preserved; generates them via the Wikimedia
 * query planner ONLY when the caller omitted search_queries.
 */
async function ensureStopSearchQueries(
  stops: EngineStopInput[],
  userId?: string
): Promise<EngineStopInput[]> {
  const missingIndices: number[] = [];
  stops.forEach((s, idx) => {
    if (!s.search_queries || s.search_queries.length === 0) {
      missingIndices.push(idx);
    }
  });

  if (missingIndices.length === 0) return stops;

  if (!userId) {
    return stops.map((s) =>
      s.search_queries && s.search_queries.length > 0
        ? s
        : {
            ...s,
            search_queries: [
              [s.attraction_name, s.city, s.country].filter(Boolean).join(' '),
              s.attraction_name,
            ].filter(Boolean),
          }
    );
  }

  const plans = await generateWikimediaQueriesForStops(
    missingIndices.map((idx) => ({
      destination_name: stops[idx].destination_name || stops[idx].city || null,
      attraction_name: stops[idx].attraction_name,
      stop_name: stops[idx].attraction_name,
      stop_description: stops[idx].stop_description || null,
      stop_category: stops[idx].stop_category || null,
      city: stops[idx].city || null,
      locality: stops[idx].locality || null,
      state_or_region: stops[idx].region || null,
      country: stops[idx].country || null,
      latitude: stops[idx].latitude ?? null,
      longitude: stops[idx].longitude ?? null,
      known_aliases: stops[idx].known_aliases || null,
      local_name: stops[idx].local_name || null,
    })),
    userId
  );

  const enriched = [...stops];
  missingIndices.forEach((origIdx, planIdx) => {
    const plan = plans[planIdx];
    const orig = enriched[origIdx];
    if (plan && plan.search_queries.length > 0) {
      enriched[origIdx] = {
        ...orig,
        search_queries: plan.search_queries
          .sort((a, b) => a.priority - b.priority)
          .map((q) => q.query),
      };
    } else {
      enriched[origIdx] = {
        ...orig,
        search_queries: [
          [orig.attraction_name, orig.city, orig.country].filter(Boolean).join(' '),
          orig.attraction_name,
        ].filter(Boolean),
      };
    }
  });

  return enriched;
}

/**
 * POST /api/wikimedia/resolve
 * Resolves verified Wikimedia Commons photographs using the deterministic ranking engine.
 */
export async function POST(request: Request) {
  try {
    const isService = hasValidServiceSecret(request);
    let userId: string | undefined;

    if (!isService) {
      const supabase = await createServerComponentClient();
      const { data: { user }, error } = await supabase.auth.getUser();
      if (error || !user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
      }
      userId = user.id;

      try {
        await checkRateLimit(userId, 'wikimedia_query_generation', {
          maxCalls: 60,
          windowSeconds: 60,
        });
      } catch (err) {
        if (err instanceof RateLimitError) {
          return NextResponse.json(
            { error: err.message },
            { status: 429, headers: { 'Retry-After': String(err.retryAfterSeconds) } }
          );
        }
        throw err;
      }
    }

    const rawBody = await request.json();
    const parsed = ResolveRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid stop payload', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const isBatch = 'stops' in data;
    const rawStops: EngineStopInput[] = isBatch ? data.stops : [data];
    const mode = data.mode;

    const preparedStops = await ensureStopSearchQueries(rawStops, userId);

    if (mode === 'enqueue') {
      const admin = createAdminClient() as any;
      const rows = preparedStops.map((stop) => ({
        user_id: userId || null,
        stop_id: stop.stop_id,
        request_payload: stop,
        status: 'pending',
      }));
      const { data: inserted, error: insertError } = await admin
        .from('wikimedia_image_jobs')
        .insert(rows)
        .select('job_id, stop_id, status');

      if (insertError) {
        console.error('[POST /api/wikimedia/resolve] Insert job error:', insertError);
        return NextResponse.json(
          { error: 'Failed to enqueue background image jobs' },
          { status: 500 }
        );
      }

      return NextResponse.json(
        {
          status: 'processing',
          jobs: inserted || [],
        },
        { status: 202 }
      );
    }

    if (isBatch) {
      const results = await resolveItineraryStopImages(preparedStops);
      return NextResponse.json({ results });
    }

    const result = await resolveStopImage(preparedStops[0]);
    return NextResponse.json(result);
  } catch (err: any) {
    console.error('[POST /api/wikimedia/resolve] Error:', err);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

/**
 * GET /api/wikimedia/resolve?stop_id=stop_123
 * Retrieves cached selection or background job status for a stop.
 */
export async function GET(request: Request) {
  try {
    const isService = hasValidServiceSecret(request);
    let userId: string | undefined;
    if (!isService) {
      const supabase = await createServerComponentClient();
      const { data: { user }, error } = await supabase.auth.getUser();
      if (error || !user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
      }
      userId = user.id;

      try {
        await checkRateLimit(userId, 'wikimedia_query_generation', {
          maxCalls: 60,
          windowSeconds: 60,
        });
      } catch (err) {
        if (err instanceof RateLimitError) {
          return NextResponse.json(
            { error: err.message },
            { status: 429, headers: { 'Retry-After': String(err.retryAfterSeconds) } }
          );
        }
        throw err;
      }
    }

    const { searchParams } = new URL(request.url);
    const stopId = searchParams.get('stop_id')?.trim();
    if (!stopId) {
      return NextResponse.json({ error: 'stop_id query parameter is required' }, { status: 400 });
    }

    const admin = createAdminClient() as any;

    // 1. Check latest job status for stop_id (scoped to caller unless service request)
    let jobQuery = admin
      .from('wikimedia_image_jobs')
      .select('job_id, status, result_payload, updated_at')
      .eq('stop_id', stopId);
    if (!isService && userId) {
      jobQuery = jobQuery.eq('user_id', userId);
    }
    const { data: job } = await jobQuery
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (job?.status === 'pending' || job?.status === 'processing') {
      return NextResponse.json({
        stop_id: stopId,
        status: 'processing',
        selected_image: null,
        alternatives: [],
        attribution: null,
        ranking_version: '1.0',
        last_verified_at: job.updated_at,
      });
    }

    if (job?.status === 'completed' && job.result_payload) {
      return NextResponse.json(job.result_payload);
    }

    // 2. Check cached search by stop_id
    const { data: searchRow } = await admin
      .from('wikimedia_image_searches')
      .select('result_payload')
      .eq('stop_id', stopId)
      .order('search_timestamp', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (searchRow?.result_payload) {
      return NextResponse.json(searchRow.result_payload);
    }

    return NextResponse.json({
      stop_id: stopId,
      status: 'no_verified_image',
      selected_image: null,
      alternatives: [],
      attribution: null,
      ranking_version: '1.0',
      last_verified_at: new Date().toISOString(),
    });
  } catch (err: any) {
    console.error('[GET /api/wikimedia/resolve] Error:', err);
    return NextResponse.json(
      { error: err?.message || 'Internal server error' },
      { status: 500 }
    );
  }
}
