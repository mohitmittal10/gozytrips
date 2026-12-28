import { NextResponse } from 'next/server';
import { google } from 'googleapis';
import { createServerComponentClient } from '@/lib/supabase/server';
import { logger } from '@/lib/logger';

function isInvalidGrantError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const msg = String((err as any)?.message || (err as any)?.response?.data?.error || '').toLowerCase();
  return msg.includes('invalid_grant') || msg.includes('token has been expired or revoked');
}

export async function GET(request: Request) {
  const supabase = await createServerComponentClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { data: profile } = await supabase
    .from('user_profiles')
    .select('google_refresh_token')
    .eq('id', user.id)
    .single();

  if (!profile?.google_refresh_token) {
    if (new URL(request.url).searchParams.get('status') === '1') {
      return NextResponse.json({ connected: false });
    }
    return NextResponse.json({ error: 'No Google integration' }, { status: 404 });
  }

  if (new URL(request.url).searchParams.get('status') === '1') {
    return NextResponse.json({ connected: true });
  }

  const oauth2Client = new google.auth.OAuth2(
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET
  );

  oauth2Client.setCredentials({
    refresh_token: profile.google_refresh_token,
  });

  try {
    const { credentials } = await oauth2Client.refreshAccessToken();

    if (credentials.refresh_token && credentials.refresh_token !== profile.google_refresh_token) {
      await supabase
        .from('user_profiles')
        .update({ google_refresh_token: credentials.refresh_token })
        .eq('id', user.id);
    }

    return NextResponse.json({ access_token: credentials.access_token });
  } catch (error) {
    if (isInvalidGrantError(error)) {
      logger.warn('google_oauth.revoked_refresh_token_cleared', { userId: user.id });
      await supabase
        .from('user_profiles')
        .update({ google_refresh_token: null })
        .eq('id', user.id);
      return NextResponse.json(
        { error: 'Google Drive authorization expired or revoked. Please reconnect.', reconnectRequired: true },
        { status: 401 }
      );
    }
    logger.error('google_oauth.refresh_failed', { userId: user.id, error });
    return NextResponse.json({ error: 'Failed to refresh token' }, { status: 500 });
  }
}
