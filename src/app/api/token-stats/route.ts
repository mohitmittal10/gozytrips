import { NextRequest, NextResponse } from 'next/server';
import { getTokenStats, clearTokenLogs } from '@/lib/token-tracker';
import { createServerComponentClient } from '@/lib/supabase/server';
import { timingSafeSecretEquals } from '@/lib/security/cron-auth';

async function authorizeTokenStats(request: NextRequest): Promise<boolean> {
  const apiKey = request.headers.get('x-api-key');
  if (timingSafeSecretEquals(apiKey, process.env.TOKEN_TRACKER_SECRET)) {
    return true;
  }

  try {
    const supabase = await createServerComponentClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return false;

    const isClient =
      user.app_metadata?.role === 'client' ||
      user.user_metadata?.role === 'client';
    if (isClient) return false;

    const isAdminRole = user.app_metadata?.role === 'admin';
    const adminEmails = (process.env.ADMIN_EMAILS || '')
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);
    const isAdminEmail = Boolean(user.email && adminEmails.includes(user.email.toLowerCase()));

    if (process.env.NODE_ENV === 'production') {
      return isAdminRole || isAdminEmail;
    }

    // In local development, allow authenticated non-client users if ADMIN_EMAILS isn't configured
    return adminEmails.length > 0 ? (isAdminRole || isAdminEmail) : true;
  } catch {
    return false;
  }
}

export async function GET(request: NextRequest) {
  if (!(await authorizeTokenStats(request))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const searchParams = request.nextUrl.searchParams;
    const flowName = searchParams.get('flowName') || undefined;
    const model = searchParams.get('model') || undefined;
    const rawDays = parseInt(searchParams.get('daysBack') || '30', 10);
    const daysBack = Number.isFinite(rawDays) ? Math.min(Math.max(1, rawDays), 365) : 30;

    const stats = await getTokenStats(flowName, model, daysBack);

    return NextResponse.json(stats, {
      headers: {
        'Content-Type': 'application/json',
      },
    });
  } catch (error) {
    console.error('Error fetching token stats:', error);
    return NextResponse.json(
      { error: 'Failed to fetch token statistics' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const apiKey = request.headers.get('x-api-key');
  if (!timingSafeSecretEquals(apiKey, process.env.TOKEN_TRACKER_SECRET)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    await clearTokenLogs();
    return NextResponse.json({ success: true, message: 'Token logs cleared' });
  } catch (error) {
    console.error('Error clearing token logs:', error);
    return NextResponse.json(
      { error: 'Failed to clear token logs' },
      { status: 500 }
    );
  }
}
