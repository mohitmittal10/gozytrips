import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logger } from '@/lib/logger';

export const dynamic = 'force-dynamic';

/**
 * GET /api/health
 * Lightweight readiness/liveness check for load balancers, Firebase App Hosting, and uptime monitors.
 */
export async function GET() {
  const startedAt = Date.now();
  const hasSupabaseConfig = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
  );

  if (!hasSupabaseConfig) {
    logger.warn('health.degraded', { reason: 'missing_supabase_env' });
    return NextResponse.json(
      {
        status: 'degraded',
        checks: { db: 'unconfigured' },
        timestamp: new Date().toISOString(),
      },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    const admin = createAdminClient();
    const { error } = await admin
      .from('reference_options')
      .select('id', { count: 'exact', head: true })
      .limit(1);

    if (error) {
      logger.error('health.db_error', { code: error.code, message: error.message });
      return NextResponse.json(
        {
          status: 'degraded',
          checks: { db: 'error' },
          latencyMs: Date.now() - startedAt,
          timestamp: new Date().toISOString(),
        },
        { status: 503, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    return NextResponse.json(
      {
        status: 'ok',
        checks: { db: 'ok' },
        latencyMs: Date.now() - startedAt,
        timestamp: new Date().toISOString(),
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    logger.error('health.unexpected_error', { error: err });
    return NextResponse.json(
      {
        status: 'degraded',
        checks: { db: 'error' },
        latencyMs: Date.now() - startedAt,
        timestamp: new Date().toISOString(),
      },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
