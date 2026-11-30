import { timingSafeEqual } from 'crypto';
import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { resolveStopImage, type EngineStopInput } from '@/lib/wikimedia-engine';

export const dynamic = 'force-dynamic';

function authorizeWorker(request: Request): boolean {
  const expected = process.env.CRON_SECRET;
  if (!expected) {
    console.error('[WikimediaWorker] CRON_SECRET is not configured — refusing request');
    return false;
  }

  const headerSecret =
    request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ||
    request.headers.get('x-cron-secret');
  const { searchParams } = new URL(request.url);
  const querySecret = searchParams.get('secret');
  const provided = headerSecret || querySecret;

  if (!provided || provided.length !== expected.length) {
    return false;
  }

  try {
    return timingSafeEqual(Buffer.from(provided), Buffer.from(expected));
  } catch {
    return false;
  }
}

async function processPendingJobs(batchSize: number) {
  const admin = createAdminClient() as any;
  const nowIso = new Date().toISOString();

  const { data: pendingJobs, error: fetchError } = await admin
    .from('wikimedia_image_jobs')
    .select('*')
    .eq('status', 'pending')
    .lte('scheduled_for', nowIso)
    .order('scheduled_for', { ascending: true })
    .limit(batchSize);

  if (fetchError) {
    throw fetchError;
  }

  const results = {
    claimed: 0,
    completed: 0,
    failed: 0,
    details: [] as Array<{ job_id: string; stop_id: string; status: string; error?: string }>,
  };

  for (const job of pendingJobs || []) {
    // Optimistically claim job
    const { data: claimed } = await admin
      .from('wikimedia_image_jobs')
      .update({
        status: 'processing',
        locked_at: new Date().toISOString(),
        attempts: (job.attempts || 0) + 1,
      })
      .eq('job_id', job.job_id)
      .eq('status', 'pending')
      .select('job_id')
      .maybeSingle();

    if (!claimed) continue;
    results.claimed++;

    try {
      const stopPayload = {
        ...(job.request_payload as EngineStopInput),
        is_background_job: true,
      };
      const selection = await resolveStopImage(stopPayload, {
        maxConcurrency: 2,
        applyMaxlagForBackground: true,
      });

      await admin
        .from('wikimedia_image_jobs')
        .update({
          status: 'completed',
          result_payload: selection,
          completed_at: new Date().toISOString(),
        })
        .eq('job_id', job.job_id);

      results.completed++;
      results.details.push({
        job_id: job.job_id,
        stop_id: job.stop_id,
        status: selection.status,
      });
    } catch (err: any) {
      const nextAttempts = (job.attempts || 0) + 1;
      const shouldRetry = nextAttempts < (job.max_attempts || 3);
      const retryDelayMs = Math.pow(2, nextAttempts) * 30_000;

      await admin
        .from('wikimedia_image_jobs')
        .update({
          status: shouldRetry ? 'pending' : 'failed',
          last_error: err?.message || 'Unknown worker error',
          scheduled_for: shouldRetry
            ? new Date(Date.now() + retryDelayMs).toISOString()
            : job.scheduled_for,
        })
        .eq('job_id', job.job_id);

      results.failed++;
      results.details.push({
        job_id: job.job_id,
        stop_id: job.stop_id,
        status: shouldRetry ? 'requeued' : 'failed',
        error: err?.message || 'Unknown worker error',
      });
    }
  }

  return results;
}

export async function GET(request: Request) {
  if (!authorizeWorker(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  try {
    const { searchParams } = new URL(request.url);
    const batchSize = Math.min(Math.max(1, Number(searchParams.get('limit') || 5)), 20);
    const summary = await processPendingJobs(batchSize);
    return NextResponse.json(summary);
  } catch (err: any) {
    console.error('[GET /api/wikimedia/worker] Error:', err);
    return NextResponse.json({ error: err?.message || 'Worker error' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  return GET(request);
}
